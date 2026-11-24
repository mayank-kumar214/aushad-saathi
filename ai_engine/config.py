"""AI Engine configuration — loads from the same .env as the backend."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Core infra
    database_url: str
    redis_url: str
    secret_key: str

    # AI Engine
    ai_engine_host: str = "0.0.0.0"
    ai_engine_port: int = 8001
    backend_url: str = "http://localhost:8000/api/v1"

    # Forecasting
    forecast_horizon_days: int = 14
    season_length: int = 7
    min_history_points: int = 28

    # OR-Tools redistribution
    solver_time_limit_seconds: int = 30
    max_transfer_distance_km: float = 80.0

    # Anomaly detection
    contamination: float = 0.02

    # Retraining
    retrain_cron: str = "17 2 * * *"  # 02:17 UTC daily


@lru_cache
def get_settings() -> Settings:
    return Settings()