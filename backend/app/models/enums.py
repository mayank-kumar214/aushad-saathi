"""Shared enumerations for ORM columns and API schemas.

Values mirror the labelling used across the seed data (``data/processed/*.csv``)
so that DERIVED / OPERATIONAL / SIMULATED provenance labels, criticality bands
and status slugs stay consistent across DB, API and UI.
"""
from __future__ import annotations

import enum


class StrEnum(str, enum.Enum):
    """str subclass so values serialize cleanly to JSON and CSV."""

    def __str__(self) -> str:  # pragma: no cover - trivial
        return self.value


class Provenance(StrEnum):
    """Data honesty labels (architecture invariant #3)."""
    OFFICIAL = "OFFICIAL"              # sourced from an official publication/API
    DERIVED = "DERIVED"                # computed from official inputs
    OPERATIONAL = "OPERATIONAL"        # entered/observed in the running system
    SIMULATED = "SIMULATED"            # generated for the demo, clearly labelled
    REFERENCE_SEED = "REFERENCE_SEED"  # plausible seed catalogue, not extracted


class Criticality(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class FacilityType(StrEnum):
    PHC = "PHC"
    CHC = "CHC"
    DW = "DW"  # district drug warehouse


class OperationalStatus(StrEnum):
    OPERATIONAL = "OPERATIONAL"
    PARTIAL = "PARTIAL"
    CLOSED = "CLOSED"


class LedgerReason(StrEnum):
    """Why a stock ledger delta was posted (append-only)."""
    OPENING_BALANCE = "OPENING_BALANCE"
    RECEIVED = "RECEIVED"
    DISPENSED = "DISPENSED"
    ADJUSTMENT = "ADJUSTMENT"
    TRANSFER_IN = "TRANSFER_IN"
    TRANSFER_OUT = "TRANSFER_OUT"
    WASTAGE = "WASTAGE"


class LedgerSource(StrEnum):
    E_AUSHADHI_SYNC = "e-aushadhi-sync"
    MANUAL = "manual"
    OPERATIONAL = "operational"
    VOICE = "voice"
    DEMO = "demo"


class ForecastStatus(StrEnum):
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    PARTIAL = "PARTIAL"
    FAILED = "FAILED"


class RiskLevel(StrEnum):
    INFO = "INFO"
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AlertStatus(StrEnum):
    OPEN = "OPEN"
    ACK = "ACK"
    CLOSED = "CLOSED"


class AlertType(StrEnum):
    STOCK_LOW = "STOCK_LOW"
    STOCK_OUT = "STOCK_OUT"
    STOCK_OUT_PROJECTED = "STOCK_OUT_PROJECTED"
    ANOMALY_DEMAND = "ANOMALY_DEMAND"
    ANOMALY_STOCK = "ANOMALY_STOCK"
    TRANSFER_PROPOSED = "TRANSFER_PROPOSED"
    BED_PRESSURE = "BED_PRESSURE"
    MODEL_QUALITY = "MODEL_QUALITY"


class TransferStatus(StrEnum):
    PROPOSED = "PROPOSED"
    APPROVED = "APPROVED"
    DISPATCHED = "DISPATCHED"
    IN_TRANSIT = "IN_TRANSIT"
    DELIVERED = "DELIVERED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"


class TransferEventType(StrEnum):
    PROPOSED = "PROPOSED"
    APPROVED = "APPROVED"
    DISPATCHED = "DISPATCHED"
    ETA_UPDATE = "ETA_UPDATE"
    IN_TRANSIT = "IN_TRANSIT"
    DELIVERED = "DELIVERED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"


class Priority(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class VoiceStatus(StrEnum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class ExtractorSource(StrEnum):
    GEMINI = "GEMINI"
    RULE = "RULE"


class NotificationType(StrEnum):
    ALERT = "ALERT"
    TRANSFER = "TRANSFER"
    VOICE = "VOICE"
    MODEL = "MODEL"
    SYSTEM = "SYSTEM"

    # str values so stored strings are stable:
    FORECAST = "FORECAST"
    INGESTION = "INGESTION"


class ModelStatus(StrEnum):
    TRAINING = "TRAINING"
    ACTIVE = "ACTIVE"
    DEPRECATED = "DEPRECATED"
    FAILED = "FAILED"


class ModelName(StrEnum):
    AUTOETS = "autoets"
    AUTOARIMA = "autoarima"
    SEASONAL_NAIVE = "seasonal_naive"
    STOCKOUT_RISK = "stockout_risk"
    ORTOOLS_TRANSFER = "ortools_transfer"
    ISOLATION_FOREST = "isolation_forest"
    FEDAVG_LINEAR = "fedavg_linear"


class ScopeType(StrEnum):
    FACILITY = "facility"
    DISTRICT = "district"
    STATE = "state"
    NATIONAL = "national"


class RoundStatus(StrEnum):
    STARTED = "STARTED"
    TRAINING = "TRAINING"
    AGGREGATING = "AGGREGATING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class IngestStatus(StrEnum):
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    PARTIAL = "PARTIAL"
    FAILED = "FAILED"


class DataSourceKind(StrEnum):
    OFFICIAL = "OFFICIAL"
    DERIVED = "DERIVED"
    OPERATIONAL = "OPERATIONAL"
    SIMULATED = "SIMULATED"


class SourceLifecycle(StrEnum):
    ACTIVE = "ACTIVE"
    STALE = "STALE"
    FAILED = "FAILED"


class RetrainStatus(StrEnum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class RetrainReason(StrEnum):
    SCHEDULED = "SCHEDULED"
    DATA_DRIVEN = "DATA_DRIVEN"
    MANUAL = "MANUAL"


class RoleSlug(StrEnum):
    PHARMACIST = "pharmacist"
    DISTRICT_OFFICER = "district_officer"
    STATE_OFFICER = "state_officer"
    NATIONAL_POLICYMAKER = "national_policymaker"
    ASHA = "asha"


class StaffCategory(StrEnum):
    DOCTOR = "doctor"
    NURSE = "nurse"
    PHARMACIST = "pharmacist"
    ANM = "anm"
    OTHER = "other"


class AnomalyKind(StrEnum):
    DEMAND_SPIKE = "DEMAND_SPIKE"
    STOCK_DROP = "STOCK_DROP"
    FOOTFALL_SPIKE = "FOOTFALL_SPIKE"


class VoiceUrgency(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"