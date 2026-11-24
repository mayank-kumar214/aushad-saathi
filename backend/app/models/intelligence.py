"""Forecasting + risk intelligence: model versions, runs, predictions, alerts, anomalies.

Every row carries a source/confidence indicator (invariant #5). Forecasts,
risk scores and anomalies are computed by the AI engine and stored here by the
backend — the backend never fabricates them.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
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

from backend.app.models.base import Base, IdMixin, JsonType, TimestampMixin, sa_enum
from backend.app.models.enums import (
    AlertStatus,
    AlertType,
    AnomalyKind,
    ForecastStatus,
    ModelName,
    ModelStatus,
    Provenance,
    RiskLevel,
    ScopeType,
)

if TYPE_CHECKING:  # pragma: no cover
    from backend.app.models.hierarchy import District, Facility
    from backend.app.models.medicines import Medicine


class ModelVersion(Base, IdMixin, TimestampMixin):
    """A trained artefact. Backend stores the metadata; the AI engine owns the
    blob (weights path) and the code that produced it."""

    __tablename__ = "model_versions"

    model_name: Mapped[ModelName] = mapped_column(
        sa_enum(ModelName, length=40), nullable=False, index=True
    )
    model_version: Mapped[str] = mapped_column(String(32), nullable=False)  # semver-ish
    owner_scope: Mapped[ScopeType] = mapped_column(
        sa_enum(ScopeType, length=16), nullable=False, index=True
    )
    # scope_id = facility/district/state id, null for national
    scope_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    params_json: Mapped[dict | None] = mapped_column(JsonType)
    metrics_json: Mapped[dict | None] = mapped_column(JsonType)  # MAE, coverage...
    status: Mapped[ModelStatus] = mapped_column(
        sa_enum(ModelStatus, length=16), default=ModelStatus.ACTIVE, nullable=False, index=True
    )
    artifact_path: Mapped[str | None] = mapped_column(String(400))  # AI-engine filesystem
    dataset_start: Mapped[date | None] = mapped_column(Date)
    dataset_end: Mapped[date | None] = mapped_column(Date)
    # Name of the *dataset revision* this model was trained on (integrity aid).
    trained_data_revision: Mapped[str | None] = mapped_column(String(64))
    trained_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    notes: Mapped[str | None] = mapped_column(Text)

    # 1..1 latest-version pointer per (model_name, owner_scope, scope_id):
    # enforced in service code by DEPRECATE-then-ACTIVATE.
    forecast_runs: Mapped[list["ForecastRun"]] = relationship(back_populates="model_version")


class ForecastRun(Base, IdMixin, TimestampMixin):
    __tablename__ = "forecast_runs"

    model_version_id: Mapped[int | None] = mapped_column(
        ForeignKey("model_versions.id"), nullable=True
    )
    scope_type: Mapped[ScopeType] = mapped_column(
        sa_enum(ScopeType, length=16), nullable=False, default=ScopeType.NATIONAL,
        index=True,
    )
    scope_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    status: Mapped[ForecastStatus] = mapped_column(
        sa_enum(ForecastStatus, length=16), default=ForecastStatus.RUNNING, nullable=False
    )
    trigger: Mapped[str] = mapped_column(String(24), nullable=False, default="MANUAL")
    horizon_days: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    series_considered: Mapped[int | None] = mapped_column(Integer)  # PHC x med combos
    series_completed: Mapped[int | None] = mapped_column(Integer)
    summary_json: Mapped[dict | None] = mapped_column(JsonType)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.DERIVED
    )
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    model_version: Mapped["ModelVersion | None"] = relationship(back_populates="forecast_runs")
    predictions: Mapped[list["ForecastPrediction"]] = relationship(back_populates="run")


class ForecastPrediction(Base, IdMixin):
    __tablename__ = "forecast_predictions"
    __table_args__ = (
        UniqueConstraint("forecast_run_id", "facility_id", "medicine_id", "forecast_date",
                         name="uq_pred_run_fac_med_date"),
    )

    forecast_run_id: Mapped[int] = mapped_column(
        ForeignKey("forecast_runs.id"), nullable=False, index=True
    )
    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id"), nullable=False)
    forecast_date: Mapped[date] = mapped_column(Date, nullable=False)
    # Quantiles of the *demand* forecast (units) from StatsForecast.
    demand_q10: Mapped[float] = mapped_column(Float, nullable=False)
    demand_q50: Mapped[float] = mapped_column(Float, nullable=False)
    demand_q90: Mapped[float] = mapped_column(Float, nullable=False)
    # Projected stock-out risk at the end-of-day for forecast_date (0..1).
    stockout_risk: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    risk_level: Mapped[RiskLevel] = mapped_column(
        sa_enum(RiskLevel, length=12), default=RiskLevel.LOW, nullable=False, index=True
    )
    projected_stockout_date: Mapped[date | None] = mapped_column(Date)
    source_model: Mapped[str] = mapped_column(String(40), nullable=False)  # e.g. "AutoETS"
    confidence_note: Mapped[str | None] = mapped_column(String(200))
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.DERIVED
    )

    run: Mapped["ForecastRun"] = relationship(back_populates="predictions")
    facility: Mapped["Facility"] = relationship(back_populates="forecast_predictions")
    medicine: Mapped["Medicine"] = relationship()


class Alert(Base, IdMixin, TimestampMixin):
    __tablename__ = "alerts"

    alert_type: Mapped[AlertType] = mapped_column(
        sa_enum(AlertType, length=32), nullable=False, index=True
    )
    severity: Mapped[RiskLevel] = mapped_column(
        sa_enum(RiskLevel, length=12), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str | None] = mapped_column(Text)
    # Scope anchors — at least one present.
    facility_id: Mapped[int | None] = mapped_column(ForeignKey("facilities.id"), nullable=True, index=True)
    district_id: Mapped[int | None] = mapped_column(ForeignKey("districts.id"), nullable=True, index=True)
    medicine_id: Mapped[int | None] = mapped_column(ForeignKey("medicines.id"), nullable=True)
    # Who/what produced this alert (invariant #5).
    created_by_source: Mapped[str] = mapped_column(String(32), nullable=False, default="RULE")
    items_json: Mapped[dict | None] = mapped_column(JsonType)  # structured context
    status: Mapped[AlertStatus] = mapped_column(
        sa_enum(AlertStatus, length=12), default=AlertStatus.OPEN, nullable=False, index=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    facility: Mapped["Facility | None"] = relationship(back_populates="alerts")
    district: Mapped["District | None"] = relationship()


class Anomaly(Base, IdMixin, TimestampMixin):
    __tablename__ = "anomalies"
    __table_args__ = (
        UniqueConstraint("facility_id", "medicine_id", "log_date", "kind",
                         name="uq_anomaly_fac_med_date_kind"),
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), nullable=False, index=True
    )
    medicine_id: Mapped[int] = mapped_column(
        ForeignKey("medicines.id"), nullable=False, index=True
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    kind: Mapped[AnomalyKind] = mapped_column(
        sa_enum(AnomalyKind, length=24), nullable=False, index=True
    )
    z_score: Mapped[float | None] = mapped_column(Float)
    abs_deviation: Mapped[float | None] = mapped_column(Float)
    expected_value: Mapped[float | None] = mapped_column(Float)
    observed_value: Mapped[float | None] = mapped_column(Float)
    confidence: Mapped[float | None] = mapped_column(Float)
    ai_backend: Mapped[str] = mapped_column(String(40), nullable=False)  # e.g. "IsolationForest"
    explanation: Mapped[str | None] = mapped_column(Text)
    provenance: Mapped[Provenance] = mapped_column(
        sa_enum(Provenance, length=24), nullable=False, default=Provenance.DERIVED
    )
    status: Mapped[AlertStatus] = mapped_column(
        sa_enum(AlertStatus, length=12), default=AlertStatus.OPEN, nullable=False
    )

    facility: Mapped["Facility"] = relationship(back_populates="anomalies")
    medicine: Mapped["Medicine"] = relationship()