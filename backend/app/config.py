"""Runtime configuration for the backend service.

Values come from environment variables (loaded via pydantic-settings), which
the Makefile injects from ``.env``. Never hard-code secrets here.

Hosted infra (free tier) is expected:
  * PostgreSQL -> Supabase   (DATABASE_URL via the PgBouncer pooler, port 6543)
  * Redis      -> Upstash    (REDIS_URL via ``rediss://`` TLS endpoint)
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_REPO_ROOT / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Core
    app_name: str = "Aushadhi Setu API"
    environment: str = "development"
    debug: bool = True

    # ── Database (Supabase / hosted Postgres) ─────────────────────────────
    # Postgres URI with the ``+psycopg`` driver. For Supabase use the
    # "Connection pooling" (Transaction/Session) URI:
    #   postgresql+psycopg://postgres.<ref>:<pw>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
    database_url: str = "postgresql+psycopg://aushadhi:aushadhi_dev@localhost:5432/aushadhi_setu"

    # Keep pools small for Supabase free tier; recycle to survive idle expiry.
    db_pool_size: int = 5
    db_max_overflow: int = 5
    db_pool_recycle: int = 300
    # Optional: applied as a libpq connect_arg when the URL has no sslmode.
    db_sslmode: str | None = "require"

    # ── Redis (Upstash / hosted Redis) ────────────────────────────────────
    # TLS endpoint from Upstash:  rediss://default:<token>@<endpoint>.upstash.io
    redis_url: str = "redis://localhost:6379/0"
    # Upstash REST API complements (used by external triggers/demos only).
    upstash_redis_rest_url: str | None = None
    upstash_redis_rest_token: str | None = None

    # ── Auth ──────────────────────────────────────────────────────────────
    secret_key: str = "change-me-to-a-long-random-string"
    access_token_expire_minutes: int = 480
    demo_mode: bool = True

    # ── Downstream engines ────────────────────────────────────────────────
    ai_engine_url: str = "http://localhost:8001"
    voice_engine_url: str = "http://localhost:8002"

    # Public base URL for the deployed backend, used by the nightly-retrain
    # GitHub Action to trigger scheduled model refreshes (free cron scheduler).
    public_backend_url: str | None = None

    @property
    def alembic_url(self) -> str:
        """URL for Alembic. Keeps the ``+psycopg`` driver token so the migration
        engine uses psycopg 3 (psycopg2 is not a dependency)."""
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()