"""Inventory router: balances, ledger history, POST movement (with alert pass + audit + event)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.audit import audit
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import (
    Facility,
    LedgerReason,
    LedgerSource,
    Medicine,
    StockLedgerEntry,
    StockSnapshot,
)
from backend.app.schemas.inventory_schemas import (
    BalanceRow,
    HistoryRow,
    MovementCreate,
    MovementResponse,
)
from backend.app.services.stock import (
    balances,
    current_balance,
    history,
    post_movement,
    run_stock_alert_pass,
)

router = APIRouter(prefix="/inventory", tags=["inventory"])


def _resolve_facility(db: Session, code: str) -> Facility:
    fac = db.scalar(select(Facility).where(Facility.facility_code == code))
    if not fac:
        raise HTTPException(404, f"facility {code!r} not found")
    return fac


def _resolve_medicine(db: Session, code: str) -> Medicine:
    med = db.scalar(select(Medicine).where(Medicine.medicine_code == code))
    if not med:
        raise HTTPException(404, f"medicine {code!r} not found")
    return med


# ──────────────────────────────────────────────────────────────────
# Read-only: balances & history
# ──────────────────────────────────────────────────────────────────

@router.get("/balances")
def get_balances(
    facility: str | None = None,
    facility_code: str | None = None,
    medicine: str | None = None,
    medicine_code: str | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Return ledger-derived balances filtered by the caller's scope and query filters."""
    target_facility = facility_code or facility
    target_medicine = medicine_code or medicine

    # Scope down to accessible facilities.
    fac_stmt = select(Facility)
    if target_facility:
        fac_stmt = fac_stmt.where(Facility.facility_code == target_facility)

    if current.access_scope == "phc" and current.facility_id:
        fac_stmt = fac_stmt.where(Facility.id == current.facility_id)
    elif current.access_scope == "district" and current.district_id:
        fac_stmt = fac_stmt.where(Facility.district_id == current.district_id)
    elif current.access_scope == "state" and current.state_code:
        fac_stmt = fac_stmt.where(Facility.state_code == current.state_code)
    # national sees all — no filter.

    facs = db.execute(fac_stmt).scalars().all()
    fac_ids = [f.id for f in facs]
    fac_map = {f.id: f for f in facs}
    if not fac_ids:
        return ok_list([], total=0)

    m_stmt = select(Medicine)
    if target_medicine:
        m_stmt = m_stmt.where(Medicine.medicine_code == target_medicine)
    meds = db.execute(m_stmt).scalars().all()
    med_map = {m.id: m for m in meds}

    bal_map = balances(db, fac_ids, list(med_map.keys()) if med_map else None)

    # Snapshots for days_of_cover.
    snap_stmt = select(StockSnapshot).where(StockSnapshot.facility_id.in_(fac_ids))
    if med_map:
        snap_stmt = snap_stmt.where(StockSnapshot.medicine_id.in_(list(med_map.keys())))
    snap_map = {
        (s.facility_id, s.medicine_id): s for s in db.execute(snap_stmt).scalars()
    }

    rows: list[dict] = []
    search_lower = search.lower().strip() if search else None

    for (fid, mid), bal in bal_map.items():
        f = fac_map.get(fid)
        m = med_map.get(mid)
        if not f or not m:
            continue
        if search_lower:
            match_fac = search_lower in f.facility_code.lower() or search_lower in f.name.lower()
            match_med = search_lower in m.medicine_code.lower() or search_lower in m.name.lower()
            if not (match_fac or match_med):
                continue
        snap = snap_map.get((fid, mid))
        status = "OK"
        if bal <= 0:
            status = "OUT"
        elif bal <= m.reorder_threshold:
            status = "LOW"
        rows.append(
            BalanceRow(
                facility_code=f.facility_code,
                medicine_code=m.medicine_code,
                medicine_name=m.name,
                category=m.category,
                unit=m.unit,
                criticality=m.criticality.value,
                stock_on_hand=bal,
                reorder_threshold=m.reorder_threshold,
                days_of_cover=snap.days_of_cover if snap else None,
                status=status,
            ).model_dump()
        )

    rows.sort(key=lambda r: (r["facility_code"], r["medicine_code"]))
    total = len(rows)
    start_idx = (page - 1) * limit
    paginated_rows = rows[start_idx : start_idx + limit]
    return ok_list(paginated_rows, total=total)


@router.get("/history")
def get_history(
    facility_code: str = Query(...),
    medicine_code: str = Query(...),
    since: datetime | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac = _resolve_facility(db, facility_code)
    med = _resolve_medicine(db, medicine_code)
    rows = history(db, fac.id, med.id, since=since.date() if since else None)
    return ok_list(rows, total=len(rows))


# ──────────────────────────────────────────────────────────────────
# Write: stock movement (Invariant #1 — append only)
# ──────────────────────────────────────────────────────────────────

@router.post("/movement")
def create_movement(
    body: MovementCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Append an immutable ledger entry + refresh alerts + audit + publish."""
    require_roles("pharmacist", "district_officer", "state_officer", "national_policymaker")(current)

    fac = _resolve_facility(db, body.facility_code)
    med = _resolve_medicine(db, body.medicine_code)

    # Enforce scope: pharmacist may only operate on their own facility.
    if current.access_scope == "phc" and current.facility_id != fac.id:
        raise HTTPException(403, "movement outside your facility")

    try:
        entry = post_movement(
            db,
            facility_id=fac.id,
            medicine_id=med.id,
            delta=body.delta,
            reason=body.reason,
            source=body.source,
            actor_user_id=current.id,
            occurred_at=body.occurred_at or datetime.now(timezone.utc),
            note=body.note,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    # Deterministic stock alerts + days-of-cover refresh.
    run_stock_alert_pass(db, facility_id=fac.id)

    # Audit.
    audit(
        db,
        actor_user_id=current.id,
        actor_role=current.role_slug,
        action="STOCK_MOVEMENT",
        resource_type="stock_ledger",
        resource_id=entry.id,
        after={
            "facility": fac.facility_code,
            "medicine": med.medicine_code,
            "delta": entry.delta,
            "reason": entry.reason.value,
            "quantity_after": entry.quantity_after,
        },
    )

    db.commit()

    # Real-time event.
    publish_event(
        "stock.movement",
        topics=[f"facility:{fac.facility_code}", f"district:{fac.district_id}"],
        payload={
            "facility_code": fac.facility_code,
            "medicine_code": med.medicine_code,
            "delta": entry.delta,
            "quantity_after": entry.quantity_after,
            "reason": entry.reason.value,
        },
    )

    return ok(MovementResponse(
        id=entry.id,
        facility_code=fac.facility_code,
        medicine_code=med.medicine_code,
        delta=entry.delta,
        reason=entry.reason.value,
        source=entry.source.value if hasattr(entry.source, "value") else str(entry.source),
        quantity_after=entry.quantity_after,
        occurred_at=entry.occurred_at,
    ).model_dump())
