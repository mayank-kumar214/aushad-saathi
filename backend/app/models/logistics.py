"""Redistribution logistics: transfers + their event trail.

A transfer moves ``quantity`` units of one medicine between two facilities
(typically a district drug warehouse → a PHC, or PHC ↔ PHC). Delivery is
represented in the stock ledger as TRANSFER_OUT at the source and TRANSFER_IN
at the destination; this table holds the intent + provenance.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, JsonType, TimestampMixin, sa_enum
from backend.app.models.enums import Priority, Provenance, TransferEventType, TransferStatus

if TYPE_CHECKING:  # pragma: no cover
    from backend.app.models.hierarchy import Facility
    from backend.app.models.medicines import Medicine


class Transfer(Base, IdMixin, TimestampMixin):
    __tablename__ = "transfers"

    transfer_code: Mapped[str] = mapped_column(
        String(32), unique=True, nullable=False, index=True
    )
    from_facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    to_facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    priority: Mapped[Priority] = mapped_column(
        sa_enum(Priority, length=12), default=Priority.MEDIUM, nullable=False, index=True
    )
    status: Mapped[TransferStatus] = mapped_column(
        sa_enum(TransferStatus, length=16), default=TransferStatus.PROPOSED, nullable=False, index=True
    )
    reason: Mapped[str | None] = mapped_column(Text)
    # Who proposed the flow (OR-Tools optimisation vs a human).
    optimization_source: Mapped[str] = mapped_column(String(24), nullable=False, default="MANUAL")
    proposal_json: Mapped[dict | None] = mapped_column(JsonType)  # OR-Tools plan fragment
    requested_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    approved_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    provenance: Mapped[str] = mapped_column(String(24), nullable=False, default="OPERATIONAL")

    from_facility: Mapped["Facility"] = relationship(
        back_populates="outgoing_transfers", foreign_keys=[from_facility_id]
    )
    to_facility: Mapped["Facility"] = relationship(
        back_populates="incoming_transfers", foreign_keys=[to_facility_id]
    )
    medicine: Mapped["Medicine"] = relationship()
    events: Mapped[list["TransferEvent"]] = relationship(
        back_populates="transfer", order_by="TransferEvent.timestamp"
    )


class TransferEvent(Base, IdMixin):
    __tablename__ = "transfer_events"

    transfer_id: Mapped[int] = mapped_column(
        ForeignKey("transfers.id"), nullable=False, index=True
    )
    event_type: Mapped[TransferEventType] = mapped_column(
        sa_enum(TransferEventType, length=16), nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    note: Mapped[str | None] = mapped_column(Text)
    payload_json: Mapped[dict | None] = mapped_column(JsonType)
    provenance: Mapped[str] = mapped_column(String(24), nullable=False, default="OPERATIONAL")

    transfer: Mapped["Transfer"] = relationship(back_populates="events")