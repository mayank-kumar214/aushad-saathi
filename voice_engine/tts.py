"""Text-to-Speech — edge-tts (Microsoft Neural) with gTTS fallback.

Outputs MP3 to a temp directory, returns the file path.
"""
from __future__ import annotations

import logging
import os
import tempfile
from pathlib import Path

logger = logging.getLogger(__name__)

_TTS_DIR = Path(tempfile.gettempdir()) / "aushad_saathi_tts"
_TTS_DIR.mkdir(parents=True, exist_ok=True)


def _edge_tts(text: str, voice: str, out_path: Path) -> bool:
    try:
        import edge_tts
        import asyncio

        async def _run():
            communicate = edge_tts.Communicate(text, voice)
            await communicate.save(str(out_path))
        asyncio.run(_run())
        return out_path.exists() and out_path.stat().st_size > 0
    except Exception as exc:
        logger.warning("edge-tts failed: %s", exc)
        return False


def _gtts(text: str, lang: str, out_path: Path) -> bool:
    try:
        from gtts import gTTS
        tts = gTTS(text=text, lang=lang)
        tts.save(str(out_path))
        return out_path.exists() and out_path.stat().st_size > 0
    except Exception as exc:
        logger.warning("gTTS failed: %s", exc)
        return False


def synthesize_speech(text: str, language: str = "hi", voice: str | None = None) -> str:
    """Return path to generated MP3."""
    out_path = _TTS_DIR / f"tts_{os.urandom(6).hex()}.mp3"

    # Voice mapping
    voices = {
        "hi": "hi-IN-SwaraNeural",
        "en": "en-IN-NeerjaNeural",
        "mr": "mr-IN-Aarohi",
        "ta": "ta-IN-Pallavi",
        "te": "te-IN-Shruti",
        "bn": "bn-IN-Tanishaa",
        "gu": "gu-IN-Dhwani",
        "kn": "kn-IN-Gagan",
        "ml": "ml-IN-Midhun",
        "pa": "pa-IN-Gurpreet",
    }

    # Try edge-tts first
    chosen_voice = voice or voices.get(language, "hi-IN-Swara")
    if _edge_tts(text, chosen_voice, out_path):
        return str(out_path)

    # Fallback to gTTS
    lang_map = {"hi": "hi", "en": "en", "mr": "mr", "ta": "ta", "te": "te",
                "bn": "bn", "gu": "gu", "kn": "kn", "ml": "ml", "pa": "pa"}
    if _gtts(text, lang_map.get(language, "hi"), out_path):
        return str(out_path)

    # Last resort: empty file (caller handles error)
    out_path.write_bytes(b"")
    return str(out_path)