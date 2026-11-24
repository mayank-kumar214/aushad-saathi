"""System router — health, connectivity, version, meta."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.db.session import get_db
from backend.app.integrations.redis import redis_ping_ok

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    """Liveness + dependency connectivity. Never throws a 500 on a bad check."""
    db_ok, redis_ok = False, False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        pass
    try:
        redis_ok = redis_ping_ok()
    except Exception:  # noqa: BLE001
        pass
    return {
        "status": "ok",
        "database": "up" if db_ok else "down",
        "redis": "up" if redis_ok else "down",
        "demo_mode": settings.demo_mode,
    }


@router.get("/info")
def info():
    return {
        "name": "Aushad Saathi",
        "version": "0.1.0",
        "ai_engine_url": settings.ai_engine_url or None,
        "voice_engine_url": settings.voice_engine_url or None,
        "public_backend_url": settings.public_backend_url or None,
    }