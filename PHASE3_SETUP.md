# CityTwin AI — Phase 3 Backend & PostgreSQL Setup

> **Operational Notice:** CityTwin AI is a deterministic traffic simulation and planning tool, not a live city monitoring system.

## 1. Architecture Added in Phase 3

- **FastAPI Backend (`backend/app/main.py`)**
  - `GET /api/v1/health` — reports API health, active SQLAlchemy dialect (`postgresql` or `sqlite`), and live database connection status.
  - `GET /api/v1/routing/network` — returns the NetworkX directed corridor graph nodes and edges with open/closed state.
  - `POST /api/v1/routing/plan` — computes shortest path for an origin/destination pair under current closures.
  - `POST /api/v1/routing/matrix` — computes all four through-corridor route plans (`direct`, `rerouted`, or `no_route`).
  - `GET /api/v1/scenarios` — lists saved scenarios ordered newest first.
  - `POST /api/v1/scenarios` — persists scenario configuration + computed simulation metrics.
  - `GET /api/v1/scenarios/{id}` — retrieves a saved scenario to reopen in the 3D simulator.
  - `DELETE /api/v1/scenarios/{id}` — removes a saved scenario.
  - `POST /api/v1/scenarios/compare` — computes delta Average Wait, Throughput, Max Queue, and Rerouted counts between two saved scenarios, warning if seed/demand/duration differ.
  - Interactive Swagger docs at `http://localhost:8000/docs`.

## 2. Road Network & Closure Semantics (NetworkX)

Each corridor has an outer portal (`north_entry`, `south_entry`, `east_entry`, `west_entry`) connected to:
1. **Main intersection links (`<road>_entry <-> hub`)** — fast direct path through the signalized intersection.
2. **Perimeter bypass ring connectors** (`NE`, `SE`, `SW`, `NW` bypasses) — longer, slower alternate routes around the block.

- **Close Intersection Link (`closedRoads`):** removes `<road>_entry <-> hub` edges so NetworkX automatically reroutes traffic around the perimeter bypass (`status: "rerouted"`).
- **Block Full Corridor (`isolatedRoads`):** removes both the hub links and bypass connectors incident to that portal, causing `NetworkXNoPath` (`status: "no_route"`). The frontend shows a clear alert and queues vehicles cleanly behind the stop bar.

## 3. PostgreSQL Local Setup (Windows)

### Option A — Docker Compose (Recommended)
1. Copy `.env.example` to `.env` and change `POSTGRES_PASSWORD`.
2. Start PostgreSQL:
   ```powershell
   docker compose up -d postgres
   ```
3. Verify the container is healthy:
   ```powershell
   docker compose ps
   ```

### Option B — Native Windows PostgreSQL Installer
1. Install PostgreSQL 16 from https://www.postgresql.org/download/windows/
2. Create the database and user using `psql`:
   ```sql
   CREATE USER citytwin WITH PASSWORD 'your_local_password';
   CREATE DATABASE citytwin_db OWNER citytwin;
   ```
3. Set `DATABASE_URL` in `.env`:
   ```env
   DATABASE_URL=postgresql+psycopg://citytwin:your_local_password@localhost:5432/citytwin_db
   ```

### Explicit Dev Fallback (When PostgreSQL Is Not Installed Yet)
SQLAlchemy defaults to PostgreSQL. If you want to test saving/reopening scenarios locally before installing PostgreSQL or Docker, explicitly set:
```powershell
$env:DATABASE_URL="sqlite:///./citytwin_dev.db"
```
The UI and `GET /api/v1/health` always display the exact active database dialect (`postgresql` vs `sqlite`) honestly.

## 4. Running Backend Locally (Windows PowerShell)

```powershell
Set-Location "C:\Users\laptop expert\.gemini\antigravity\scratch\citytwin-ai\backend"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## 5. Running Automated Tests

```powershell
Set-Location "C:\Users\laptop expert\.gemini\antigravity\scratch\citytwin-ai\backend"
.\.venv\Scripts\Activate.ps1
pytest
```
