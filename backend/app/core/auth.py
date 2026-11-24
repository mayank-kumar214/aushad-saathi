"""JWT issuing/verification + RBAC dependencies for route protection.

Roles are encoded in the token (``role`` + ``access_scope``) plus the scope
anchors the account is pinned to (facility/district/state). Every protected
route resolves a ``CurrentUser``; focused-role routes use ``require_roles``.
"""
from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.db.session import get_db
from backend.app.models import RoleSlug, User

bearer = HTTPBearer(auto_error=False)

_SECRET = settings.secret_key
_ALGO = "HS256"


def create_access_token(user: User, *, minutes: int | None = None) -> str:
    """Short-lived JWT embedding the resolved role + scope anchors."""
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=minutes or settings.access_token_expire_minutes)
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role.slug.value if isinstance(user.role.slug, RoleSlug) else user.role.slug,
        "access_scope": user.role.access_scope,
        "facility_id": user.facility_id,
        "district_id": user.district_id,
        "state_code": user.state_code,
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
    }
    return jwt.encode(payload, _SECRET, algorithm=_ALGO)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, _SECRET, algorithms=[_ALGO])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


@dataclass
class CurrentUser:
    user: User
    token_payload: dict

    @property
    def id(self) -> int:
        return self.user.id

    @property
    def role_slug(self) -> str:
        return self.user.role.slug.value if isinstance(self.user.role.slug, RoleSlug) else str(self.user.role.slug)

    # Scope anchors (token is authoritative for the live session).
    @property
    def access_scope(self) -> str:
        return self.token_payload.get("access_scope", "phc")

    @property
    def facility_id(self) -> int | None:
        return self.token_payload.get("facility_id")

    @property
    def district_id(self) -> int | None:
        return self.token_payload.get("district_id")

    @property
    def state_code(self) -> str | None:
        return self.token_payload.get("state_code")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
        )
    payload = decode_token(credentials.credentials)
    sub = payload.get("sub")
    user = db.get(User, int(sub)) if sub else None
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found or inactive",
        )
    return CurrentUser(user=user, token_payload=payload)


def require_roles(*allowed: str):
    """Dependency factory: allow only listed role slugs (e.g. ``"district_officer"``)."""

    def dependency(current: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current.role_slug not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current.role_slug}' is not permitted for this resource",
            )
        return current

    return dependency


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()