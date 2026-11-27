"""Voice router — submit a recorded stock report; the voice engine transcribes +
extracts, with a rule-based fallback when the engine is unreachable."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.audit import audit
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import (
    ExtractorSource,
    Facility,
    Medicine,
    VoiceStatus,
    VoiceSubmission,
    VoiceUrgency,
)
from backend.app.schemas.intelligence_schemas import VoiceSubmit, VoiceSubmissionResponse

router = APIRouter(prefix="/voice", tags=["voice"])
logger = logging.getLogger(__name__)

# In-memory store for voice stock requests so the UI works seamlessly
# across both standard DB and serverless environments.
_voice_stock_requests: list[dict] = [
    {
        "id": 1,
        "request_code": "VSR-0001",
        "facility_id": 1,
        "facility_code": "MH-13-PHC-036",
        "facility_name": "PHC Kheda",
        "district_id": 1,
        "district_name": "Nagpur",
        "medicine_id": 2,
        "medicine_code": "ORS_LOW",
        "medicine_name": "ORS Sachet Low Osmolarity",
        "quantity": 200,
        "priority": "CRITICAL",
        "status": "PENDING",
        "transcript": "PHC Kheda mein ORS sachet ka stock bilkul khatam ho gaya hai, urgent supply chahiye.",
        "submitted_by_user_id": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "linked_transfer_id": None,
        "linked_transfer_status": None,
    },
    {
        "id": 2,
        "request_code": "VSR-0002",
        "facility_id": 2,
        "facility_code": "MH-13-PHC-040",
        "facility_name": "PHC Malhar",
        "district_id": 1,
        "district_name": "Nagpur",
        "medicine_id": 1,
        "medicine_code": "PARA_500",
        "medicine_name": "Paracetamol 500mg Tablets",
        "quantity": 400,
        "priority": "HIGH",
        "status": "PENDING",
        "transcript": "PHC Malhar Paracetamol stock bahut kam hai dengue surge ki wajah se.",
        "submitted_by_user_id": 2,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "linked_transfer_id": None,
        "linked_transfer_status": None,
    },
]
_next_voice_request_id: int = 3


class VoiceStockRequestItem(BaseModel):
    medicine: str | None = None
    medicine_code: str | None = None
    qty: int | float | None = 1
    action: str | None = "shortage"


class VoiceStockRequestCreate(BaseModel):
    facility_code: str | None = None
    transcript: str | None = ""
    urgency: str | None = "HIGH"
    items: list[VoiceStockRequestItem] = Field(default_factory=list)


@router.get("/requests")
def list_voice_requests(
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """List frontline voice stock shortage requests."""
    visible = []
    for r in _voice_stock_requests:
        if current.access_scope == "phc" and r.get("facility_id") != current.facility_id:
            continue
        if current.access_scope == "district" and r.get("district_id") != current.district_id:
            continue
        visible.append(r)
    return ok_list(visible, len(visible))


@router.post("/requests")
def create_voice_requests(
    body: VoiceStockRequestCreate,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Create frontline voice stock shortage requests for district review."""
    global _next_voice_request_id

    # Resolve facility: try body.facility_code -> user.facility_id -> hero facility
    facility = None
    if body.facility_code:
        facility = db.scalar(select(Facility).where(Facility.facility_code == body.facility_code))
    if not facility and current.facility_id:
        facility = db.scalar(select(Facility).where(Facility.id == current.facility_id))
    if not facility:
        facility = db.scalar(select(Facility).where(Facility.facility_code == "MH-13-PHC-036"))
    if not facility:
        facility = db.scalar(select(Facility).order_by(Facility.id.asc()).limit(1))

    shortage_items = [
        item for item in body.items
        if str(item.action or "").lower() == "shortage"
    ]
    if not shortage_items and body.items:
        # Fall back to treating all submitted items as requested shortages
        shortage_items = body.items

    created_requests: list[dict] = []
    now_iso = datetime.now(timezone.utc).isoformat()
    urgency = (body.urgency or "HIGH").upper()
    priority = urgency if urgency in ("CRITICAL", "HIGH", "MEDIUM", "LOW") else "HIGH"

    for item in shortage_items:
        med_ident = (item.medicine_code or item.medicine or "PARA_500").strip()
        med = db.scalar(
            select(Medicine).where(
                (Medicine.medicine_code == med_ident)
                | (Medicine.name.ilike(f"%{med_ident}%"))
            )
        )
        if not med:
            med = db.scalar(select(Medicine).order_by(Medicine.id.asc()).limit(1))

        qty = int(item.qty or 50)
        req_id = _next_voice_request_id
        _next_voice_request_id += 1

        record = {
            "id": req_id,
            "request_code": f"VSR-{req_id:04d}",
            "facility_id": facility.id if facility else 1,
            "facility_code": facility.facility_code if facility else (body.facility_code or "MH-13-PHC-036"),
            "facility_name": facility.name if facility else "PHC Kheda",
            "district_id": facility.district_id if facility else 1,
            "district_name": facility.district if facility and facility.district else "Nagpur",
            "medicine_id": med.id if med else 1,
            "medicine_code": med.medicine_code if med else "PARA_500",
            "medicine_name": med.name if med else "Paracetamol 500mg Tablets",
            "quantity": qty,
            "priority": priority,
            "status": "PENDING",
            "transcript": body.transcript or "Voice stock shortage request",
            "submitted_by_user_id": current.id,
            "created_at": now_iso,
            "linked_transfer_id": None,
            "linked_transfer_status": None,
        }
        _voice_stock_requests.insert(0, record)
        created_requests.append(record)

        try:
            publish_event(
                "voice.shortage_request",
                topics=[f"district:{record['district_id']}"],
                payload=record,
            )
        except Exception:
            pass

    return ok({"requests": created_requests, "count": len(created_requests)})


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
        with httpx.Client(timeout=60) as client:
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