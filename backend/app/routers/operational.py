"""Operational signals: footfall, staff attendance, bed occupancy — append-only logs.

API contract: list GETs → ``{"data": [...], "total": N, "meta": {...}}``;
writes → ``{"data": {...}}``. Pagination via ``page``/``limit``.
``facility_code`` is optional on GETs: the current user's access_scope decides
which facilities are visible (phc → own facility, district → all in district,
state → all in state, national → all).
"""
from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.audit import audit
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import (
    BedStatus,
    Facility,
    FootfallLog,
    Provenance,
    Staff,
    StaffAttendance,
)
from backend.app.schemas.inventory_schemas import (
    BedStatusCreate,
    BedStatusRow,
    FootfallCreate,
    FootfallRow,
    StaffAttendanceCreate,
    StaffAttendanceRow,
)

router = APIRouter(prefix="/operational", tags=["operational"])


def _resolve_facility(db: Session, code: str) -> Facility:
    fac = db.scalar(select(Facility).where(Facility.facility_code == code))
    if not fac:
        raise HTTPException(404, f"facility {code!r} not found")
    return fac


def _visible_facility_ids(db: Session, current: CurrentUser) -> list[int]:
    """Facility ids readable by ``current`` under its access_scope."""
    stmt = select(Facility.id)
    if current.access_scope == "phc" and current.facility_id:
        stmt = stmt.where(Facility.id == current.facility_id)
    elif current.access_scope == "district" and current.district_id:
        stmt = stmt.where(Facility.district_id == current.district_id)
    elif current.access_scope == "state" and current.state_code:
        stmt = stmt.where(Facility.state_code == current.state_code)
    # national sees all — no filter.
    return list(db.execute(stmt).scalars())


def _pin_scope(db: Session, current: CurrentUser, facility_code: str | None) -> list[int]:
    """Scope to one named facility (if given) inside the user's visible set."""
    fac_ids = _visible_facility_ids(db, current)
    if facility_code:
        fac = _resolve_facility(db, facility_code)
        if fac.id not in fac_ids:
            raise HTTPException(403, f"no access to facility {facility_code!r}")
        fac_ids = [fac.id]
    return fac_ids


def _check_write_scope(current: CurrentUser, fac: Facility):
    require_roles("pharmacist", "district_officer", "state_officer")(current)
    if current.access_scope == "phc" and current.facility_id != fac.id:
        raise HTTPException(403, "can only write to your own facility")


# ── footfall ─────────────────────────────────────────────────────

@router.post("/footfall")
def create_footfall(
    body: FootfallCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac = _resolve_facility(db, body.facility_code)
    _check_write_scope(current, fac)
    entry = FootfallLog(
        facility_id=fac.id,
        log_date=body.log_date,
        opd_count=body.opd_count,
        ipd_count=body.ipd_count,
        deliveries=body.deliveries,
        provenance=Provenance.OPERATIONAL,
    )
    db.add(entry)
    audit(
        db, actor_user_id=current.id, actor_role=current.role_slug,
        action="FOOTFALL_LOG", resource_type="footfall_log",
        resource_id=None,
        after={"facility": body.facility_code, "opd": body.opd_count,
               "ipd": body.ipd_count, "deliveries": body.deliveries},
    )
    db.commit()
    db.refresh(entry)
    publish_event(
        "operational.footfall", topics=[f"facility:{fac.facility_code}"],
        payload={"facility_code": fac.facility_code, "log_date": body.log_date.isoformat(),
                 "opd_count": body.opd_count},
    )
    return ok({
        "id": entry.id, "facility_code": fac.facility_code,
        "log_date": body.log_date.isoformat(),
        "opd_count": body.opd_count, "ipd_count": body.ipd_count,
        "deliveries": body.deliveries,
    })


@router.get("/footfall")
def list_footfall(
    facility_code: str | None = Query(None),
    since: date | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac_ids = _pin_scope(db, current, facility_code)
    base = select(FootfallLog).where(FootfallLog.facility_id.in_(fac_ids))
    if since:
        base = base.where(FootfallLog.log_date >= since)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(
        base.order_by(FootfallLog.log_date.desc(), FootfallLog.facility_id)
        .offset((page - 1) * limit).limit(limit)
    ).scalars().all()
    fac_map = {f.id: f for f in db.execute(
        select(Facility).where(Facility.id.in_(fac_ids))).scalars()}
    data = [
        FootfallRow(
            id=r.id,
            facility_code=fac_map[r.facility_id].facility_code,
            facility_name=fac_map[r.facility_id].name,
            log_date=r.log_date,
            opd_count=r.opd_count,
            ipd_count=r.ipd_count,
            deliveries=r.deliveries,
            provenance=r.provenance.value if hasattr(r.provenance, "value") else str(r.provenance),
        ).model_dump()
        for r in rows if r.facility_id in fac_map
    ]
    return ok_list(data, total=total)


# ── staff attendance ─────────────────────────────────────────────

@router.post("/staff")
def create_staff_attendance(
    body: StaffAttendanceCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Log attendance for a roster member. Facility is resolved from the staff row,
    so a frontend posting ``{staff_id, log_date, present, shift}`` needs no facility code."""
    staff = db.get(Staff, body.staff_id)
    if not staff:
        raise HTTPException(404, f"staff member {body.staff_id} not found")
    fac = db.get(Facility, staff.facility_id)
    if not fac:
        raise HTTPException(400, "staff member has no facility")
    _check_write_scope(current, fac)
    entry = StaffAttendance(
        facility_id=fac.id,
        staff_id=staff.id,
        log_date=body.log_date,
        present=body.present,
        shift=body.shift,
        provenance=Provenance.OPERATIONAL,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    publish_event(
        "operational.staff", topics=[f"facility:{fac.facility_code}"],
        payload={"staff_id": staff.id, "log_date": body.log_date.isoformat(),
                 "present": body.present},
    )
    return ok({
        "id": entry.id, "staff_id": staff.id, "facility_code": fac.facility_code,
        "staff_name": staff.full_name, "log_date": body.log_date.isoformat(),
        "present": body.present, "shift": body.shift,
    })


@router.get("/staff")
def list_staff_attendance(
    facility_code: str | None = Query(None),
    since: date | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac_ids = _pin_scope(db, current, facility_code)
    base = (
        select(StaffAttendance, Staff, Facility)
        .join(Staff, Staff.id == StaffAttendance.staff_id)
        .join(Facility, Facility.id == StaffAttendance.facility_id)
        .where(StaffAttendance.facility_id.in_(fac_ids))
    )
    if since:
        base = base.where(StaffAttendance.log_date >= since)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(
        base.order_by(StaffAttendance.log_date.desc()).offset((page - 1) * limit).limit(limit)
    ).all()
    data = [
        StaffAttendanceRow(
            id=att.id,
            facility_code=fac.facility_code,
            facility_name=fac.name,
            staff_id=st.id,
            staff_name=st.full_name,
            staff_category=st.staff_category.value,
            log_date=att.log_date,
            present=att.present,
            shift=att.shift,
            provenance=att.provenance.value if hasattr(att.provenance, "value") else str(att.provenance),
        ).model_dump()
        for att, st, fac in rows
    ]
    return ok_list(data, total=total)


# ── bed occupancy ────────────────────────────────────────────────

@router.post("/beds")
def create_bed_status(
    body: BedStatusCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac = _resolve_facility(db, body.facility_code)
    _check_write_scope(current, fac)
    if body.occupied_beds > body.total_beds:
        raise HTTPException(400, "occupied_beds cannot exceed total_beds")
    if body.oxygen_beds > body.total_beds or body.icu_beds > body.total_beds:
        raise HTTPException(400, "oxygen/ICU beds cannot exceed total_beds")
    entry = BedStatus(
        facility_id=fac.id,
        log_date=body.log_date,
        beds_total=body.total_beds,
        beds_occupied=body.occupied_beds,
        oxygen_beds=body.oxygen_beds,
        icu_beds=body.icu_beds,
        provenance=Provenance.OPERATIONAL,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    publish_event(
        "operational.beds", topics=[f"facility:{fac.facility_code}"],
        payload={"facility_code": fac.facility_code, "log_date": body.log_date.isoformat(),
                 "occupied": body.occupied_beds, "total": body.total_beds},
    )
    return ok({
        "id": entry.id, "facility_code": fac.facility_code,
        "log_date": body.log_date.isoformat(),
        "total_beds": body.total_beds, "occupied_beds": body.occupied_beds,
        "oxygen_beds": body.oxygen_beds, "icu_beds": body.icu_beds,
    })


@router.get("/beds")
def list_beds(
    facility_code: str | None = Query(None),
    since: date | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac_ids = _pin_scope(db, current, facility_code)
    base = select(BedStatus).where(BedStatus.facility_id.in_(fac_ids))
    if since:
        base = base.where(BedStatus.log_date >= since)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(
        base.order_by(BedStatus.log_date.desc(), BedStatus.facility_id)
        .offset((page - 1) * limit).limit(limit)
    ).scalars().all()
    fac_map = {f.id: f for f in db.execute(
        select(Facility).where(Facility.id.in_(fac_ids))).scalars()}
    data = []
    for r in rows:
        if r.facility_id not in fac_map:
            continue
        data.append(BedStatusRow(
            id=r.id,
            facility_code=fac_map[r.facility_id].facility_code,
            facility_name=fac_map[r.facility_id].name,
            log_date=r.log_date,
            total_beds=r.beds_total,
            occupied_beds=r.beds_occupied,
            oxygen_beds=r.oxygen_beds,
            icu_beds=r.icu_beds,
            occupancy_pct=round(r.beds_occupied / r.beds_total * 100, 1) if r.beds_total else None,
            provenance=r.provenance.value if hasattr(r.provenance, "value") else str(r.provenance),
        ).model_dump())
    return ok_list(data, total=total)