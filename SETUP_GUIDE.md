# 🩺💊 Aushadhi Setu — Medicine Bridge

> **Predictive intelligence and redistribution for India's public-health drug supply chain.**

Aushadhi Setu ("medicine bridge") gives district officers, state programme managers, and national policymakers the tools to **detect medicine shortages before they happen**, **rebalance surplus stock** between facilities, and take stock reports **by voice** in Hindi / Marathi / English.

---

## 📋 Table of Contents

- [Architecture Overview](#-architecture-overview)
- [Prerequisites](#-prerequisites)
- [Getting Your API Keys](#-getting-your-api-keys)
- [Installation — Step by Step](#-installation--step-by-step)
- [Configure Environment Variables](#-configure-environment-variables)
- [Database Setup](#-database-setup)
- [Running the Project](#-running-the-project)
- [Running Services Individually](#-running-services-individually)
- [Demo Scenario](#-demo-scenario)
- [Demo Login Credentials](#-demo-login-credentials)
- [Project Structure](#-project-structure)
- [All Make Targets](#-all-make-targets)
- [Troubleshooting](#-troubleshooting)

---

## 🏗 Architecture Overview

The project runs **4 services** locally:

```
┌──────────────────────────────────────────────────────────────┐
│                        BROWSER                                │
│               http://localhost:3000                            │
│          (Next.js 16 + React 19 frontend)                     │
└──────────────┬───────────────────────────────────┘
               │  REST API + WebSocket
               ▼
┌──────────────────────────┐     ┌──────────────────────┐
│   Backend API            │     │   PostgreSQL          │
│   http://localhost:8000  │────▶│   (Supabase, cloud)   │
│   FastAPI + JWT Auth     │     └──────────────────────┘
└──────┬──────────┬────────┘
       │          │              ┌──────────────────────┐
       │          │              │   Redis               │
       │          │              │   (Upstash, cloud)    │
       │          │              └──────────────────────┘
       ▼          ▼
┌──────────┐  ┌──────────┐
│ AI Engine│  │  Voice   │
│ :8001    │  │  Engine  │
│          │  │  :8002   │
│ Forecast │  │ Whisper  │
│ OR-Tools │  │ Gemini   │
│ Anomaly  │  │ TTS      │
└──────────┘  └──────────┘
```

| Service | Port | Technology |
|---------|------|------------|
| **Frontend** | `3000` | Next.js 16, React 19, Tailwind v4, shadcn/ui |
| **Backend API** | `8000` | Python FastAPI, SQLAlchemy 2.0, JWT auth |
| **AI Engine** | `8001` | StatsForecast, OR-Tools, scikit-learn, Flower |
| **Voice Engine** | `8002` | faster-whisper (STT), Gemini (NLU), edge-tts (TTS) |

---

## ✅ Prerequisites

Make sure you have these installed before starting:

| Tool | Version | Check command | Install from |
|------|---------|---------------|-------------|
| **Python** | 3.12+ | `python --version` | [python.org](https://www.python.org/downloads/) |
| **Bun** | 1.0+ | `bun --version` | [bun.sh](https://bun.sh/) |
| **Git** | any | `git --version` | [git-scm.com](https://git-scm.com/) |
| **Make** *(optional)* | any | `make --version` | Comes with Git Bash on Windows; built-in on macOS/Linux |

> 💡 **Windows users**: If you don't have `make`, don't worry — this README includes the manual commands for every step.

---

## 🔑 Getting Your API Keys

You need accounts on these **free-tier** services (no credit card required):

### 1. Supabase (PostgreSQL database)
1. Go to [supabase.com](https://supabase.com) → Create a new project
2. Go to **Project Settings → Database → Connection string**
3. Select **"Connection pooling"** (port `6543`, PgBouncer mode)
4. Copy the connection string — you'll need this for `DATABASE_URL`

### 2. Upstash (Redis)
1. Go to [upstash.com](https://upstash.com) → Create a Redis database
2. Go to **Database → connect** → copy the `rediss://` TLS URL
3. This becomes your `REDIS_URL`

### 3. Google Gemini API Key
1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Click **"Create API Key"** → copy it
3. This becomes your `GEMINI_API_KEY`

### 4. Kaggle API *(optional — for data ingestion)*
1. Go to [kaggle.com/settings](https://www.kaggle.com/settings) → **API** section
2. Click **"Create New Token"** → downloads a `kaggle.json`
3. Use the `username` and `key` values from that file

---

## 📦 Installation — Step by Step

### Step 1: Clone the repository

```bash
git clone <repo-url>
cd Aushadhi-Setu-master
```

### Step 2: Create a Python virtual environment

<details>
<summary><b>🪟 Windows (PowerShell)</b></summary>

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

</details>

<details>
<summary><b>🍎 macOS / 🐧 Linux</b></summary>

```bash
python3 -m venv .venv
source .venv/bin/activate
```

</details>

### Step 3: Install Python dependencies

```bash
pip install -r backend/requirements.txt
pip install -r ai_engine/requirements.txt
pip install -r voice_engine/requirements.txt
pip install -r scripts/requirements.txt
```

> ⏱ This installs ~120 packages (numpy, scipy, scikit-learn, etc.) and may take **2–5 minutes**.

### Step 4: Install frontend dependencies

```bash
cd frontend
bun install
cd ..
```

> **Or with Make** (does steps 2–4 automatically):
> ```bash
> make install
> ```

---

## ⚙ Configure Environment Variables

### Step 1: Create your `.env` file

```bash
cp .env.example .env
```

### Step 2: Fill in the required values

Open `.env` in your editor and fill in these **required** fields:

```env
# ── REQUIRED ─────────────────────────────────────────────

# Supabase PostgreSQL (get from Supabase dashboard → Connection Pooling)
DATABASE_URL=postgresql+psycopg://postgres.YOUR_REF:YOUR_PASSWORD@aws-0-YOUR_REGION.pooler.supabase.com:6543/postgres?sslmode=require
DATABASE_URL_ALEMBIC=postgresql://postgres.YOUR_REF:YOUR_PASSWORD@aws-0-YOUR_REGION.pooler.supabase.com:6543/postgres?sslmode=require

# Upstash Redis (get from Upstash dashboard → Connect)
REDIS_URL=rediss://default:YOUR_TOKEN@YOUR_ENDPOINT.upstash.io:6379

# A random secret for JWT token signing
SECRET_KEY=change-me-to-a-long-random-string

# Google Gemini API key (for voice extraction)
GEMINI_API_KEY=your-gemini-api-key-here
```

The rest of the `.env` values have sensible defaults — leave them as-is unless you know what you're doing.

---

## 🗄 Database Setup

### Step 1: Run database migrations

This creates all the tables in your Supabase database:

<details>
<summary><b>🪟 Windows (PowerShell)</b></summary>

```powershell
# Load env vars and run alembic
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
cd ..
```

</details>

<details>
<summary><b>🍎 macOS / 🐧 Linux</b></summary>

```bash
cd backend && source ../.venv/bin/activate
python -m alembic upgrade head
cd ..
```

</details>

> **Or with Make:**
> ```bash
> make migrate
> ```

### Step 2: Seed reference data

This loads India's state/district hierarchy, 50 essential medicines from NLEM 2022, facility data, and 6 demo user accounts:

<details>
<summary><b>🪟 Windows (PowerShell)</b></summary>

```powershell
.venv\Scripts\python.exe scripts/seed_db.py
```

</details>

<details>
<summary><b>🍎 macOS / 🐧 Linux</b></summary>

```bash
python scripts/seed_db.py
```

</details>

> **Or with Make:**
> ```bash
> make seed
> ```

---

## 🚀 Running the Project

### Option A: Start all services at once (with Make)

```bash
make demo
```

This starts all 4 services in the background. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Option B: Start each service manually (no Make needed)

Open **4 separate terminals** and run one command in each:

**Terminal 1 — Backend API (port 8000)**

```powershell
# Windows
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
```
```bash
# macOS / Linux
python -m uvicorn backend.app.main:app --reload --port 8000
```

**Terminal 2 — AI Engine (port 8001)**

```powershell
# Windows
.venv\Scripts\python.exe -m uvicorn ai_engine.main:app --reload --port 8001
```
```bash
# macOS / Linux
python -m uvicorn ai_engine.main:app --reload --port 8001
```

**Terminal 3 — Voice Engine (port 8002)**

```powershell
# Windows
.venv\Scripts\python.exe -m uvicorn voice_engine.main:app --reload --port 8002
```
```bash
# macOS / Linux
python -m uvicorn voice_engine.main:app --reload --port 8002
```

**Terminal 4 — Frontend (port 3000)**

```bash
cd frontend
bun dev
```

### ✅ Verify everything is running

Once all services are up, check these URLs in your browser:

| URL | Expected Response |
|-----|-------------------|
| [http://localhost:3000](http://localhost:3000) | The Aushadhi Setu homepage |
| [http://localhost:8000](http://localhost:8000) | `{"service": "Aushadhi Setu backend", ...}` |
| [http://localhost:8000/docs](http://localhost:8000/docs) | Interactive Swagger API documentation |
| [http://localhost:8000/api/v1/system/health](http://localhost:8000/api/v1/system/health) | `{"status": "ok", "database": "up", "redis": "up"}` |
| [http://localhost:8001/health](http://localhost:8001/health) | `{"status": "ok", "service": "ai-engine"}` |
| [http://localhost:8002/health](http://localhost:8002/health) | `{"status": "ok", "service": "voice-engine"}` |

---

## 🔧 Running Services Individually

If you only want to work on one part of the stack:

```bash
make backend        # Only the FastAPI backend on :8000
make ai-engine      # Only the AI engine on :8001
make voice-engine   # Only the voice engine on :8002
make frontend       # Only the Next.js frontend on :3000
```

---

## 🎭 Demo Scenario

The project includes a realistic demo scenario — a **dengue outbreak in Nagpur** that generates 12 months of stock history and runs the full AI pipeline.

### Run the demo scenario

```bash
make demo-scenario
```

This creates:
- 12 months of stock ledger history (Sep 2025 → Aug 2026) for 3 facilities
- A dengue spike in July 2026 with 4× demand for paracetamol, ORS, etc.
- AI-generated forecasts, anomaly alerts, and redistribution plans

### Reset the demo

```bash
make demo-reset           # Wipe demo data only (keeps reference data)
make demo-scenario --force  # Wipe + regenerate in one step
```

---

## 👤 Demo Login Credentials

After seeding, 6 demo accounts are available at [http://localhost:3000/login](http://localhost:3000/login):

| Role | Username | What they see |
|------|----------|---------------|
| **Pharmacist** | Select from login page | Inventory, stock movements, voice reports |
| **ASHA Worker** | Select from login page | Voice reporting in Hindi/Marathi |
| **District Officer** | Select from login page | Transfer approvals, district-wide alerts |
| **State Officer** | Select from login page | Cross-district analytics, federated models |
| **National Policymaker** | Select from login page | National KPIs, policy dashboards |

> The login page uses role-based selection — just pick a role and sign in.

---

## 📁 Project Structure

```
Aushadhi-Setu-master/
│
├── frontend/              # Next.js 16 SPA (16 routes)
│   ├── app/               #   Pages: dashboard, inventory, map, voice, etc.
│   ├── components/        #   UI components (shadcn/ui, charts, map)
│   ├── hooks/             #   Custom React hooks
│   ├── lib/               #   Utilities
│   └── package.json
│
├── backend/               # FastAPI backend (sole DB owner)
│   ├── app/
│   │   ├── core/          #   Auth (JWT + RBAC), security, audit
│   │   ├── models/        #   SQLAlchemy ORM models
│   │   ├── routers/       #   API route handlers
│   │   ├── schemas/       #   Pydantic request/response schemas
│   │   ├── services/      #   Business logic
│   │   └── websocket/     #   WebSocket pub/sub fan-out
│   ├── alembic/           #   Database migrations
│   └── requirements.txt
│
├── ai_engine/             # AI/ML service
│   ├── main.py            #   /forecast, /anomaly, /optimize endpoints
│   ├── forecasting.py     #   StatsForecast demand prediction
│   ├── anomaly.py         #   Isolation Forest anomaly detection
│   ├── optimizer.py       #   OR-Tools redistribution planner
│   ├── federated.py       #   Flower federated learning
│   └── requirements.txt
│
├── voice_engine/          # Voice processing service
│   ├── main.py            #   /transcribe, /extract, /tts endpoints
│   ├── stt.py             #   faster-whisper speech-to-text
│   ├── extraction.py      #   Gemini NLU extraction
│   ├── tts.py             #   edge-tts text-to-speech
│   └── requirements.txt
│
├── scripts/               # CLI utilities
│   ├── seed_db.py         #   Load reference data into DB
│   ├── ingest_data.py     #   Fetch data from Kaggle / NLEM / OGD
│   ├── run_demo_scenario.py  # Generate 12mo demo history
│   ├── reset_demo.py      #   Wipe demo data
│   └── reset_schema.py    #   Drop all tables + re-migrate
│
├── data/processed/        # Curated seed CSVs
│   ├── medicines.csv      #   NLEM 2022 medicine catalogue
│   ├── phcs.csv           #   Primary Health Centre reference
│   └── district_population.csv
│
├── Makefile               # Build & run orchestration
├── .env.example           # Environment variable template
├── .env                   # Your local config (not committed)
├── .gitignore
├── pyproject.toml
└── README.md              # ← You are here
```

---

## 📌 All Make Targets

| Target | What it does |
|--------|-------------|
| `make install` | Create `.venv`, install all Python deps + frontend (bun) |
| `make setup` | Full first-time setup: `install` + `db-check` + `migrate` + `seed` |
| `make migrate` | Run Alembic database migrations |
| `make seed` | Seed reference data (idempotent — skips existing rows) |
| `make seed-force` | Force re-seed reference data |
| `make fetch-data` | Download real data from Kaggle + NLEM + OGD |
| `make demo` | **Start all 4 services** (backend + AI + voice + frontend) |
| `make backend` | Start backend only (port 8000) |
| `make ai-engine` | Start AI engine only (port 8001) |
| `make voice-engine` | Start voice engine only (port 8002) |
| `make frontend` | Start frontend only (port 3000) |
| `make demo-scenario` | Seed the 12mo dengue demo + run AI pipeline |
| `make demo-reset` | Wipe demo data (keeps reference data safe) |
| `make rebuild` | ⚠ **DESTRUCTIVE** — drops all tables, re-migrates, re-seeds |
| `make db-check` | Test Supabase + Upstash connectivity |
| `make typecheck` | Run TypeScript type checking on frontend |
| `make lint` | Run ESLint on frontend |
| `make frontend-build` | Build production frontend bundle |
| `make voices` | List available edge-tts voice options |
| `make clean` | Remove `.venv`, `node_modules`, `.next` build cache |

---

## 🐛 Troubleshooting

### "Port already in use"
Another process is using the port. Kill it:
```powershell
# Windows — find and kill process on port 8000
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```
```bash
# macOS / Linux
lsof -i :8000
kill -9 <PID>
```

### "DATABASE_URL not set" or database connection errors
- Make sure your `.env` file exists in the project root
- Verify your Supabase connection string uses **port 6543** (pooler), not 5432
- Check that `?sslmode=require` is at the end of the URL

### "REDIS_URL not set" or Redis connection errors
- Make sure you're using `rediss://` (with double `s` for TLS), not `redis://`
- Verify your Upstash credentials in `.env`

### "ModuleNotFoundError" when starting a service
Your virtual environment isn't activated or deps aren't installed:
```powershell
# Windows
.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt   # etc.
```

### Frontend shows blank page or API errors
- Ensure the backend is running on port 8000 **before** opening the frontend
- Check that `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` is in `.env`

### "Make is not recognized" (Windows)
Use Git Bash instead of PowerShell, or follow the manual commands provided in each section above.

---

## 🚀 Quick Start (TL;DR)

```bash
# 1. Clone & enter
git clone <repo-url> && cd Aushadhi-Setu-master

# 2. Install everything
make install           # or follow manual steps above

# 3. Configure
cp .env.example .env   # then edit .env with your keys

# 4. Setup database
make migrate seed      # or run alembic + seed_db.py manually

# 5. Run!
make demo              # starts all 4 services

# 6. Open browser
# → http://localhost:3000
```

---

<p align="center">
  Built with ❤️ for India's public health system<br>
  <sub>Python · FastAPI · Next.js · StatsForecast · OR-Tools · faster-whisper · Gemini</sub>
</p>
