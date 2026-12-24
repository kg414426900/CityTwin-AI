import csv
import io

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.forecasting.model import evaluate_congestion_forecast
from app.schemas import (
    ForecastEvaluationResponseSchema,
    ForecastRequestSchema,
    WhatIfRequestSchema,
    WhatIfResponseSchema,
    WhatIfRunSummarySchema,
)
from app.simulation.engine import SimulationRunResult, run_headless_simulation

router = APIRouter(tags=["reports", "forecasting"])


def _to_summary(res: SimulationRunResult) -> WhatIfRunSummarySchema:
    return WhatIfRunSummarySchema(
        label=res.label,
        seed=res.seed,
        demandVehPerHour=res.demand_veh_per_hour,
        durationSeconds=res.duration_seconds,
        signalTimings=res.signal_timings,
        closedRoads=res.closed_roads,
        isolatedRoads=res.isolated_roads,
        totalVolume=res.total_volume,
        throughput=res.throughput,
        avgWaitSeconds=res.avg_wait_seconds,
        maxQueueLength=res.max_queue_length,
        avgQueueLength=res.avg_queue_length,
        reroutedCount=res.rerouted_count,
        strandedCount=res.stranded_count,
        levelOfService=res.level_of_service,
        series=res.series,
    )


def _execute_what_if(payload: WhatIfRequestSchema) -> WhatIfResponseSchema:
    base = run_headless_simulation(
        label=payload.baseline.label,
        seed=payload.seed,
        demand_veh_per_hour=payload.demandVehPerHour,
        duration_seconds=payload.durationSeconds,
        signal_timings=payload.baseline.signalTimings,
        closed_roads=payload.baseline.closedRoads,
        isolated_roads=payload.baseline.isolatedRoads,
    )
    mod = run_headless_simulation(
        label=payload.modified.label,
        seed=payload.seed,
        demand_veh_per_hour=payload.demandVehPerHour,
        duration_seconds=payload.durationSeconds,
        signal_timings=payload.modified.signalTimings,
        closed_roads=payload.modified.closedRoads,
        isolated_roads=payload.modified.isolatedRoads,
    )

    d_wait = round(mod.avg_wait_seconds - base.avg_wait_seconds, 2)
    d_thru = mod.throughput - base.throughput
    d_max_q = mod.max_queue_length - base.max_queue_length
    d_avg_q = round(mod.avg_queue_length - base.avg_queue_length, 2)
    d_reroute = mod.rerouted_count - base.rerouted_count

    if d_wait < -0.5 or (abs(d_wait) <= 0.5 and d_thru > 0 and d_max_q <= 0):
        outcome = "improved"
        msg = (
            f"Modified scenario improved average wait by {abs(d_wait):.2f}s "
            f"(throughput delta {d_thru:+d} veh, max queue delta {d_max_q:+d})."
        )
    elif d_wait > 0.5 or d_max_q > 1 or d_thru < -1:
        outcome = "worsened"
        msg = (
            f"Modified scenario made traffic worse: average wait changed by {d_wait:+.2f}s, "
            f"throughput {d_thru:+d} veh, peak queue {d_max_q:+d}."
        )
    else:
        outcome = "neutral"
        msg = (
            f"Minimal impact under identical conditions (wait {d_wait:+.2f}s, "
            f"throughput {d_thru:+d} veh, peak queue {d_max_q:+d})."
        )

    return WhatIfResponseSchema(
        seed=payload.seed,
        demandVehPerHour=payload.demandVehPerHour,
        durationSeconds=payload.durationSeconds,
        baseline=_to_summary(base),
        modified=_to_summary(mod),
        deltaAvgWaitSeconds=d_wait,
        deltaThroughput=d_thru,
        deltaMaxQueueLength=d_max_q,
        deltaAvgQueueLength=d_avg_q,
        deltaReroutedCount=d_reroute,
        outcome=outcome,
        summaryMessage=msg,
    )


@router.post("/reports/what-if", response_model=WhatIfResponseSchema)
def run_what_if(payload: WhatIfRequestSchema) -> WhatIfResponseSchema:
    return _execute_what_if(payload)


@router.post("/reports/csv")
def export_what_if_csv(payload: WhatIfRequestSchema) -> StreamingResponse:
    result = _execute_what_if(payload)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["CityTwin AI — What-If Traffic Comparison Report (Simulation Data Only)"])
    writer.writerow(["Seed", result.seed, "Demand (vph)", result.demandVehPerHour, "Duration (s)", result.durationSeconds])
    writer.writerow(["Outcome", result.outcome.upper(), "Summary", result.summaryMessage])
    writer.writerow([])
    writer.writerow(["Metric", result.baseline.label, result.modified.label, "Delta (Modified - Baseline)"])
    writer.writerow(["NS Green (s)", result.baseline.signalTimings.nsGreenSeconds, result.modified.signalTimings.nsGreenSeconds, ""])
    writer.writerow(["EW Green (s)", result.baseline.signalTimings.ewGreenSeconds, result.modified.signalTimings.ewGreenSeconds, ""])
    writer.writerow(["Closed Roads (Bypass)", ",".join(result.baseline.closedRoads) or "none", ",".join(result.modified.closedRoads) or "none", ""])
    writer.writerow(["Blocked Roads (No Route)", ",".join(result.baseline.isolatedRoads) or "none", ",".join(result.modified.isolatedRoads) or "none", ""])
    writer.writerow(["Total Volume (veh)", result.baseline.totalVolume, result.modified.totalVolume, result.modified.totalVolume - result.baseline.totalVolume])
    writer.writerow(["Throughput Served (veh)", result.baseline.throughput, result.modified.throughput, result.deltaThroughput])
    writer.writerow(["Avg Waiting Time (s)", result.baseline.avgWaitSeconds, result.modified.avgWaitSeconds, result.deltaAvgWaitSeconds])
    writer.writerow(["Max Queue Length (veh)", result.baseline.maxQueueLength, result.modified.maxQueueLength, result.deltaMaxQueueLength])
    writer.writerow(["Avg Queue Length (veh)", result.baseline.avgQueueLength, result.modified.avgQueueLength, result.deltaAvgQueueLength])
    writer.writerow(["Rerouted Vehicles", result.baseline.reroutedCount, result.modified.reroutedCount, result.deltaReroutedCount])
    writer.writerow(["Level of Service", result.baseline.levelOfService, result.modified.levelOfService, ""])
    writer.writerow([])
    writer.writerow([
        "Time (s)",
        "Baseline Avg Wait (s)",
        "Modified Avg Wait (s)",
        "Baseline Queue (veh)",
        "Modified Queue (veh)",
        "Baseline Throughput (veh)",
        "Modified Throughput (veh)",
    ])
    for bp, mp in zip(result.baseline.series, result.modified.series):
        writer.writerow([
            bp.timeSec,
            bp.avgWaitSeconds,
            mp.avgWaitSeconds,
            bp.queueLength,
            mp.queueLength,
            bp.throughput,
            mp.throughput,
        ])

    buf.seek(0)
    filename = f"citytwin_whatif_seed{result.seed}_{result.demandVehPerHour}vph.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/forecast/evaluate", response_model=ForecastEvaluationResponseSchema)
def run_forecast_evaluation(
    payload: ForecastRequestSchema,
) -> ForecastEvaluationResponseSchema:
    return evaluate_congestion_forecast(
        seed=payload.seed,
        horizon_minutes=payload.horizonMinutes,
        base_demand_veh_per_hour=payload.baseDemandVehPerHour,
    )
