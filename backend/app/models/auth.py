"""Roles and users (RBAC). No public registration — demo roles are seeded."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, TimestampMixin, sa_enum
from backend.app.models.enums import RoleSlug

if TYPE_CHECKING:  # pragma: no cover - type hints only
    from backend.app.models.hierarchy import District, Facility


class Role(Base, IdMixin):
    __tablename__ = "roles"

    slug: Mapped[RoleSlug] = mapped_column(
        sa_enum(RoleSlug, length=32), unique=True, nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    # access_scope tells the UI which shell to render
    access_scope: Mapped[str] = mapped_column(String(32), nullable=False)  # phc|district|state|national|asha
    is_super: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    users: Mapped[list["User"]] = relationship(back_populates="role")


class User(Base, IdMixin, TimestampMixin):
    __tablename__ = "users"

    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str | None] = mapped_column(String(160))
    # PBKDF2 hash from hashlib.pbkdf2_hmac; never store plaintext.
    password_hash: Mapped[str] = mapped_column(String(512), nullable=False)

    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"), nullable=False)
    role: Mapped[Role] = relationship(back_populates="users")

    # Scope pins — nullable per role (pharmacist→facility, officer→district,
    # asha→facility optional). RBAC resolution at request time.
    facility_id: Mapped[int | None] = mapped_column(
        ForeignKey("facilities.id"), nullable=True
    )
    district_id: Mapped[int | None] = mapped_column(
        ForeignKey("districts.id"), nullable=True
    )
    state_code: Mapped[str | None] = mapped_column(
        ForeignKey("states.state_code"), nullable=True
    )

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    facility: Mapped["Facility | None"] = relationship(foreign_keys=[facility_id])
    district: Mapped["District | None"] = relationship(foreign_keys=[district_id])

    @property
    def role_slug(self) -> RoleSlug:
        return self.role.slug