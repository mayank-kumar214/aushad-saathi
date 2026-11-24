"""Medicines router — the formulary catalogue."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.models import Medicine

router = APIRouter(prefix="/medicines", tags=["medicines"])


@router.get("")
def list_medicines(
    category: str | None = None,
    criticality: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    stmt = select(Medicine)
    if category:
        stmt = stmt.where(Medicine.category == category)
    if criticality:
        stmt = stmt.where(Medicine.criticality == criticality)
    if search:
        like = f"%{search.lower()}%"
        stmt = stmt.where(
            Medicine.name.ilike(like) | Medicine.medicine_code.ilike(like)
        )
    rows = db.execute(stmt.order_by(Medicine.name)).scalars().all()
    return ok_list([_serialize(m) for m in rows], total=len(rows))


@router.get("/{medicine_code}")
def get_medicine(medicine_code: str, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    m = db.scalar(select(Medicine).where(Medicine.medicine_code == medicine_code))
    if not m:
        raise HTTPException(404, "medicine not found")
    return ok(_serialize(m))


def _serialize(m: Medicine) -> dict:
    return {
        "id": m.id,
        "medicine_code": m.medicine_code,
        "name": m.name,
        "category": m.category,
        "criticality": m.criticality.value,
        "unit": m.unit,
        "reorder_threshold": m.reorder_threshold,
        "is_active": m.is_active,
        "nlem_year": m.nlem_year,
        "source": m.source,
    }