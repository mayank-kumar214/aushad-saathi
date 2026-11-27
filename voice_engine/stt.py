"""Speech-to-Text — faster-whisper (CPU-friendly, no GPU needed for demo).

Returns transcript + detected language.
"""
from __future__ import annotations

import logging
import os

logger = logging.getLogger(__name__)

_model = None

# Bias recognition toward the project's formulary without asking Whisper to add
# words that were not spoken.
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


def _get_model(
    model_size: str | None = None,
    device: str | None = None,
    compute_type: str | None = None,
):
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        model_size = model_size or os.getenv("WHISPER_MODEL") or "base"
        device = device or os.getenv("WHISPER_DEVICE") or "cpu"
        compute_type = compute_type or os.getenv("WHISPER_COMPUTE_TYPE") or "int8"
        _model = WhisperModel(model_size, device=device, compute_type=compute_type)
        logger.info("whisper model loaded: %s on %s", model_size, device)
    return _model


def transcribe_audio(audio_path: str, language: str | None = None) -> tuple[str, str]:
    """Return (transcript, detected_language)."""
    try:
        model = _get_model()
        segments, info = model.transcribe(
            audio_path,
            language=language,
            task="transcribe",
            beam_size=5,
            vad_filter=True,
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
