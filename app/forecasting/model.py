import math

from app.schemas import ForecastEvaluationResponseSchema, ForecastPointSchema, SignalTimingSchema
from app.simulation.engine import run_headless_simulation


def _demand_wave(elapsed_sec: float) -> float:
    """
    Smooth multi-peak synthetic demand curve across a 6-hour planning horizon
    (morning ramp -> midday lull -> evening rush-hour peak).
    """
    hours = elapsed_sec / 3600.0
    base = 0.65
    morning_peak = 0.65 * math.exp(-((hours - 1.5) ** 2) / 0.55)
    evening_peak = 0.85 * math.exp(-((hours - 4.4) ** 2) / 0.65)
    return base + morning_peak + evening_peak


def _solve_linear_system(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    """Solve Ax = b using Gaussian elimination with partial pivoting (pure Python)."""
    n = len(rhs)
    aug = [row[:] + [rhs[i]] for i, row in enumerate(matrix)]

    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(aug[r][col]))
        aug[col], aug[pivot_row] = aug[pivot_row], aug[col]
        pivot = aug[col][col]
        if abs(pivot) < 1e-12:
            continue
        for j in range(col, n + 1):
            aug[col][j] /= pivot
        for r in range(n):
            if r == col:
                continue
            factor = aug[r][col]
            for j in range(col, n + 1):
                aug[r][j] -= factor * aug[col][j]

    return [aug[i][n] for i in range(n)]


def _fit_predict_ridge(
    X_train: list[list[float]],
    y_train: list[float],
    X_eval: list[list[float]],
    alpha: float = 2.5,
) -> tuple[list[float], list[float], str]:
    """
    Use scikit-learn Ridge regression when loadable. If Windows Application Control
    blocks scikit-learn's compiled C extensions, solve the identical Ridge objective
    in pure Python via closed-form normal equations and disclose it explicitly.
    """
    try:
        from sklearn.linear_model import Ridge

        model = Ridge(alpha=alpha)
        model.fit(X_train, y_train)
        train_preds = [max(0.0, float(v)) for v in model.predict(X_train)]
        eval_preds = [max(0.0, float(v)) for v in model.predict(X_eval)]
        return (
            train_preds,
            eval_preds,
            "scikit-learn Ridge Regression (lag + cyclical features)",
        )
    except (ImportError, OSError):
        # Closed-form Ridge regression with unpenalized intercept term
        n_features = len(X_train[0])
        dim = n_features + 1  # +1 for intercept (last index)
        xtx = [[0.0 for _ in range(dim)] for _ in range(dim)]
        xty = [0.0 for _ in range(dim)]

        for row, y in zip(X_train, y_train):
            ext = row + [1.0]
            for i in range(dim):
                xty[i] += ext[i] * y
                for j in range(dim):
                    xtx[i][j] += ext[i] * ext[j]

        for i in range(n_features):
            xtx[i][i] += alpha

        weights = _solve_linear_system(xtx, xty)

        def predict_rows(rows: list[list[float]]) -> list[float]:
            preds: list[float] = []
            for row in rows:
                ext = row + [1.0]
                val = sum(w * x for w, x in zip(weights, ext))
                preds.append(max(0.0, val))
            return preds

        return (
            predict_rows(X_train),
            predict_rows(X_eval),
            "Ridge Regression (closed-form fallback — OS policy blocked sklearn DLL)",
        )


def _mae(y_true: list[float], y_pred: list[float]) -> float:
    return sum(abs(a - b) for a, b in zip(y_true, y_pred)) / max(1, len(y_true))


def _rmse(y_true: list[float], y_pred: list[float]) -> float:
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(y_true, y_pred)) / max(1, len(y_true)))


def evaluate_congestion_forecast(
    *,
    seed: int = 2026,
    horizon_minutes: int = 15,
    base_demand_veh_per_hour: int = 1800,
) -> ForecastEvaluationResponseSchema:
    """
    Generate a clearly labeled synthetic simulation dataset, train a Ridge
    regression model on the earlier 75% time window, and evaluate strictly
    on the held-out later 25% time window against a naive persistence baseline.
    """
    step_minutes = 5
    horizon_steps = max(1, horizon_minutes // step_minutes)
    total_duration_sec = 6 * 3600  # 6 hours -> 72 five-minute bins

    timings = SignalTimingSchema(
        nsGreenSeconds=12, ewGreenSeconds=12, yellowSeconds=3, allRedSeconds=1.5
    )

    sim_result = run_headless_simulation(
        label="Synthetic Forecasting Dataset",
        seed=seed,
        demand_veh_per_hour=base_demand_veh_per_hour,
        duration_seconds=total_duration_sec,
        signal_timings=timings,
        demand_multiplier_fn=_demand_wave,
        sample_interval_seconds=step_minutes * 60,
        dt=1.0,
    )

    bins = sim_result.series
    times_min = [b["timeSec"] / 60.0 for b in bins]
    queues = [float(b["queueLength"]) for b in bins]
    active = [float(b["activeVehicles"]) for b in bins]
    throughput = [float(b["throughput"]) for b in bins]
    flow_diff = [throughput[i] - (throughput[i - 1] if i > 0 else 0.0) for i in range(len(bins))]

    n_lags = 3
    features: list[list[float]] = []
    targets: list[float] = []
    naive_preds: list[float] = []
    target_times_min: list[float] = []

    start_idx = n_lags - 1
    end_idx = len(bins) - horizon_steps
    for idx in range(start_idx, end_idx):
        t_min = times_min[idx]
        angle = 2.0 * math.pi * (t_min / 360.0)
        features.append(
            [
                queues[idx],
                queues[idx - 1],
                queues[idx - 2],
                active[idx],
                flow_diff[idx],
                flow_diff[idx - 1],
                math.sin(angle),
                math.cos(angle),
            ]
        )
        targets.append(queues[idx + horizon_steps])
        naive_preds.append(queues[idx])
        target_times_min.append(times_min[idx + horizon_steps])

    split_idx = max(12, int(len(features) * 0.75))
    X_train, X_test = features[:split_idx], features[split_idx:]
    y_train, y_test = targets[:split_idx], targets[split_idx:]
    naive_test = naive_preds[split_idx:]
    t_test = target_times_min[split_idx:]

    train_preds, pred_test, model_name = _fit_predict_ridge(X_train, y_train, X_test, alpha=2.5)

    model_mae = _mae(y_test, pred_test)
    model_rmse = _rmse(y_test, pred_test)
    baseline_mae = _mae(y_test, naive_test)
    baseline_rmse = _rmse(y_test, naive_test)

    points: list[ForecastPointSchema] = []
    context_start = max(0, split_idx - 8)
    for i in range(context_start, split_idx):
        points.append(
            ForecastPointSchema(
                minuteOffset=int(round(target_times_min[i])),
                split="train",
                actualQueue=round(targets[i], 2),
                predictedQueue=round(train_preds[i], 2),
                baselineQueue=round(naive_preds[i], 2),
            )
        )
    for i in range(len(y_test)):
        points.append(
            ForecastPointSchema(
                minuteOffset=int(round(t_test[i])),
                split="test",
                actualQueue=round(y_test[i], 2),
                predictedQueue=round(pred_test[i], 2),
                baselineQueue=round(naive_test[i], 2),
            )
        )

    improvement_pct = (
        round(((baseline_mae - model_mae) / baseline_mae) * 100.0, 1)
        if baseline_mae > 1e-6
        else 0.0
    )

    return ForecastEvaluationResponseSchema(
        modelName=model_name,
        baselineName="Persistence Baseline (queue[t + h] = queue[t])",
        dataSourceLabel="Synthetic Simulation Data",
        horizonMinutes=horizon_steps * step_minutes,
        trainSamples=len(X_train),
        testSamples=len(X_test),
        splitDescription="Chronological split: trained on first 75% of timeline, evaluated on held-out later 25%.",
        modelMae=round(model_mae, 2),
        modelRmse=round(model_rmse, 2),
        baselineMae=round(baseline_mae, 2),
        baselineRmse=round(baseline_rmse, 2),
        maeImprovementPercent=improvement_pct,
        beatsBaseline=model_mae < baseline_mae,
        points=points,
        limitations=[
            "Trained strictly on synthetic simulation-generated traffic, not real-world municipal sensor feeds.",
            "Accuracy claims do not apply to real city intersections without local field calibration and validation.",
            "Does not account for weather, pedestrian surges, special events, accidents, or upstream signal coordination.",
            "Single-intersection horizon only; upstream corridor spillback requires multi-node calibration.",
        ],
    )
