# 🚀 How to Run Aushadhi Setu

A quick, step-by-step guide to starting all services of **Aushadhi Setu** on your local machine.

---

## 📋 The 4 Services at a Glance

| Service | Port | Directory | Command |
| :--- | :---: | :--- | :--- |
| **Backend API** | `8000` | `.` | `.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000` |
| **AI Engine** | `8001` | `.` | `.\.venv\Scripts\python.exe -m uvicorn ai_engine.main:app --reload --port 8001` |
| **Voice Engine** | `8002` | `.` | `.\.venv\Scripts\python.exe -m uvicorn voice_engine.main:app --reload --port 8002` |
| **Frontend** | `3000` | `frontend/` | `bun dev` |

---

## 📦 Dependency Installation (Shared Environment)

All Python services (Backend, AI Engine, Voice Engine, CLI scripts) share a single virtual environment at the project root:

```powershell
# 1. Create virtual environment (if not already created)
python -m venv .venv

# 2. Install all Python dependencies from the unified requirements file
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 3. Install frontend dependencies
cd frontend
bun install
cd ..
```

---

## ⚡ First-Time Database Setup (Run Once)

If your database has not been initialized or seeded yet, open PowerShell in the project root and run:

```powershell
# 1. Apply database migrations
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
cd ..

# 2. Seed official reference tables (districts, NLEM medicines, demo users)
.\.venv\Scripts\python.exe scripts/seed_db.py

# 3. (Optional) Generate the 12-month Nagpur dengue outbreak demo scenario
.\.venv\Scripts\python.exe scripts/run_demo_scenario.py --force
```

---

## 🖥️ Starting the Application

Open **4 separate PowerShell terminal tabs/windows** in `D:\Desktop\Aushadhi-Setu-master` and run one command in each:

### 🔹 Terminal 1: Backend API
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
```
> *Expected output: `INFO: Uvicorn running on http://127.0.0.1:8000` and `INFO: websocket redis subscriber started`*

### 🔹 Terminal 2: AI Engine
```powershell
.\.venv\Scripts\python.exe -m uvicorn ai_engine.main:app --reload --port 8001
```
> *Expected output: `INFO: Uvicorn running on http://127.0.0.1:8001`*

### 🔹 Terminal 3: Voice Engine
```powershell
.\.venv\Scripts\python.exe -m uvicorn voice_engine.main:app --reload --port 8002
```
> *Expected output: `INFO: Uvicorn running on http://127.0.0.1:8002`*

### 🔹 Terminal 4: Frontend (Next.js)
```powershell
cd frontend
bun dev
```
> *Expected output: `▲ Next.js 16... Local: http://localhost:3000`*

---

> 💡 **Tip (Git Bash / Make users)**: If you use Git Bash, you can start all 4 services at once with:
> ```bash
> make demo
> ```

---

## 🌐 Verifying the Services

Once all 4 terminals are up, open these links in your browser:

- **Web App**: [http://localhost:3000](http://localhost:3000)
- **Backend Swagger API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Backend Health Check**: [http://localhost:8000/api/v1/system/health](http://localhost:8000/api/v1/system/health)
- **AI Engine Health**: [http://localhost:8001/health](http://localhost:8001/health)
- **Voice Engine Health**: [http://localhost:8002/health](http://localhost:8002/health)

---

## 👤 Logging In

1. Go to [http://localhost:3000/login](http://localhost:3000/login).
2. Select any demo role from the dropdown / role selector:
   - **Pharmacist**: View inventory, stock movements, and submit voice reports.
   - **ASHA Worker**: Voice reporting interface (Hindi / Marathi / English).
   - **District Officer**: Approve stock rebalancing transfers and review shortage alerts.
   - **State Officer / Policymaker**: Cross-district analytics, supply heatmaps, and federated model metrics.

---

## 🛑 How to Stop

In each of the 4 terminals, press **`Ctrl + C`** to shut down that service.
