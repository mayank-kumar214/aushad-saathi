"""Audit-log writer (code-standard: every mutation records an audit row)."""
from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from backend.app.models import AuditLog


def audit(
    db: Session,
    *,
    actor_user_id: int | None,
    actor_role: str | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
    request_id: str | None = None,
    ip_address: str | None = None,
    is_mutation: bool = True,
) -> AuditLog:
    entry = AuditLog(
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        before_json=before,
        after_json=after,
        request_id=request_id,
        ip_address=ip_address,
        is_mutation=is_mutation,
    )
    db.add(entry)
    db.flush()
    return entry