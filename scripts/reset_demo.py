#!/usr/bin/env python3
"""Demo reset — removes all SIMULATED/DERIVED data for hero facilities.

Run this before re-running the demo scenario to start fresh.
"""
from __future__ import annotations

import sys
from pathlib import Path

# Make `backend` importable when run directly (same pattern as the other scripts).
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.app.db.session import SessionLocal  # noqa: E402
from scripts.run_demo_scenario import reset_demo  # noqa: E402


if __name__ == "__main__":
    db = SessionLocal()
    try:
        reset_demo(db)
        print("Demo reset complete.")
    finally:
        db.close()