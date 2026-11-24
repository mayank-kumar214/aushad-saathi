"""Federated learning endpoints — trigger Flower simulation, view rounds."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

router = APIRouter(prefix="/federated", tags=["federated"])


class RunFederatedRequest(BaseModel):
    num_rounds: int = 3
    num_clients: int = 5


class RunFederatedResponse(BaseModel):
    rounds: int
    clients: int
    results: list[dict]


@router.post("/run")
def run_federated(
    req: RunFederatedRequest,
    db: "Session" = Depends(get_db),
    current: CurrentUser = Depends(require_roles("state_officer", "national_policymaker")),
):
    """Trigger a federated learning simulation (manual loop, no Flower sim overhead)."""
    from ai_engine.federated import run_federated_manual
    from backend.app.db.session import SessionLocal

    def db_factory():
        return SessionLocal()

    result = run_federated_manual(db_factory, num_rounds=req.num_rounds, num_clients=req.num_clients)
    return ok(RunFederatedResponse(**result).model_dump())


@router.get("/rounds")
def list_rounds(
    limit: int = 20,
    db: "Session" = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    from backend.app.models import FederatedRound

    rounds = db.query(FederatedRound).order_by(FederatedRound.round_number.desc()).limit(limit).all()
    return ok_list([
        {
            "id": r.id,
            "round_number": r.round_number,
            "model_name": r.model_name,
            "strategy": r.strategy,
            "status": r.status.value,
            "clients_count": r.clients_count,
            "total_samples": r.total_samples,
            "global_metric": r.global_metric,
            "started_at": r.started_at.isoformat() if r.started_at else None,
            "finished_at": r.finished_at.isoformat() if r.finished_at else None,
        }
        for r in rounds
    ])


@router.get("/rounds/{round_id}")
def get_round(
    round_id: int,
    db: "Session" = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    from backend.app.models import FederatedRound, FederatedClient

    r = db.get(FederatedRound, round_id)
    if not r:
        raise HTTPException(404, "Round not found")

    clients = db.query(FederatedClient).filter(FederatedClient.round_id == round_id).all()
    return ok({
        "round": {
            "id": r.id,
            "round_number": r.round_number,
            "model_name": r.model_name,
            "strategy": r.strategy,
            "status": r.status.value,
            "model_aggregated_path": r.model_aggregated_path,
            "clients_count": r.clients_count,
            "total_samples": r.total_samples,
            "global_metric": r.global_metric,
            "metric_history_json": r.metric_history_json,
            "started_at": r.started_at.isoformat() if r.started_at else None,
            "finished_at": r.finished_at.isoformat() if r.finished_at else None,
        },
        "clients": [
            {
                "id": c.id,
                "client_slug": c.client_slug,
                "samples_count": c.samples_count,
                "local_metric": c.local_metric,
                "status": c.status.value,
                "weights_path": c.weights_path,
                "metrics_json": c.metrics_json,
            }
            for c in clients
        ],
    })