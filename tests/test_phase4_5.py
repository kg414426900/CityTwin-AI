from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas import SignalTimingSchema
from app.simulation.engine import next_phase, run_headless_simulation, signal_lamps


def test_signal_phase_cycle_and_lamps() -> None:
    phase = "NS_GREEN"
    visited = [phase]
    for _ in range(6):
        phase = next_phase(phase)
        visited.append(phase)
    assert visited == [
        "NS_GREEN",
        "NS_YELLOW",
        "ALL_RED_1",
        "EW_GREEN",
        "EW_YELLOW",
        "ALL_RED_2",
        "NS_GREEN",
    ]
    assert signal_lamps("NS_GREEN") == {"NS": "green", "EW": "red"}
    assert signal_lamps("ALL_RED_1") == {"NS": "red", "EW": "red"}
    assert signal_lamps("EW_YELLOW") == {"NS": "red", "EW": "yellow"}


def test_simulation_is_deterministic_for_identical_seed() -> None:
    timings = SignalTimingSchema(nsGreenSeconds=12, ewGreenSeconds=12, yellowSeconds=3, allRedSeconds=1.5)
    run_a = run_headless_simulation(
        label="A", seed=2026, demand_veh_per_hour=1800, duration_seconds=180, signal_timings=timings
    )
    run_b = run_headless_simulation(
        label="B", seed=2026, demand_veh_per_hour=1800, duration_seconds=180, signal_timings=timings
    )
    assert run_a.total_volume == run_b.total_volume
    assert run_a.throughput == run_b.throughput
    assert run_a.avg_wait_seconds == run_b.avg_wait_seconds
    assert run_a.max_queue_length == run_b.max_queue_length


def test_what_if_detects_worsened_outcome_when_road_blocked() -> None:
    client = TestClient(create_app())
    payload = {
        "seed": 2026,
        "demandVehPerHour": 1800,
        "durationSeconds": 180,
        "baseline": {
            "label": "Open Intersection",
            "signalTimings": {"nsGreenSeconds": 12, "ewGreenSeconds": 12, "yellowSeconds": 3, "allRedSeconds": 1.5},
            "closedRoads": [],
            "isolatedRoads": [],
        },
        "modified": {
            "label": "East Blocked",
            "signalTimings": {"nsGreenSeconds": 12, "ewGreenSeconds": 12, "yellowSeconds": 3, "allRedSeconds": 1.5},
            "closedRoads": [],
            "isolatedRoads": ["east"],
        },
    }
    res = client.post("/api/v1/reports/what-if", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert body["outcome"] == "worsened"
    assert body["deltaAvgWaitSeconds"] > 0
    assert body["deltaThroughput"] < 0
    assert len(body["baseline"]["series"]) > 0


def test_what_if_rejects_invalid_inputs() -> None:
    client = TestClient(create_app())
    bad_payload = {
        "seed": -5,
        "demandVehPerHour": 99999,
        "durationSeconds": 10,
        "baseline": {"label": "Base", "signalTimings": {"nsGreenSeconds": 0, "ewGreenSeconds": 12}},
        "modified": {"label": "Mod", "closedRoads": ["diagonal"]},
    }
    res = client.post("/api/v1/reports/what-if", json=bad_payload)
    assert res.status_code == 422


def test_csv_report_export_contains_computed_rows() -> None:
    client = TestClient(create_app())
    payload = {
        "seed": 2026,
        "demandVehPerHour": 1440,
        "durationSeconds": 120,
        "baseline": {
            "label": "Baseline",
            "signalTimings": {"nsGreenSeconds": 12, "ewGreenSeconds": 12, "yellowSeconds": 3, "allRedSeconds": 1.5},
            "closedRoads": [],
            "isolatedRoads": [],
        },
        "modified": {
            "label": "Longer NS Green",
            "signalTimings": {"nsGreenSeconds": 20, "ewGreenSeconds": 10, "yellowSeconds": 3, "allRedSeconds": 1.5},
            "closedRoads": [],
            "isolatedRoads": [],
        },
    }
    res = client.post("/api/v1/reports/csv", json=payload)
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    text = res.text
    assert "CityTwin AI" in text
    assert "Throughput Served (veh)" in text
    assert "Time (s),Baseline Avg Wait (s)" in text


def test_forecast_evaluation_returns_honest_metrics_and_limitations() -> None:
    client = TestClient(create_app())
    res = client.post(
        "/api/v1/forecast/evaluate",
        json={"seed": 2026, "horizonMinutes": 15, "baseDemandVehPerHour": 1800},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["dataSourceLabel"] == "Synthetic Simulation Data"
    assert body["horizonMinutes"] == 15
    assert body["trainSamples"] > 0
    assert body["testSamples"] > 0
    assert body["modelMae"] >= 0
    assert body["baselineMae"] >= 0
    assert any(p["split"] == "test" for p in body["points"])
    assert len(body["limitations"]) >= 3
