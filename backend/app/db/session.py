"""SQLAlchemy engine + session factory + FastAPI dependency.

Single synchronous engine (psycopg 3) pointed at hosted PostgreSQL (Supabase
free tier via the PgBouncer pooler). The backend is the only PostgreSQL writer
in the system; connection pools stay small to fit the free tier.
"""
from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from backend.app.config import settings
from backend.app.models.base import Base  # noqa: F401  (re-export for tooling)

_connect_args: dict[str, object] = {}
# If the URL already carries ?sslmode=... leave it alone; otherwise apply the
# configured default so hosted endpoints (Supabase) connect over TLS by default
# while local dev with plain URLs still works.
if settings.db_sslmode and "sslmode" not in settings.database_url:
    _connect_args["sslmode"] = settings.db_sslmode
# psycopg 3 + PgBouncer: server-side prepared statements leak across pooled
# connections and produce "DuplicatePreparedStatement"; disable auto-prepare.
_connect_args["prepare_threshold"] = None

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
    pool_recycle=settings.db_pool_recycle,
    connect_args=_connect_args,  # empty dict = no extra args
    # Keep UTC in-app timestamps honest; psycopg handles timestamptz natively.
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a request-scoped session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()