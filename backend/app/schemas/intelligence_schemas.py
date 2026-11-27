"""Intelligence schemas: alerts, forecasts, transfers, voice, notifications."""
from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator

from backend.app.models import Priority, TransferStatus, TransferEventType, VoiceUrgency


class AlertResponse(BaseModel):
    id: int
    alert_type: str
    severity: str
    title: str
    message: str | None = None
    facility_code: str | None = None
    clinic_name: str | None = None
    district: str | None = None
    district_name: str | None = None  # frontend alias
    medicine_code: str | None = None
    medicine_name: str | None = None
    status: str
    created_by_source: str
    created_at: datetime
    items_json: dict | None = None


class AlertAckRequest(BaseModel):
    status: str = "ACK"  # ACK | CLOSED


class ForecastRunInfo(BaseModel):
    id: int
    scope_type: str
    scope_id: int | None = None
    status: str
    trigger: str
    horizon_days: int
    series_considered: int | None = None
    series_completed: int | None = None
    started_at: datetime
    finished_at: datetime | None = None
    created_at: datetime | None = None
    model_version: str | None = None
    provenance: str | None = None
    summary_json: dict | None = None


class PredictionRow(BaseModel):
    forecast_run_id: int
    facility_id: int
    medicine_id: int
    facility_code: str | None = None
    medicine_code: str | None = None
    forecast_date: date
    demand_q10: float
    demand_q50: float
    demand_q90: float
    stockout_risk: float
    risk_level: str
    projected_stockout_date: date | None = None
    source_model: str
    provenance: str | None = None


class AnomalyRow(BaseModel):
    id: int
    facility_code: str | None = None
    medicine_code: str | None = None
    log_date: date
    kind: str
    z_score: float | None = None
    expected_value: float | None = None
    observed_value: float | None = None
    confidence: float | None = None
    ai_backend: str
    explanation: str | None = None
    status: str
    provenance: str | None = None


class TransferCreate(BaseModel):
    from_facility_code: str
    to_facility_code: str
    medicine_code: str
    quantity: int = Field(gt=0)
    priority: Priority = Priority.MEDIUM
    reason: str | None = None
    optimization_source: str = "MANUAL"
    stock_request_id: int | None = None


class TransferAction(BaseModel):
    action: TransferEventType  # APPROVED | DISPATCHED | DELIVERED | REJECTED | CANCELLED
    note: str | None = None

    @model_validator(mode="after")
    def require_rejection_reason(self):
        if self.action == TransferEventType.REJECTED and (
            self.note is None or not self.note.strip()
        ):
            raise ValueError("rejection reason is required")
        return self


class TransferEventResponse(BaseModel):
    id: int
    event_type: str
    timestamp: datetime
    actor_user_id: int | None = None
    note: str | None = None
    provenance: str


class TransferResponse(BaseModel):
    id: int
    transfer_code: str
    from_facility_code: str
    to_facility_code: str
    medicine_code: str
    medicine_name: str | None = None
    quantity: int
    priority: str
    status: str
    reason: str | None = None
    optimization_source: str
    created_at: datetime
    dispatched_at: datetime | None = None
    delivered_at: datetime | None = None
    events: list[TransferEventResponse] = Field(default_factory=list)


class VoiceSubmit(BaseModel):
    facility_code: str | None = None
    state_code: str | None = None
    district: str | None = None
    language_hint: str | None = None
    audio_base64: str
    mime_type: str | None = None
    filename: str | None = None
    duration_sec: float | None = None


class VoiceSubmissionResponse(BaseModel):
    id: int
    submission_code: str
    stt_status: str
    extraction_status: str
    stt_transcript: str | None = None
    extraction_json: dict | None = None
    urgency: VoiceUrgency
    fallback_used: bool
    created_at: datetime


class NotificationRow(BaseModel):
    id: int
    notif_type: str
    title: str
    body: str | None = None
    severity: str
    ref_type: str | None = None
    ref_id: int | None = None
    read_at: datetime | None = None
    created_at: datetime


class NotifySendRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str | None = None
    notif_type: str = "SYSTEM"
    severity: str = "INFO"
    user_id: int | None = None
    role_scope: str | None = None
