"""Voice router — submit a recorded stock report; the voice engine transcribes +
extracts, with a rule-based fallback when the engine is unreachable."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.audit import audit
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import (
    ExtractorSource,
    Facility,
    VoiceStatus,
    VoiceSubmission,
    VoiceUrgency,
)
from backend.app.schemas.intelligence_schemas import VoiceSubmit, VoiceSubmissionResponse

router = APIRouter(prefix="/voice", tags=["voice"])
logger = logging.getLogger(__name__)


@router.post("/submit")
def submit_voice(
    body: VoiceSubmit,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    require_roles("pharmacist", "asha", "district_officer")(current)
    code = f"VS-{int(datetime.now(timezone.utc).timestamp())}-{uuid.uuid4().hex[:4]}"

    from sqlalchemy import select
    facility = None
    if body.facility_code:
        facility = db.scalar(select(Facility).where(Facility.facility_code == body.facility_code))
        if not facility:
            raise HTTPException(404, f"facility {body.facility_code!r} not found")

    submission = VoiceSubmission(
        submission_code=code,
        reported_by_user_id=current.id,
        facility_id=facility.id if facility else None,
        state_code=body.state_code or (facility.state_code if facility else None),
        stt_status=VoiceStatus.PENDING,
        extraction_status=VoiceStatus.PENDING,
        language_hint=body.language_hint,
        audio_duration_sec=body.duration_sec,
        audio_original_path=body.filename,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    tts_audio_url = None
    # Run the pipeline inline (bounded by the engine timeout). If the engine is
    # unreachable, the rule fallback marks the submission honestly — the request
    # never silently fabricates a transcript (invariant #3/#5).
    try:
        tts_audio_url = _run_pipeline_async(
            submission.id,
            body.audio_base64,
            db,
            facility_code=body.facility_code,
            language_hint=body.language_hint,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("voice pipeline raised during kick: %s", exc)
    db.refresh(submission)

    return {
        "data": {
            **VoiceSubmissionResponse(
                id=submission.id,
                submission_code=code,
                stt_status=submission.stt_status.value,
                extraction_status=submission.extraction_status.value,
                stt_transcript=submission.stt_transcript,
                extraction_json=submission.extraction_json,
                urgency=submission.urgency.value if hasattr(submission.urgency, "value") else "LOW",
                fallback_used=submission.fallback_used,
                created_at=submission.created_at,
            ).model_dump(),
            # Inline convenience keys the frontend recorder reads directly.
            "transcript": submission.stt_transcript,
            "extracted": submission.extraction_json,
            "fallback_used": submission.fallback_used,
            "tts_audio": tts_audio_url,
        }
    }


def _run_pipeline_async(
    submission_id: int,
    audio_b64: str,
    db: Session,
    facility_code: str | None = None,
    language_hint: str | None = None,
) -> str | None:
    """Proxy to the voice engine. On any failure -> rule fallback (honest)."""
    url = settings.voice_engine_url
    if not url:
        _apply_rule_fallback(submission_id, db)
        return None
    try:
        with httpx.Client(timeout=30) as client:
            resp = client.post(
                f"{url.rstrip('/')}/v1/process",
                json={
                    "audio_base64": audio_b64,
                    "submission_id": submission_id,
                    "facility_code": facility_code,
                    "language_hint": language_hint,
                },
            )
            resp.raise_for_status()
            data = resp.json()
        s = db.get(VoiceSubmission, submission_id)
        s.stt_status = VoiceStatus.COMPLETED
        s.extraction_status = VoiceStatus.COMPLETED
        s.stt_transcript = data.get("transcript")
        s.extraction_json = data.get("extracted")
        s.extractor_source = data.get("extractor_source", ExtractorSource.GEMINI.value)
        s.fallback_used = False
        db.commit()
        publish_event("voice.processed", topics=["national"], payload={"submission": submission_id})
        return data.get("tts_audio")
    except Exception as exc:  # noqa: BLE001
        logger.warning("voice engine unreachable, falling back: %s", exc)
        _apply_rule_fallback(submission_id, db)
        return None


def _apply_rule_fallback(submission_id: int, db: Session) -> None:
    """Last resort: honest status. No fabricated transcript — extraction notes say
    the engine was offline."""
    s = db.get(VoiceSubmission, submission_id)
    if not s:
        return
    s.stt_status = VoiceStatus.FAILED
    s.extraction_status = VoiceStatus.COMPLETED
    s.extractor_source = ExtractorSource.RULE.value
    s.fallback_used = True
    s.extraction_json = {"fallback": True, "notes": "voice engine offline; no transcript available"}
    db.commit()