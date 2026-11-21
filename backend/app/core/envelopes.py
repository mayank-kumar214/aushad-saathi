"""Response envelopes + pagination helpers (code-standard: ``{data, meta}``)."""
from __future__ import annotations

from typing import Any, Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class Meta(BaseModel):
    total: int | None = None
    page: int | None = None
    per_page: int | None = None
    next_cursor: str | None = None


class ListEnvelope(BaseModel, Generic[T]):
    data: list[T]
    meta: Meta | None = None


class DataEnvelope(BaseModel, Generic[T]):
    data: T


class ErrorDetail(BaseModel):
    detail: str
    code: str | None = None
    source: str | None = None  # invariant #2: which subsystem produced the error


def ok(data: Any) -> dict[str, Any]:
    """Write envelope: ``{"ok": true, "data": {...}}`` (auth stays raw)."""
    return {"ok": True, "data": data}


def ok_list(
    data: list[Any], *, total: int | None = None, meta: dict[str, Any] | None = None
) -> dict[str, Any]:
    """List envelope: ``{"data": [...], "total": N, "meta": {...}}``.

    ``total`` lives at the top level as well as in ``meta`` so paginated
    clients can read it without unwrapping.
    """
    meta = dict(meta or {})
    meta.setdefault("total", total)
    return {"data": data, "total": total, "meta": meta}