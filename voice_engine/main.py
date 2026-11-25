"""Aushad Saathi Voice Engine — FastAPI microservice.

Endpoints (called by backend):
- POST /v1/process  → full pipeline: STT → Gemini extraction → TTS reply
- POST /v1/stt      → speech-to-text only
- POST /v1/extract  → text → structured stock report (Gemini)
- POST /v1/tts      → text → audio (edge-tts / gTTS)
"""
from __future__ import annotations

import base64
import json
import logging
import os
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from voice_engine.config import get_settings
from voice_engine.stt import transcribe_audio
from voice_engine.extraction import extract_stock_report
from voice_engine.tts import synthesize_speech

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Aushad Saathi Voice Engine", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SttRequest(BaseModel):
    audio_base64: str
    language: str | None = None


class ExtractRequest(BaseModel):
    transcript: str
    facility_code: str | None = None
    language_hint: str | None = None


class TtsRequest(BaseModel):
    text: str
    language: str = "hi"
    voice: str | None = None


class ProcessRequest(BaseModel):
    audio_base64: str
    facility_code: str | None = None
    language_hint: str | None = None
    submission_id: int | None = None
    synthesize_speech: bool = True


@app.get("/health")
def health():
    return {"status": "ok", "service": "voice-engine"}


@app.post("/v1/stt")
async def api_stt(req: SttRequest):
    """Accept base64 audio, return transcript."""
    try:
        # Decode base64 to temp file
        audio_bytes = base64.b64decode(req.audio_base64)
        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name
        try:
            transcript, lang = transcribe_audio(tmp_path, req.language)
            return {"transcript": transcript, "language": lang}
        finally:
            os.unlink(tmp_path)
    except Exception as exc:
        logger.exception("STT failed")
        raise HTTPException(500, f"STT error: {exc}")


@app.post("/v1/extract")
async def api_extract(req: ExtractRequest):
    """Extract structured stock report from transcript using Gemini."""
    try:
        extracted = extract_stock_report(req.transcript, req.facility_code, req.language_hint)
        return {"extracted": extracted}
    except Exception as exc:
        logger.exception("Extraction failed")
        raise HTTPException(500, f"Extraction error: {exc}")


@app.post("/v1/tts")
async def api_tts(req: TtsRequest):
    """Synthesize speech, return audio file path."""
    try:
        out_path = synthesize_speech(req.text, req.language, req.voice)
        return FileResponse(out_path, media_type="audio/mpeg", filename=f"tts_{uuid.uuid4().hex[:8]}.mp3")
    except Exception as exc:
        logger.exception("TTS failed")
        raise HTTPException(500, f"TTS error: {exc}")


@app.post("/v1/process")
async def api_process(req: ProcessRequest):
    """Full pipeline: STT → Extraction → TTS confirmation."""
    # STT
    audio_bytes = base64.b64decode(req.audio_base64)
    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name
    try:
        try:
            transcript, detected_lang = transcribe_audio(tmp_path, req.language_hint)
        except Exception as exc:
            logger.exception("Voice report transcription failed")
            raise HTTPException(502, f"Speech-to-text failed: {exc}") from exc
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

    if not transcript:
        raise HTTPException(422, "No speech was recognized. Record a longer, clearer update and try again.")

    # Extraction (Gemini or rule fallback)
    extracted = extract_stock_report(transcript, req.facility_code, req.language_hint or detected_lang)
    extractor = extracted.get("_meta", {}).get("extractor", "RULE")

    # TTS confirmation
    audio_url = None
    if req.synthesize_speech:
        try:
            if extracted.get("items"):
                items = extracted["items"]
                msg = f"Received stock report: {', '.join(f'{it['medicine']} {it['qty']}' for it in items)}. Thank you."
            else:
                msg = "Received your voice note. No stock items detected."

            out_path = synthesize_speech(msg, detected_lang)
            if out_path:
                audio_url = f"/v1/tts/file/{os.path.basename(out_path)}"
        except Exception as exc:
            logger.warning("TTS generation skipped: %s", exc)

    return {
        "transcript": transcript,
        "extracted": extracted,
        "extractor": extractor,
        "tts_audio": audio_url,
    }


# Static file serving for generated TTS
@app.get("/v1/tts/file/{filename}")
async def serve_tts_file(filename: str):
    # In production, use a proper static file server or cloud storage.
    # Here, look in the temp directory where TTS writes.
    path = Path(tempfile.gettempdir()) / "aushad_saathi_tts" / filename
    if path.exists():
        return FileResponse(path, media_type="audio/mpeg")
    raise HTTPException(404, "Audio file not found")


if __name__ == "__main__":
    import uvicorn
    s = get_settings()
    uvicorn.run(app, host=s.voice_engine_host, port=s.voice_engine_port)
