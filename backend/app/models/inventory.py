"""Inventory core: append-only stock ledger + mirrors + operational signals.

Invariant #1 — stock is NEVER overwritten. Every change appends a
``stock_ledger`` row; the current on-hand value is derived by summing deltas
per (facility, medicine) and mirrored into ``stock_snapshots`` for fast reads.

``quantity_after`` on a ledger row is purely an audit convenience (what the
poster believed the balance was); it is never trusted as authoritative.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, TimestampMixin, sa_enum
from backend.app.models.enums import (
    LedgerReason,
    LedgerSource,
    Provenance,
    StaffCategory,
)

if TYPE_CHECKING:  # pragma: no cover
    from backend.app.models.hierarchy import Facility
    from backend.app.models.medicines import Medicine


class StockLedgerEntry(Base, IdMixin):
    """One immutable movement of stock. Appends only; never UPDATEd, never DELETEd."""

    __tablename__ = "stock_ledger"

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id"), nullable=False, index=True
    )
    delta: Mapped[int] = mapped_column(Integer, nullable=False)  # +receive / -issue
    reason: Mapped[LedgerReason] = mapped_column(
        sa_enum(LedgerReason, length=32), nullable=False, index=True
    )
    source: Mapped[LedgerSource] = mapped_column(
        sa_enum(LedgerSource, length=32), nullable=False, default=LedgerSource.OPERATIONAL
    )
    # Optional link to an owning record (transfer event, voice submission...).
    reference_type: Mapped[str | None] = mapped_column(String(40))
    reference_id: Mapped[int | None] = mapped_column(BigInteger)
    # Audit convenience only — never the source of truth for current stock.
    quantity_after: Mapped[int] = mapped_column(Integer, nullable=False)
    batch_no: Mapped[str | None] = mapped_column(String(64))
    expiry_date: Mapped[date | None] = mapped_column(Date)
    # When the movement actually happened (may be backdated for ingested data).
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    note: Mapped[str | None] = mapped_column(Text)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    facility: Mapped["Facility"] = relationship(back_populates="stock_ledger")
    medicine: Mapped["Medicine"] = relationship()


class StockSnapshot(Base, IdMixin, TimestampMixin):
    """Current on-hand mirror per (facility, medicine) — derived from ledger.

    Unique per pair; refreshed after every ledger write so dashboard reads are
    a single indexed SELECT. Historical levels are reconstructed from the
    ledger by summing deltas with ``occurred_at <= t``.
    """

    __tablename__ = "stock_snapshots"
    __table_args__ = (
        UniqueConstraint("facility_id", "medicine_id", name="uq_snapshot_facility_medicine"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id"), nullable=False)
    stock_on_hand: Mapped[int] = mapped_column(Integer, nullable=False)
    # What the ledger implied as of this snapshot (`occurred_at <= effective_at`).
    effective_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    # Days of cover at current median daily draw — computed, may be NULL.
    days_of_cover: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_stale: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    facility: Mapped["Facility"] = relationship(back_populates="stock_snapshots")
    medicine: Mapped["Medicine"] = relationship()


class Staff(Base, IdMixin, TimestampMixin):
    """Facility staff roster — the subject of daily attendance logs.

    Reference/operational context only; never drives stock balances.
    """

    __tablename__ = "staff"
    __table_args__ = (
        UniqueConstraint("facility_id", "full_name", name="uq_staff_facility_name"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    staff_category: Mapped[StaffCategory] = mapped_column(
        sa_enum(StaffCategory, length=20), nullable=False, default=StaffCategory.OTHER
    )
    shift: Mapped[str] = mapped_column(String(16), nullable=False, default="MORNING")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.REFERENCE_SEED
    )

    facility: Mapped["Facility"] = relationship(back_populates="staff")


class FootfallLog(Base, IdMixin, TimestampMixin):
    """Daily outpatient/inpatient footfall. One row per facility per day."""

    __tablename__ = "footfall_log"
    __table_args__ = (
        UniqueConstraint("facility_id", "log_date", name="uq_footfall_facility_date"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    opd_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ipd_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    deliveries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), default=Provenance.OPERATIONAL, nullable=False
    )

    facility: Mapped["Facility"] = relationship(back_populates="footfall")


class StaffAttendance(Base, IdMixin, TimestampMixin):
    """One attendance row per staff member per day."""

    __tablename__ = "staff_attendance"
    __table_args__ = (
        UniqueConstraint("facility_id", "staff_id", "log_date",
                         name="uq_staff_facility_staff_date"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    staff_id: Mapped[int] = mapped_column(
        ForeignKey("staff.id"), nullable=False, index=True
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    present: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    shift: Mapped[str] = mapped_column(String(16), nullable=False, default="MORNING")
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), default=Provenance.OPERATIONAL, nullable=False
    )

    facility: Mapped["Facility"] = relationship(back_populates="staff_attendance")
    staff: Mapped["Staff"] = relationship()


class BedStatus(Base, IdMixin, TimestampMixin):
    """Observed bed occupancy snapshot (one row per facility per day)."""

    __tablename__ = "bed_status"
    __table_args__ = (
        UniqueConstraint("facility_id", "log_date", name="uq_beds_facility_date"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    beds_occupied: Mapped[int] = mapped_column(Integer, nullable=False)
    beds_total: Mapped[int] = mapped_column(Integer, nullable=False)  # observed snapshot
    oxygen_beds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    icu_beds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), default=Provenance.OPERATIONAL, nullable=False
    )

    facility: Mapped["Facility"] = relationship(back_populates="bed_status")


class CitizenSignal(Base, IdMixin, TimestampMixin):
    """ASHA/citizen-reported signals (medication need / symptom clusters).

    A read-only layer for the citizen; never drives stock balances directly —
    it feeds anomaly + redistribution context deterministically.
    """

    __tablename__ = "citizen_signals"

    facility_id: Mapped[int | None] = mapped_column(
        ForeignKey("facilities.id"), nullable=True, index=True
    )
    state_code: Mapped[str] = mapped_column(String(2), nullable=False, index=True)
    district: Mapped[str] = mapped_column(String(80), nullable=False)
    med_keyword: Mapped[str | None] = mapped_column(String(80))
    symptom_keywords: Mapped[str | None] = mapped_column(Text)  # CSV list
    urgency: Mapped[str] = mapped_column(String(16), nullable=False, default="LOW")
    count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    reported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    source: Mapped[LedgerSource] = mapped_column(
        sa_enum(LedgerSource, length=32), default=LedgerSource.VOICE, nullable=False
    )

    facility: Mapped["Facility | None"] = relationship(back_populates="citizen_signals")