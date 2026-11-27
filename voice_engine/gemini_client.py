"""Shared Google GenAI client and model-fallback helper for the voice engine."""
from __future__ import annotations

import logging
import os
import time
from typing import Any

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.8-flash",
    "gemini-3.5-flash",
)

# Briefly skip models that returned transient 503/404 errors so back-to-back
# STT + extraction calls in the same pipeline don't double-pay timeout latency.
_MODEL_COOLDOWN_UNTIL: dict[str, float] = {}


def gemini_model_candidates() -> list[str]:
    """Return deduplicated Gemini model names ordered by availability and latency."""
    env_model = os.getenv("GEMINI_MODEL", "").strip()
    ordered: list[str] = []
    if env_model and env_model not in ("gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"):
        ordered.append(env_model)
    for model in DEFAULT_GEMINI_MODELS:
        if model not in ordered:
            ordered.append(model)

    now = time.monotonic()
    active = [m for m in ordered if _MODEL_COOLDOWN_UNTIL.get(m, 0.0) <= now]
    cooling = [m for m in ordered if _MODEL_COOLDOWN_UNTIL.get(m, 0.0) > now]
    return active + cooling


def generate_with_gemini_fallback(
    contents: Any,
    *,
    system_instruction: str | None = None,
    response_mime_type: str | None = None,
    timeout_ms: int = 12000,
):
    """Call Gemini across candidate models so transient 503/504 spikes fail over cleanly."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    from google import genai
    from google.genai import types

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=max(10000, timeout_ms)),
    )
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        response_mime_type=response_mime_type,
    )

    last_exc: Exception | None = None
    for model_name in gemini_model_candidates():
        try:
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + 120.0
            logger.warning("Gemini model %s failed (%s); trying next candidate", model_name, exc)

    if last_exc:
        raise last_exc
    raise RuntimeError("No Gemini models succeeded")
