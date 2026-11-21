"""Geographic + facility hierarchy: states → districts → facilities."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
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
from backend.app.models.enums import FacilityType, OperationalStatus, Provenance

if TYPE_CHECKING:  # pragma: no cover
    from backend.app.models.auth import User
    from backend.app.models.inventory import (
        BedStatus, CitizenSignal, FootfallLog, Staff, StaffAttendance,
        StockLedgerEntry, StockSnapshot,
    )
    from backend.app.models.intelligence import Alert, Anomaly, ForecastPrediction
    from backend.app.models.logistics import Transfer


class State(Base):
    __tablename__ = "states"

    state_code: Mapped[str] = mapped_column(String(2), primary_key=True)
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    region: Mapped[str | None] = mapped_column(String(20))  # North/South/East/West/Central
    population_2021_est: Mapped[int] = mapped_column(Integer, nullable=False)
    source: Mapped[str] = mapped_column(String(200), nullable=False)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.DERIVED
    )

    districts: Mapped[list["District"]] = relationship(back_populates="state")


class District(Base, IdMixin):
    __tablename__ = "districts"
    __table_args__ = (UniqueConstraint("state_code", "district_code", name="uq_district_code"),)

    state_code: Mapped[str] = mapped_column(
        ForeignKey("states.state_code"), nullable=False, index=True
    )
    district_code: Mapped[str] = mapped_column(String(8), nullable=False)  # e-Aushadhi district code
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    population_2021_est: Mapped[int] = mapped_column(Integer, nullable=False)
    latitude: Mapped[Decimal | None] = mapped_column(
        Float, nullable=True
    )
    longitude: Mapped[Decimal | None] = mapped_column(Float, nullable=True)

    state: Mapped["State"] = relationship(back_populates="districts")
    facilities: Mapped[list["Facility"]] = relationship(back_populates="district")
    users: Mapped[list["User"]] = relationship(back_populates="district")


class Facility(Base, IdMixin, TimestampMixin):
    __tablename__ = "facilities"

    facility_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    facility_type: Mapped[FacilityType] = mapped_column(
        sa_enum(FacilityType, length=8), nullable=False, default=FacilityType.PHC, index=True
    )
    state_code: Mapped[str] = mapped_column(
        ForeignKey("states.state_code"), nullable=False, index=True
    )
    district_id: Mapped[int] = mapped_column(
        ForeignKey("districts.id"), nullable=False, index=True
    )
    block: Mapped[str | None] = mapped_column(String(80))
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    population_served: Mapped[int | None] = mapped_column(Integer)
    beds_total: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    operational_status: Mapped[OperationalStatus] = mapped_column(
        sa_enum(OperationalStatus, length=16), default=OperationalStatus.OPERATIONAL, nullable=False
    )
    # Provenance: which source produced this row (reference seed vs official).
    source: Mapped[str] = mapped_column(String(200), nullable=False)
    source_record_id: Mapped[str | None] = mapped_column(String(64))
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.REFERENCE_SEED
    )

    state: Mapped["State"] = relationship()
    district: Mapped["District"] = relationship(back_populates="facilities")

    stock_ledger: Mapped[list["StockLedgerEntry"]] = relationship(back_populates="facility")
    stock_snapshots: Mapped[list["StockSnapshot"]] = relationship(back_populates="facility")
    staff: Mapped[list["Staff"]] = relationship(back_populates="facility")
    footfall: Mapped[list["FootfallLog"]] = relationship(back_populates="facility")
    staff_attendance: Mapped[list["StaffAttendance"]] = relationship(back_populates="facility")
    bed_status: Mapped[list["BedStatus"]] = relationship(back_populates="facility")
    citizen_signals: Mapped[list["CitizenSignal"]] = relationship(back_populates="facility")
    alerts: Mapped[list["Alert"]] = relationship(back_populates="facility")
    anomalies: Mapped[list["Anomaly"]] = relationship(back_populates="facility")
    forecast_predictions: Mapped[list["ForecastPrediction"]] = relationship(back_populates="facility")
    outgoing_transfers: Mapped[list["Transfer"]] = relationship(
        back_populates="from_facility", foreign_keys="Transfer.from_facility_id"
    )
    incoming_transfers: Mapped[list["Transfer"]] = relationship(
        back_populates="to_facility", foreign_keys="Transfer.to_facility_id"
    )
    users: Mapped[list["User"]] = relationship(
        back_populates="facility", foreign_keys="User.facility_id"
    )