"""Stock ledger service — the single source of truth for inventory.

Invariant #1: stock is NEVER overwritten. Every movement appends a
``stock_ledger`` row and the current on-hand value is *derived* (SUM of deltas)
then mirrored to ``stock_snapshots`` for fast reads. This module owns both
sides of that contract so no route can bypass it by writing balances directly.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from voice_engine.extraction import _MED_PATTERNS, _medicine_mentioned, _normalize_medicine_text

from backend.app.models import (
    Alert,
    AlertStatus,
    AlertType,
    LedgerReason,
    LedgerSource,
    Medicine,
    RiskLevel,
    StockLedgerEntry,
    StockSnapshot,
)

# Roll-up window for days-of-cover: median daily draw over the last N days.
DAYS_OF_COVER_WINDOW = 28


def current_balance(db: Session, facility_id: int, medicine_id: int) -> int:
    """Derive the on-hand balance straight from the ledger (authoritative)."""
    val = db.scalar(
        select(func.coalesce(func.sum(StockLedgerEntry.delta), 0)).where(
            StockLedgerEntry.facility_id == facility_id,
            StockLedgerEntry.medicine_id == medicine_id,
        )
    )
    return int(val or 0)


def balances(db: Session, facilities: list[int], medicines: list[int] | None = None) -> dict[tuple[int, int], int]:
    """Ledger-derived balances for many facilities at once (single GROUP BY)."""
    stmt = (
        select(
            StockLedgerEntry.facility_id,
            StockLedgerEntry.medicine_id,
            func.sum(StockLedgerEntry.delta).label("bal"),
        )
        .where(StockLedgerEntry.facility_id.in_(facilities))
        .group_by(StockLedgerEntry.facility_id, StockLedgerEntry.medicine_id)
    )
    if medicines:
        stmt = stmt.where(StockLedgerEntry.medicine_id.in_(medicines))
    return {(f, m): int(b or 0) for f, m, b in db.execute(stmt)}


def history(db: Session, facility_id: int, medicine_id: int, *, since: date | None = None) -> list[dict[str, Any]]:
    """Ledger rows ordered by ``occurred_at`` (immutable trail)."""
    stmt = (
        select(StockLedgerEntry)
        .where(
            StockLedgerEntry.facility_id == facility_id,
            StockLedgerEntry.medicine_id == medicine_id,
        )
        .order_by(StockLedgerEntry.occurred_at.asc(), StockLedgerEntry.id.asc())
    )
    if since:
        stmt = stmt.where(StockLedgerEntry.occurred_at >= since)
    rows = db.execute(stmt).scalars().all()
    return [
        {
            "id": r.id,
            "delta": r.delta,
            "reason": r.reason.value if hasattr(r.reason, "value") else r.reason,
            "source": str(r.source),
            "quantity_after": r.quantity_after,
            "occurred_at": r.occurred_at.isoformat(),
            "reference_type": r.reference_type,
            "reference_id": r.reference_id,
            "note": r.note,
        }
        for r in rows
    ]


def estimate_daily_draw(db: Session, facility_id: int, medicine_id: int) -> float | None:
    """Median dispense rate over DAYS_OF_COVER_WINDOW days (for days-of-cover)."""
    since = datetime.now(timezone.utc) - timedelta(days=DAYS_OF_COVER_WINDOW)
    negatives = db.scalar(
        select(func.coalesce(func.sum(StockLedgerEntry.delta), 0)).where(
            StockLedgerEntry.facility_id == facility_id,
            StockLedgerEntry.medicine_id == medicine_id,
            StockLedgerEntry.delta < 0,
            StockLedgerEntry.occurred_at >= since,
        )
    )
    draw = -int(negatives or 0)
    return round(draw / DAYS_OF_COVER_WINDOW, 2) if draw else None


def post_movement(
    db: Session,
    *,
    facility_id: int,
    medicine_id: int,
    delta: int,
    reason: LedgerReason,
    source: LedgerSource,
    actor_user_id: int | None = None,
    occurred_at: datetime | None = None,
    note: str | None = None,
    reference_type: str | None = None,
    reference_id: int | None = None,
    quantity_after: int | None = None,
    defer_flush: bool = False,
) -> StockLedgerEntry:
    """Append one immutable ledger row + refresh the snapshot mirror.

    ``delta`` may be negative (issue) or positive (receive). Rejects issuing
    below zero (a real supply chain cannot go negative).

    ``quantity_after`` lets a caller that already tracks running balances
    (bulk seeding / replay) skip the authoritative ``current_balance`` SELECT;
    ``defer_flush`` skips the per-movement flush + snapshot mirror so batch
    jobs can flush in bulk and call :func:`rebuild_snapshots` once at the end.
    """
    if delta == 0:
        raise ValueError("zero-quantity movements are not recorded")
    occurred_at = occurred_at or datetime.now(timezone.utc)

    if quantity_after is None:
        quantity_after = current_balance(db, facility_id, medicine_id) + delta
    if quantity_after < 0:
        raise ValueError(
            f"insufficient stock: balance {quantity_after - delta} cannot issue {abs(delta)}"
        )

    entry = StockLedgerEntry(
        facility_id=facility_id,
        medicine_id=medicine_id,
        delta=delta,
        reason=reason,
        source=source,
        quantity_after=quantity_after,
        occurred_at=occurred_at,
        note=note,
        reference_type=reference_type,
        reference_id=reference_id,
        actor_user_id=actor_user_id,
    )
    db.add(entry)

    if defer_flush:
        return entry

    # Mirror the derived balance.
    snapshot = db.scalar(
        select(StockSnapshot).where(
            StockSnapshot.facility_id == facility_id,
            StockSnapshot.medicine_id == medicine_id,
        )
    )
    if snapshot is None:
        snapshot = StockSnapshot(
            facility_id=facility_id, medicine_id=medicine_id, stock_on_hand=0
        )
        db.add(snapshot)
    snapshot.stock_on_hand = quantity_after
    snapshot.effective_at = occurred_at
    snapshot.days_of_cover = None
    db.flush()
    return entry


def rebuild_snapshots(
    db: Session,
    balances: dict[tuple[int, int], int],
    *,
    occurred_at: datetime | None = None,
) -> int:
    """Rebuild the snapshot mirror from a known balance map in a single pass.

    Batch seeding paths that deferred per-movement mirroring call this once at
    the end. ``balances`` maps ``(facility_id, medicine_id) -> stock_on_hand``.
    """
    facilities = {f for f, _ in balances}
    if not facilities:
        return 0
    db.query(StockSnapshot).filter(StockSnapshot.facility_id.in_(facilities)).delete(
        synchronize_session=False
    )
    effective_at = occurred_at or datetime.now(timezone.utc)
    rows = [
        StockSnapshot(
            facility_id=f,
            medicine_id=m,
            stock_on_hand=b,
            effective_at=effective_at,
            days_of_cover=None,
            is_stale=False,
        )
        for (f, m), b in balances.items()
    ]
    db.add_all(rows)
    db.flush()
    return len(rows)


def refresh_days_of_cover(db: Session, facility_id: int | None = None) -> int:
    """Recompute days-of-cover for snapshots (optionally scoped by facility)."""
    stmt = select(StockSnapshot)
    if facility_id:
        stmt = stmt.where(StockSnapshot.facility_id == facility_id)
    n = 0
    for snap in db.execute(stmt).scalars():
        draw = estimate_daily_draw(db, snap.facility_id, snap.medicine_id)
        snap.days_of_cover = round(snap.stock_on_hand / draw, 1) if draw else None
        n += 1
    return n


def minimax_stock_alert_from_snapshot(
    db: Session,
    *,
    facility_id: int,
    medicine_id: int,
    balance: int,
    medicine: Medicine,
    source_label: str,
) -> Alert | None:
    """Deterministic stock-level alert from a balance (rule-based, invariant #5)."""
    if balance <= 0:
        alert_type, severity, title = (
            AlertType.STOCK_OUT,
            RiskLevel.CRITICAL,
            f"{medicine.name} OUT OF STOCK — {medicine.medicine_code}",
        )
    elif balance <= medicine.reorder_threshold:
        alert_type, severity, title = (
            AlertType.STOCK_LOW,
            RiskLevel.HIGH if medicine.criticality.value in ("CRITICAL", "HIGH") else RiskLevel.MEDIUM,
            f"{medicine.name} low — {balance} left (reorder at {medicine.reorder_threshold})",
        )
    else:
        return None

    existing = db.scalar(
        select(Alert).where(
            Alert.facility_id == facility_id,
            Alert.medicine_id == medicine_id,
            Alert.alert_type == alert_type,
            Alert.status == AlertStatus.OPEN,
        )
    )
    if existing:
        return None  # dedupe open alerts

    alert = Alert(
        alert_type=alert_type,
        severity=severity,
        title=title,
        facility_id=facility_id,
        medicine_id=medicine_id,
        created_by_source=source_label,
        items_json={
            "balance": balance,
            "reorder_threshold": medicine.reorder_threshold,
            "criticality": medicine.criticality.value,
        },
    )
    db.add(alert)
    return alert


def run_stock_alert_pass(db: Session, *, facility_id: int | None = None) -> int:
    """After a movement, refresh deterministic stock alerts + days-of-cover."""
    from backend.app.models import Facility

    stmt = select(StockSnapshot)
    if facility_id:
        stmt = stmt.where(StockSnapshot.facility_id == facility_id)
    created = 0
    for snap in db.execute(stmt).scalars():
        med = db.get(Medicine, snap.medicine_id)
        if not med:
            continue
        alert = minimax_stock_alert_from_snapshot(
            db,
            facility_id=snap.facility_id,
            medicine_id=snap.medicine_id,
            balance=snap.stock_on_hand,
            medicine=med,
            source_label="RULE",
        )
        created += 1 if alert else 0
    refresh_days_of_cover(db, facility_id=facility_id)
    return created


def resolve_medicine(db: Session, identifier: str) -> Medicine | None:
    """Resolve a medicine by exact code, case-insensitive name, or alias pattern."""
    ident = (identifier or "").strip()
    if not ident:
        return None

    med = db.scalar(select(Medicine).where(Medicine.medicine_code == ident))
    if med:
        return med

    med = db.scalar(
        select(Medicine).where(
            Medicine.medicine_code.ilike(ident) | Medicine.name.ilike(f"%{ident}%")
        )
    )
    if med:
        return med

    norm = _normalize_medicine_text(ident)
    for code, pattern in _MED_PATTERNS.items():
        if _medicine_mentioned(norm, code, pattern):
            matched = db.scalar(select(Medicine).where(Medicine.medicine_code == code))
            if matched:
                return matched
    return None