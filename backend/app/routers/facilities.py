"""Facilities router — list, detail, staff roster.

Envelope: list → ``{"data": [...], "total": N, "meta": {...}}``; single → ``{"data": {...}}``.
Scoped by the caller's access_scope. No ``criticality`` filter: facilities have no
such column (criticality lives on medicines).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from backend.app.core.auth import CurrentUser, get_current_user
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.models import Facility, StockSnapshot

router = APIRouter(prefix="/facilities", tags=["facilities"])


@router.get("")
def list_facilities(
    district_id: int | None = None,
    state_code: str | None = None,
    facility_type: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    stmt = (
        select(Facility)
        .options(joinedload(Facility.district), selectinload(Facility.staff))
    )
    if district_id:
        stmt = stmt.where(Facility.district_id == district_id)
    if state_code:
        stmt = stmt.where(Facility.state_code == state_code)
    if facility_type:
        stmt = stmt.where(Facility.facility_type == facility_type)
    # Scope down for the current user.
    if current.access_scope == "phc" and current.facility_id:
        stmt = stmt.where(Facility.id == current.facility_id)
    elif current.access_scope == "district" and current.district_id:
        stmt = stmt.where(Facility.district_id == current.district_id)
    elif current.access_scope == "state" and current.state_code:
        stmt = stmt.where(Facility.state_code == current.state_code)
    stmt = stmt.order_by(Facility.name)
    rows = db.execute(stmt).scalars().unique().all()

    # Batch count snapshots in a single query instead of N+1
    fac_ids = [f.id for f in rows]
    med_counts = {}
    if fac_ids:
        cnt_rows = db.execute(
            select(StockSnapshot.facility_id, func.count(StockSnapshot.id))
            .where(StockSnapshot.facility_id.in_(fac_ids))
            .group_by(StockSnapshot.facility_id)
        ).all()
        med_counts = {fid: c for fid, c in cnt_rows}

    data = [_serialize(f, db, med_count=med_counts.get(f.id, 0)) for f in rows]
    return ok_list(data, total=len(data))


@router.get("/{facility_id}")
def get_facility(facility_id: int, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    f = db.get(Facility, facility_id)
    if not f:
        raise HTTPException(404, "facility not found")
    if current.access_scope == "phc" and current.facility_id != f.id:
        raise HTTPException(403, "no access to this facility")
    return ok(_serialize(f, db))


def _serialize(f: Facility, db: Session, med_count: int | None = None) -> dict:
    if med_count is None:
        med_count = db.scalar(
            select(func.count(StockSnapshot.id)).where(StockSnapshot.facility_id == f.id)
        )
    return {
        "id": f.id,
        "facility_code": f.facility_code,
        "name": f.name,
        "facility_type": f.facility_type.value,
        "operational_status": f.operational_status.value,
        "district": f.district.name if f.district else None,
        "district_id": f.district_id,
        "state_code": f.state_code,
        "block": f.block,
        "latitude": f.latitude,
        "longitude": f.longitude,
        "beds_total": f.beds_total,
        "medicines_tracked": int(med_count or 0),
        "provenance": f.provenance.value if hasattr(f.provenance, "value") else str(f.provenance),
        "staff": [
            {
                "id": s.id,
                "full_name": s.full_name,
                "staff_category": s.staff_category.value,
                "shift": s.shift,
                "active": s.active,
            }
            for s in (f.staff or [])
        ],
    }