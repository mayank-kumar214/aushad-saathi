"""Base declarative class + shared mixins for all ORM models."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, BigInteger, DateTime, MetaData, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# Portable JSON: JSONB on Postgres (searchable), generic JSON everywhere else
# (SQLite in unit tests). Unit tests run against in-memory SQLite.
JsonType = JSON().with_variant(JSONB, "postgresql")

# Keep table names snake_case, and let SQLAlchemy manage FKs; never ask PG to
# STORE enum types (we use VARCHAR-backed SAEnum) so schema stays portable.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


def utcnow() -> datetime:
    """Aware UTC timestamp for every default."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class IdMixin:
    """Surrogate bigint PK shared by every row that references others."""

    id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )


class TimestampMixin:
    """Row life-cycle timestamps (UTC)."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(),
        nullable=False,
    )


def sa_enum(enum_cls, *, length: int = 32):
    """VARCHAR-backed SQLAlchemy Enum storing ``.value`` strings.

    ``native_enum=False`` keeps the schema portable across services and avoids
    PG enum-type migration pain; validation lives in Pydantic at the API edge.
    """
    from sqlalchemy import Enum as SAEnum

    return SAEnum(
        enum_cls,
        values_callable=lambda e: [m.value for m in e],
        native_enum=False,
        length=length,
        validate_strings=False,
    )