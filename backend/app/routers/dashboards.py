"""Dashboards router — computed aggregates for national / state / district / facility views.

Everything here is DERIVED from the ledger & signals tables at request time, so
numbers always reconcile with the underlying stock trail. No fabricated figures.
All responses use the ``{data, total}`` envelope.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.models import (
    Alert,
    AlertStatus,
    BedStatus,
    Facility,
    FootfallLog,
    Medicine,
    StaffAttendance,
    StockLedgerEntry,
    StockSnapshot,
)

router = APIRouter(prefix="/dashboards", tags=["dashboards"])


def _scope_facilities(db: Session, scope: str, scope_value: int | str | None) -> list[int]:
    stmt = select(Facility.id)
    if scope == "facility" and scope_value:
        stmt = stmt.where(Facility.id == int(scope_value))
    elif scope == "district" and scope_value:
        stmt = stmt.where(Facility.district_id == int(scope_value))
    elif scope == "state" and scope_value:
        stmt = stmt.where(Facility.state_code == scope_value)
    return [r for r in db.execute(stmt).scalars()]


def _labels(db: Session, scope: str, scope_value: int | str | None) -> dict:
    if scope == "facility" and scope_value:
        f = db.get(Facility, int(scope_value))
        return {"level": "facility", "id": int(scope_value),
                "name": f.name if f else None, "code": f.facility_code if f else None}
    if scope == "district" and scope_value:
        return {"level": "district", "id": int(scope_value)}
    if scope == "state" and scope_value:
        return {"level": "state", "id": str(scope_value)}
    return {"level": "national"}


@router.get("/overview")
def overview(
    scope: str = "national",
    scope_id: int | None = None,
    scope_code: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    scope_val = scope_id if scope_id is not None else scope_code
    fac_ids = _scope_facilities(db, scope, scope_val)
    if not fac_ids:
        raise HTTPException(404, "scope covers no facilities")

    facs = db.execute(select(Facility).where(Facility.id.in_(fac_ids))).scalars().all()
    total_facilities = len(facs)
    total_medicines = db.scalar(select(func.count(Medicine.id))) or 0
    stock_alert_count = db.scalar(
        select(func.count(Alert.id)).where(
            Alert.facility_id.in_(fac_ids), Alert.status == AlertStatus.OPEN
        )
    )

    snaps = db.execute(select(StockSnapshot).where(StockSnapshot.facility_id.in_(fac_ids))).scalars().all()
    out_count = sum(1 for s in snaps if s.stock_on_hand <= 0)
    low_count = 0
    med_map = {m.id: m for m in db.execute(select(Medicine)).scalars()}
    for s in snaps:
        med = med_map.get(s.medicine_id)
        if med and s.stock_on_hand <= med.reorder_threshold and s.stock_on_hand > 0:
            low_count += 1

    # Footfall this month (aggregate OPD+IPD; patient_count was dropped in migration).
    month_start = date.today().replace(day=1)
    footfall = db.scalar(
        select(func.coalesce(func.sum(FootfallLog.opd_count + FootfallLog.ipd_count), 0)).where(
            FootfallLog.facility_id.in_(fac_ids),
            FootfallLog.log_date >= month_start,
        )
    )

    total_units = sum(s.stock_on_hand for s in snaps if s.stock_on_hand > 0)

    return ok({
        "scope": _labels(db, scope, scope_val),
        "total_facilities": total_facilities,
        "total_medicines": total_medicines,
        "open_stock_alerts": stock_alert_count or 0,
        "stock_out_series": out_count,
        "stock_low_series": low_count,
        "monthly_footfall": int(footfall or 0),
        "total_units_on_hand": total_units,
    })


@router.get("/stock-heat")
def stock_heat(
    scope: str = "national",
    scope_id: int | None = None,
    scope_code: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Per-facility aggregate health — cards list for the UI heat view.

    Rows carry both the component keys (``facility``, ``balance``, ``status``,
    ``days_of_cover``) and the finer-grained keys (``stock_out``/``stock_low``
    code lists) for drill-down.
    """
    scope_val = scope_id if scope_id is not None else scope_code
    fac_ids = _scope_facilities(db, scope, scope_val)
    facs = db.execute(select(Facility).where(Facility.id.in_(fac_ids))).scalars().all()
    snaps = db.execute(select(StockSnapshot).where(StockSnapshot.facility_id.in_(fac_ids))).scalars().all()

    per_fac: dict[int, dict] = {}
    med_map = {m.id: m for m in db.execute(select(Medicine)).scalars()}
    for s in snaps:
        row = per_fac.setdefault(s.facility_id, {
            "out": set(), "low": set(), "units": 0, "medicines": 0,
            "doc_sum": 0.0, "doc_n": 0,
        })
        row["units"] += max(s.stock_on_hand, 0)
        row["medicines"] += 1
        if s.days_of_cover is not None:
            row["doc_sum"] += s.days_of_cover
            row["doc_n"] += 1
        med = med_map.get(s.medicine_id)
        if med and s.stock_on_hand <= 0:
            row["out"].add(med.medicine_code)
        elif med and s.stock_on_hand <= med.reorder_threshold:
            row["low"].add(med.medicine_code)

    rows = []
    for f in facs:
        data = per_fac.get(f.id, {
            "out": set(), "low": set(), "units": 0, "medicines": 0, "doc_sum": 0.0, "doc_n": 0,
        })
        status = "OUT" if data["out"] else ("LOW" if data["low"] else "OK")
        doc_avg = round(data["doc_sum"] / data["doc_n"], 1) if data["doc_n"] else None
        rows.append({
            "facility_code": f.facility_code,
            "facility": f.facility_code,
            "name": f.name,
            "district": f.district.name if f.district else None,
            "facility_type": f.facility_type.value,
            "balance": data["units"],
            "status": status,
            "days_of_cover": doc_avg,
            "stock_out": sorted(data["out"]),
            "stock_low": sorted(data["low"]),
            "units_on_hand": data["units"],
            "medicines_tracked": data["medicines"],
        })
    rows.sort(key=lambda r: (-len(r["stock_out"]), -len(r["stock_low"])))
    return ok_list(rows, total=len(rows))


@router.get("/trends")
def trends(
    facility_code: str | None = None,
    medicine_code: str | None = None,
    days: int = 30,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Daily dispense/receive ticks from the ledger — honest time-series for charts."""
    stmt = select(StockLedgerEntry)
    if facility_code:
        f = db.scalar(select(Facility).where(Facility.facility_code == facility_code))
        if not f:
            raise HTTPException(404, "facility not found")
        stmt = stmt.where(StockLedgerEntry.facility_id == f.id)
    if medicine_code:
        m = db.scalar(select(Medicine).where(Medicine.medicine_code == medicine_code))
        if not m:
            raise HTTPException(404, "medicine not found")
        stmt = stmt.where(StockLedgerEntry.medicine_id == m.id)
    stmt = stmt.where(StockLedgerEntry.occurred_at >= datetime.now(timezone.utc) - timedelta(days=days))
    entries = db.execute(stmt).scalars().all()

    by_day: dict[str, dict] = {}
    for e in entries:
        day = e.occurred_at.date().isoformat()
        row = by_day.setdefault(day, {"date": day, "total_dispensed": 0, "total_received": 0})
        if e.delta < 0:
            row["total_dispensed"] += -e.delta
        else:
            row["total_received"] += e.delta
    rows = [by_day[k] for k in sorted(by_day)]
    return ok_list(rows, total=len(rows))