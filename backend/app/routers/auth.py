"""Auth router: JWT login + /me."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import CurrentUser, create_access_token, get_current_user
from backend.app.core.security import hash_password, verify_password
from backend.app.db.session import get_db
from backend.app.models import District, Facility, User
from backend.app.schemas.auth_schemas import LoginRequest

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    username = body.username.strip()
    user = db.scalar(select(User).where(User.username == username, User.is_active.is_(True)))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "invalid credentials")

    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in_minutes": settings.access_token_expire_minutes,
        "user": _user_info(user, db),
    }


@router.get("/me")
def me(current: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.get(User, current.id)
    if not user:
        raise HTTPException(404, "user not found")
    return {"user": _user_info(user, db)}


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


@router.post("/change-password")
def change_password(
    body: ChangePasswordRequest,
    current: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rotate the caller's own password (PBKDF2, same pipeline as seed)."""
    user = db.get(User, current.id)
    if not user or not verify_password(body.old_password, user.password_hash):
        raise HTTPException(400, "current password incorrect")
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return {"ok": True, "message": "password updated"}


def _user_info(user: User, db: Session) -> dict:
    facility_name = None
    district_name = None
    state_code = user.state_code

    if user.facility_id:
        fac = db.get(Facility, user.facility_id)
        facility_name = fac.name if fac else None
        if fac and not state_code:
            state_code = fac.state_code

    if user.district_id:
        dist = db.get(District, user.district_id)
        district_name = dist.name if dist else None
        if dist and not state_code:
            state_code = dist.state_code

    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "role_slug": user.role_slug.value,
        "access_scope": user.role.access_scope,
        "facility_id": user.facility_id,
        "facility_name": facility_name,
        "district_id": user.district_id,
        "district_name": district_name,
        "state_code": state_code,
    }
