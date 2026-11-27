"""AI router — on-demand engine actions (redistribution optimizer & extraction)."""
from __future__ import annotations

import logging
import os

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok
from backend.app.db.session import get_db
from backend.app.models import District

router = APIRouter(prefix="/ai", tags=["ai"])
logger = logging.getLogger(__name__)


class OptimizeTransfersRequest(BaseModel):
    district_id: int = Field(..., description="District to optimize within")
    horizon_days: int = Field(14, ge=1, le=90)
    max_distance_km: float = Field(80.0, gt=0, le=500)
    solver_time_limit: int = Field(30, ge=1, le=120)


class ExtractRequest(BaseModel):
    transcript: str = Field(..., min_length=1, max_length=4000)
    facility_code: str | None = None
    language_hint: str | None = None


@router.post("/optimize/transfers")
def optimize_transfers(
    body: OptimizeTransfersRequest,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    require_roles("district_officer", "state_officer", "national_policymaker")(current)

    if current.access_scope == "district" and current.district_id != body.district_id:
        raise HTTPException(403, "can only optimize your own district")

    district = db.scalar(select(District).where(District.id == body.district_id))
    if not district:
        raise HTTPException(404, "district not found")

    from ai_engine.optimizer import solve_transfers

    proposals = solve_transfers(
        db,
        district_id=body.district_id,
        horizon_days=body.horizon_days,
        max_distance_km=body.max_distance_km,
        solver_time_limit=body.solver_time_limit,
    )
    return ok({
        "district_id": district.id,
        "district": district.name,
        "proposals": proposals,
    })


@router.post("/extract")
def extract_stock(
    body: ExtractRequest,
    current: CurrentUser = Depends(get_current_user),
):
    """Structured stock-report extraction from free text (Gemini, rule fallback)."""
    require_roles("pharmacist", "asha", "district_officer")(current)

    # Render's backend often runs without GEMINI_API_KEY (it lives on voice-engine);
    # forward /ai/extract to voice-engine first so Gemini extraction works in prod.
    if not os.getenv("GEMINI_API_KEY", "").strip() and settings.voice_engine_url:
        try:
            with httpx.Client(timeout=20) as client:
                resp = client.post(
                    f"{settings.voice_engine_url.rstrip('/')}/v1/extract",
                    json={
                        "transcript": body.transcript,
                        "facility_code": body.facility_code,
                        "language_hint": body.language_hint,
                    },
                )
                resp.raise_for_status()
                payload = resp.json()
                if isinstance(payload, dict) and payload.get("extracted"):
                    return ok({"extracted": payload["extracted"]})
        except Exception as exc:  # noqa: BLE001
            logger.warning("voice-engine /v1/extract unreachable, using local extractor: %s", exc)

    from voice_engine.extraction import extract_stock_report

    extracted = extract_stock_report(
        body.transcript,
        body.facility_code,
        body.language_hint,
    )
    return ok({"extracted": extracted})
