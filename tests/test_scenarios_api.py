import os
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Configure a temporary isolated SQLite file before importing app modules
TEST_DB_PATH = Path(__file__).parent / "test_citytwin.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

from app import database  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models import Base  # noqa: E402


def _setup_test_client() -> TestClient:
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    engine = create_engine(
        f"sqlite:///{TEST_DB_PATH.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    database.engine = engine
    database.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    return TestClient(create_app())


def test_save_reopen_compare_and_delete_scenarios() -> None:
    client = _setup_test_client()

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["databaseConnected"] is True

    baseline_payload = {
        "name": "Baseline Normal Flow",
        "description": "Default 12s NS/EW signals, all roads open",
        "config": {
            "seed": 2026,
            "durationSeconds": 3600,
            "demandVehPerHour": 1440,
            "speedMultiplier": 1.0,
            "signalTimings": {
                "nsGreenSeconds": 12,
                "ewGreenSeconds": 12,
                "yellowSeconds": 3,
                "allRedSeconds": 1.5,
            },
            "closedRoads": [],
            "isolatedRoads": [],
            "dataSourceMode": "simulation",
        },
        "summaryMetrics": {
            "elapsedSeconds": 120.0,
            "totalVolume": 52,
            "throughput": 42,
            "avgWaitSeconds": 6.4,
            "maxQueueLength": 3,
            "reroutedCount": 0,
            "levelOfService": "A",
        },
    }

    r1 = client.post("/api/v1/scenarios", json=baseline_payload)
    assert r1.status_code == 201
    base_id = r1.json()["id"]

    modified_payload = {
        **baseline_payload,
        "name": "East Arm Closed (Bypass Active)",
        "description": "Closed E-BLVD main intersection link",
        "config": {
            **baseline_payload["config"],
            "closedRoads": ["east"],
        },
        "summaryMetrics": {
            "elapsedSeconds": 120.0,
            "totalVolume": 52,
            "throughput": 37,
            "avgWaitSeconds": 9.8,
            "maxQueueLength": 5,
            "reroutedCount": 8,
            "levelOfService": "A",
        },
    }

    r2 = client.post("/api/v1/scenarios", json=modified_payload)
    assert r2.status_code == 201
    mod_id = r2.json()["id"]

    # List scenario history
    listed = client.get("/api/v1/scenarios")
    assert listed.status_code == 200
    assert len(listed.json()) == 2

    # Reopen single scenario
    reopened = client.get(f"/api/v1/scenarios/{mod_id}")
    assert reopened.status_code == 200
    assert reopened.json()["config"]["closedRoads"] == ["east"]
    assert reopened.json()["summaryMetrics"]["reroutedCount"] == 8

    # Compare baseline vs modified (same seed, demand, duration)
    cmp_res = client.post(
        "/api/v1/scenarios/compare",
        json={"baselineScenarioId": base_id, "modifiedScenarioId": mod_id},
    )
    assert cmp_res.status_code == 200
    cmp_data = cmp_res.json()
    assert cmp_data["sameConditions"] is True
    assert cmp_data["outcome"] == "worsened"
    assert cmp_data["deltaAvgWaitSeconds"] == 3.4
    assert cmp_data["deltaThroughput"] == -5
    assert cmp_data["deltaMaxQueueLength"] == 2
    assert cmp_data["deltaReroutedCount"] == 8

    # Delete scenario
    deleted = client.delete(f"/api/v1/scenarios/{mod_id}")
    assert deleted.status_code == 204
    assert client.get(f"/api/v1/scenarios/{mod_id}").status_code == 404

    database.engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def test_routing_endpoint_returns_reroute_and_no_route() -> None:
    client = _setup_test_client()

    res_reroute = client.post(
        "/api/v1/routing/plan",
        json={"origin": "west", "destination": "east", "closedRoads": ["east"], "isolatedRoads": []},
    )
    assert res_reroute.status_code == 200
    assert res_reroute.json()["status"] == "rerouted"

    res_blocked = client.post(
        "/api/v1/routing/plan",
        json={"origin": "west", "destination": "east", "closedRoads": [], "isolatedRoads": ["east"]},
    )
    assert res_blocked.status_code == 200
    assert res_blocked.json()["status"] == "no_route"
    assert res_blocked.json()["reachable"] is False

    database.engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
