# Aushad Saathi (औषध साथी) — Complete User Guide & System Manual

> **"Predictive intelligence and redistribution for India's public health drug supply chain."**

---

## 1. What is Aushad Saathi?

India has over 200,000 public health facilities — Primary Health Centres (PHCs), Community Health Centres (CHCs), Sub-District Hospitals (SDHs), and District Drug Warehouses (DWs) — catering to 1.4 billion citizens. A major structural challenge in this network is **inventory misallocation**: essential life-saving medicines frequently expire on the shelves of one facility, while another clinic only 25 km away experiences a catastrophic stockout. Furthermore, frontline ASHA workers and rural pharmacists often report inventory via delayed, paper-based ledgers.

**Aushad Saathi** sits directly on top of existing platforms (such as e-Aushadhi / DVDMS) to provide:
1. **Predictive Shortage Warnings**: 14/30/60/90-day daily demand forecasting using statistical time-series models.
2. **Automated Inter-Facility Redistribution**: A mathematical vehicle routing and minimum-cost flow optimizer that plans stock rebalancing between facilities before drugs expire or deplete.
3. **Voice-First Frontline Reporting**: Multilingual speech recognition (Hindi, Marathi, English) powered by Faster-Whisper and Gemini NLU, allowing staff to update inventory verbally.
4. **Theft & Spoilage Anomaly Detection**: Machine learning (Isolation Forests & Z-score metrics) to detect unusual drops in inventory or unexpected spikes in demand.
5. **Privacy-Preserving Federated Intelligence**: Aggregating demand trends across states without centralizing private patient health information.

---

## 2. System Architecture: What Each Level Does

The platform is built as a modular four-tier microservice architecture:

```mermaid
graph TD
    User["Web Browser Client (Desktop / Tablet / Mobile)"]
    NextJS["Frontend (Next.js 16 + Tailwind v4 + Carbon UI)<br/>Port 3000"]
    FastAPI["Core Backend API (FastAPI + SQLAlchemy 2.0)<br/>Port 8000"]
    Postgres[("Supabase PostgreSQL 15+<br/>Source of Truth Ledger")]
    Redis[("Upstash Redis<br/>WebSocket Fan-Out & Cache")]
    AIEngine["AI Engine (FastAPI)<br/>Port 8001<br/>StatsForecast / OR-Tools / IsolationForest"]
    VoiceEngine["Voice Engine (FastAPI)<br/>Port 8002<br/>Faster-Whisper / Gemini / Edge-TTS"]

    User <-->|HTTP / REST + WebSocket| NextJS
    NextJS <-->|REST /api/v1/* + WS /ws| FastAPI
    FastAPI <-->|SQL Queries & Transactions| Postgres
    FastAPI <-->|Pub/Sub Event Bus| Redis
    FastAPI <-->|Internal HTTP RPC| AIEngine
    FastAPI <-->|Internal HTTP RPC| VoiceEngine
```

### Level 1: Frontend Application (`frontend/` — Port 3000)
- **Role**: Presentation and interaction layer.
- **Tech Stack**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui components with high-contrast typography and teal primary accent (`#0a6c64`).
- **Data Hydration**: TanStack Query (React Query) handles server-state caching, optimistic mutations, and polling/revalidation.
- **Visuals**: Recharts for confidence fan charts and stock-heat bars; Leaflet + react-leaflet for geospatial clustering of ~20,000 health facilities across India.
- **State & Auth**: Session state and JWT tokens managed in `localStorage` with role-based navigation guards in `AppShell`.

### Level 2: Core Backend API (`backend/` — Port 8000)
- **Role**: Master coordinator, data validator, business logic executor, and sole database owner.
- **Tech Stack**: FastAPI, SQLAlchemy 2.0 (async/declarative 2.0 style), Alembic migrations, Pydantic v2 schemas.
- **Security**: PBKDF2 password hashing, short-lived JWT access tokens with strict Role-Based Access Control (RBAC).
- **Stock Ledger Invariant**: Operates an **append-only stock ledger** (`stock_ledger`). Current stock is never an editable integer cell; it is dynamically calculated as the sum of all historic deltas (`SUM(delta)`). Every pill dispense, receipt, spoilage, or transfer creates an unalterable audit log entry.
- **Real-Time Layer**: Asynchronous WebSocket manager (`/ws`) backed by Upstash Redis pub/sub. When a stock movement or alert is triggered, all connected browser sessions receive instant push notifications.

### Level 3: AI Intelligence Engine (`ai_engine/` — Port 8001)
- **Role**: Heavy statistical computing, predictive modeling, and mathematical optimization.
- **Tech Stack**: StatsForecast (Nixtla), Google OR-Tools, Scikit-Learn, Flower (`flwr`).
- **Core Modules**:
  - `forecasting.py`: Runs an ensemble of AutoETS, AutoARIMA, and SeasonalNaive over rolling historical consumption windows. Produces 10th percentile (q10), 50th percentile (q50, median), and 90th percentile (q90) demand forecasts.
  - `optimizer.py`: Solves inter-facility medicine transfers formulated as a Mixed Integer Programming (MIP) / Minimum-Cost Flow problem in OR-Tools. Minimizes total transport distance while maximizing shortage mitigation and equity across rural clinics.
  - `anomaly.py`: Executes Isolation Forest and rolling Z-score filters to flag consumption spikes, sudden unexplained inventory crashes, and footfall anomalies.
  - `federated.py`: Simulates multi-client federated model aggregation (FedAvg) where state nodes train local models on regional consumption and share model weights without exposing raw records.

### Level 4: Voice & NLU Engine (`voice_engine/` — Port 8002)
- **Role**: Multilingual speech recognition, medical entity extraction, and audio feedback.
- **Tech Stack**: Google Gemini API (`gemini-3.5-flash-lite` default with automatic model fallback via `google-genai`), `faster-whisper` (CPU fallback), `edge-tts` / `gTTS`.
- **Core Flow**:
  1. Frontline worker records an audio report in browser.
  2. Audio is streamed as base64 WebM to the Voice Engine.
  3. `stt.py` transcribes speech into Hindi, Marathi, or English (using Gemini multimodal audio first, with `faster-whisper` fallback).
  4. `extraction.py` feeds the text into Gemini with a strict JSON schema prompt to extract the medicine name, quantity, and transaction action (dispensed, received, shortage). Includes a regex rule-based fallback if offline.
  5. `tts.py` generates natural voice confirmation audio in the worker's native language.

---

## 3. The 5 Data Provenance Labels

To ensure transparency, every item, forecast, and metric in Aushad Saathi displays a **Source Badge**:

| Label | Origin | Examples | Modifiable at Runtime? |
| :--- | :--- | :--- | :--- |
| `OFFICIAL` | Downloaded from verified government datasets | 19,940 geocoded health facilities from Kaggle; 50 NLEM 2022 medicines | No (Refreshed via data ingestion pipelines) |
| `REFERENCE_SEED` | Core structural scaffolding loaded at initial boot | Indian administrative hierarchy (36 States/UTs, 740+ districts), baseline users | No (Immutable scaffolding) |
| `DERIVED` | Computed in real time by AI/ML algorithms | 14/30/90-day demand predictions, stockout probability, OR-Tools transfer plans, anomaly flags | Yes (Regenerated upon calculation runs) |
| `OPERATIONAL` | Generated by real frontline user interactions | New stock movement entries, dispense logs, voice audio submissions | Yes (Continuously written to append-only ledger) |
| `SIMULATED` | Fictional outbreak data for demonstration & testing | 12-month Nagpur dengue outbreak history, mock bed occupancy | Yes (Can be reset via `make demo-reset`) |

---

## 4. User Roles & Permission Matrix

Aushad Saathi tailors its navigation, action buttons, and analytical scopes based on who is logged in:

| Role Slug | Title | Scope Level | Key Responsibilities & Capabilities |
| :--- | :--- | :--- | :--- |
| `asha` | **ASHA Worker** | Village / Sub-Centre | Voice-first stock reporting, submits field stock status, speaks Hindi/Marathi/English. |
| `pharmacist` | **PHC Pharmacist** | Individual Facility | Records stock movements (dispense/receive), views facility inventory & low-stock alerts, submits voice reports, operational logs. |
| `district_officer` | **District Health Officer** | Entire District (e.g., Nagpur) | Reviews shortage alerts, approves/rejects AI transfer proposals, triggers demand forecast runs, monitors anomaly flags. |
| `state_officer` | **State Programme Manager** | State (e.g., Maharashtra) | Cross-district inventory heatmaps, state-level alerts, approving inter-district rebalancing, federated learning oversight. |
| `national_policymaker`| **National Policymaker** | Pan-India (All 36 States/UTs) | National macro-KPIs, full facility GIS map, national supply heatmaps, ML model governance. |

---

## 5. Page-by-Page Complete User Guide

Below is the exhaustive, step-by-step walkthrough of every single screen in the platform.

```
                    ┌───────────────────────────┐
                    │     Landing Page ( / )    │
                    └─────────────┬─────────────┘
                                  ▼
                    ┌───────────────────────────┐
                    │    Login Screen (/login)  │
                    └─────────────┬─────────────┘
                                  ▼
      ┌───────────────────────────────────────────────────────┐
      │               Main Application Shell                  │
      ├───────────────────────────┬───────────────────────────┤
      │ Operational Frontline     │ Tactical & Analytical     │
      │ ├─ /dashboard             │ ├─ /transfers             │
      │ ├─ /inventory             │ ├─ /forecasts             │
      │ ├─ /alerts                │ ├─ /anomalies             │
      │ ├─ /voice                 │ ├─ /map                   │
      │ ├─ /operational           │ ├─ /federated             │
      │ ├─ /medicines             │ ├─ /model                 │
      │ ├─ /facilities            │ ├─ /settings              │
      │ └─ /notifications         │ └─ /design-system         │
      └───────────────────────────┴───────────────────────────┘
```

---

### Page 1: Landing Page (`/`)
* **URL**: `http://localhost:3000/`
* **Target Audience**: Public, stakeholders, first-time evaluators.
* **What You See**:
  - Hero banner with system title, mission statement, and system tags (`Demo`, `Simulated data`).
  - Four Core Capability Pillars:
    1. *Demand Forecasting*: AutoETS / AutoARIMA time-series projection.
    2. *Stock-out Early Warning*: Days-of-cover and projected stockout dates.
    3. *Smart Redistribution*: OR-Tools Mixed-Integer Programming for rebalancing.
    4. *Voice-first Reporting*: Faster-Whisper + Gemini NLU in native Indian languages.
  - Quick action buttons: **Sign in** (leads to `/login`) and **Check system health** (queries the backend API `/api/v1/system/health`).
* **How to Use**:
  - Click **Sign in** to proceed to the role selection screen.

---

### Page 2: Login & Role Selection (`/login`)
* **URL**: `http://localhost:3000/login`
* **Target Audience**: All users.
* **What You See**:
  - A clean login card featuring an IBM Carbon style input form (Username & Password).
  - A **Quick Demo Logins** panel with 6 pre-configured user buttons:
    - `Anita Deshmukh · PHC Kheda` (`pharmacist.kheda`)
    - `Ravi Wankhede · PHC Malhar` (`pharmacist.malhar`)
    - `Sneha Kulkarni · Nagpur` (`officer.nagpur`)
    - `Arun Joshi · Maharashtra` (`officer.state`)
    - `Meera Iyer · National` (`policymaker.national`)
    - `Kavita Meshram · PHC Kheda` (`asha.nagpur`)
* **How to Use**:
  - Simply click any of the **Demo User Buttons** to sign in immediately without typing passwords.
  - Alternatively, type standard credentials and click **Sign in with credentials**.
  - *Automatic Routing*: ASHA workers are routed straight to `/voice`; all administrative roles are routed to `/dashboard`.

---

### Page 3: Overview Command Dashboard (`/dashboard`)
* **URL**: `http://localhost:3000/dashboard`
* **Target Audience**: Pharmacists, District Officers, State Managers, Policymakers.
* **What You See**:
  - **KPI Metric Tiles**:
    - *Facilities Monitored*: Total count of active facilities in the logged-in scope.
    - *Critical Alerts*: Total number of zero-stock or emergency shortage alerts.
    - *High Alerts*: Total number of imminent stockout warnings.
    - *Total Medicines*: Number of cataloged essential drugs being monitored.
  - **Quick Action Bar** (top right): Shortcut buttons to *View Transfers* and *Run Forecast* (visible to officers).
  - **Alert Queue Table**: A live feed of high-priority stock warnings showing Facility Name, Medicine, Days of Cover, and Status.
  - **Stock Heat Matrix**: Visual color-coded cards highlighting supply status across facilities:
    - 🔴 **OUT**: 0 days of cover remaining.
    - 🟡 **LOW**: Less than 7 days of cover remaining.
    - 🟢 **OK**: Healthy supply buffer (7+ days).
  - **Pending Redistribution Transfers**: Direct preview of AI-proposed truck dispatches awaiting district officer authorization.
* **How to Use**:
  - Click any alert row to view the detailed alert popup.
  - Click **Approve** directly on proposed transfers to authorize immediate stock movement.
  - Use the Stock Heat chart to spot which facility has excess vs. deficit.

---

### Page 4: Inventory Management (`/inventory`)
* **URL**: `http://localhost:3000/inventory`
* **Target Audience**: Pharmacists, Warehouse Managers, District Officers.
* **What You See**:
  - **Filter & Search Bar**: Search by medicine name, filter by specific health facility, or filter by medicine type.
  - **Current Stock Balances Table**:
    - Columns: *Facility Code*, *Facility Name*, *Medicine Name*, *Current Stock (Units)*, *Minimum Required Level*, *Days of Cover*, *Status Badge* (`OK`, `LOW`, `OUT`), *Actions*.
  - **Log Stock Movement Button**: An action button opening the manual ledger entry modal.
  - **Urgent Needs Warning Banner**: If any medicine is at zero stock, a prominent alert banner lists affected items at the top.
* **How to Use**:
  - **Recording Stock Intake / Dispense**:
    1. Click the **Log Movement** button.
    2. In the dialog, select the **Facility** and **Medicine**.
    3. Enter the **Delta Quantity** (positive number like `+500` for receipts; negative number like `-50` for patient dispensing).
    4. Select the **Reason**: `RECEIVED` (resupply), `DISPENSED` (given to patients), `EXPIRED` (spoilage write-off), or `CORRECTION`.
    5. Enter an optional audit note and click **Submit Movement**.
    6. *Notice*: The balance updates immediately because the backend appends a new row to `stock_ledger` and recalculates the sum.
  - **Viewing Movement History**:
    - Click the clock icon on any row to open the full audit history showing every historic dispense and receipt.

---

### Page 5: Stock Alerts & Early Warnings (`/alerts`)
* **URL**: `http://localhost:3000/alerts`
* **Target Audience**: District Officers, Pharmacists, State Managers.
* **What You See**:
  - **Filter Controls**: Filter alerts by *Severity* (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), *Status* (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`), and *Type* (`STOCK_OUT`, `STOCK_LOW`, `EXPIRING_SOON`).
  - **Alert Cards & Table**:
    - Shows facility code, medicine name, severity badge, trigger date, current days of cover, and threshold.
  - **Resolution Actions**: Action buttons to **Acknowledge** an alert or **Mark as Resolved**.
* **How to Use**:
  - When an alert appears as `CRITICAL` (e.g. Paracetamol out of stock during dengue season):
    1. Click **Acknowledge** to take ownership. The status changes from `OPEN` to `ACKNOWLEDGED`.
    2. Once resupply or redistribution arrives, click **Resolve**.
    3. District officers can jump straight to `/transfers` to run the optimizer and eliminate the alert.

---

### Page 6: Transfers & Smart Redistribution (`/transfers`)
* **URL**: `http://localhost:3000/transfers`
* **Target Audience**: District Officers, State Programme Managers, Warehouse Logistics.
* **What You See**:
  - **Transfer Pipeline Stages**: A comprehensive table showing the full lifecycle of inter-facility shipments:
    `PROPOSED` ➔ `APPROVED` ➔ `DISPATCHED` ➔ `IN_TRANSIT` ➔ `DELIVERED` (or `REJECTED`).
  - **Columns**: Transfer ID, Source Facility (Surplus), Destination Facility (Deficit), Medicine, Quantity, Priority (`CRITICAL`, `HIGH`, `MEDIUM`), Status, and Actions.
  - **Optimization Banner**: Information tag explaining whether the transfer was proposed by the OR-Tools algorithm (`DERIVED`) or manually created (`OPERATIONAL`).
  - **Propose Manual Transfer Button**: Allows manual creation of a transfer order.
* **How to Use**:
  - **Reviewing & Approving AI Proposals**:
    1. Look for rows marked with status `PROPOSED`.
    2. Review the surplus source (e.g., District Warehouse Nagpur) and destination (e.g., PHC Kheda).
    3. Click **Approve**. The status moves to `APPROVED`.
  - **Progressing the Shipment**:
    - When the driver loads the stock: click **Dispatch**.
    - When the truck is on the road: status updates to **In Transit**.
    - When the receiving pharmacist confirms physical receipt: click **Mark Delivered**. The backend automatically logs two entries in `stock_ledger`: `-Qty` at the source and `+Qty` at the destination.
  - **Rejecting a Proposal**:
    - Click **Reject**, enter the mandatory operational justification (e.g. *"Vehicle unavailable"* or *"Local batch reserved"*), and submit.

---

### Page 7: Demand Forecasts (`/forecasts`)
* **URL**: `http://localhost:3000/forecasts`
* **Target Audience**: District Officers, State Epidemiologists, Planners.
* **What You See**:
  - **Forecast Run Selector**: Dropdown to select past forecast calculation runs.
  - **Run New Forecast Button**: Opens a dialog to generate forward-looking demand projections (choose 7, 14, 30, or 90 days horizon).
  - **Interactive Recharts Confidence Fan Chart**:
    - **q50 (Median)**: The expected daily consumption curve.
    - **q10 to q90 Shaded Band**: The 80% probabilistic confidence corridor. During seasonal spikes (e.g. dengue outbreak in July), this band broadens upwards.
  - **Stockout Risk Table**:
    - Displays each facility-medicine pairing with its *Stockout Risk Percentage* (e.g., `85% Stockout Risk`) and *Projected Runout Date*.
* **How to Use**:
  - Select a facility and medicine from the filters.
  - Inspect the date where the lower confidence bound drops below the minimum safety threshold.
  - Click **Run Forecast** to trigger the StatsForecast engine on the latest consumption data.

---

### Page 8: Anomaly Detection (`/anomalies`)
* **URL**: `http://localhost:3000/anomalies`
* **Target Audience**: District Surveillance Officers, Quality Auditors, State Monitors.
* **What You See**:
  - **Filters**: Search by facility, filter by anomaly kind (`DEMAND_SPIKE`, `STOCK_DROP`, `FOOTFALL_SPIKE`).
  - **Anomaly List**:
    - Anomaly Category badge.
    - Anomaly Confidence indicator (e.g. `92% confidence`).
    - Statistical Z-Score (e.g., `Z = +3.4` indicates a deviation 3.4 standard deviations above expected mean).
    - AI Explanation snippet (e.g., *"Unexplained stock drop of 400 units without matching patient OPD records"*).
* **How to Use**:
  - Click on any anomaly entry to open the **Investigation Modal**.
  - Review the comparative baseline vs. actual observed movement.
  - Use this page to catch **leakage/theft**, **unreported batch spoilage**, or **unrecognized disease outbreaks** before formal hospital notification.

---

### Page 9: Voice-First Stock Reporting (`/voice`)
* **URL**: `http://localhost:3000/voice`
* **Target Audience**: Frontline ASHA Workers, Rural Pharmacists.
* **What You See**:
  - **Audio Recording Interface**: A prominent microphone record button with live pulse animation.
  - **Language Selection**: Supports Hindi, Marathi, and English.
  - **Live Audio Player**: Playback control to review your recording.
  - **STT Transcript Box**: Displays the text transcribed by `faster-whisper`.
  - **Gemini Extraction Card**: Structured JSON extraction showing:
    - *Identified Medicine* (e.g., Paracetamol 500mg)
    - *Extracted Quantity* (e.g., 200 tablets)
    - *Extracted Action* (e.g., `received` or `dispensed`)
  - **Voice Feedback Player**: An audio player streaming `edge-tts` confirmation speech back to the worker in their spoken language.
* **How to Use**:
  1. Select your facility (e.g., `MH-13-PHC-036`).
  2. Click the **Record Microphone** button.
  3. Speak naturally (e.g., in Hindi: *"PHC Kheda mein aaj 300 paracetamol distribute kiya aur 50 ORS packet receive hue"*).
  4. Click **Stop Recording**.
  5. The system automatically transcribes, extracts the quantities via Gemini, appends the entries to the stock ledger, and reads back the confirmation audio aloud.

---

### Page 10: Operational Hospital Metrics (`/operational`)
* **URL**: `http://localhost:3000/operational`
* **Target Audience**: Hospital Administrators, PHC In-Charges, District Officers.
* **What You See**:
  - Three distinct operational tabs:
    1. **Daily Footfall**: Outpatient (OPD) count, Inpatient (IPD) admissions, and institutional deliveries.
    2. **Staff Attendance**: Daily roster tracking Doctors, Pharmacists, Nurses, and Lab Techs (`Present` / `Absent`, Shift assignment).
    3. **Bed Occupancy**: Total beds, occupied beds, oxygen-supported beds, and ICU bed availability.
  - **Log New Operational Data Button**: Modal to record today's footfall, attendance, or bed status.
* **How to Use**:
  - Select the desired tab.
  - Click **Log Entry**, enter the daily figures, and submit.
  - *Why this matters*: The AI engine cross-references footfall spikes with medicine consumption to detect disease outbreaks.

---

### Page 11: Geospatial Facility Map (`/map`)
* **URL**: `http://localhost:3000/map`
* **Target Audience**: State Programme Managers, National Policymakers, Logistics Coordinators.
* **What You See**:
  - An interactive full-screen Leaflet OpenStreetMap view of India.
  - **~20,000 Geocoded Facilities**: Visualized using Leaflet MarkerCluster.
  - **Filters**: Filter facilities by type (`PHC`, `CHC`, `SDH`, `DW`) and by current stock status (`OUT`, `LOW`, `OK`).
  - **View Modes**: Toggle between *Clustered Markers*, *Heatmap Density Overlay*, or *Both*.
  - **Interactive Facility Popups**: Clicking any facility pin reveals:
    - Facility Name & Code
    - Total Beds & Operational Status
    - Current Days of Medicine Cover
    - Count of Stockout vs. Low-Stock medicines
* **How to Use**:
  - Zoom into a specific district (e.g., Nagpur, Maharashtra).
  - Filter for `Status = OUT` to see red clustering around vulnerable healthcare sub-districts.
  - Identify nearby district warehouses or CHCs with surplus stock to plan vehicle routes.

---

### Page 12: National Essential Medicines Formulary (`/medicines`)
* **URL**: `http://localhost:3000/medicines`
* **Target Audience**: Pharmacists, Doctors, Procurement Officers.
* **What You See**:
  - Searchable catalog of the 50 National List of Essential Medicines (NLEM 2022).
  - **Criticality Badges**:
    - `CRITICAL`: Life-saving emergency drugs (e.g. Adrenaline, Insulin, Oxygen, Artesunate).
    - `HIGH`: Essential antibiotics and maternal health drugs (e.g. Amoxicillin, Oxytocin).
    - `MEDIUM`: Symptomatic treatments (e.g. Paracetamol, Cetirizine, ORS).
    - `LOW`: Routine supplements (e.g. Albendazole, Iron Folic Acid).
  - Therapeutic Categories (Antimicrobial, Cardiovascular, Analgesics, Respiratory, etc.).
* **How to Use**:
  - Search by medicine name or ATC therapeutic category to inspect standard dosage forms and reorder safety thresholds.

---

### Page 13: Facilities Directory (`/facilities`)
* **URL**: `http://localhost:3000/facilities`
* **Target Audience**: All administrative tiers.
* **What You See**:
  - Comprehensive master list of all public health institutions.
  - Filterable by Facility Type (`DW` - District Warehouse, `CHC` - Community Health Centre, `PHC` - Primary Health Centre, `SDH` - Sub-District Hospital) and Status (`OPERATIONAL`, `DEGRADED`, `CLOSED`).
  - Detailed metadata modal displaying bed capacity, latitude/longitude, assigned district, and state.

---

### Page 14: Privacy-Preserving Federated Learning (`/federated`)
* **URL**: `http://localhost:3000/federated`
* **Target Audience**: State Officers, Data Scientists, Policymakers.
* **What You See**:
  - **Federated Round Runner**: A control card to trigger multi-node FedAvg training rounds (choose number of rounds and simulated client nodes).
  - **Run Simulation Button**: Executes the Flower federated learning loop.
  - **Round History Table**: Tracks round number, participating state/district clients, aggregation loss, and Mean Absolute Error (MAE) improvements.
* **How to Use**:
  - Enter `Rounds = 3` and `Clients = 5`.
  - Click **Run Federated Round**.
  - Watch the model aggregate weights across simulated state health silos without centralizing patient health records.

---

### Page 15: AI Model Hub & Registry (`/model`)
* **URL**: `http://localhost:3000/model`
* **Target Audience**: Technical Officers, AI Engineers, Policymakers.
* **What You See**:
  - Registry cards for the four active machine learning architectures:
    1. **StatsForecast Ensemble** (AutoETS + AutoARIMA + SeasonalNaive)
    2. **OR-Tools Redistributor** (Google OR-Tools Mixed Integer Linear Programming)
    3. **Gemini Voice Extractor** (Google Gemini Multilingual NLU)
    4. **Federated Aggregation** (Flower FedAvg Simulation)
  - Details on stack, input/output tensors, training provenance, and latest execution performance metrics.

---

### Page 16: Notification Centre (`/notifications`)
* **URL**: `http://localhost:3000/notifications`
* **Target Audience**: All authenticated users.
* **What You See**:
  - Chronological activity log of incoming real-time notifications.
  - Unread vs. Read status badges.
  - Categorized alerts: Stock Warnings, Transfer Approvals, New Voice Submissions, and System Maintenance messages.
* **How to Use**:
  - Click on any notification to mark it as read.
  - Click **Mark all as read** to clear unread badges.

---

### Page 17: Settings & System Health (`/settings`)
* **URL**: `http://localhost:3000/settings`
* **Target Audience**: All users.
* **What You See**:
  - **User Profile Card**: Displays current user's name, assigned role, facility or district scope, and session token status.
  - **Appearance Switcher**: Instant toggle between **Light Mode** and **Dark Mode**.
  - **Password Change Card**: Form to update current login password.
  - **Live Service Health Monitor**:
    - Backend API status (`OK`)
    - Database connectivity (Supabase PostgreSQL ping time)
    - Redis Cache connectivity (Upstash TLS status)
    - AI Engine microservice status
    - Voice Engine microservice status
* **How to Use**:
  - Check the health cards if any data stops updating; it will pinpoint which microservice requires attention.

---

### Page 18: Design System Showcase (`/design-system`)
* **URL**: `http://localhost:3000/design-system`
* **Target Audience**: Developers, UI/UX evaluators.
* **What You See**:
  - Comprehensive living styleguide of the IBM Carbon Design System implementation.
  - Color palette swatches, typography scales (IBM Plex Sans), button states, badge variations, empty states, and skeleton loaders.

---

## 6. End-to-End Practical Workflows

### Workflow A: Frontline Pharmacist Records Daily Dispense
1. Log in as `Anita Deshmukh` (`pharmacist.kheda`).
2. Go to **Inventory** (`/inventory`).
3. Click **Log Movement**.
4. Select `Paracetamol 500mg`, set delta to `-45`, select reason `DISPENSED`.
5. Click **Submit**. Current balance immediately reflects the subtraction.

### Workflow B: ASHA Worker Submits Voice Stock Report
1. Log in as `Kavita Meshram` (`asha.nagpur`). You land directly on `/voice`.
2. Select your language (e.g., Hindi).
3. Click **Record** and speak: *"PHC Kheda mein Amoxicillin ke 150 capsule aaye hain aur ORS ke 20 packet bache hain"*.
4. Click **Stop**.
5. Within seconds, Faster-Whisper transcribes your voice, Gemini extracts the exact quantities, the stock ledger is updated, and a spoken audio confirmation plays back.

### Workflow C: Handling an Outbreak Shortage (District Officer)
1. Log in as `Sneha Kulkarni` (`officer.nagpur`).
2. Go to **Dashboard** (`/dashboard`). You notice a `CRITICAL` alert: `PHC Kheda` is running out of `ORS` and `Paracetamol` due to a sudden dengue surge.
3. Navigate to **Transfers** (`/transfers`).
4. You see an OR-Tools proposed transfer:
   - *From*: Drug Warehouse Nagpur (`MH-13-DW-000`)
   - *To*: PHC Kheda (`MH-13-PHC-036`)
   - *Medicine*: Paracetamol 500mg (1,200 tablets)
   - *Reason*: Balanced by deficit and 32 km transit distance.
5. Click **Approve**.
6. When the warehouse confirms the van departed, click **Dispatch**.
7. When delivered at PHC Kheda, click **Mark Delivered**. The stock levels at both locations update automatically.

---

## 7. How the AI & Mathematical Engines Work Under the Hood

### 1. Append-Only Stock Ledger Mechanics
Unlike traditional CRUD inventory systems where stock is a single cell updated with `UPDATE inventory SET quantity = 50`, Aushad Saathi strictly uses an **append-only ledger** model:
$$\text{Current Stock}(f, m) = \sum_{i=1}^{N} \Delta_{i}(f, m)$$
where $f$ is the facility, $m$ is the medicine, and $\Delta_i$ is the signed integer delta of transaction $i$. This guarantees an unforgeable audit trail that cannot be silently manipulated.

### 2. Probabilistic Time-Series Forecasting
The AI engine runs an automated ensemble of statistical models via `StatsForecast`:
- **AutoARIMA**: Captures autoregressive lag dynamics and seasonal moving averages.
- **AutoETS**: Decomposes historical consumption into Error, Trend, and Seasonal components.
- **SeasonalNaive**: Sets the baseline seasonal benchmark.
The model outputs probabilistic percentiles:
- $q_{10}$: Conservative lower bound.
- $q_{50}$: Median expected demand.
- $q_{90}$: Upper bound (critical for surge buffer preparation).

### 3. Mixed Integer Linear Programming (MILP) Redistribution
The OR-Tools optimizer formulates stock rebalancing as a minimum-cost flow network problem:
$$\min \sum_{i \in \text{Surplus}} \sum_{j \in \text{Deficit}} \sum_{m} \left( c_{ij} \cdot X_{ijm} - w_m \cdot U_{jm} \right)$$
Subject to:
1. **Supply Bounds**: Total medicine sent from source $i$ cannot exceed its safe surplus buffer.
2. **Deficit Satisfaction**: Total medicine received by destination $j$ cannot exceed its required reorder ceiling.
3. **Distance Constraints**: Transfers are constrained to a maximum transit distance (default 80 km) to ensure viable road delivery.
4. **Priority Weighting**: Critical emergency drugs ($w_m$) are prioritized over low-criticality supplements.

### 4. Anomaly Detection
An Isolation Forest algorithm partitions multi-dimensional vectors (consumption rate, transaction frequency, ratio of dispensing to OPD footfall):
- If a facility logs massive stock decreases without a corresponding surge in OPD patient registrations, the anomaly score crosses the contamination threshold ($\alpha = 0.02$).
- The system generates an Anomaly record with calculated Z-scores and contextual natural language explanation for auditors.

---

## 8. CLI Reference & Management Commands

All background operations can be managed via the project's centralized `Makefile` and scripts:

| Command | Purpose |
| :--- | :--- |
| `make demo` | Launches all 4 microservices simultaneously (Backend :8000, AI :8001, Voice :8002, Frontend :3000). |
| `make demo-scenario` | Seeds a 12-month dengue outbreak history in Nagpur and triggers the full AI forecast, anomaly, and redistribution pipeline. |
| `make demo-reset` | Safely purges only `SIMULATED` and `DERIVED` data for hero demo facilities without touching official records. |
| `make fetch-data` | Runs the automated data ingestion pipeline pulling Kaggle facilities, NLEM formulary, and data.gov.in datasets into Supabase. |
| `make migrate` | Applies all Alembic database schema migrations to the Supabase PostgreSQL instance. |
| `make seed` | Idempotently loads the core reference hierarchy (states, districts, demo users). |
| `make db-check` | Tests network latency and connection health to Supabase PostgreSQL and Upstash Redis. |

---

## 9. Summary & Quick Reference

Aushad Saathi bridges the critical gap between raw frontline health operations and high-level supply chain logistics. By combining an **unalterable ledger**, **multilingual voice reporting**, **predictive time-series AI**, and **automated redistribution**, it ensures that essential medicines are where patients need them, before shortages occur.
