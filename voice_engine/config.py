"""Voice Engine configuration — loads from .env."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Core infra (optional for standalone voice engine usage)
    database_url: str = ""
    redis_url: str = ""
    secret_key: str = ""

    # Voice Engine
    voice_engine_host: str = "0.0.0.0"
    voice_engine_port: int = 8002
    backend_url: str = "http://localhost:8000/api/v1"

    # STT
    whisper_model: str = "tiny"
    whisper_device: str = "cpu"  # or "cuda"

    # Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # TTS
    tts_voice_hi: str = "hi-IN-SwaraNeural"
    tts_voice_en: str = "en-IN-NeerjaNeural"


@lru_cache
def get_settings() -> Settings:
    return Settings()
