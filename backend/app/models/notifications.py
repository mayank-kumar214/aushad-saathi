"""In-app notifications (alerts/transfers/model/voice/system)."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.models.base import Base, IdMixin, sa_enum
from backend.app.models.enums import NotificationType, RiskLevel


class Notification(Base, IdMixin):
    __tablename__ = "notifications"

    # null user_id = broadcast (all users matching role_scope)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    role_scope: Mapped[str | None] = mapped_column(String(24), index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str | None] = mapped_column(Text)
    notif_type: Mapped[NotificationType] = mapped_column(
        sa_enum(NotificationType, length=24), nullable=False, index=True
    )
    severity: Mapped[RiskLevel] = mapped_column(
        sa_enum(RiskLevel, length=12), default=RiskLevel.INFO, nullable=False,
    )
    ref_type: Mapped[str | None] = mapped_column(String(24))
    ref_id: Mapped[int | None] = mapped_column(BigInteger)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )