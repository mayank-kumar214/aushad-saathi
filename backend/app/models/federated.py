"""Federated learning (Flower) rounds + client contributions.

The AI engine simulates FedAvg across state-owned "clients"; weights only are
exchanged. All metrics here are computed, never fabricated.
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, JsonType, sa_enum
from backend.app.models.enums import RoundStatus


class FederatedRound(Base, IdMixin):
    __tablename__ = "federated_rounds"

    round_number: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    model_name: Mapped[str] = mapped_column(String(40), nullable=False, default="fedavg_linear")
    strategy: Mapped[str] = mapped_column(String(40), nullable=False, default="FedAvg")
    status: Mapped[RoundStatus] = mapped_column(
        sa_enum(RoundStatus, length=20), default=RoundStatus.STARTED, nullable=False
    )
    model_aggregated_path: Mapped[str | None] = mapped_column(String(400))
    clients_count: Mapped[int | None] = mapped_column(Integer)
    total_samples: Mapped[int | None] = mapped_column(Integer)
    global_metric: Mapped[float | None] = mapped_column(Float)  # FedAvg global MAE
    metric_history_json: Mapped[dict | None] = mapped_column(JsonType)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    clients: Mapped[list["FederatedClient"]] = relationship(back_populates="round_")


class FederatedClient(Base, IdMixin):
    __tablename__ = "federated_clients"

    round_id: Mapped[int] = mapped_column(
        ForeignKey("federated_rounds.id"), nullable=False, index=True
    )
    client_slug: Mapped[str] = mapped_column(String(40), nullable=False)  # state_code: <MH>
    samples_count: Mapped[int] = mapped_column(Integer, nullable=False)
    local_metric: Mapped[float | None] = mapped_column(Float)  # client MAE
    status: Mapped[RoundStatus] = mapped_column(
        sa_enum(RoundStatus, length=20), default=RoundStatus.STARTED, nullable=False
    )
    weights_path: Mapped[str | None] = mapped_column(String(400))
    metrics_json: Mapped[dict | None] = mapped_column(JsonType)

    round_: Mapped["FederatedRound"] = relationship(back_populates="clients")