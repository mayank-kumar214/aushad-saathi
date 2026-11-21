"""Notifications router — per-user inbox + admin broadcast."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.models import Notification, NotificationType
from backend.app.schemas.intelligence_schemas import NotificationRow

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
def list_notifications(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    rows = db.execute(
        select(Notification)
        .where(Notification.user_id == current.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    ).scalars().all()
    unread = sum(1 for r in rows if r.read_at is None)
    data = [NotificationRow(
        id=n.id,
        notif_type=n.notif_type.value,
        title=n.title,
        body=n.body,
        severity=n.severity.value if hasattr(n.severity, "value") else n.severity,
        ref_type=n.ref_type,
        ref_id=n.ref_id,
        read_at=n.read_at,
        created_at=n.created_at,
    ).model_dump() for n in rows]
    return ok_list(data, total=len(data), meta={"unread": unread})


@router.post("/{notif_id}/read")
def mark_read(notif_id: int, db: Session = Depends(get_db), current: CurrentUser = Depends(get_current_user)):
    from datetime import datetime, timezone
    n = db.get(Notification, notif_id)
    if not n:
        raise HTTPException(404, "notification not found")
    if n.user_id != current.id:
        raise HTTPException(403, "not your notification")
    n.read_at = datetime.now(timezone.utc)
    db.commit()
    return ok({"notif_id": notif_id, "read": True})