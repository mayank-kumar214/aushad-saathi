"""Inventory schemas: ledger movements, balances, history, operational signals."""
from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from backend.app.models import LedgerReason, LedgerSource


class MovementCreate(BaseModel):
    facility_code: str
    medicine_code: str
    delta: int = Field(..., description="signed units: +receive / -issue")
    reason: LedgerReason
    occurred_at: datetime | None = None
    note: str | None = Field(default=None, max_length=400)
    source: LedgerSource = LedgerSource.OPERATIONAL

    @field_validator("delta")
    @classmethod
    def nonzero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("delta must be non-zero")
        return v


class MovementResponse(BaseModel):
    id: int
    facility_code: str
    medicine_code: str
    delta: int
    reason: str
    source: str
    quantity_after: int
    occurred_at: datetime


class BalanceRow(BaseModel):
    facility_code: str
    medicine_code: str
    medicine_name: str
    category: str
    unit: str
    criticality: str
    stock_on_hand: int
    reorder_threshold: int
    days_of_cover: float | None = None
    status: str  # OK | LOW | OUT


class HistoryRow(BaseModel):
    id: int
    delta: int
    reason: str
    source: str
    quantity_after: int
    occurred_at: datetime
    note: str | None = None


class FootfallCreate(BaseModel):
    facility_code: str
    log_date: date
    opd_count: int = Field(ge=0, default=0)
    ipd_count: int = Field(ge=0, default=0)
    deliveries: int = Field(ge=0, default=0)


class StaffAttendanceCreate(BaseModel):
    """Facility is derived from the staff roster row; ``facility_code`` accepted for
    callers that have it, but optional (the frontend posts only ``staff_id``)."""
    facility_code: str | None = None
    log_date: date
    staff_id: int = Field(gt=0)
    present: bool = True
    shift: str = "MORNING"


class BedStatusCreate(BaseModel):
    """API names are ``total_beds``/``occupied_beds`` (frontend + spec); the ORM
    columns stay ``beds_total``/``beds_occupied``."""
    facility_code: str
    log_date: date
    total_beds: int = Field(ge=0)
    occupied_beds: int = Field(ge=0)
    oxygen_beds: int = Field(ge=0, default=0)
    icu_beds: int = Field(ge=0, default=0)


class StaffRow(BaseModel):
    id: int
    facility_code: str | None = None
    full_name: str
    staff_category: str
    shift: str
    active: bool
    provenance: str


class FootfallRow(BaseModel):
    id: int
    facility_code: str
    facility_name: str | None = None
    log_date: date
    opd_count: int
    ipd_count: int
    deliveries: int
    provenance: str


class StaffAttendanceRow(BaseModel):
    id: int
    facility_code: str
    facility_name: str | None = None
    staff_id: int
    staff_name: str | None = None
    staff_category: str | None = None
    log_date: date
    present: bool
    shift: str
    provenance: str


class BedStatusRow(BaseModel):
    id: int
    facility_code: str
    facility_name: str | None = None
    log_date: date
    total_beds: int
    occupied_beds: int
    oxygen_beds: int
    icu_beds: int
    occupancy_pct: float | None = None
    provenance: str


class OpenBalanceCreate(BaseModel):
    """Seed an opening balance for (facility, medicine) via the ledger."""
    facility_code: str
    medicine_code: str
    quantity: int = Field(ge=0)
    note: str | None = None
