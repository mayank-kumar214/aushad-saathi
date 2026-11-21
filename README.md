# Aushadhi Setu — Medicine Bridge 🩺💊

> Predictive intelligence and redistribution for India's public-health drug
> supply chain.

👉 **Looking for quick startup instructions? See [QUICKSTART.md](file:///d:/Desktop/Aushadhi-Setu-master/QUICKSTART.md).**

India has ~200,000 public health facilities — PHCs, CHCs, drug warehouses — that
serve 1.4 billion people. Medicines expire in one facility while the facility
30 km away has a critical stockout. There is no predictive intelligence, no
automated redistribution, and ASHA workers still report stock levels on paper.

**Aushadhi Setu** ("medicine bridge") sits above existing systems such as
e-Aushadhi / DVDMS and gives district officers, state programme managers, and
national policymakers the tools to **detect shortages before they happen**,
understand why demand is changing, **rebalance surplus stock** between facilities,
and take stock reports **by voice** in Hindi / Marathi / English.

Every number you see is computed from real data — official reference datasets
(Kaggle + data.gov.in OGD + NLEM 2022), an append-only stock ledger, and
statistical models (StatsForecast, scikit-learn, OR-Tools). No mock dashboards.

---

## Why this exists

| Problem | Aushadhi Setu's answer |
| ------- | ---------------------- |
| 20–40% stockout rate at PHCs across India | 30/60/90-day demand forecasting (StatsForecast) flags shortages before they happen |
| Medicines expire while nearby facilities run out | OR-Tools redistribution planner proposes inter-facility transfers to balance stock |
| Theft and spoilage go undetected | Anomaly detection on stock ledger patterns (sudden spikes, unexplained drops) |
| Paper-based stock reporting, delayed by weeks | Voice reporting — ASHA workers speak in Hindi/Marathi, faster-whisper transcribes, Gemini extracts structured data |
| No visibility across the supply chain | Real-time dashboard with map view, alerts, and stock-heat indicators |
| Data silos between states | Federated learning (Flower) aggregates demand models across states without sharing patient data |

---

## How it works — end to end

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1. DATA INGESTION                                                   │
│    Kaggle (19,940 facilities) + NLEM (50 medicines) + OGD           │
│    → scripts/ingest_data.py → date-stamped parquet → PostgreSQL     │
├─────────────────────────────────────────────────────────────────────┤
│ 2. REFERENCE SEEDING                                                │
│    India's 36 states/UTs → 740+ districts → facility hierarchy      │
│    NLEM medicine catalogue with criticality ratings                  │
│    6 demo user accounts (pharmacist → national policymaker)          │
│    → scripts/seed_db.py → REFERENCE_SEED rows in DB                 │
├─────────────────────────────────────────────────────────────────────┤
│ 3. LIVE OPERATIONS                                                  │
│    Pharmacists log stock movements (dispense / receive / transfer)  │
│    ASHA workers report by voice → STT → extraction → ledger         │
│    Every change is an append-only stock_ledger entry                 │
│    Current stock = SUM of all deltas (never overwritten)            │
├─────────────────────────────────────────────────────────────────────┤
│ 4. AI INTELLIGENCE                                                  │
│    StatsForecast → 30/60/90-day demand predictions per facility     │
│    Anomaly detector → flags theft, spoilage, sudden demand spikes   │
│    OR-Tools optimizer → plans redistribution transfers               │
│    Flower federated → aggregates models across states (weights only)│
├─────────────────────────────────────────────────────────────────────┤
│ 5. DECISION SUPPORT                                                 │
│    Dashboard shows KPIs per role                                    │
│    Alerts fire when stock ≤ reorder threshold                       │
│    Transfer proposals ready for district officer approval            │
│    Map view shows geospatial stock health across the network        │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Architecture

```
 browser (Next.js 16, port 3000)
    │  REST /api/v1/*  +  WebSocket live updates
    ▼
 FastAPI backend (port 8000)  ──── PostgreSQL (Supabase, port 6543)
    │                                    │
    │  HTTP calls                   Redis (Upstash, TLS)
    ▼                                    │
 ┌──────────────┐  ┌──────────────┐      │  pub/sub for
 │  AI Engine   │  │ Voice Engine │      │  WebSocket fan-out
 │  (port 8001) │  │ (port 8002)  │      │
 │              │  │              │      │
 │ StatsForecast│  │ faster-whisper│     │
 │ OR-Tools     │  │ Gemini NLU   │      │
 │ scikit-learn │  │ edge-tts     │      │
 │ Flower       │  │              │      │
 └──────────────┘  └──────────────┘      │
                                         │
 GitHub Actions cron (.github/workflows/) │
 → nightly model retrain against backend  │
```

| Layer | Technology | Role |
| ----- | ---------- | ---- |
| Frontend | Next.js 16 + TypeScript + Tailwind v4 + shadcn/ui | 16-route SPA, mobile-first PHC shell + desktop command centre |
| Maps | Leaflet + react-leaflet + MarkerCluster | Geospatial facility view with clustering, heatmaps, popups |
| Charts | Recharts | Forecast, demand, stock-heat, federated-MAE charts |
| Data fetching | TanStack Query + native fetch | Server-state caching, WebSocket incremental updates |
| Client state | Zustand | Global auth/role, live event badges |
| Backend API | Python 3.12 + FastAPI | REST `/api/v1/*`, JWT RBAC, WebSocket, audit logging |
| ORM / Migrations | SQLAlchemy 2.0 + Alembic | All DB models + schema migrations |
| Database | PostgreSQL 15+ on **Supabase** (free tier) | Source of truth: ledger, snapshots, forecasts, alerts |
| Queue/Cache | Redis on **Upstash** (free tier, `rediss://`) | Pub/sub for WebSocket fan-out; ephemeral cache |
| AI engine | StatsForecast 2.1 + OR-Tools + scikit-learn + Flower | Forecast, anomaly, redistribution, federated simulation |
| Voice engine | faster-whisper + google-genai + edge-tts | STT → NLU extraction → TTS |
| Background jobs | GitHub Actions cron (free) | Nightly model retrain, data ingestion |

---

## The data model — provenance system

Every database record carries a **provenance label** that tells you exactly what
the data is and where it came from. This is how we keep the system honest.

### The five labels

| Label | What it means | Examples |
| ----- | ------------- | -------- |
| **OFFICIAL** | Downloaded from a real government or open-source dataset | 19,940 facilities from Kaggle; 50 medicines from NLEM 2022 |
| **REFERENCE_SEED** | Structural scaffolding the platform needs to boot — India's actual administrative hierarchy and medicine catalogue | States, districts, baseline medicine rows, 6 demo user accounts |
| **DERIVED** | Computed from real inputs by the AI engine at runtime | Demand forecasts, anomaly scores, OR-Tools redistribution plans |
| **OPERATIONAL** | Written by the live system during actual use | Appended stock ledger entries (manual dispenses, voice submissions) |
| **SIMULATED** | Demo-only data that tells a fictional story — clearly labelled in the UI | 12-month dengue scenario history, demo footfall/bed/staff logs |

### Why REFERENCE_SEED exists

India's PHC hierarchy (states → districts → blocks → facilities) and the NLEM
medicine list are **reference data that never change at runtime**. They are loaded
once via `make seed` and serve as the structural backbone everything else joins
against. This is not "fake" data — it is a snapshot of India's actual
administrative hierarchy and the official National List of Essential Medicines
2022.

### How the layers stack

```
REFERENCE_SEED   loaded once, structural backbone, never modified at runtime
       ↑
OFFICIAL         Kaggle / NLEM / OGD — refreshed periodically via make fetch-data
       ↑
DERIVED          AI engine computes forecasts, anomalies, optimisations in real time
       ↑
OPERATIONAL      Users add stock via form / voice — append-only ledger, never overwritten
       ↑
SIMULATED        Demo scenario — uses real production code paths but tells a
                 fictional story; wiped by make demo-reset
```

**Critical invariant**: `make demo-reset` only deletes `SIMULATED` / `DERIVED`
rows for three hero facilities. `OFFICIAL` and `REFERENCE_SEED` rows are never
touched. A second `make demo-scenario` run is blocked by the double-run guard
(pass `--force` to wipe + rebuild cleanly).

---

## The demo scenario — Nagpur dengue outbreak

The demo scenario tells a realistic story: a dengue outbreak hits Nagpur in July
2026, spiking demand for paracetamol, ORS, salbutamol, and antibiotics at two
PHCs while the district warehouse tries to keep up.

### What it generates

1. **12 months of stock ledger history** (Sep 2025 → Aug 2026) for 3 facilities:
   - `MH-13-PHC-036` — Primary Health Centre Kheda
   - `MH-13-PHC-040` — Primary Health Centre Malhar
   - `MH-13-DW-000` — Drug Warehouse Nagpur
2. **Dengue spike** (July 8–28 2026): 4× normal demand for paracetamol, ORS,
   normal saline, salbutamol at both PHCs
3. **Weekly seasonality**, weekend dips, resupply schedules (DW every 14 days,
   PHCs every 21 days)
4. **AI pipeline execution**: forecast → anomaly detection → OR-Tools
   redistribution → transfer proposals → stock alerts

### Why it exists

The demo scenario exercises **real production code paths** — `post_movement`,
`forecast_demand`, `detect_anomalies`, `solve_transfers`, `run_stock_alert_pass`.
It is not a parallel fake implementation. After `make demo-scenario`, the
database contains the same data structure as a live system that has been running
for 12 months.

### Running and resetting

```bash
make demo-scenario    # seed 12mo history + run AI pipeline (refuses if data exists)
make demo-reset       # wipe SIMULATED/DERIVED data for the 3 hero facilities
make demo-scenario --force   # wipe + rebuild in one step
```

---

## Project structure

```
aushadhi-setu/
├── frontend/                 Next.js 16 SPA — 16 routes
│   ├── app/
│   │   ├── login/            Role selection (Pharmacist → National)
│   │   ├── dashboard/        Role-specific KPIs, alerts, activity feed
│   │   ├── facilities/       Filterable facility list with details dialog
│   │   ├── inventory/        Stock balances, movements, low-stock alerts
│   │   ├── transfers/        Transfer proposals, approval workflow
│   │   ├── forecasts/        30/60/90-day demand forecasts with confidence
│   │   ├── anomalies/        Detected anomalies (theft, expiry, spikes)
│   │   ├── alerts/           Active/resolved stock alerts
│   │   ├── notifications/    Notification centre
│   │   ├── operational/      Daily footfall, bed occupancy, staff attendance
│   │   ├── map/              Geospatial facility view (Leaflet, clustering)
│   │   ├── medicines/        NLEM catalogue with criticality
│   │   ├── model/            Federated model versions, MAE metrics
│   │   ├── voice/            Voice stock report submission
│   │   ├── federated/        Flower round history, client participation
│   │   └── settings/         System configuration, data source status
│   ├── components/
│   │   ├── layout/           AppShell (sidebar, topbar, role nav)
│   │   ├── ui/               shadcn/ui primitives (Button, Card, Badge, ...)
│   │   ├── charts/           Stock heat chart (Recharts)
│   │   └── map-view.tsx      Leaflet map with clustering + heatmap
│   └── lib/                  Utilities (cn helper)
│
├── backend/                  FastAPI core API — sole owner of PostgreSQL
│   ├── app/
│   │   ├── core/             Auth (JWT + RBAC), security (PBKDF2), audit, envelopes
│   │   ├── models/           SQLAlchemy 2.0 ORM (hierarchy, inventory, intelligence, logistics)
│   │   ├── routers/          Route handlers (facilities, inventory, dashboards, alerts, ...)
│   │   ├── schemas/          Pydantic v2 request/response contracts
│   │   ├── services/         Business logic (stock ledger, alerts, transfers)
│   │   ├── websocket/        WebSocket publisher (Redis pub/sub fan-out)
│   │   ├── integrations/     Redis client (Upstash TLS)
│   │   └── db/               Session factory, engine
│   └── alembic/              Database migrations
│
├── ai_engine/                FastAPI ML service
│   ├── main.py               Endpoints: /forecast, /anomaly, /optimize/transfers, /retrain
│   ├── forecasting.py        StatsForecast demand prediction (ETS, AutoARIMA)
│   ├── anomaly.py            Isolation Forest + Z-score anomaly detection
│   ├── optimizer.py          OR-Tools vehicle routing for redistribution
│   ├── federated.py          Flower FedAvg simulation
│   └── config.py             Model hyperparameters, paths
│
├── voice_engine/             FastAPI audio service
│   ├── main.py               Endpoints: /transcribe, /extract, /tts
│   ├── stt.py                faster-whisper speech-to-text
│   ├── extraction.py         Gemini NLU extraction (+ rule-based fallback)
│   ├── tts.py                edge-tts + gTTS text-to-speech
│   ├── sample_audio/         Demo audio clips
│   └── config.py             Model paths, language config
│
├── scripts/                  CLI tools (run via .venv)
│   ├── ingest_data.py        Kaggle + OGD + NLEM fetch → parquet → DB
│   ├── seed_db.py            Reference CSVs → DB + demo users
│   ├── run_demo_scenario.py  12mo dengue scenario + AI pipeline
│   ├── reset_demo.py         Wipe SIMULATED/DERIVED data
│   ├── reset_schema.py       Drop all tables + re-migrate
│   └── requirements.txt      Script-specific Python deps
│
├── data/
│   ├── processed/            Curated CSVs (committed) + parquet (gitignored)
│   │   ├── medicines.csv     NLEM medicine catalogue (committed)
│   │   ├── phcs.csv          PHC reference seed (committed)
│   │   └── district_population.csv  District population estimates (committed)
│   └── raw/                  Downloaded datasets (gitignored, regenerable)
│
├── context/                  Architecture docs, code standards, progress tracker
├── .github/workflows/        Nightly retrain cron (GitHub Actions)
├── Makefile                  All build/run targets
├── pyproject.toml            Python project metadata
└── .env.example              Template for Supabase, Upstash, Gemini, Kaggle, OGD keys
```

---

## Quick start

### Prerequisites

- **Python 3.12+** and **Bun** (for the frontend)
- A **Supabase** project (PostgreSQL) — free tier works
- An **Upstash** project (Redis) — free tier works
- API keys: `GEMINI_API_KEY`, Kaggle credentials (`KAGGLE_USERNAME` / `KAGGLE_KEY`)
- `make` (Git Bash on Windows, or WSL / macOS / Linux)

### Setup

```bash
# 1. Clone and enter the repo
git clone <repo-url> && cd aushadhi-setu

# 2. Create the shared venv + install everything
make install

# 3. Fill in your hosted-service credentials
cp -n .env.example .env    # then edit .env with real values

# 4. Migrate the database schema + seed reference data
make migrate seed

# 5. Fetch real facility + medicine data from Kaggle + NLEM
make fetch-data

# 6. Start the full stack
make demo                 # starts backend :8000, ai_engine :8001,
                          # voice_engine :8002, frontend :3000

# 7. In another terminal — seed the demo scenario
make demo-scenario        # 12mo dengue history + forecast → anomaly → redistribution
```

> **One shared venv.** All Python services and scripts run from the repo's
> `.venv`. The Makefile handles this automatically. If you run scripts by hand,
> use `.venv/Scripts/python scripts/...` (Windows) or
> `source .venv/bin/activate` (macOS/Linux).

---

## Frontend screens (16 routes)

| Screen | Route | What it shows |
| ------ | ----- |---------------|
| Login | `/login` | Role selection — Pharmacist, District Officer, State Officer, National Policymaker, ASHA |
| Dashboard | `/dashboard` | Role-specific KPIs: total facilities, medicines, alerts, stock health, trends |
| Facilities | `/facilities` | Filterable list of all facilities with type, district, beds, status, staff |
| Inventory | `/inventory` | Current stock balances per facility/medicine, movement history, low-stock alerts |
| Transfers | `/transfers` | Transfer proposals from OR-Tools, approval workflow, status timeline |
| Forecasts | `/forecasts` | 30/60/90-day demand forecasts with confidence intervals per facility |
| Anomalies | `/anomalies` | Detected anomalies — theft, expiry, sudden demand spikes |
| Alerts | `/alerts` | Active and resolved stock alerts (STOCK_OUT, STOCK_LOW, EXPIRY) |
| Notifications | `/notifications` | Notification centre with read/unread state |
| Operational | `/operational` | Daily footfall, bed occupancy, staff attendance for the facility |
| Map | `/map` | Geospatial view — clustered facility markers, heatmap overlay, stock-health popups |
| Medicines | `/medicines` | NLEM medicine catalogue with criticality classification |
| Model | `/model` | Federated model versions, MAE metrics, retrain status |
| Voice | `/voice` | Voice stock report — speak in Hindi/Marathi/English, transcribe + extract |
| Federated | `/federated` | Flower federated learning round history, client participation |
| Settings | `/settings` | System configuration, data source connection status |

All screens are wired to the live backend API via TanStack Query with defensive
error handling and WebSocket live-update subscriptions where applicable.

---

## Scripts reference

| Script | Purpose | Make target |
| ------ | ------- |-------------|
| `scripts/ingest_data.py` | **Data pipeline** — fetches Kaggle PHC dataset (~20k geocoded facilities), NLEM 2022 (50 medicines), and data.gov.in OGD. Writes date-stamped parquet to `data/processed/` and loads everything into Supabase with `OFFICIAL` provenance. | `make fetch-data` |
| `scripts/seed_db.py` | **Reference seeder** — loads committed CSVs (`medicines.csv`, `phcs.csv`, `district_population.csv`) into Supabase as `REFERENCE_SEED`, creates 6 demo user logins. Idempotent (skips existing rows). | `make seed` / `make seed-force` |
| `scripts/run_demo_scenario.py` | **Demo scenario engine** — seeds a 12-month stock ledger for 3 hero facilities (including a July 2026 dengue spike), then runs the real forecast → anomaly → redistribution → alerts pipeline. Has a **double-run guard** — refuses to run if demo data already exists. | `make demo-scenario` |
| `scripts/reset_demo.py` | **Demo wipe** — deletes only `SIMULATED`/`DERIVED` data for the 3 hero facilities. Safe: `OFFICIAL` and `REFERENCE_SEED` are never touched. | `make demo-reset` |
| `scripts/reset_schema.py` | **Nuclear reset** — drops all tables, re-runs Alembic migrations from current models. Used by `make rebuild`. | `make rebuild` |

---

## Make targets

| Target | What it does |
| ------ | ------------ |
| `make setup` | `install` + `db-check` + `migrate` + `seed` — full first-time setup |
| `make install` | Create `.venv`, install all Python deps + frontend (bun) |
| `make db-check` | Verify Supabase Postgres + Upstash Redis connectivity |
| `make migrate` | Run Alembic migrations against Supabase |
| `make seed` / `make seed-force` | Seed reference data (idempotent / force-reseed) |
| `make reset` | Downgrade → migrate → force-reseed (infra stays up) |
| `make rebuild` | Drop all tables → re-migrate → seed → fetch-data (destructive) |
| `make fetch-data` | Kaggle + OGD + NLEM ingestion to Supabase |
| `make backend` | Run FastAPI backend on :8000 |
| `make ai-engine` | Run AI engine on :8001 |
| `make voice-engine` | Run voice engine on :8002 |
| `make frontend` | Run Next.js dev server on :3000 |
| `make demo` | Start all 4 services together |
| `make demo-scenario` | Seed 12mo dengue history + run AI pipeline |
| `make demo-reset` | Wipe demo data (SIMULATED/DERIVED only) |
| `make voices` | List available edge-tts voices |
| `make typecheck` / `make lint` | Next.js type checking + ESLint |
| `make frontend-build` | Production build of the Next.js app |

---

## Data pipeline — how real data flows in

```bash
make fetch-data    # runs scripts/ingest_data.py
```

The ingest script:

1. **Kaggle** — downloads `chekoduadarsh/indian-medical-facility-dataset`
   (~200k geocoded PHC/CHC/DH rows) via the Kaggle API, samples up to
   `KAGGLE_MAX_FACILITIES` (default 20,000) fairly across states, derives
   per-type bed estimates, and writes `facilities_kaggle_<date>.parquet`.

2. **data.gov.in OGD** — discovers PHC/CHC/District-Hospital resources at
   runtime from your OGD key and paginates records (best-effort; the catalog
   is occasionally slow upstream — it retries and continues).

3. **NLEM 2022** — bundles the National List of Essential Medicines catalogue
   (50 medicines with criticality ratings, dosages, categories).

4. **Database load** — every facility and medicine is loaded into Supabase with
   full provenance tracking (source, record IDs, license notes) and idempotent
   state/district/facility/medicine creation.

Processed parquet files land in `data/processed/` and are gitignored (regenerable).
Curated CSVs (`medicines.csv`, `phcs.csv`, `district_population.csv`) are committed.

---

## Tech stack details

### Frontend

- **Next.js 16** — App Router, React Server Components by default, `"use client"` only for interactive parts
- **TanStack Query** — server-state caching for all API calls; stale-while-revalidate
- **shadcn/ui** — Radix UI primitives styled with Tailwind v4; consistent government/enterprise aesthetic
- **Leaflet** — OpenStreetMap tiles, MarkerCluster for ~20k facilities, heatmap overlay, rich popups
- **Recharts** — forecast charts, stock-heat bar charts, trend lines
- **Zustand** — minimal global state (auth role, live event badges)

### Backend

- **FastAPI** — async Python API with automatic OpenAPI docs
- **SQLAlchemy 2.0** — modern ORM with `Mapped[]` type hints, `select()` queries
- **Alembic** — schema migrations versioned alongside code
- **JWT + RBAC** — short-lived tokens, role-based access (pharmacist / district / state / national / asha)
- **Append-only stock ledger** — every stock change is a new row; current balance is always SUM(deltas)

### AI Engine

- **StatsForecast** — lightweight statistical forecasting (ETS, AutoARIMA) for 30/60/90-day demand
- **OR-Tools** — Google's optimisation suite; solves the redistribution as a minimum-cost flow problem
- **scikit-learn** — Isolation Forest for anomaly detection on stock patterns
- **Flower (flwr)** — federated learning simulation; aggregates demand models across states without sharing patient data

### Voice Engine

- **faster-whisper** — CTranslate2-based Whisper for speech-to-text (Hindi / Marathi / English)
- **google-genai** — Gemini for structured extraction from transcribed text (facility, medicine, quantities)
- **edge-tts** — Microsoft's free TTS for stock report read-back

### Infrastructure (all free tier)

- **Supabase** — hosted PostgreSQL with PgBouncer connection pooling (port 6543)
- **Upstash** — serverless Redis with TLS (`rediss://`), used for pub/sub WebSocket fan-out
- **GitHub Actions** — cron-triggered nightly model retrain against the deployed backend

---

Built for the demo — clone, `make install`, paste your keys into `.env`,
`make migrate seed`, `make fetch-data`, `make demo`. 🚀
