"""Drop every table in the app's Postgres schema so it can be re-migrated cleanly.

Use case: the hosted database drifted from the SQLAlchemy models (a pre-rewrite
schema was present in 11 tables). The clean fix is to drop everything and
re-run ``alembic upgrade head`` + ``seed`` + ``ingest`` so the live schema
exactly matches the current models.

DESTRUCTIVE — requires an explicit ``--yes-drop-all`` flag. It drops the two
legacy orphan tables (``phcs``, ``forecasts``) and ``alembic_version`` as well,
so Alembic restarts fresh on the next ``make migrate``.

Usage:
    python scripts/reset_schema.py --yes-drop-all
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from sqlalchemy import create_engine, text  # noqa: E402

from backend.app.config import settings  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--yes-drop-all", action="store_true",
                   help="acknowledge that ALL tables are dropped (required)")
    args = p.parse_args()
    if not args.yes_drop_all:
        sys.exit("Refusing: pass --yes-drop-all to confirm you want to drop every table.")

    engine = create_engine(
        settings.database_url,
        connect_args={
            **({"sslmode": settings.db_sslmode} if settings.db_sslmode and "sslmode" not in settings.database_url else {}),
            "prepare_threshold": None,
        },
    )
    with engine.begin() as conn:
        tables = [r[0] for r in conn.execute(text(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
        ))]
        if not tables:
            print("No tables to drop — schema is already empty.")
            return
        print(f"Dropping {len(tables)} table(s) in schema 'public': {tables}")
        for t in tables:
            conn.execute(text(f'DROP TABLE IF EXISTS "{t}" CASCADE'))
    engine.dispose()
    print("Done. Run `make migrate seed fetch-data` to rebuild from the current models.")


if __name__ == "__main__":
    main()