from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.database import check_db_connection, get_db
from app.models import ScenarioModel
from app.schemas import (
    ScenarioCompareRequestSchema,
    ScenarioComparisonSchema,
    ScenarioCreateSchema,
    ScenarioRecordSchema,
    ScenarioSummaryMetricsSchema,
    SignalTimingSchema,
    SimulationConfigSchema,
)

router = APIRouter(prefix="/scenarios", tags=["scenarios"])


def _require_db() -> None:
    ok, err = check_db_connection()
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database unavailable ({err or 'connection error'}). Start PostgreSQL or configure DATABASE_URL.",
        )


def _to_schema(row: ScenarioModel) -> ScenarioRecordSchema:
    summary = None
    if (
        row.total_volume is not None
        and row.throughput is not None
        and row.avg_wait_seconds is not None
        and row.max_queue_length is not None
        and row.level_of_service is not None
    ):
        summary = ScenarioSummaryMetricsSchema(
            elapsedSeconds=row.elapsed_seconds or 0.0,
            totalVolume=row.total_volume,
            throughput=row.throughput,
            avgWaitSeconds=row.avg_wait_seconds,
            maxQueueLength=row.max_queue_length,
            reroutedCount=row.rerouted_count or 0,
            levelOfService=row.level_of_service,  # type: ignore[arg-type]
        )

    return ScenarioRecordSchema(
        id=row.id,
        name=row.name,
        description=row.description,
        config=SimulationConfigSchema(
            seed=row.seed,
            durationSeconds=row.duration_seconds,
            demandVehPerHour=row.demand_veh_per_hour,
            speedMultiplier=row.speed_multiplier,
            signalTimings=SignalTimingSchema(**row.signal_timings_json),
            closedRoads=row.closed_roads_json or [],
            isolatedRoads=row.isolated_roads_json or [],
            dataSourceMode=row.data_source_mode,  # type: ignore[arg-type]
        ),
        summaryMetrics=summary,
        createdAt=row.created_at,
    )


@router.get("", response_model=list[ScenarioRecordSchema])
def list_scenarios(db: Session = Depends(get_db)) -> list[ScenarioRecordSchema]:
    _require_db()
    rows = db.scalars(select(ScenarioModel).order_by(desc(ScenarioModel.created_at))).all()
    return [_to_schema(r) for r in rows]


@router.post("", response_model=ScenarioRecordSchema, status_code=status.HTTP_201_CREATED)
def create_scenario(
    payload: ScenarioCreateSchema,
    db: Session = Depends(get_db),
) -> ScenarioRecordSchema:
    _require_db()
    m = payload.summaryMetrics
    row = ScenarioModel(
        name=payload.name.strip(),
        description=payload.description.strip(),
        seed=payload.config.seed,
        duration_seconds=payload.config.durationSeconds,
        demand_veh_per_hour=payload.config.demandVehPerHour,
        speed_multiplier=payload.config.speedMultiplier,
        signal_timings_json=payload.config.signalTimings.model_dump(),
        closed_roads_json=list(payload.config.closedRoads),
        isolated_roads_json=list(payload.config.isolatedRoads),
        data_source_mode=payload.config.dataSourceMode,
        elapsed_seconds=m.elapsedSeconds if m else None,
        total_volume=m.totalVolume if m else None,
        throughput=m.throughput if m else None,
        avg_wait_seconds=m.avgWaitSeconds if m else None,
        max_queue_length=m.maxQueueLength if m else None,
        rerouted_count=m.reroutedCount if m else None,
        level_of_service=m.levelOfService if m else None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_schema(row)


@router.get("/{scenario_id}", response_model=ScenarioRecordSchema)
def get_scenario(scenario_id: str, db: Session = Depends(get_db)) -> ScenarioRecordSchema:
    _require_db()
    row = db.get(ScenarioModel, scenario_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scenario not found.")
    return _to_schema(row)


@router.delete("/{scenario_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scenario(scenario_id: str, db: Session = Depends(get_db)) -> Response:
    _require_db()
    row = db.get(ScenarioModel, scenario_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scenario not found.")
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/compare", response_model=ScenarioComparisonSchema)
def compare_scenarios(
    payload: ScenarioCompareRequestSchema,
    db: Session = Depends(get_db),
) -> ScenarioComparisonSchema:
    _require_db()
    base = db.get(ScenarioModel, payload.baselineScenarioId)
    mod = db.get(ScenarioModel, payload.modifiedScenarioId)
    if base is None or mod is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both scenarios were not found.",
        )

    warnings: list[str] = []
    if base.seed != mod.seed:
        warnings.append(f"Different RNG seeds ({base.seed} vs {mod.seed}).")
    if base.demand_veh_per_hour != mod.demand_veh_per_hour:
        warnings.append(
            f"Different traffic demands ({base.demand_veh_per_hour} vs {mod.demand_veh_per_hour} vph)."
        )
    if base.elapsed_seconds is not None and mod.elapsed_seconds is not None:
        if abs(base.elapsed_seconds - mod.elapsed_seconds) > 5:
            warnings.append(
                f"Different elapsed durations ({base.elapsed_seconds:.0f}s vs {mod.elapsed_seconds:.0f}s)."
            )

    if (
        base.avg_wait_seconds is None
        or mod.avg_wait_seconds is None
        or base.throughput is None
        or mod.throughput is None
        or base.max_queue_length is None
        or mod.max_queue_length is None
    ):
        return ScenarioComparisonSchema(
            baselineScenarioId=base.id,
            modifiedScenarioId=mod.id,
            baselineName=base.name,
            modifiedName=mod.name,
            sameConditions=len(warnings) == 0,
            conditionWarnings=warnings + ["One or both scenarios lack recorded metrics."],
            deltaAvgWaitSeconds=None,
            deltaThroughput=None,
            deltaMaxQueueLength=None,
            deltaReroutedCount=None,
            outcome="incomplete",
        )

    d_wait = round(mod.avg_wait_seconds - base.avg_wait_seconds, 2)
    d_thru = mod.throughput - base.throughput
    d_queue = mod.max_queue_length - base.max_queue_length
    d_reroute = (mod.rerouted_count or 0) - (base.rerouted_count or 0)

    if d_wait < -0.5 or (abs(d_wait) <= 0.5 and d_queue < 0):
        outcome = "improved"
    elif d_wait > 0.5 or (abs(d_wait) <= 0.5 and d_queue > 0):
        outcome = "worsened"
    else:
        outcome = "neutral"

    return ScenarioComparisonSchema(
        baselineScenarioId=base.id,
        modifiedScenarioId=mod.id,
        baselineName=base.name,
        modifiedName=mod.name,
        sameConditions=len(warnings) == 0,
        conditionWarnings=warnings,
        deltaAvgWaitSeconds=d_wait,
        deltaThroughput=d_thru,
        deltaMaxQueueLength=d_queue,
        deltaReroutedCount=d_reroute,
        outcome=outcome,
    )
