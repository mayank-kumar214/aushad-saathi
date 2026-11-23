"""Aushad Saathi AI Engine — FastAPI microservice.

Endpoints (called by backend):
- POST /v1/forecast  → demand forecast per (facility, medicine)
- POST /v1/anomaly  → anomaly detection per (facility, medicine)
- POST /v1/optimize/transfers  → OR-Tools redistribution for a district
- POST /v1/retrain  → placeholder for nightly model retraining trigger
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ai_engine.config import get_settings
from ai_engine.forecasting import forecast_demand
from ai_engine.anomaly import detect_anomalies
from ai_engine.optimizer import solve_transfers
from backend.app.db.session import get_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Aushad Saathi AI Engine", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ForecastRequest(BaseModel):
    facility_id: int
    medicine_id: int
    horizon_days: int = 14


class AnomalyRequest(BaseModel):
    facility_id: int
    medicine_id: int
    lookback_days: int = 90
    contamination: float = 0.02


class OptimizeRequest(BaseModel):
    district_id: int
    horizon_days: int = 14
    max_distance_km: float = 80.0
    solver_time_limit: int = 30


class RetrainRequest(BaseModel):
    trigger: str = "scheduled"


@app.get("/health")
def health():
    return {"status": "ok", "service": "ai-engine"}


@app.post("/v1/forecast")
def api_forecast(req: ForecastRequest):
    db = next(get_db())
    try:
        results = forecast_demand(
            db, req.facility_id, req.medicine_id,
            horizon_days=req.horizon_days,
        )
        return {"predictions": results}
    finally:
        db.close()


@app.post("/v1/anomaly")
def api_anomaly(req: AnomalyRequest):
    db = next(get_db())
    try:
        anomalies = detect_anomalies(
            db, req.facility_id, req.medicine_id,
            contamination=req.contamination,
            lookback_days=req.lookback_days,
        )
        return {"anomalies": anomalies}
    finally:
        db.close()


@app.post("/v1/optimize/transfers")
def api_optimize(req: OptimizeRequest):
    db = next(get_db())
    try:
        proposals = solve_transfers(
            db, req.district_id,
            horizon_days=req.horizon_days,
            max_distance_km=req.max_distance_km,
            solver_time_limit=req.solver_time_limit,
        )
        return {"proposals": proposals}
    finally:
        db.close()


@app.post("/v1/retrain")
def api_retrain(req: RetrainRequest):
    # Placeholder: real retraining would re-fit models, persist, and log a RetrainingEvent.
    logger.info("retrain triggered: %s", req.trigger)
    return {
        "status": "accepted",
        "trigger": req.trigger,
        "note": "retraining runs async; check /health for model version updates",
    }


if __name__ == "__main__":
    import uvicorn
    s = get_settings()
    uvicorn.run(app, host=s.ai_engine_host, port=s.ai_engine_port)