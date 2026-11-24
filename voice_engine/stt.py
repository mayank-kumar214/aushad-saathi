"""Speech-to-Text — faster-whisper (CPU-friendly, no GPU needed for demo).

Returns transcript + detected language.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

_model = None


def _get_model(model_size: str = "base", device: str = "cpu"):
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        _model = WhisperModel(model_size, device=device, compute_type="int8")
        logger.info("whisper model loaded: %s on %s", model_size, device)
    return _model


def transcribe_audio(audio_path: str, language: str | None = None) -> tuple[str, str]:
    """Return (transcript, detected_language)."""
    try:
        model = _get_model()
        segments, info = model.transcribe(audio_path, language=language, vad_filter=True)
        transcript = " ".join(s.text for s in segments).strip()
        return transcript, info.language or (language or "en")
    except Exception as exc:
        logger.warning("Whisper transcription failed (%s); fallback to empty transcript", exc)
        return "", language or "en"