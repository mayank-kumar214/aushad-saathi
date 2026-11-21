"""Voice tele-reporting: submissions + structured extractions.

The voice engine NEVER touches the DB (arch boundary). It converts audio →
text → structured entities over HTTP; the backend persists the submission, the
extraction and any downstream ledger/message effects.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, JsonType, TimestampMixin, sa_enum
from backend.app.models.enums import ExtractorSource, LedgerSource, VoiceStatus, VoiceUrgency

if TYPE_CHECKING:  # pragma: no cover
    from backend.app.models.hierarchy import Facility
    from backend.app.models.medicines import Medicine


class VoiceSubmission(Base, IdMixin, TimestampMixin):
    __tablename__ = "voice_submissions"

    submission_code: Mapped[str] = mapped_column(
        String(32), unique=True, nullable=False, index=True
    )
    facility_id: Mapped[int | None] = mapped_column(
        ForeignKey("facilities.id"), nullable=True, index=True
    )
    state_code: Mapped[str | None] = mapped_column(String(2), nullable=True)
    district: Mapped[str | None] = mapped_column(String(80), nullable=True)
    reported_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    language_hint: Mapped[str | None] = mapped_column(String(16))  # hi/mr/en
    audio_original_path: Mapped[str | None] = mapped_column(String(400))
    audio_duration_sec: Mapped[float | None] = mapped_column(Float)
    stt_status: Mapped[VoiceStatus] = mapped_column(
        sa_enum(VoiceStatus, length=16), default=VoiceStatus.PENDING, nullable=False
    )
    stt_transcript: Mapped[str | None] = mapped_column(Text)
    stt_confidence: Mapped[float | None] = mapped_column(Float)
    stt_engine: Mapped[str | None] = mapped_column(String(40))
    extraction_status: Mapped[VoiceStatus] = mapped_column(
        sa_enum(VoiceStatus, length=16), default=VoiceStatus.PENDING, nullable=False
    )
    extraction_json: Mapped[dict | None] = mapped_column(JsonType)
    fallback_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    urgency: Mapped[VoiceUrgency] = mapped_column(
        sa_enum(VoiceUrgency, length=12), default=VoiceUrgency.LOW, nullable=False
    )
    source: Mapped[LedgerSource] = mapped_column(
        sa_enum(LedgerSource, length=32), default=LedgerSource.VOICE, nullable=False
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    facility: Mapped["Facility | None"] = relationship()
    extractions: Mapped[list["VoiceExtraction"]] = relationship(back_populates="submission")


class VoiceExtraction(Base, IdMixin):
    __tablename__ = "voice_extractions"

    submission_id: Mapped[int] = mapped_column(
        ForeignKey("voice_submissions.id"), nullable=False, index=True
    )
    medicine_code: Mapped[str | None] = mapped_column(
        ForeignKey("medicines.medicine_code"), nullable=True
    )
    medicine_name_raw: Mapped[str | None] = mapped_column(String(200))
    quantity_hint: Mapped[int | None] = mapped_column(Integer)
    facility_hint: Mapped[str | None] = mapped_column(String(120))
    symptom_keywords: Mapped[str | None] = mapped_column(Text)
    urgency: Mapped[VoiceUrgency] = mapped_column(
        sa_enum(VoiceUrgency, length=12), default=VoiceUrgency.LOW, nullable=False
    )
    entity_payload_json: Mapped[dict | None] = mapped_column(JsonType)
    model_source: Mapped[ExtractorSource] = mapped_column(
        sa_enum(ExtractorSource, length=12), default=ExtractorSource.RULE, nullable=False
    )
    confidence: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    submission: Mapped["VoiceSubmission"] = relationship(back_populates="extractions")
    medicine: Mapped["Medicine | None"] = relationship()