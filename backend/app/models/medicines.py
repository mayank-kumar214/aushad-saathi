"""Medicine catalogue — NLEM subset with criticality + reorder defaults."""
from __future__ import annotations

from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.models.base import Base, IdMixin, sa_enum
from backend.app.models.enums import Criticality


class Medicine(Base, IdMixin):
    __tablename__ = "medicines"

    medicine_code: Mapped[str] = mapped_column(
        String(24), unique=True, nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)  # tablet/sachet/via/bottle/...
    criticality: Mapped[Criticality] = mapped_column(
        sa_enum(Criticality, length=12), nullable=False, default=Criticality.MEDIUM, index=True
    )
    # Default economic-order triggers; per-facility overrides can narrow them.
    reorder_threshold: Mapped[int] = mapped_column(Integer, nullable=False)
    minimum_buffer_days: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    source: Mapped[str] = mapped_column(String(200), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(300))
    nlem_year: Mapped[str | None] = mapped_column(String(8))