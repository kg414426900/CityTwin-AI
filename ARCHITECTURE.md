# CityTwin AI — Architecture & Cross-Phase Contracts

> **Operational Notice:** CityTwin AI is currently a **deterministic traffic simulation and planning tool**, not a live city monitoring system. It does **not** connect to live municipal cameras or control real-world traffic signals.

## 1. System Architecture

```text
+-------------------------------------------------------------------+
|                   Frontend (React + TS + Vite)                    |
|  - Three.js / React Three Fiber / Drei (Interactive 3D Twin)      |
|  - Tailwind CSS Dark Command-Center Shell                         |
|  - Recharts Analytics Panels (Phases 2-4)                         |
|  - Shared Domain Contracts (src/types/traffic.ts)                 |
+-------------------------------+-----------------------------------+
                                | HTTP REST + WebSocket (Phase 3+)
                                v
+-------------------------------------------------------------------+
|                   Backend (FastAPI + Python)                      |
|  - Pydantic v2 request/response schemas                           |
|  - Deterministic Discrete-Tick Simulation Engine                  |
|  - NetworkX Directed Graph Router (closures & rerouting)          |
|  - WebSocket live state broadcaster                               |
|  - scikit-learn Congestion Forecasting (baseline + ML comparison) |
|  - CSV Report Generator                                           |
+----------------+------------------------------+-------------------+
                 |                              |
                 v                              v
+-----------------------------+  +----------------------------------+
| PostgreSQL + SQLAlchemy     |  | Future Data Feed Adapter Port    |
| - scenarios                 |  | (Inactive stub / interface only) |
| - simulation_runs           |  | Accepts authorized external      |
| - run_metrics_snapshots     |  | traffic volume/speed feeds       |
+-----------------------------+  +----------------------------------+
```

## 2. Phase Roadmap

| Phase | Scope | Key Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation & 3D Digital Twin | Repo structure, shared TS interfaces, interactive 3D intersection with procedural buildings/roads/signals/preview vehicles, orbit/zoom/reset/presets, road selection inspector, dark command-center shell, honest Phase 1 states | **Active** |
| **Phase 2** | Deterministic Traffic Simulation | Seeded RNG vehicle spawner, car-following & stop-bar queuing, configurable NS/EW green-yellow-all-red signal controller, start/pause/reset/speed controls, computed metrics & Recharts live charts | Planned |
| **Phase 3** | Backend, Routing & Persistence | FastAPI service, PostgreSQL + SQLAlchemy schema, NetworkX directed graph with road closures & rerouting (plus disconnected-route queue handling), WebSocket updates, scenario save/load | Planned |
| **Phase 4** | Forecasting, Comparison & Reports | Synthetic labeled dataset pipeline, scikit-learn model evaluated on a held-out future time split against a simple naive baseline, side-by-side baseline vs modified scenario comparison (same seed/demand/duration), CSV report export | Planned |
| **Phase 5** | Testing, Deployment & Demo | Automated pytest/Vitest suites (routing, signals, determinism), Docker Compose full-stack build, deployment guide, 2-minute client demo script | Planned |

## 3. Shared Data Contracts (Phases 1–5)

All phases share the same domain models defined in `frontend/src/types/traffic.ts` (mirrored in `backend/app/schemas/` in Phase 3):

- **Road Graph:** `RoadId`, `Direction`, `RoadSegment`, `TurnConnection`
- **Signal Control:** `SignalPhase` (`NS_GREEN`, `NS_YELLOW`, `ALL_RED_1`, `EW_GREEN`, `EW_YELLOW`, `ALL_RED_2`), `SignalTimingConfig`
- **Simulation:** `SimulationConfig` (seed, demandVehPerHour, signalTimings, closedRoads, speedMultiplier, durationSeconds), `VehicleState`, `RoadMetrics`, `SimulationAlert`, `SimulationMetrics`
- **Scenarios & Forecasting:** `ScenarioRecord`, `ScenarioComparison`, `ForecastPoint`, `ForecastMetadata`

## 4. Future Authorized Real-Data Integration Point

The frontend and backend both separate the **data source adapter** from UI rendering:
- `VITE_DATA_SOURCE_MODE=simulation` (default) drives the app strictly from deterministic simulation output.
- In Phase 3, the backend exposes a clean `TrafficDataAdapter` protocol so an organization with formally authorized traffic counts (e.g., municipal open-data API or inductive-loop CSV feeds) can implement an adapter without altering the 3D renderer or analytics schema.
- No fake camera streams, scraped feeds, or real-world signal actuation endpoints are included.
