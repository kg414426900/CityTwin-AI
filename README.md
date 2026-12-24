# CityTwin AI — Smart Traffic Command Center

> **Operational Notice:** CityTwin AI is a **deterministic traffic planning simulation**, not a live municipal monitoring system. It does **not** display live camera feeds or control real-world traffic signals. All forecasting benchmarks are trained and evaluated on **clearly labeled synthetic simulation data** with no claim of unvalidated real-world accuracy.

---

## Key Capabilities

- **Interactive 3D Digital Twin (React Three Fiber + Three.js):** Procedurally built 4-way urban intersection with glass curtain-wall buildings, raised curbs, zebra crosswalks, ADA tactile strips, far-side traffic signal mast arms, street lamps, trees, sedans, SUVs, hatchbacks, and a transit bus. Includes orbit, zoom, pan, 4 camera presets, reset view, and collapsible dark command-center panels.
- **Deterministic Traffic Simulation Engine:** Seeded PRNG (`Mulberry32`) vehicle arrivals, car-following gap enforcement, brake-light feedback, stop-bar queuing on red/yellow, configurable `1x / 2x / 4x` speeds, and Start / Pause / Reset controls. Strict conservation invariant: `totalVolume === activeVehicles + throughput`.
- **NetworkX Road Network & Closures:** Directed corridor graph with perimeter bypass ring connectors.
  - **Open:** Direct signalized movement through the central intersection.
  - **Reroute (Close Link):** Closes the main hub link and computes the shortest bypass detour (`+m` detour reported).
  - **Block (Isolate Corridor):** Removes hub and bypass connectors (`NetworkXNoPath`), surfaces a red alert banner, and queues vehicles behind the stop bar.
- **Scenario Persistence & Comparison (FastAPI + SQLAlchemy + PostgreSQL):** Save, list, reopen, delete, and server-compare scenarios. Defaults to PostgreSQL (`docker-compose.yml` included); supports an explicit `sqlite:///./citytwin_dev.db` fallback for local dev without Docker/PostgreSQL installed. Health badges always display the true active database dialect (`PG OK` vs `SQLite OK` vs `DB Down` vs `API Off`).
- **What-If Simulator & CSV Report Export:** Run Baseline vs Modified scenarios under identical demand, RNG seed, and duration. Compares average wait time, vehicles served (throughput), peak queue length, and rerouted count with Recharts time-series charts. Clearly flags **worsened** outcomes as well as improvements. Exports a full downloadable CSV report.
- **Congestion Forecasting (scikit-learn):** Trains a `Ridge` regression model with lag + cyclical time features on a 6-hour synthetic demand wave and evaluates strictly on the **held-out later 25%** future time period against a naive persistence baseline (`MAE` & `RMSE`).

---

## System Architecture

```text
+-------------------------------------------------------------------+
|             Frontend (React + TypeScript + Vite + R3F)            |
|  - 3D Digital Twin (Three.js / Drei)                              |
|  - Dark Command-Center Dashboard (Tailwind CSS)                   |
|  - Live Metrics & What-If / Forecast Charts (Recharts)            |
|  - Typed API Client with Timeout & Error States                   |
+-------------------------------+-----------------------------------+
                                | HTTP REST JSON / CSV
                                v
+-------------------------------------------------------------------+
|                    Backend (FastAPI + Python)                     |
|  - Pydantic v2 validation & OpenAPI docs (/docs)                  |
|  - NetworkX directed graph router (closures & detours)            |
|  - Deterministic headless simulation engine                       |
|  - scikit-learn Ridge forecasting vs naive baseline               |
|  - Streaming CSV report exporter                                  |
+----------------+------------------------------+-------------------+
                 |                              |
                 v                              v
+-----------------------------+  +----------------------------------+
| PostgreSQL 16 + SQLAlchemy  |  | Future Authorized Feed Adapter   |
| - scenarios table           |  | (Inactive — simulation mode      |
|   (config + summary JSON)   |  |  only by default)                |
+-----------------------------+  +----------------------------------+
```

---

## Quick Start (Windows PowerShell — Local Dev)

### 1. Backend (Terminal 1)

```powershell
Set-Location "C:\Users\laptop expert\.gemini\antigravity\scratch\citytwin-ai\backend"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt

# Option A: PostgreSQL (when running locally or via Docker)
# $env:DATABASE_URL="postgresql+psycopg://citytwin:YOUR_PASSWORD@localhost:5432/citytwin_db"

# Option B: Local SQLite fallback when PostgreSQL is not installed yet
$env:DATABASE_URL="sqlite:///./citytwin_dev.db"

uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend (Terminal 2)

```powershell
Set-Location "C:\Users\laptop expert\.gemini\antigravity\scratch\citytwin-ai\frontend"
npm install
npm run dev
```

Open **`http://localhost:5173`** (Frontend) and **`http://127.0.0.1:8000/docs`** (FastAPI Swagger Docs).

---

## Docker Compose Deployment (Full Stack + PostgreSQL)

> Never commit `.env` or real passwords. Copy `.env.example` to `.env` first and set a strong `POSTGRES_PASSWORD`.

```powershell
Copy-Item .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a local secret
docker compose up --build -d
```

- Frontend (Nginx): `http://localhost:8080`
- Backend (FastAPI): `http://localhost:8000/docs`
- PostgreSQL 16: `localhost:5432` (initialized automatically by SQLAlchemy `create_all` on backend startup)

Stop services:
```powershell
docker compose down
```

---

## Automated Tests & Build

```powershell
# Backend tests (routing, signal cycle, determinism, what-if, invalid inputs, CSV, forecast)
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend strict TypeScript check & production build
Set-Location ..\frontend
npm run build
```

---

## API Endpoints Summary

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health + active DB dialect & connection status |
| `GET` | `/api/v1/routing/network` | Directed corridor graph nodes/edges with open/closed flags |
| `POST` | `/api/v1/routing/plan` | Shortest NetworkX path for an OD pair under closures |
| `POST` | `/api/v1/routing/matrix` | All four through-corridor route plans |
| `GET/POST` | `/api/v1/scenarios` | List or persist scenario config & computed metrics |
| `GET/DELETE` | `/api/v1/scenarios/{id}` | Reopen or delete a saved scenario |
| `POST` | `/api/v1/scenarios/compare` | Compare two saved scenarios (warns if conditions differ) |
| `POST` | `/api/v1/reports/what-if` | Run deterministic Baseline vs Modified simulation |
| `POST` | `/api/v1/reports/csv` | Stream downloadable CSV comparison report |
| `POST` | `/api/v1/forecast/evaluate` | Evaluate Ridge forecast vs naive baseline on future split |

---

## Data Sources, Assets & Limitations

- **3D Assets:** 100% original procedural Three.js geometry and canvas PBR textures (`docs/ASSET_SOURCES.md`).
- **Traffic Data:** Deterministic simulation-generated data only. No live municipal feeds.
- **Forecasting Limitations:** Trained on synthetic demand waves for a single intersection; does not capture weather, accidents, pedestrian surges, or multi-intersection signal coordination. Must be recalibrated with authorized field data before any real-world planning decisions.

## Documentation

- [Architecture & Cross-Phase Contracts](./docs/ARCHITECTURE.md)
- [Asset & Texture Sources](./docs/ASSET_SOURCES.md)
- [Phase 3 Backend & PostgreSQL Setup](./docs/PHASE3_SETUP.md)
- [Two-Minute Client Demo Script](./docs/CLIENT_DEMO_GUIDE.md)
