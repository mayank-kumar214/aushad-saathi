"""Aushad Saathi backend — FastAPI application factory.

Phase 3-4 deliverable: HTTP API + real-time WS layer. The Redis subscriber
starts in the lifespan so event fan-out is live as soon as the process boots.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import settings
from backend.app.routers import (
    ai,
    alerts,
    anomalies,
    auth,
    dashboards,
    districts,
    facilities,
    federated,
    forecasts,
    inventory,
    medicines,
    notifications,
    operational,
    system,
    transfers,
    voice,
    ws,
)
from backend.app.websocket.manager import manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Start the WebSocket fan-out subscriber (self-healing, never fatal).
    app.state.ws_task = None
    try:
        app.state.ws_task = manager.loop_run()
    except Exception:  # noqa: BLE001
        logger.warning("could not arm ws subscriber at startup; will retry in background")
    logger.info("Aushad Saathi backend online (demo_mode=%s)", settings.demo_mode)
    yield
    if app.state.ws_task:
        try:
            manager.stop_subscriber()
        except Exception:  # noqa: BLE001
            pass


app = FastAPI(
    title="Aushad Saathi",
    description="Predictive intelligence & redistribution for India's public health drug supply chain.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "https://localhost:3000",
    ]
    + ([settings.public_backend_url] if settings.public_backend_url else []),
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_V1 = "/api/v1"
for module in (auth, facilities, districts, medicines, inventory, operational,
               forecasts, alerts, anomalies, transfers, voice, notifications,
               dashboards, system, federated, ai):
    app.include_router(module.router, prefix=API_V1)

app.include_router(ws.router)  # /ws (no version prefix)


@app.get("/")
def root():
    return {"service": "Aushad Saathi backend", "docs": "/docs", "health": "/api/v1/system/health"}