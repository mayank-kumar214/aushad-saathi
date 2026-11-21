"""Auth & account schemas."""
from __future__ import annotations

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: "UserInfo"


class UserInfo(BaseModel):
    id: int
    username: str
    full_name: str
    role_slug: str
    access_scope: str
    facility_id: int | None = None
    facility_name: str | None = None
    district_id: int | None = None
    district_name: str | None = None
    state_code: str | None = None


class MeResponse(BaseModel):
    user: UserInfo
