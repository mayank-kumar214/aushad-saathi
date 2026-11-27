"""Transfers router: propose / act on redistribution transfers (state machine).

State flow: PROPOSED → APPROVED → DISPATCHED → IN_TRANSIT → DELIVERED
Side branches: REJECTED, CANCELLED.

Delivery is the only step that touches the stock ledger (TRANSFER_OUT at the
source, TRANSFER_IN at the destination) — provenance says OPERATIONAL.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.audit import audit
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import (
    Facility,
    LedgerReason,
    LedgerSource,
    Medicine,
    Transfer,
    TransferEvent,
    TransferEventType,
    TransferStatus,
)
from backend.app.schemas.intelligence_schemas import (
    TransferAction,
    TransferCreate,
    TransferEventResponse,
    TransferResponse,
)
from backend.app.services.stock import post_movement, run_stock_alert_pass
from backend.app.routers.voice import (
    link_transfer_to_voice_request,
    sync_voice_request_on_transfer_action,
)

router = APIRouter(prefix="/transfers", tags=["transfers"])

# Allowed actor roles per action.
_ACTION_SCOPES = {
    "APPROVED": ("district_officer", "state_officer"),
    "DISPATCHED": ("pharmacist", "district_officer", "state_officer"),
    "IN_TRANSIT": ("pharmacist", "district_officer", "state_officer"),
    "DELIVERED": ("pharmacist", "district_officer", "state_officer"),
    "REJECTED": ("district_officer", "state_officer"),
    "CANCELLED": ("pharmacist", "district_officer"),
}


def _enrich(t: Transfer, db: Session) -> dict:
    src = db.get(Facility, t.from_facility_id)
    dst = db.get(Facility, t.to_facility_id)
    med = db.get(Medicine, t.medicine_id)
    return TransferResponse(
        id=t.id,
        transfer_code=t.transfer_code,
        from_facility_code=src.facility_code if src else None,
        to_facility_code=dst.facility_code if dst else None,
        medicine_code=med.medicine_code if med else None,
        medicine_name=med.name if med else None,
        quantity=t.quantity,
        priority=t.priority.value,
        status=t.status.value,
        reason=t.reason,
        optimization_source=t.optimization_source,
        created_at=t.created_at,
        dispatched_at=t.dispatched_at,
        delivered_at=t.delivered_at,
        events=[
            TransferEventResponse(
                id=event.id,
                event_type=event.event_type.value,
                timestamp=event.timestamp,
                actor_user_id=event.actor_user_id,
                note=event.note,
                provenance=event.provenance,
            )
            for event in t.events
        ],
    ).model_dump()


def _append_event(
    db: Session, transfer: Transfer, event_type: TransferEventType, actor: int, note: str | None
) -> TransferEvent:
    ev = TransferEvent(
        transfer_id=transfer.id, event_type=event_type, actor_user_id=actor, note=note
    )
    db.add(ev)
    return ev


@router.get("")
def list_transfers(
    status: str | None = None,
    facility_code: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    stmt = select(Transfer).order_by(Transfer.created_at.desc()).limit(limit)
    if status:
        stmt = stmt.where(Transfer.status == TransferStatus(status))
    if facility_code:
        fac = db.scalar(select(Facility).where(Facility.facility_code == facility_code))
        if fac:
            stmt = stmt.where(
                (Transfer.from_facility_id == fac.id) | (Transfer.to_facility_id == fac.id)
            )
    transfers = db.execute(stmt).scalars().all()
    return ok_list([_enrich(t, db) for t in transfers], total=len(transfers))


@router.post("")
def create_transfer(
    body: TransferCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Propose a transfer. Pharmacist may only propose out of their own facility."""
    src = db.scalar(select(Facility).where(Facility.facility_code == body.from_facility_code))
    dst = db.scalar(select(Facility).where(Facility.facility_code == body.to_facility_code))
    med = db.scalar(select(Medicine).where(Medicine.medicine_code == body.medicine_code))
    if not src or not dst or not med:
        raise HTTPException(404, "facility/medicine not found")
    if src.id == dst.id:
        raise HTTPException(400, "source and destination must differ")
    if current.access_scope == "phc" and current.facility_id != src.id:
        raise HTTPException(403, "can only transfer stock out of your own facility")

    code = f"XF-{src.id}-{dst.id}-{int(datetime.now(timezone.utc).timestamp())}"
    transfer = Transfer(
        transfer_code=code,
        from_facility_id=src.id,
        to_facility_id=dst.id,
        medicine_id=med.id,
        quantity=body.quantity,
        priority=body.priority,
        reason=body.reason,
        optimization_source=body.optimization_source,
        requested_by_user_id=current.id,
    )
    db.add(transfer)
    db.flush()
    _append_event(db, transfer, TransferEventType.PROPOSED, current.id, body.reason)
    audit(
        db,
        actor_user_id=current.id,
        actor_role=current.role_slug,
        action="TRANSFER_PROPOSED",
        resource_type="transfer",
        resource_id=transfer.id,
        after={"code": code, "qty": body.quantity},
    )
    db.commit()
    db.refresh(transfer)
    link_transfer_to_voice_request(body.stock_request_id, transfer.id)
    publish_event(
        "transfer.proposed",
        topics=[f"facility:{src.facility_code}", f"facility:{dst.facility_code}", "national"],
        payload={"transfer_id": transfer.id, "code": code},
    )
    return ok(_enrich(transfer, db))


@router.post("/{transfer_id}/{action_lower}")
def act_on_transfer(
    transfer_id: int,
    action_lower: str,
    body: TransferAction | None = None,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Advance the transfer state machine. ``action`` is one of
    approved | dispatched | in_transit | delivered | rejected | cancelled."""
    action = action_lower.upper()
    if action not in _ACTION_SCOPES:
        raise HTTPException(400, f"unknown action {action_lower!r}")

    resolve_action = getattr(TransferEventType, action, None)
    if resolve_action is None:
        raise HTTPException(400, f"no event type for {action}")
    event_type: TransferEventType = resolve_action
    require_roles(*_ACTION_SCOPES[action])(current)

    transfer = db.get(Transfer, transfer_id)
    if not transfer:
        raise HTTPException(404, "transfer not found")

    if action == "APPROVED" and transfer.status != TransferStatus.PROPOSED:
        raise HTTPException(409, "only PROPOSED transfers can be approved")
    if action in ("DISPATCHED", "IN_TRANSIT") and transfer.status not in (
        TransferStatus.APPROVED, TransferStatus.DISPATCHED, TransferStatus.IN_TRANSIT,
    ):
        raise HTTPException(409, f"cannot {action} from status {transfer.status.value}")
    if action == "DELIVERED" and transfer.status not in (TransferStatus.DISPATCHED, TransferStatus.IN_TRANSIT):
        raise HTTPException(409, "only DISPATCHED or IN_TRANSIT transfers can be delivered")
    if action in ("REJECTED", "CANCELLED") and transfer.status in (
        TransferStatus.DELIVERED, TransferStatus.REJECTED, TransferStatus.CANCELLED,
    ):
        raise HTTPException(409, "transfer already final")

    if action == "REJECTED":
        rejection_reason = body.note.strip() if body and body.note else ""
        if not rejection_reason:
            raise HTTPException(422, "rejection reason is required")
    else:
        rejection_reason = None

    old_status = transfer.status.value
    transfer.status = TransferStatus(action)
    if action == "APPROVED":
        transfer.approved_by_user_id = current.id
    if action == "DISPATCHED":
        transfer.dispatched_at = datetime.now(timezone.utc)
    if action == "DELIVERED":
        transfer.delivered_at = datetime.now(timezone.utc)

    note = rejection_reason if action == "REJECTED" else (body.note if body else None)
    _append_event(db, transfer, event_type, current.id, note)

    # Delivery is where stock actually moves (Invariant #1 — via the ledger).
    if action == "DELIVERED":
        src, dst, med = (
            db.get(Facility, transfer.from_facility_id),
            db.get(Facility, transfer.to_facility_id),
            db.get(Medicine, transfer.medicine_id),
        )
        if not src or not dst or not med:
            db.rollback()
            raise HTTPException(500, "transfer references missing facility/medicine")
        try:
            post_movement(
                db,
                facility_id=src.id,
                medicine_id=med.id,
                delta=-transfer.quantity,
                reason=LedgerReason.TRANSFER_OUT,
                source=LedgerSource.OPERATIONAL,
                actor_user_id=current.id,
                note=f"transfer {transfer.transfer_code} out",
                reference_type="transfer",
                reference_id=transfer.id,
            )
            post_movement(
                db,
                facility_id=dst.id,
                medicine_id=med.id,
                delta=+transfer.quantity,
                reason=LedgerReason.TRANSFER_IN,
                source=LedgerSource.OPERATIONAL,
                actor_user_id=current.id,
                note=f"transfer {transfer.transfer_code} in",
                reference_type="transfer",
                reference_id=transfer.id,
            )
        except ValueError as exc:
            db.rollback()
            raise HTTPException(400, f"cannot deliver: {exc}")
        run_stock_alert_pass(db, facility_id=src.id)
        run_stock_alert_pass(db, facility_id=dst.id)

    audit(
        db,
        actor_user_id=current.id,
        actor_role=current.role_slug,
        action=f"TRANSFER_{action}",
        resource_type="transfer",
        resource_id=transfer.id,
        before={"status": old_status},
        after={"status": transfer.status.value},
    )
    db.commit()
    db.refresh(transfer)
    sync_voice_request_on_transfer_action(transfer.id, transfer.status.value)

    src_f = db.get(Facility, transfer.from_facility_id)
    dst_f = db.get(Facility, transfer.to_facility_id)
    publish_event(
        f"transfer.{action.lower()}",
        topics=[f"facility:{src_f.facility_code}" if src_f else "national",
                f"facility:{dst_f.facility_code}" if dst_f else "national"],
        payload={"transfer_id": transfer.id, "code": transfer.transfer_code, "status": transfer.status.value},
    )
    return ok(_enrich(transfer, db))