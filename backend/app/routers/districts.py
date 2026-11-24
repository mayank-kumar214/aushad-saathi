"""Districts router — reference list of districts within the caller's scope.

Used by the frontend to drive scope selectors (dashboard, optimizer). Read-only,
sourced from the reference ``districts`` table.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user
from backend.app.core.envelopes import ok_list
from backend.app.db.session import get_db
from backend.app.models import District, Facility

router = APIRouter(prefix="/districts", tags=["districts"])


@router.get("")
def list_districts(
    state_code: str | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """List districts the caller can see, plus per-district facility counts."""
    stmt = select(District)
    if state_code:
        stmt = stmt.where(District.state_code == state_code)

    # Scope: a district officer effectively has one district; a phc one facility.
    district_ids: list[int] | None = None
    if current.access_scope == "district" and current.district_id:
        district_ids = [current.district_id]
    elif current.access_scope == "phc" and current.facility_id:
        fac = db.get(Facility, current.facility_id)
        district_ids = [fac.district_id] if fac and fac.district_id else []
    if district_ids is not None:
        stmt = stmt.where(District.id.in_(district_ids))
    if search:
        stmt = stmt.where(District.name.ilike(f"%{search}%"))

    order_stmt = stmt.order_by(District.name)
    total = db.scalar(select(func.count()).select_from(order_stmt.subquery())) or 0
    rows = db.execute(
        order_stmt.offset((page - 1) * limit).limit(limit)
    ).scalars().all()

    # Facility counts come from the live facility table (cheap for this volume).
    counts: dict[int, int] = {}
    if rows:
        fac_rows = db.execute(
            select(Facility.district_id, func.count(Facility.id))
            .where(Facility.district_id.in_([d.id for d in rows]))
            .group_by(Facility.district_id)
        ).all()
        counts = {d_id: c for d_id, c in fac_rows}

    data = [
        {
            "id": d.id,
            "name": d.name,
            "district_code": d.district_code,
            "state_code": d.state_code,
            "population_2021_est": d.population_2021_est,
            "facility_count": counts.get(d.id, 0),
        }
        for d in rows
    ]
    return ok_list(data, total=total)