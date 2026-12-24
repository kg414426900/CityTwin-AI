from dataclasses import dataclass, field
import math

from app.routing.graph import APPROACHES, OPPOSITE_APPROACH, compute_routing_matrix
from app.schemas import ApproachId, LevelOfService, SignalTimingSchema

SignalPhase = str

DEFAULT_DT = 0.5  # seconds per discrete tick (fast & deterministic for What-If runs)
SPAWN_OFFSET = 60.0
EXIT_OFFSET = 62.0
STOP_BAR_OFFSET = 10.6
STOP_BAR_S = SPAWN_OFFSET - STOP_BAR_OFFSET
EXIT_S = SPAWN_OFFSET + EXIT_OFFSET
STOP_MARGIN = 0.55
MIN_VEHICLE_GAP = 2.6
MAX_ACTIVE_PER_APPROACH = 28

APPROACH_MAX_SPEED_MPS: dict[ApproachId, float] = {
    "north": min(13.2, (50.0 / 3.6) * 0.78),
    "south": min(13.2, (50.0 / 3.6) * 0.78),
    "east": min(13.2, (60.0 / 3.6) * 0.78),
    "west": min(13.2, (60.0 / 3.6) * 0.78),
}


class Mulberry32:
    """Deterministic PRNG matching the frontend engine bit-for-bit."""

    def __init__(self, seed: int) -> None:
        self.state = seed & 0xFFFFFFFF

    def random(self) -> float:
        self.state = (self.state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0


def phase_duration(phase: SignalPhase, timings: SignalTimingSchema) -> float:
    if phase == "NS_GREEN":
        return timings.nsGreenSeconds
    if phase == "NS_YELLOW":
        return timings.yellowSeconds
    if phase in ("ALL_RED_1", "ALL_RED_2"):
        return timings.allRedSeconds
    if phase == "EW_GREEN":
        return timings.ewGreenSeconds
    return timings.yellowSeconds


def next_phase(phase: SignalPhase) -> SignalPhase:
    order = ["NS_GREEN", "NS_YELLOW", "ALL_RED_1", "EW_GREEN", "EW_YELLOW", "ALL_RED_2"]
    return order[(order.index(phase) + 1) % len(order)]


def signal_lamps(phase: SignalPhase) -> dict[str, str]:
    if phase == "NS_GREEN":
        return {"NS": "green", "EW": "red"}
    if phase == "NS_YELLOW":
        return {"NS": "yellow", "EW": "red"}
    if phase in ("ALL_RED_1", "ALL_RED_2"):
        return {"NS": "red", "EW": "red"}
    if phase == "EW_GREEN":
        return {"NS": "red", "EW": "green"}
    return {"NS": "red", "EW": "yellow"}


def signal_group(approach: ApproachId) -> str:
    return "NS" if approach in ("north", "south") else "EW"


def compute_los(avg_wait_seconds: float) -> LevelOfService:
    if avg_wait_seconds <= 10:
        return "A"
    if avg_wait_seconds <= 20:
        return "B"
    if avg_wait_seconds <= 35:
        return "C"
    if avg_wait_seconds <= 55:
        return "D"
    if avg_wait_seconds <= 80:
        return "E"
    return "F"


@dataclass
class SimVehicle:
    origin: ApproachId
    lane: int
    s: float
    length: float
    speed: float
    max_speed: float
    detour_penalty_sec: float = 0.0
    wait_seconds: float = 0.0
    has_committed: bool = False
    rerouted: bool = False
    stranded: bool = False


@dataclass
class SimulationRunResult:
    label: str
    seed: int
    demand_veh_per_hour: int
    duration_seconds: int
    signal_timings: SignalTimingSchema
    closed_roads: list[ApproachId]
    isolated_roads: list[ApproachId]
    total_volume: int
    throughput: int
    avg_wait_seconds: float
    max_queue_length: int
    avg_queue_length: float
    rerouted_count: int
    stranded_count: int
    level_of_service: LevelOfService
    series: list[dict] = field(default_factory=list)


def run_headless_simulation(
    *,
    label: str,
    seed: int,
    demand_veh_per_hour: int,
    duration_seconds: int,
    signal_timings: SignalTimingSchema,
    closed_roads: list[ApproachId] | None = None,
    isolated_roads: list[ApproachId] | None = None,
    demand_multiplier_fn=None,
    sample_interval_seconds: int = 10,
    dt: float = DEFAULT_DT,
) -> SimulationRunResult:
    """
    Run a complete deterministic simulation from t = 0 to t = duration_seconds.
    Uses NetworkX routing matrix to apply real detour penalties for bypass closures
    and stop-bar queuing when no connected path exists.
    """
    closed = sorted(set(closed_roads or []))
    isolated = sorted(set(isolated_roads or []))

    # Real NetworkX routing lookup for each approach -> opposite exit
    routing_matrix = compute_routing_matrix(closed_roads=closed, isolated_roads=isolated)
    route_by_origin = {r.origin: r for r in routing_matrix.routes}

    rng = Mulberry32(seed)
    vehicles: list[SimVehicle] = []
    phase: SignalPhase = "NS_GREEN"
    phase_elapsed = 0.0
    elapsed = 0.0

    volume_total = 0
    throughput_total = 0
    completed_wait_sum = 0.0
    completed_wait_count = 0
    rerouted_total = 0
    max_queue_seen = 0
    queue_samples: list[int] = []

    spawn_timers: dict[ApproachId, float] = {a: 0.0 for a in APPROACHES}

    def sample_gap(current_demand_vph: float) -> float:
        rate_per_approach = max(0.015, (current_demand_vph / 4.0) / 3600.0)
        mean_gap = 1.0 / rate_per_approach
        u = max(0.05, min(0.999, rng.random()))
        return max(1.6, min(mean_gap * 2.2, -math.log(u) * mean_gap))

    next_gaps: dict[ApproachId, float] = {
        a: sample_gap(float(demand_veh_per_hour)) for a in APPROACHES
    }

    series: list[dict] = []
    next_sample_at = float(sample_interval_seconds)

    steps = max(1, int(round(duration_seconds / dt)))
    for _ in range(steps):
        elapsed += dt
        phase_elapsed += dt
        p_dur = phase_duration(phase, signal_timings)
        if phase_elapsed >= p_dur:
            phase_elapsed -= p_dur
            phase = next_phase(phase)

        lamps = signal_lamps(phase)
        mult = float(demand_multiplier_fn(elapsed)) if demand_multiplier_fn else 1.0
        effective_demand = max(60.0, demand_veh_per_hour * mult)

        # Spawn arrivals per approach
        for origin in APPROACHES:
            spawn_timers[origin] += dt
            if spawn_timers[origin] < next_gaps[origin]:
                continue

            active_here = [v for v in vehicles if v.origin == origin]
            if len(active_here) >= MAX_ACTIVE_PER_APPROACH:
                spawn_timers[origin] = next_gaps[origin] - 1.0
                continue

            lane = 0 if rng.random() < 0.5 else 1
            rearmost = min(
                (v.s - v.length / 2.0 for v in active_here if v.lane == lane),
                default=None,
            )
            length = 9.6 if rng.random() < 0.14 else 4.35
            if rearmost is not None and rearmost < length + MIN_VEHICLE_GAP + 1.5:
                # Try other lane
                other_lane = 1 - lane
                rearmost_other = min(
                    (v.s - v.length / 2.0 for v in active_here if v.lane == other_lane),
                    default=None,
                )
                if rearmost_other is not None and rearmost_other < length + MIN_VEHICLE_GAP + 1.5:
                    spawn_timers[origin] = next_gaps[origin] - 1.0
                    continue
                lane = other_lane

            route = route_by_origin[origin]
            detour_sec = 0.0
            is_rerouted = False
            if route.status == "rerouted" and route.reachable:
                # Additional travel delay from real NetworkX detour distance at 35 km/h bypass speed
                detour_sec = route.detourMeters / (35.0 / 3.6)
                is_rerouted = True
                rerouted_total += 1

            base_speed = APPROACH_MAX_SPEED_MPS[origin] * (0.78 if length > 6 else 1.0)
            vehicles.append(
                SimVehicle(
                    origin=origin,
                    lane=lane,
                    s=length / 2.0,
                    length=length,
                    speed=base_speed * 0.85,
                    max_speed=base_speed,
                    detour_penalty_sec=detour_sec,
                    rerouted=is_rerouted,
                    stranded=(route.status == "no_route"),
                )
            )
            volume_total += 1
            spawn_timers[origin] = 0.0
            next_gaps[origin] = sample_gap(effective_demand)

        # Advance vehicles lane-by-lane
        tick_queue_total = 0
        for origin in APPROACHES:
            lamp = lamps[signal_group(origin)]
            route = route_by_origin[origin]
            must_block = route.status == "no_route"

            for lane in (0, 1):
                lane_vehs = sorted(
                    (v for v in vehicles if v.origin == origin and v.lane == lane),
                    key=lambda x: x.s,
                    reverse=True,
                )
                leader_rear: float | None = None
                for v in lane_vehs:
                    half = v.length / 2.0
                    front = v.s + half
                    v.stranded = must_block and not v.has_committed

                    if not v.has_committed and front >= STOP_BAR_S + 0.35:
                        v.has_committed = True

                    target_speed = v.max_speed
                    if not v.has_committed and (lamp != "green" or must_block):
                        dist = STOP_BAR_S - STOP_MARGIN - front
                        if (must_block or lamp == "red" or (lamp == "yellow" and dist > 3.2)) and dist >= -0.6:
                            safe_d = max(0.0, dist)
                            target_speed = 0.0 if safe_d < 0.2 else min(target_speed, math.sqrt(2 * 3.8 * safe_d))

                    if leader_rear is not None:
                        gap = leader_rear - front
                        clear = max(0.0, gap - MIN_VEHICLE_GAP)
                        follow_speed = 0.0 if clear < 0.2 else min(target_speed, math.sqrt(2 * 4.0 * clear))
                        target_speed = min(target_speed, follow_speed)

                    accel = 3.0 if v.length < 6 else 2.0
                    decel = 4.5 if v.length < 6 else 3.2
                    if v.speed < target_speed:
                        v.speed = min(target_speed, v.speed + accel * dt)
                    else:
                        v.speed = max(target_speed, v.speed - decel * dt)

                    next_s = v.s + v.speed * dt
                    if leader_rear is not None:
                        max_s = leader_rear - MIN_VEHICLE_GAP - half
                        if next_s > max_s:
                            next_s = max(v.s, max_s)
                            v.speed = 0.0

                    if not v.has_committed and (lamp == "red" or must_block):
                        max_bar = STOP_BAR_S - STOP_MARGIN - half
                        if front <= STOP_BAR_S + 0.1 and next_s > max_bar:
                            next_s = max(v.s, max_bar)
                            v.speed = 0.0

                    v.s = next_s
                    stopped = v.speed < 0.35 and not v.has_committed
                    if stopped:
                        v.wait_seconds += dt
                        tick_queue_total += 1
                    leader_rear = v.s - half

        # Despawn exited vehicles
        remaining: list[SimVehicle] = []
        for v in vehicles:
            if v.s >= EXIT_S:
                throughput_total += 1
                completed_wait_sum += v.wait_seconds + v.detour_penalty_sec
                completed_wait_count += 1
            else:
                remaining.append(v)
        vehicles = remaining

        max_queue_seen = max(max_queue_seen, tick_queue_total)
        queue_samples.append(tick_queue_total)

        if elapsed + 1e-6 >= next_sample_at:
            active_wait_sum = sum(v.wait_seconds + (v.detour_penalty_sec if v.has_committed else 0.0) for v in vehicles)
            total_wait_n = completed_wait_count + len(vehicles)
            avg_w = (completed_wait_sum + active_wait_sum) / total_wait_n if total_wait_n else 0.0
            series.append(
                {
                    "timeSec": int(round(elapsed)),
                    "avgWaitSeconds": round(avg_w, 2),
                    "queueLength": tick_queue_total,
                    "throughput": throughput_total,
                    "activeVehicles": len(vehicles),
                }
            )
            next_sample_at += sample_interval_seconds

    active_wait_sum = sum(v.wait_seconds + (v.detour_penalty_sec if v.has_committed else 0.0) for v in vehicles)
    total_wait_n = completed_wait_count + len(vehicles)
    final_avg_wait = (completed_wait_sum + active_wait_sum) / total_wait_n if total_wait_n else 0.0
    avg_queue = sum(queue_samples) / len(queue_samples) if queue_samples else 0.0
    stranded_now = sum(1 for v in vehicles if v.stranded)

    return SimulationRunResult(
        label=label,
        seed=seed,
        demand_veh_per_hour=demand_veh_per_hour,
        duration_seconds=duration_seconds,
        signal_timings=signal_timings,
        closed_roads=closed,
        isolated_roads=isolated,
        total_volume=volume_total,
        throughput=throughput_total,
        avg_wait_seconds=round(final_avg_wait, 2),
        max_queue_length=max_queue_seen,
        avg_queue_length=round(avg_queue, 2),
        rerouted_count=rerouted_total,
        stranded_count=stranded_now,
        level_of_service=compute_los(final_avg_wait),
        series=series,
    )
