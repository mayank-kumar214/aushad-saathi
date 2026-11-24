"""SQLAlchemy ORM models — imported by Alembic autogenerate and seed tooling.

Importing this module registers every table on ``Base.metadata``.
"""
from backend.app.models.base import Base  # noqa: F401  (re-export for tooling)

from backend.app.models.enums import (  # noqa: F401  (re-export shared enums)
    AlertStatus,
    AlertType,
    AnomalyKind,
    Criticality,
    DataSourceKind,
    ExtractorSource,
    FacilityType,
    ForecastStatus,
    IngestStatus,
    LedgerReason,
    LedgerSource,
    ModelName,
    ModelStatus,
    NotificationType,
    OperationalStatus,
    Priority,
    Provenance,
    RetrainReason,
    RetrainStatus,
    RiskLevel,
    RoleSlug,
    RoundStatus,
    ScopeType,
    SourceLifecycle,
    StaffCategory,
    TransferEventType,
    TransferStatus,
    VoiceStatus,
    VoiceUrgency,
)

from backend.app.models.auth import Role, User
from backend.app.models.hierarchy import District, Facility, State
from backend.app.models.medicines import Medicine
from backend.app.models.inventory import (
    BedStatus,
    CitizenSignal,
    FootfallLog,
    Staff,
    StaffAttendance,
    StockLedgerEntry,
    StockSnapshot,
)
from backend.app.models.intelligence import (
    Alert,
    Anomaly,
    ForecastPrediction,
    ForecastRun,
    ModelVersion,
)
from backend.app.models.logistics import Transfer, TransferEvent
from backend.app.models.voice import VoiceExtraction, VoiceSubmission
from backend.app.models.notifications import Notification
from backend.app.models.federated import FederatedClient, FederatedRound
from backend.app.models.provenance import (
    AuditLog,
    DataIngestionRun,
    DataSource,
    RetrainingEvent,
)

__all__ = [
    "Role", "User",
    "State", "District", "Facility",
    "Medicine",
    "StockLedgerEntry", "StockSnapshot", "FootfallLog", "Staff", "StaffAttendance",
    "BedStatus", "CitizenSignal",
    "ForecastRun", "ForecastPrediction", "ModelVersion", "Alert", "Anomaly",
    "Transfer", "TransferEvent",
    "VoiceSubmission", "VoiceExtraction",
    "Notification",
    "FederatedRound", "FederatedClient",
    "RetrainingEvent", "DataSource", "DataIngestionRun", "AuditLog",
]