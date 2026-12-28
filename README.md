<!--
  SOCIAL PREVIEW
  ────────────────────────────────────────────────────
  Title:       Aushad Saathi — Predictive Public-Health Medicine Supply Network
  Description: Predictive intelligence, demand forecasting, anomaly detection, multilingual voice reporting, and OR-Tools stock redistribution for India's public-health drug supply chain.
  ────────────────────────────────────────────────────
-->

<h1 align="center">
  🩺 Aushad Saathi <sup><sub>v0.1.0</sub></sup>
</h1>

<p align="center">
  <b>Medicine Bridge — Predictive Public-Health Drug Supply Network</b><br>
  An intelligent supply-chain platform for India's PHCs, CHCs, and District Drug Warehouses.<br>
  Combines demand forecasting (StatsForecast), anomaly detection (Isolation Forest), inter-facility redistribution (OR-Tools), federated learning (Flower), and multilingual voice reporting (Gemini + faster-whisper).
</p>

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/frontend-Next.js%2016%20%7C%20React%2019-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js Frontend"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI Backend"></a>
  <a href="https://developers.google.com/optimization"><img src="https://img.shields.io/badge/AI-StatsForecast%20%7C%20OR--Tools-4285F4?style=flat-square&logo=python&logoColor=white" alt="AI Engine"></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/database-Supabase%20%7C%20Upstash-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Database and Cache"></a>
  <br>
  <img src="https://img.shields.io/badge/python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/license-MIT-success?style=flat-square" alt="MIT License">
</p>

---

## Table of Contents

- [Emoji Legend](#emoji-legend)
- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Configuration Reference](#configuration-reference)
- [API Endpoints](#api-endpoints)
- [License](#license)

---

## Emoji Legend

| Icon | Designation | Context in Aushad Saathi |
|------|-------------|--------------------------|
| 🩺 | Core Platform | Aushad Saathi public-health supply network |
| 📦 | Stock Ledger | Append-only facility inventory & balance deltas |
| 📈 | Forecasting | StatsForecast 14–90 day demand & stockout risk |
| 🚚 | Redistribution | OR-Tools MILP inter-facility transfer planning |
| 🔍 | Anomalies | Isolation Forest demand-spike & stock-drop alerts |
| 🎙️ | Voice Engine | Multilingual reporting (Hindi, Marathi, English) |
| 🤝 | Federated AI | Flower FedAvg model aggregation across facilities |

---

## Overview

**Aushad Saathi** (*Medicine Bridge*) is a predictive intelligence and stock-redistribution layer designed to sit above existing public-health logistics systems (such as e-Aushadhi / DVDMS) across India's network of PHCs, CHCs, and District Drug Warehouses. Instead of reacting after essential drugs expire in one clinic while another clinic runs out, Aushad Saathi forecasts local consumption, surfaces early stockout alerts, proposes distance-aware transfers, and lets frontline workers report stock updates by voice.

Every stock level is computed from an **append-only `stock_ledger`** (`SUM(delta)` rather than mutable balance overwrites), and records carry explicit provenance labels (`OFFICIAL`, `REFERENCE_SEED`, `DERIVED`, `OPERATIONAL`, `SIMULATED`) so official reference datasets, live frontline entries, AI-derived projections, and the Nagpur dengue demo scenario remain clearly separated. For screen-by-screen instructions, see [USER_GUIDE.md](USER_GUIDE.md); for Vercel + Render hosting instructions, see [DEPLOYMENT.md](DEPLOYMENT.md).

---

## Features

- **Probabilistic Demand Forecasting:** `StatsForecast` ensemble (`AutoETS`, `AutoARIMA`, `SeasonalNaive`) computes `q10`/`q50`/`q90` daily demand predictions, stockout risk percentages, and projected runout dates.
- **Automated Redistribution Optimizer:** Google OR-Tools solver (`SCIP`/`CBC`) balances surplus warehouse inventory against facility deficits within distance constraints (`PROPOSED → APPROVED → DISPATCHED → IN_TRANSIT → DELIVERED`).
- **Anomaly Detection:** `IsolationForest` combined with rolling Z-scores flags abnormal demand spikes (`DEMAND_SPIKE`) and unexpected stock drops (`STOCK_DROP`).
- **Multilingual Voice Reporting:** Frontline ASHA workers and pharmacists speak updates in Hindi, Marathi, or English; Gemini multimodal audio (with `faster-whisper` CPU fallback) transcribes speech, extracts structured medicine quantities, and returns spoken confirmation via `edge-tts` / `gTTS`.
- **Federated Learning Simulation:** Flower (`flwr`) `FedAvg` rounds train local demand models across PHC nodes and aggregate model weights without centralizing raw facility logs.
- **Append-Only Ledger & Provenance:** Every receipt, dispense, adjustment, and delivered transfer appends an immutable delta row tagged with its provenance source.
- **Role-Scoped Interface & Standalone Preview:** 18-route Next.js 16 web app with Leaflet geospatial facility maps, Recharts forecast fan charts, WebSocket push updates, and a built-in `/api/v1` demo store fallback for zero-backend previews.

---

## Architecture

Aushad Saathi runs as four modular services backed by hosted PostgreSQL and Redis:

```text
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │                        AUSHAD SAATHI DATA FLOW                               │
 ├──────────────────────────────────────────────────────────────────────────────┤
 │                                                                              │
 │  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                  │
 │  │  Next.js UI  │────▶│  FastAPI API │────▶│  AI Engine   │  StatsForecast   │
 │  │  (Port 3000) │◀────│  (Port 8000) │◀────│  (Port 8001) │  OR-Tools / Flwr │
 │  └──────┬───────┘     └──────┬───────┘     └──────────────┘                  │
 │         │                    │                                               │
 │         │ WS / REST          ├────────────▶┌──────────────┐                  │
 │         │                    │             │ Voice Engine │  Gemini / Whisper│
 │         ▼                    ▼             │  (Port 8002) │  edge-tts / gTTS │
 │   Built-in Demo       Supabase Postgres    └──────────────┘                  │
 │   API Fallback        & Upstash Redis                                        │
 └──────────────────────────────────────────────────────────────────────────────┘
```

### 1. Frontend (`/frontend`)
A Next.js 16 (App Router) and React 19 application styled with Tailwind CSS v4 and shadcn/ui. It renders role-scoped dashboards, Leaflet facility maps, Recharts forecast fan charts, voice recording controls, and includes an embedded demo API (`/app/api/v1/[...slug]/route.ts`) when `BACKEND_PROXY_TARGET` is not set.

### 2. Core Backend (`/backend`)
A FastAPI + SQLAlchemy 2.0 service that owns the PostgreSQL schema (via Alembic migrations), enforces JWT + RBAC access scopes (`asha`, `pharmacist`, `district_officer`, `state_officer`, `national_policymaker`), maintains the append-only stock ledger, and fans out real-time WebSocket events over Redis pub/sub.

### 3. AI Engine (`/ai_engine`)
A FastAPI microservice dedicated to heavy statistical and optimization workloads: `StatsForecast` demand projections, `IsolationForest` anomaly detection, OR-Tools redistribution planning, and `flwr` federated averaging simulations.

### 4. Voice Engine (`/voice_engine`)
A FastAPI audio pipeline combining Gemini multimodal transcription (with `faster-whisper` CPU fallback), structured stock-report extraction (with rule-based regex fallback), and neural text-to-speech (`edge-tts` / `gTTS`).

### 5. Data & CLI Scripts (`/scripts`, `/data`)
Utility scripts to seed reference catalogues (`seed_db.py`), ingest Kaggle / data.gov.in / NLEM datasets (`ingest_data.py`), and generate or reset the 12-month Nagpur dengue outbreak demo scenario (`run_demo_scenario.py`, `reset_demo.py`).

---

## Tech Stack

| Component | Technology | Function |
|-----------|-----------|----------|
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS v4 | Role-scoped dashboards, forms, and standalone demo API |
| **Maps & Charts** | Leaflet, React-Leaflet, Recharts | Geospatial facility maps and probabilistic forecast charts |
| **State & Data** | TanStack Query, Zustand | Server-state caching, mutations, and lightweight UI state |
| **Core API** | FastAPI, SQLAlchemy 2.0, Alembic, PyJWT | REST `/api/v1/*`, WebSocket `/ws`, RBAC, append-only ledger |
| **Database & Cache** | Supabase (PostgreSQL), Upstash (Redis) | Relational persistence and pub/sub WebSocket event fan-out |
| **AI & Optimization** | StatsForecast, OR-Tools, scikit-learn, Flower | Demand forecasting, transfer MIP optimization, anomaly & FL |
| **Voice AI** | google-genai (Gemini), faster-whisper, edge-tts, gTTS | Multilingual STT, structured NLU extraction, and TTS audio |

---

## Quick Start

### Prerequisites
- **Python 3.11+** (`3.12` recommended)
- **Bun 1.0+** (for the Next.js frontend)
- **Supabase** PostgreSQL URL and **Upstash** Redis TLS URL (for full-stack mode)
- Optional keys: `GEMINI_API_KEY` (voice STT/NLU), `KAGGLE_USERNAME` & `KAGGLE_KEY` / `DATA_GOV_IN_API_KEY` (data ingestion)

### Option 1: Using `make` (Git Bash / WSL / macOS / Linux)

```bash
# 1. Clone the repository
git clone <repo-url> && cd Aushad-Saathi

# 2. Install Python (.venv) and frontend (bun) dependencies
make install

# 3. Configure environment variables
cp .env.example .env    # fill in DATABASE_URL, REDIS_URL, SECRET_KEY, GEMINI_API_KEY

# 4. Run migrations and seed reference data + demo users
make migrate seed

# 5. (Optional) Ingest Kaggle / OGD / NLEM data & run the Nagpur dengue demo scenario
make fetch-data
make demo-scenario

# 6. Start all 4 services (backend :8000, ai-engine :8001, voice-engine :8002, frontend :3000)
make demo
```

### Option 2: Manual Setup (Windows PowerShell)

```powershell
# 1. Create shared virtual environment and install dependencies
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend; bun install; cd ..

# 2. Copy and fill .env, then migrate & seed
Copy-Item .env.example .env
cd backend; ..\.venv\Scripts\python.exe -m alembic upgrade head; cd ..
.\.venv\Scripts\python.exe scripts/seed_db.py
.\.venv\Scripts\python.exe scripts/run_demo_scenario.py --force

# 3. Start each service in a separate terminal
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
.\.venv\Scripts\python.exe -m uvicorn ai_engine.main:app --reload --port 8001
.\.venv\Scripts\python.exe -m uvicorn voice_engine.main:app --reload --port 8002
cd frontend; bun dev
```

> **Quick UI-only preview:** If you only want to explore the UI without Python, Supabase, or Redis, run `cd frontend && bun install && bun dev`. The built-in Next.js demo store serves all routes at `http://localhost:3000`.

### Demo Accounts

All seeded accounts share the demo password `demo1234` (also selectable with one click on `/login`):

| Role | Username | Scope |
|------|----------|-------|
| **ASHA Worker** | `asha.nagpur` | PHC Kheda · Frontline voice reporting |
| **PHC Pharmacist** | `pharmacist.kheda` | PHC Kheda · Dispensary |
| **PHC Pharmacist** | `pharmacist.malhar` | PHC Malhar · Dispensary |
| **District Officer** | `officer.nagpur` | Nagpur District |
| **State Officer** | `officer.state` | Maharashtra State |
| **National Policymaker** | `policymaker.national` | National Oversight |

---

## Configuration Reference

### Environment Variables

**Core Backend & Shared (`.env`)**
- `DATABASE_URL`: PostgreSQL connection string (`postgresql+psycopg://...`, Supabase PgBouncer pooler port `6543`)
- `DATABASE_URL_ALEMBIC`: Optional direct PostgreSQL URL override for Alembic migrations
- `REDIS_URL`: Upstash Redis TLS URL (`rediss://default:<token>@<endpoint>.upstash.io:6379`)
- `SECRET_KEY`: Secret string used to sign JWT access tokens
- `ACCESS_TOKEN_EXPIRE_MINUTES`: JWT lifetime in minutes (default `480`)
- `DEMO_MODE`: Enables demo behaviors (`true` / `false`)
- `ENVIRONMENT`: Runtime environment (`development` / `production`)
- `AI_ENGINE_URL`: Downstream AI Engine URL (default `http://localhost:8001`)
- `VOICE_ENGINE_URL`: Downstream Voice Engine URL (default `http://localhost:8002`)
- `PUBLIC_BACKEND_URL`: Public backend URL added to CORS origins in production

**AI Engine (`.env`)**
- `FORECAST_HORIZON_DAYS`: Default forecast window in days (default `14`)
- `SEASON_LENGTH`: Seasonality period for `StatsForecast` models (default `7`)

**Voice Engine (`.env`)**
- `GEMINI_API_KEY`: Google Gemini API key for multimodal STT and NLU extraction
- `GEMINI_MODEL`: Primary Gemini model override (default `gemini-3.5-flash-lite`)
- `WHISPER_MODEL` / `WHISPER_DEVICE` / `WHISPER_COMPUTE_TYPE`: Local `faster-whisper` fallback configuration (`tiny` / `cpu` / `int8`)
- `TTS_VOICE_EN` / `TTS_VOICE_HI` / `TTS_VOICE_MR`: Neural voice names for `edge-tts`

**Data Ingestion (`.env`, optional)**
- `KAGGLE_USERNAME` / `KAGGLE_KEY`: Kaggle API credentials used by `scripts/ingest_data.py`
- `DATA_GOV_IN_API_KEY`: Open Government Data (OGD) API key

**Frontend (`frontend/.env.local` or hosting platform)**
- `BACKEND_PROXY_TARGET`: External FastAPI base URL to proxy `/api/*` and `/ws/*` (leave unset to use the built-in Next.js demo API)
- `NEXT_PUBLIC_API_BASE`: Frontend API prefix override (default `/api/v1`)
- `NEXT_PUBLIC_VOICE_ENGINE_URL`: Voice Engine URL used by the standalone Next.js API route when proxying voice requests

---

## API Endpoints

### Core Backend (`http://localhost:8000`)
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`: Authentication and profile management.
- `GET /api/v1/dashboards/overview`, `GET /api/v1/dashboards/stock-heat`, `GET /api/v1/dashboards/trends`: Scoped KPIs and supply health metrics.
- `GET /api/v1/facilities`, `GET /api/v1/facilities/{facility_id}`, `GET /api/v1/districts`, `GET /api/v1/medicines`: Facility hierarchy and NLEM formulary.
- `GET /api/v1/inventory/balances`, `GET /api/v1/inventory/history`, `POST /api/v1/inventory/movement`: Append-only stock ledger queries and movements.
- `GET /api/v1/transfers`, `POST /api/v1/transfers`, `POST /api/v1/transfers/{transfer_id}/{action}`: Redistribution workflow (`approve`, `dispatch`, `in_transit`, `deliver`, `reject`, `cancel`).
- `POST /api/v1/forecasts/runs`, `GET /api/v1/forecasts/runs`, `GET /api/v1/forecasts/runs/{run_id}/predictions`: Demand forecast runs and quantile predictions.
- `GET /api/v1/alerts`, `PATCH /api/v1/alerts/{alert_id}/status`, `GET /api/v1/anomalies`, `PATCH /api/v1/anomalies/{anomaly_id}/status`: Stock alerts and AI-detected anomalies.
- `POST /api/v1/ai/optimize/transfers`, `POST /api/v1/ai/extract`: On-demand OR-Tools optimization and text extraction.
- `POST /api/v1/voice/submit`, `GET /api/v1/voice/requests`, `POST /api/v1/voice/requests`, `GET /api/v1/voice/health`: Voice stock report ingestion and shortage requests.
- `POST /api/v1/federated/run`, `GET /api/v1/federated/rounds`, `GET /api/v1/federated/rounds/{round_id}`: Flower federated simulation runs and metrics.
- `GET /api/v1/operational/{footfall|staff|beds}`, `POST /api/v1/operational/{footfall|staff|beds}`: Facility footfall, staff attendance, and bed status.
- `GET /api/v1/notifications`, `POST /api/v1/notifications/{notif_id}/read`, `GET /api/v1/system/health`, `WS /ws`: Notifications, health checks, and real-time updates.

### AI Engine (`http://localhost:8001`)
- `GET /health`: Service health check.
- `POST /v1/forecast`: Run `StatsForecast` demand predictions for a `(facility_id, medicine_id)` pair.
- `POST /v1/anomaly`: Run `IsolationForest` anomaly detection on dispense history.
- `POST /v1/optimize/transfers`: Run OR-Tools district redistribution optimization.
- `POST /v1/retrain`: Trigger asynchronous model retraining.

### Voice Engine (`http://localhost:8002`)
- `GET /health`: Service health check and Gemini configuration status.
- `POST /v1/process`: Full voice pipeline (STT → NLU extraction → TTS audio confirmation).
- `POST /v1/stt`: Speech-to-text transcription from base64 audio.
- `POST /v1/extract`: Structured medicine/quantity extraction from transcript text.
- `POST /v1/tts`, `GET /v1/tts/file/{filename}`: Speech synthesis and generated MP3 retrieval.

---

## License

MIT License

Copyright (c) 2026 Aushad Saathi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
