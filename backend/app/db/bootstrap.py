"""Deployment bootstrap: guarantee a minimal seed if core tables are empty.

Called by the container command after `alembic upgrade head`. Idempotent —
it becomes a no-op once any core reference table has rows.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from backend.app.db.session import SessionLocal  # noqa: E402


def bootstrap() -> None:
    from scripts.seed_db import seed  # local import keeps module import-light

    with SessionLocal() as db:
        seed(db, force=False)


if __name__ == "__main__":
    bootstrap()