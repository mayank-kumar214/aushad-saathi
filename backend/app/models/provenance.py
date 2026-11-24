"""Provenance + operations: data sources, ingestion runs, retraining events,
audit logs. These keep the "honest data" story verifiable end to end.
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, JsonType, TimestampMixin, sa_enum
from backend.app.models.enums import (
    DataSourceKind,
    IngestStatus,
    RetrainReason,
    RetrainStatus,
    SourceLifecycle,
)
from backend.app.models.intelligence import ModelVersion  # noqa: F401  (FK target)


class DataSource(Base, IdMixin):
    __tablename__ = "data_sources"

    source_key: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[DataSourceKind] = mapped_column(
        sa_enum(DataSourceKind, length=16), nullable=False, index=True
    )
    description: Mapped[str | None] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(String(400))
    license_note: Mapped[str | None] = mapped_column(String(200))
    lifecycle: Mapped[SourceLifecycle] = mapped_column(
        sa_enum(SourceLifecycle, length=16), default=SourceLifecycle.ACTIVE, nullable=False
    )
    schema_version: Mapped[str | None] = mapped_column(String(16))
    provenance_label: Mapped[str | None] = mapped_column(String(64))
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failure_reason: Mapped[str | None] = mapped_column(Text)

    runs: Mapped[list["DataIngestionRun"]] = relationship(back_populates="source")


class DataIngestionRun(Base, IdMixin, TimestampMixin):
    __tablename__ = "data_ingestion_runs"

    source_id: Mapped[int] = mapped_column(
        ForeignKey("data_sources.id"), nullable=False, index=True
    )
    run_type: Mapped[str] = mapped_column(String(24), nullable=False)  # FETCH/VERIFY/MERGE/SIMULATE
    status: Mapped[IngestStatus] = mapped_column(
        sa_enum(IngestStatus, length=16), default=IngestStatus.RUNNING, nullable=False
    )
    records_expected: Mapped[int | None] = mapped_column(Integer)
    records_loaded: Mapped[int | None] = mapped_column(Integer)
    records_rejected: Mapped[int | None] = mapped_column(Integer)
    summary_json: Mapped[dict | None] = mapped_column(JsonType)
    error_detail: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ran_by: Mapped[str | None] = mapped_column(String(64))

    source: Mapped["DataSource"] = relationship(back_populates="runs")


class RetrainingEvent(Base, IdMixin, TimestampMixin):
    __tablename__ = "retraining_events"

    scope_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    scope_id: Mapped[int | None] = mapped_column(Integer)
    model_name: Mapped[str] = mapped_column(String(40), nullable=False)
    reason: Mapped[RetrainReason] = mapped_column(
        sa_enum(RetrainReason, length=16), default=RetrainReason.MANUAL, nullable=False
    )
    status: Mapped[RetrainStatus] = mapped_column(
        sa_enum(RetrainStatus, length=16), default=RetrainStatus.QUEUED, nullable=False, index=True
    )
    old_model_version_id: Mapped[int | None] = mapped_column(ForeignKey("model_versions.id"))
    new_model_version_id: Mapped[int | None] = mapped_column(ForeignKey("model_versions.id"))
    considered_series_count: Mapped[int | None] = mapped_column(Integer)
    completed_series_count: Mapped[int | None] = mapped_column(Integer)
    message: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuditLog(Base, IdMixin):
    __tablename__ = "audit_logs"

    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    actor_role: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    resource_id: Mapped[str | None] = mapped_column(String(64))
    before_json: Mapped[dict | None] = mapped_column(JsonType)
    after_json: Mapped[dict | None] = mapped_column(JsonType)
    request_id: Mapped[str | None] = mapped_column(String(64))
    ip_address: Mapped[str | None] = mapped_column(String(48))
    is_mutation: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )