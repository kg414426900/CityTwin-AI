import { INTERSECTION_GEOMETRY, ROAD_SEGMENTS } from '../config/roadNetwork';
import type {
  ApproachId,
  LampColor,
  LevelOfService,
  MetricsHistoryPoint,
  RoadMetrics,
  SignalPhase,
  SignalTimingConfig,
  SimulationAlert,
  SimulationConfig,
  SimulationMetrics,
  VehicleState,
  VehicleType,
} from '../types/traffic';

/**
 * Default deterministic Phase 2 simulation configuration.
 */
export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  seed: 2026,
  durationSeconds: 3600,
  demandVehPerHour: 1440, // ~360 veh/hr per approach -> 1 every ~10s per approach
  speedMultiplier: 1,
  signalTimings: {
    nsGreenSeconds: 12,
    ewGreenSeconds: 12,
    yellowSeconds: 3,
    allRedSeconds: 1.5,
  },
  closedRoads: [],
  isolatedRoads: [],
  dataSourceMode: 'simulation',
};

export const VEHICLE_LENGTHS: Record<VehicleType, number> = {
  sedan: 4.4,
  suv: 4.55,
  hatchback: 3.9,
  bus: 9.6,
};

const VEHICLE_COLORS: Record<Exclude<VehicleType, 'bus'>, string[]> = {
  sedan: ['#cbd5e1', '#94a3b8', '#e2e8f0', '#64748b', '#0ea5e9'],
  suv: ['#334155', '#475569', '#1e293b', '#3b82f6'],
  hatchback: ['#0e7490', '#b45309', '#10b981', '#e11d48'],
};

const BUS_COLORS = ['#0284c7', '#0369a1'];

const APPROACHES: ApproachId[] = ['north', 'south', 'east', 'west'];

const OPPOSITE_APPROACH: Record<ApproachId, ApproachId> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

const LANE_OFFSETS = [1.85, 5.1] as const; // lane 0 = inner, lane 1 = outer

/** Corridor coordinate constants derived from INTERSECTION_GEOMETRY (1 unit = 1m). */
const SPAWN_OFFSET = 60; // distance from intersection center where vehicles spawn
const EXIT_OFFSET = 62; // distance past center where vehicles complete and despawn
const STOP_BAR_S = SPAWN_OFFSET - INTERSECTION_GEOMETRY.stopBarOffset; // 49.4m from spawn
const EXIT_S = SPAWN_OFFSET + EXIT_OFFSET; // 122m total corridor travel
const STOP_MARGIN = 0.55; // front bumper gap before white stop bar
const MIN_VEHICLE_GAP = 2.6; // standing bumper-to-bumper gap
const MAX_ACTIVE_VEHICLES = 56; // hard safety cap so a long queue never hurts FPS

export interface InternalVehicle extends VehicleState {
  color: string;
  length: number;
  /** Parametric distance along straight corridor from spawn (0) to exit (EXIT_S). */
  s: number;
  maxSpeedMps: number;
  accelMps2: number;
  decelMps2: number;
  /** True once the front bumper has safely crossed the stop bar during a legal phase. */
  hasCommitted: boolean;
  /** True once counted in approach throughput upon exiting the intersection center. */
  countedCrossed: boolean;
}

/** Deterministic Mulberry32 PRNG — identical seed always produces identical traffic. */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getLampColorsForPhase(phase: SignalPhase): Record<'NS' | 'EW', LampColor> {
  switch (phase) {
    case 'NS_GREEN':
      return { NS: 'green', EW: 'red' };
    case 'NS_YELLOW':
      return { NS: 'yellow', EW: 'red' };
    case 'ALL_RED_1':
    case 'ALL_RED_2':
      return { NS: 'red', EW: 'red' };
    case 'EW_GREEN':
      return { NS: 'red', EW: 'green' };
    case 'EW_YELLOW':
      return { NS: 'red', EW: 'yellow' };
  }
}

export function getPhaseDuration(phase: SignalPhase, timings: SignalTimingConfig): number {
  switch (phase) {
    case 'NS_GREEN':
      return timings.nsGreenSeconds;
    case 'NS_YELLOW':
      return timings.yellowSeconds;
    case 'ALL_RED_1':
    case 'ALL_RED_2':
      return timings.allRedSeconds;
    case 'EW_GREEN':
      return timings.ewGreenSeconds;
    case 'EW_YELLOW':
      return timings.yellowSeconds;
  }
}

function getNextPhase(phase: SignalPhase): SignalPhase {
  switch (phase) {
    case 'NS_GREEN':
      return 'NS_YELLOW';
    case 'NS_YELLOW':
      return 'ALL_RED_1';
    case 'ALL_RED_1':
      return 'EW_GREEN';
    case 'EW_GREEN':
      return 'EW_YELLOW';
    case 'EW_YELLOW':
      return 'ALL_RED_2';
    case 'ALL_RED_2':
      return 'NS_GREEN';
  }
}

export function getPhaseLabel(phase: SignalPhase): string {
  switch (phase) {
    case 'NS_GREEN':
      return 'NS GREEN';
    case 'NS_YELLOW':
      return 'NS YELLOW';
    case 'ALL_RED_1':
    case 'ALL_RED_2':
      return 'ALL RED';
    case 'EW_GREEN':
      return 'EW GREEN';
    case 'EW_YELLOW':
      return 'EW YELLOW';
  }
}

/**
 * Computes world-space position and heading matching PreviewVehicles.tsx
 * (where local +Z is the front of the vehicle).
 */
function corridorToWorld(
  origin: ApproachId,
  laneIndex: number,
  s: number
): { x: number; z: number; headingRad: number } {
  const offset = LANE_OFFSETS[laneIndex] ?? LANE_OFFSETS[0];
  switch (origin) {
    case 'north':
      // Enters at z = -SPAWN_OFFSET, travels +Z
      return { x: -offset, z: -SPAWN_OFFSET + s, headingRad: 0 };
    case 'south':
      // Enters at z = +SPAWN_OFFSET, travels -Z
      return { x: offset, z: SPAWN_OFFSET - s, headingRad: Math.PI };
    case 'east':
      // Enters at x = +SPAWN_OFFSET, travels -X
      return { x: SPAWN_OFFSET - s, z: -offset, headingRad: -Math.PI / 2 };
    case 'west':
      // Enters at x = -SPAWN_OFFSET, travels +X
      return { x: -SPAWN_OFFSET + s, z: offset, headingRad: Math.PI / 2 };
  }
}

function computeLevelOfService(avgWaitSeconds: number): LevelOfService {
  if (avgWaitSeconds <= 10) return 'A';
  if (avgWaitSeconds <= 20) return 'B';
  if (avgWaitSeconds <= 35) return 'C';
  if (avgWaitSeconds <= 55) return 'D';
  if (avgWaitSeconds <= 80) return 'E';
  return 'F';
}

interface ApproachCounters {
  volumeCount: number;
  throughputCount: number;
  completedWaitSum: number;
  completedWaitCount: number;
  spawnTimer: number;
  nextSpawnGap: number;
}

/**
 * Pure deterministic discrete-step traffic simulation engine.
 * Can run identically in the browser (Phase 2) or in automated Node/unit tests.
 */
export class TrafficSimulationEngine {
  readonly config: SimulationConfig;
  private rng: () => number;
  private nextVehicleSeq = 1;

  elapsedSeconds = 0;
  activePhase: SignalPhase = 'NS_GREEN';
  phaseElapsed = 0;

  vehicles: InternalVehicle[] = [];
  history: MetricsHistoryPoint[] = [];
  private lastHistorySampleSec = -1;

  private counters: Record<ApproachId, ApproachCounters>;
  private reroutedCountTotal = 0;

  constructor(config: SimulationConfig = DEFAULT_SIMULATION_CONFIG) {
    this.config = {
      ...config,
      signalTimings: { ...config.signalTimings },
      closedRoads: [...config.closedRoads],
      isolatedRoads: [...(config.isolatedRoads ?? [])],
    };
    this.rng = createSeededRng(this.config.seed);
    this.counters = this.createInitialCounters();
    this.seedInitialPlatoon();
    this.recordHistorySample(true);
  }

  /**
   * Apply updated road closures / full isolations live without resetting traffic.
   * Mirrors backend NetworkX closure rules cleanly in the 3D simulation.
   */
  setClosures(closedRoads: ApproachId[], isolatedRoads: ApproachId[]): void {
    this.config.closedRoads = [...new Set(closedRoads)];
    this.config.isolatedRoads = [...new Set(isolatedRoads)];
  }

  /** Load a saved scenario's full configuration and reset deterministically to t = 0. */
  applyConfigAndReset(nextConfig: SimulationConfig): void {
    this.config.seed = nextConfig.seed;
    this.config.durationSeconds = nextConfig.durationSeconds;
    this.config.demandVehPerHour = nextConfig.demandVehPerHour;
    this.config.speedMultiplier = nextConfig.speedMultiplier;
    this.config.signalTimings = { ...nextConfig.signalTimings };
    this.config.closedRoads = [...new Set(nextConfig.closedRoads)];
    this.config.isolatedRoads = [...new Set(nextConfig.isolatedRoads ?? [])];
    this.config.dataSourceMode = nextConfig.dataSourceMode;
    this.reset();
  }

  private getApproachRouteStatus(origin: ApproachId): 'direct' | 'rerouted' | 'no_route' {
    const dest = OPPOSITE_APPROACH[origin];
    const isolated = this.config.isolatedRoads;
    const closed = this.config.closedRoads;

    if (isolated.includes(origin) || isolated.includes(dest)) {
      return 'no_route';
    }
    if (closed.includes(origin) || closed.includes(dest)) {
      return 'rerouted';
    }
    return 'direct';
  }

  private createInitialCounters(): Record<ApproachId, ApproachCounters> {
    const baseRatePerApproachSec = Math.max(0.02, this.config.demandVehPerHour / 4 / 3600);
    const meanGap = 1 / baseRatePerApproachSec;

    const record = {} as Record<ApproachId, ApproachCounters>;
    for (const approach of APPROACHES) {
      record[approach] = {
        volumeCount: 0,
        throughputCount: 0,
        completedWaitSum: 0,
        completedWaitCount: 0,
        spawnTimer: 0,
        nextSpawnGap: this.sampleExponentialGap(meanGap),
      };
    }
    return record;
  }

  private sampleExponentialGap(meanGapSec: number): number {
    // Clamp u so we never take log(0); floor gap keeps arrivals visually clean.
    const u = Math.max(0.05, Math.min(0.999, this.rng()));
    const raw = -Math.log(u) * meanGapSec;
    return Math.max(2.8, Math.min(meanGapSec * 2.2, raw));
  }

  private pickVehicleAppearance(): { type: VehicleType; color: string; length: number } {
    const r = this.rng();
    let type: VehicleType;
    if (r < 0.14) type = 'bus';
    else if (r < 0.44) type = 'suv';
    else if (r < 0.72) type = 'hatchback';
    else type = 'sedan';

    const color =
      type === 'bus'
        ? BUS_COLORS[Math.floor(this.rng() * BUS_COLORS.length)]
        : VEHICLE_COLORS[type][Math.floor(this.rng() * VEHICLE_COLORS[type].length)];

    return { type, color, length: VEHICLE_LENGTHS[type] };
  }

  private createVehicle(
    origin: ApproachId,
    laneIndex: number,
    initialS: number,
    initialSpeedMps: number,
    forcedType?: VehicleType,
    forcedColor?: string
  ): InternalVehicle {
    const picked = this.pickVehicleAppearance();
    const type = forcedType ?? picked.type;
    const color = forcedColor ?? picked.color;
    const length = VEHICLE_LENGTHS[type];

    const world = corridorToWorld(origin, laneIndex, initialS);
    const roadSpeedMps = ROAD_SEGMENTS[origin].speedLimitKmh / 3.6;
    // Scale speed slightly for comfortable visual readability inside 120m intersection view
    const baseCruise = Math.min(13.2, roadSpeedMps * 0.78);
    const maxSpeedMps =
      type === 'bus' ? baseCruise * 0.78 : baseCruise * (0.94 + this.rng() * 0.12);

    const dest = OPPOSITE_APPROACH[origin];
    const id = `veh-${String(this.nextVehicleSeq++).padStart(4, '0')}`;

    this.counters[origin].volumeCount += 1;

    return {
      id,
      type,
      color,
      length,
      origin,
      destination: dest,
      route: [origin, dest],
      laneIndex,
      s: initialS,
      position: { x: world.x, y: 0, z: world.z },
      headingRad: world.headingRad,
      speedMps: initialSpeedMps,
      maxSpeedMps,
      accelMps2: type === 'bus' ? 2.1 : 3.2,
      decelMps2: type === 'bus' ? 3.4 : 4.8,
      waitSeconds: 0,
      stopped: initialSpeedMps < 0.35,
      braking: false,
      hasCommitted: false,
      countedCrossed: false,
      rerouted: false,
      stranded: false,
    };
  }

  /**
   * Seeds an initial deterministic platoon matching the Phase 1 composition
   * so the intersection immediately looks active and ready at t = 0.
   */
  private seedInitialPlatoon(): void {
    // North inbound (NS starts GREEN)
    this.vehicles.push(this.createVehicle('north', 0, STOP_BAR_S - 3.6, 5.5, 'sedan', '#cbd5e1'));
    this.vehicles.push(this.createVehicle('north', 1, STOP_BAR_S - 6.8, 6.2, 'suv', '#334155'));
    this.vehicles.push(
      this.createVehicle('north', 0, STOP_BAR_S - 11.4, 7.0, 'hatchback', '#0e7490')
    );

    // South inbound (NS starts GREEN)
    this.vehicles.push(this.createVehicle('south', 0, STOP_BAR_S - 3.9, 5.8, 'suv', '#475569'));
    this.vehicles.push(this.createVehicle('south', 1, STOP_BAR_S - 10.6, 4.5, 'bus', '#0284c7'));

    // East inbound (EW starts RED — neatly queued near stop bar)
    this.vehicles.push(this.createVehicle('east', 0, STOP_BAR_S - 2.8, 0, 'sedan', '#94a3b8'));
    this.vehicles.push(this.createVehicle('east', 1, STOP_BAR_S - 6.2, 1.8, 'hatchback', '#b45309'));

    // West inbound (EW starts RED — neatly queued near stop bar)
    this.vehicles.push(this.createVehicle('west', 0, STOP_BAR_S - 2.8, 0, 'sedan', '#e2e8f0'));
    this.vehicles.push(this.createVehicle('west', 1, STOP_BAR_S - 9.0, 2.4, 'suv', '#1e293b'));
  }

  reset(): void {
    this.rng = createSeededRng(this.config.seed);
    this.nextVehicleSeq = 1;
    this.elapsedSeconds = 0;
    this.activePhase = 'NS_GREEN';
    this.phaseElapsed = 0;
    this.vehicles = [];
    this.history = [];
    this.lastHistorySampleSec = -1;
    this.reroutedCountTotal = 0;
    this.counters = this.createInitialCounters();
    this.seedInitialPlatoon();
    this.recordHistorySample(true);
  }

  step(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt === 0) return;

    // 1. Advance elapsed time & deterministic signal phase controller
    this.elapsedSeconds += dt;
    this.phaseElapsed += dt;
    const phaseDuration = getPhaseDuration(this.activePhase, this.config.signalTimings);
    if (this.phaseElapsed >= phaseDuration) {
      this.phaseElapsed -= phaseDuration;
      this.activePhase = getNextPhase(this.activePhase);
    }

    const lamps = getLampColorsForPhase(this.activePhase);

    // 2. Spawn new arrivals deterministically per approach
    this.spawnArrivals(dt);

    // 3. Advance vehicles per lane (leader-to-follower car-following + red-light + closure stop)
    for (const origin of APPROACHES) {
      const lamp = lamps[ROAD_SEGMENTS[origin].signalGroup];
      const routeStatus = this.getApproachRouteStatus(origin);
      const mustQueueForBlockage = routeStatus === 'no_route';

      for (const laneIndex of [0, 1] as const) {
        const laneVehicles = this.vehicles
          .filter((v) => v.origin === origin && v.laneIndex === laneIndex)
          .sort((a, b) => b.s - a.s); // highest s (leader) first

        let leaderRearS: number | null = null;
        let leaderSpeedMps = 0;

        for (const v of laneVehicles) {
          const halfLen = v.length / 2;
          const frontS = v.s + halfLen;
          let targetSpeed = v.maxSpeedMps;
          let brakingForStop = false;

          // Flag route status cleanly when corridor closures apply
          if (routeStatus === 'no_route' && !v.hasCommitted) {
            v.stranded = true;
          } else {
            v.stranded = false;
          }

          if (routeStatus === 'rerouted' && !v.rerouted && !v.hasCommitted) {
            v.rerouted = true;
            this.reroutedCountTotal += 1;
          }

          // Check whether vehicle has legally committed past the stop bar
          if (!v.hasCommitted && frontS >= STOP_BAR_S + 0.35) {
            v.hasCommitted = true;
          }

          // Constraint A: Red / yellow light OR disconnected/no-route roadblock stop bar
          if (!v.hasCommitted && (lamp !== 'green' || mustQueueForBlockage)) {
            const distToStop = STOP_BAR_S - STOP_MARGIN - frontS;
            const shouldStop =
              mustQueueForBlockage || lamp === 'red' || (lamp === 'yellow' && distToStop > 3.2);

            if (shouldStop && distToStop >= -0.6) {
              const safeDist = Math.max(0, distToStop);
              const stopApproachSpeed = Math.sqrt(2 * v.decelMps2 * 0.85 * safeDist);
              const desired = safeDist < 0.15 ? 0 : Math.min(targetSpeed, stopApproachSpeed);
              if (desired < targetSpeed) {
                targetSpeed = desired;
                brakingForStop = true;
              }
            }
          }

          // Constraint B: Car-following safe distance behind leader in same lane
          if (leaderRearS !== null) {
            const gap = leaderRearS - frontS;
            const desiredClear = Math.max(0, gap - MIN_VEHICLE_GAP);
            const followSpeed =
              desiredClear < 0.15
                ? 0
                : Math.min(
                    targetSpeed,
                    Math.sqrt(2 * v.decelMps2 * 0.9 * desiredClear) +
                      (desiredClear > 4 ? leaderSpeedMps * 0.35 : 0)
                  );
            if (followSpeed < targetSpeed) {
              targetSpeed = followSpeed;
              brakingForStop = true;
            }
          }

          // Smooth longitudinal acceleration / deceleration
          if (v.speedMps < targetSpeed) {
            v.speedMps = Math.min(targetSpeed, v.speedMps + v.accelMps2 * dt);
            v.braking = false;
          } else {
            const decel = brakingForStop ? v.decelMps2 * 1.15 : v.decelMps2 * 0.7;
            v.speedMps = Math.max(targetSpeed, v.speedMps - decel * dt);
            v.braking = brakingForStop && (v.speedMps < 0.5 || targetSpeed < v.speedMps + 0.5);
          }

          // Advance position, clamped so we never pass through leader bumper
          let nextS = v.s + v.speedMps * dt;
          if (leaderRearS !== null) {
            const maxAllowedS = leaderRearS - MIN_VEHICLE_GAP - halfLen;
            if (nextS > maxAllowedS) {
              nextS = Math.max(v.s, maxAllowedS);
              v.speedMps = 0;
              v.braking = true;
            }
          }

          // Also keep stopped red-light or blocked-road leader cleanly behind stop bar
          if (!v.hasCommitted && (lamp === 'red' || mustQueueForBlockage)) {
            const maxBeforeBar = STOP_BAR_S - STOP_MARGIN - halfLen;
            if (frontS <= STOP_BAR_S + 0.1 && nextS > maxBeforeBar) {
              nextS = Math.max(v.s, maxBeforeBar);
              v.speedMps = 0;
              v.braking = true;
            }
          }

          v.s = nextS;
          const world = corridorToWorld(v.origin, v.laneIndex, v.s);
          v.position.x = world.x;
          v.position.z = world.z;
          v.headingRad = world.headingRad;

          // Update stopped / wait duration strictly for vehicles waiting before stop bar
          v.stopped = v.speedMps < 0.35 && !v.hasCommitted;
          if (v.stopped) {
            v.waitSeconds += dt;
          }

          // Mark when vehicle cleared the intersection center (throughput increments on corridor exit
          // so conservation holds: totalVolume === activeVehicles + throughput).
          if (!v.countedCrossed && v.s - halfLen > SPAWN_OFFSET + INTERSECTION_GEOMETRY.intersectionHalfSpan) {
            v.countedCrossed = true;
          }

          leaderRearS = v.s - halfLen;
          leaderSpeedMps = v.speedMps;
        }
      }
    }

    // 4. Despawn vehicles exiting the corridor & retain their wait stats for accurate averages
    const remaining: InternalVehicle[] = [];
    for (const v of this.vehicles) {
      if (v.s >= EXIT_S) {
        const c = this.counters[v.origin];
        c.throughputCount += 1;
        c.completedWaitSum += v.waitSeconds;
        c.completedWaitCount += 1;
      } else {
        remaining.push(v);
      }
    }
    this.vehicles = remaining;

    // 5. Record real history point every 2 simulated seconds
    this.recordHistorySample(false);
  }

  private spawnArrivals(dt: number): void {
    if (this.vehicles.length >= MAX_ACTIVE_VEHICLES) return;

    const meanGap = 1 / Math.max(0.02, this.config.demandVehPerHour / 4 / 3600);

    for (const origin of APPROACHES) {
      const c = this.counters[origin];
      c.spawnTimer += dt;
      if (c.spawnTimer < c.nextSpawnGap) continue;

      const preferredLane = this.rng() < 0.5 ? 0 : 1;
      const laneOrder: (0 | 1)[] = preferredLane === 0 ? [0, 1] : [1, 0];

      const picked = this.pickVehicleAppearance();
      let spawned = false;

      for (const laneIndex of laneOrder) {
        const rearmost = this.vehicles
          .filter((v) => v.origin === origin && v.laneIndex === laneIndex)
          .reduce<InternalVehicle | null>((minV, cur) => (!minV || cur.s < minV.s ? cur : minV), null);

        const spawnFront = picked.length; // initialS = halfLen -> front = length
        const safeSpawn =
          !rearmost || rearmost.s - rearmost.length / 2 > spawnFront + MIN_VEHICLE_GAP + 2.5;

        if (safeSpawn) {
          const roadSpeedMps = Math.min(12.2, (ROAD_SEGMENTS[origin].speedLimitKmh / 3.6) * 0.72);
          this.vehicles.push(
            this.createVehicle(
              origin,
              laneIndex,
              picked.length / 2,
              roadSpeedMps,
              picked.type,
              picked.color
            )
          );
          spawned = true;
          break;
        }
      }

      if (spawned) {
        c.spawnTimer = 0;
        c.nextSpawnGap = this.sampleExponentialGap(meanGap);
      } else {
        // Retry briefly when the approach queue is completely full
        c.spawnTimer = c.nextSpawnGap - 1.0;
      }
    }
  }

  private recordHistorySample(force: boolean): void {
    const bucket = Math.floor(this.elapsedSeconds / 2) * 2;
    if (!force && bucket === this.lastHistorySampleSec) return;
    this.lastHistorySampleSec = bucket;

    const metrics = this.getMetrics();
    this.history.push({
      timeSec: bucket,
      activeVehicles: metrics.activeVehicles,
      totalQueued: metrics.totalQueued,
      throughput: metrics.throughput,
      avgWaitSeconds: Number(metrics.avgWaitSeconds.toFixed(1)),
    });
    if (this.history.length > 36) {
      this.history.shift();
    }
  }

  getSignalState(): Record<'NS' | 'EW', LampColor> {
    return getLampColorsForPhase(this.activePhase);
  }

  getMetrics(): SimulationMetrics {
    const signalState = this.getSignalState();
    const phaseDuration = getPhaseDuration(this.activePhase, this.config.signalTimings);
    const phaseRemainingSeconds = Math.max(0, phaseDuration - this.phaseElapsed);

    let totalVolume = 0;
    let throughput = 0;
    let totalQueued = 0;
    let maxQueueLength = 0;
    let strandedCount = 0;
    let globalWaitSum = 0;
    let globalWaitCount = 0;

    const perRoad = {} as Record<ApproachId, RoadMetrics>;
    const alerts: SimulationAlert[] = [];

    for (const approach of APPROACHES) {
      const c = this.counters[approach];
      const activeOnRoad = this.vehicles.filter((v) => v.origin === approach);
      const queuedOnRoad = activeOnRoad.filter((v) => v.stopped).length;
      const isIsolated = this.config.isolatedRoads.includes(approach);
      const isClosed = this.config.closedRoads.includes(approach) || isIsolated;
      strandedCount += activeOnRoad.filter((v) => v.stranded).length;

      let roadWaitSum = c.completedWaitSum;
      let roadWaitCount = c.completedWaitCount;
      for (const v of activeOnRoad) {
        roadWaitSum += v.waitSeconds;
        roadWaitCount += 1;
      }

      const avgWait = roadWaitCount > 0 ? roadWaitSum / roadWaitCount : 0;
      const elapsedHr = Math.max(this.elapsedSeconds / 3600, 1 / 60);
      const estRateVph = c.throughputCount / elapsedHr;
      const utilizationRatio = Math.min(
        1,
        estRateVph / ROAD_SEGMENTS[approach].capacityVehPerHour
      );

      perRoad[approach] = {
        approachId: approach,
        volumeCount: c.volumeCount,
        throughputCount: c.throughputCount,
        queueLength: queuedOnRoad,
        avgWaitSeconds: avgWait,
        utilizationRatio,
        isClosed,
      };

      totalVolume += c.volumeCount;
      throughput += c.throughputCount;
      totalQueued += queuedOnRoad;
      maxQueueLength = Math.max(maxQueueLength, queuedOnRoad);
      globalWaitSum += roadWaitSum;
      globalWaitCount += roadWaitCount;

      if (isIsolated) {
        alerts.push({
          id: `isolated-${approach}`,
          severity: 'critical',
          title: `No route: ${ROAD_SEGMENTS[approach].code} blocked`,
          message: `No connected path available for ${ROAD_SEGMENTS[approach].name}. Vehicles are queuing.`,
          timestampSec: Math.floor(this.elapsedSeconds),
          approachId: approach,
        });
      } else if (this.config.closedRoads.includes(approach)) {
        alerts.push({
          id: `closed-${approach}`,
          severity: 'warning',
          title: `Rerouting active: ${ROAD_SEGMENTS[approach].code} closed`,
          message: `Main intersection link closed; alternate bypass ring active.`,
          timestampSec: Math.floor(this.elapsedSeconds),
          approachId: approach,
        });
      } else if (queuedOnRoad >= 5) {
        alerts.push({
          id: `queue-${approach}`,
          severity: queuedOnRoad >= 7 ? 'critical' : 'warning',
          title: `Queue buildup on ${ROAD_SEGMENTS[approach].code}`,
          message: `${queuedOnRoad} vehicles stopped behind ${ROAD_SEGMENTS[approach].name} stop bar.`,
          timestampSec: Math.floor(this.elapsedSeconds),
          approachId: approach,
        });
      }
    }

    const avgWaitSeconds = globalWaitCount > 0 ? globalWaitSum / globalWaitCount : 0;

    return {
      elapsedSeconds: this.elapsedSeconds,
      activePhase: this.activePhase,
      phaseRemainingSeconds,
      signalState,
      totalVolume,
      throughput,
      activeVehicles: this.vehicles.length,
      totalQueued,
      reroutedCount: this.reroutedCountTotal,
      strandedCount,
      avgWaitSeconds,
      maxQueueLength,
      levelOfService: computeLevelOfService(avgWaitSeconds),
      perRoad,
      alerts,
    };
  }
}
