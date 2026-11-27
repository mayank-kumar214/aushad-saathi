"""Speech-to-Text — Gemini Multimodal Audio first, faster-whisper CPU fallback.

Gemini audio transcription completes in ~1-2s with negligible RAM so it works
reliably on Render free-tier containers (512 MB RAM / 0.1 CPU), where loading
and running local Whisper models can time out or OOM.
"""
from __future__ import annotations

import json
import logging
import os
import tempfile
from pathlib import Path

from voice_engine.gemini_client import generate_with_gemini_fallback

logger = logging.getLogger(__name__)

_model = None

_MIME_TO_SUFFIX = {
    "audio/webm": ".webm",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
}

# Bias recognition toward the project's formulary without adding unspoken words.
_MEDICINE_PROMPT = (
    "Indian public health medicine stock report. Medicine names may be spoken in "
    "Hindi, English, or mixed Hindi and English. Common formulary names: "
    "Paracetamol, ORS sachet, insulin, amoxicillin, amlodipine, metformin, "
    "albendazole, sodium chloride, normal saline, artemether lumefantrine, "
    "cetirizine, zinc sulphate, ibuprofen, doxycycline, iron folic acid, "
    "azithromycin, salbutamol. Hindi forms may include पैरासिटामोल, ओआरएस, "
    "इंसुलिन, एमोक्सिसिलिन, मेटफॉर्मिन, and सलाइन. Transcribe only words that were spoken."
)
_MEDICINE_HOTWORDS = (
    "Paracetamol, ORS, oral rehydration salts, insulin, Mixtard, amoxicillin, "
    "amoxi, amlodipine, metformin, albendazole, saline, sodium chloride, "
    "artemether, lumefantrine, cetirizine, zinc sulphate, ibuprofen, "
    "doxycycline, iron folic acid, azithromycin, salbutamol, पैरासिटामोल, "
    "ओआरएस, इंसुलिन, एमोक्सिसिलिन, मेटफॉर्मिन, सलाइन"
)


def _clean_mime(mime_type: str | None) -> str:
    if not mime_type:
        return "audio/webm"
    base = mime_type.split(";")[0].strip().lower()
    return base if base in _MIME_TO_SUFFIX else "audio/webm"


def _transcribe_with_gemini(
    audio_bytes: bytes,
    language: str | None = None,
    mime_type: str | None = None,
) -> tuple[str, str]:
    from google.genai import types

    clean_mime = _clean_mime(mime_type)
    hint = f" Expected spoken language hint: {language}." if language else ""
    instruction = (
        "Transcribe the spoken audio verbatim for an Indian public-health pharmacy stock report "
        "(Hindi, English, Marathi, or mixed Hinglish). Common medicine names include Paracetamol, "
        "ORS, Insulin, Amoxicillin, Amlodipine, Metformin, Albendazole, Normal Saline, "
        "Artemether/Lumefantrine, Cetirizine, Zinc Sulphate, Ibuprofen, Doxycycline, "
        "Iron Folic Acid, Azithromycin, Salbutamol. Do not invent words that were not spoken; "
        "if no speech is audible, return an empty transcript string. "
        'Output ONLY valid JSON: {"transcript": "...", "language": "hi|en|mr|..."}'
    )
    prompt = f"Transcribe this audio.{hint}"
    response = generate_with_gemini_fallback(
        [prompt, types.Part.from_bytes(data=audio_bytes, mime_type=clean_mime)],
        system_instruction=instruction,
        response_mime_type="application/json",
        timeout_ms=15000,
    )
    raw = (response.text or "{}").strip()
    try:
        payload = json.loads(raw)
        transcript = str(payload.get("transcript", "")).strip()
        lang = str(payload.get("language") or language or "en").strip() or "en"
        return transcript, lang
    except json.JSONDecodeError:
        return raw.strip('" '), (language or "en")


def _get_model(
    model_size: str | None = None,
    device: str | None = None,
    compute_type: str | None = None,
):
    global _model
    if _model is None:
        from faster_whisper import WhisperModel

        model_size = model_size or os.getenv("WHISPER_MODEL") or "tiny"
        device = device or os.getenv("WHISPER_DEVICE") or "cpu"
        compute_type = compute_type or os.getenv("WHISPER_COMPUTE_TYPE") or "int8"
        _model = WhisperModel(model_size, device=device, compute_type=compute_type)
        logger.info("whisper model loaded: %s on %s", model_size, device)
    return _model


def transcribe_audio_bytes(
    audio_bytes: bytes,
    language: str | None = None,
    mime_type: str | None = None,
) -> tuple[str, str]:
    """Transcribe raw audio bytes, preferring Gemini Audio STT before local Whisper."""
    if os.getenv("GEMINI_API_KEY", "").strip():
        try:
            transcript, lang = _transcribe_with_gemini(audio_bytes, language, mime_type)
            return transcript, lang
        except Exception as exc:
            logger.warning("Gemini audio STT failed, falling back to Whisper: %s", exc)

    suffix = _MIME_TO_SUFFIX.get(_clean_mime(mime_type), ".webm")
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name
    try:
        return _transcribe_with_whisper(tmp_path, language)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def _transcribe_with_whisper(audio_path: str, language: str | None = None) -> tuple[str, str]:
    try:
        model = _get_model()
        segments, info = model.transcribe(
            audio_path,
            language=language,
            task="transcribe",
            beam_size=1,
            vad_filter=False,
            initial_prompt=_MEDICINE_PROMPT,
            hotwords=_MEDICINE_HOTWORDS,
        )
        transcript = " ".join(s.text for s in segments).strip()
        if not transcript:
            logger.warning("Whisper returned an empty transcript for %s", audio_path)
        return transcript, info.language or (language or "en")
    except Exception as exc:
        logger.exception("Whisper transcription failed")
        raise RuntimeError(f"Whisper transcription failed: {exc}") from exc


def transcribe_audio(audio_path: str, language: str | None = None, mime_type: str | None = None) -> tuple[str, str]:
    """Return (transcript, detected_language) from an audio file path."""
    if os.getenv("GEMINI_API_KEY", "").strip():
        try:
            audio_bytes = Path(audio_path).read_bytes()
            return _transcribe_with_gemini(audio_bytes, language, mime_type)
        except Exception as exc:
            logger.warning("Gemini file STT failed, falling back to Whisper: %s", exc)
    return _transcribe_with_whisper(audio_path, language)
