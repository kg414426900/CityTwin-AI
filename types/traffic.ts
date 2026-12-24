/**
 * CityTwin AI — Shared Domain Contracts (Phases 1–5)
 *
 * All frontend modules (and mirrored FastAPI Pydantic schemas in Phase 3)
 * adhere to these interfaces so phases integrate without breaking changes.
 */

export type TabId = 'overview' | 'simulation' | 'scenarios' | 'reports';

export type SimulationStatus = 'idle' | 'running' | 'paused';

export type DataSourceMode = 'simulation' | 'authorized_feed';

export type ApproachId = 'north' | 'south' | 'east' | 'west';

export type Direction = 'N' | 'S' | 'E' | 'W';

export type SignalPhase =
  | 'NS_GREEN'
  | 'NS_YELLOW'
  | 'ALL_RED_1'
  | 'EW_GREEN'
  | 'EW_YELLOW'
  | 'ALL_RED_2';

export type LampColor = 'red' | 'yellow' | 'green';

export type VehicleType = 'sedan' | 'suv' | 'hatchback' | 'bus';

export type LevelOfService = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type CameraPresetId = 'overview' | 'top_down' | 'north_approach' | 'street_corner';

export interface Vector3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  description: string;
}

export interface SceneLayers {
  buildings: boolean;
  streetProps: boolean;
  previewVehicles: boolean;
  roadLabels: boolean;
  referenceGrid: boolean;
}

export interface TurnConnection {
  toApproach: ApproachId;
  maneuver: 'through' | 'left' | 'right';
}

export interface RoadSegment {
  id: ApproachId;
  code: string;
  name: string;
  corridor: 'North–South' | 'East–West';
  orientation: Direction;
  lengthMeters: number;
  widthMeters: number;
  lanesInbound: number;
  lanesOutbound: number;
  speedLimitKmh: number;
  /** Design capacity per direction (vehicles per hour). */
  capacityVehPerHour: number;
  crosswalkWidthMeters: number;
  signalGroup: 'NS' | 'EW';
  /** World-space bounds for rendering the interactive click/highlight plane. */
  armCenter: [number, number, number];
  armSize: [number, number];
  labelPosition: [number, number, number];
  allowedTurns: TurnConnection[];
  /** Indicates whether Phase 3 NetworkX routing permits closing this segment. */
  supportsClosure: boolean;
}

export interface SignalTimingConfig {
  nsGreenSeconds: number;
  ewGreenSeconds: number;
  yellowSeconds: number;
  allRedSeconds: number;
}

export interface SimulationConfig {
  seed: number;
  durationSeconds: number;
  /** Total intersection demand across all four approaches (vehicles/hour). */
  demandVehPerHour: number;
  speedMultiplier: 0.5 | 1 | 2 | 4;
  signalTimings: SignalTimingConfig;
  closedRoads: ApproachId[];
  /** Fully blocked corridors where outer bypass links are also closed (no route exists). */
  isolatedRoads: ApproachId[];
  dataSourceMode: DataSourceMode;
}

/** Phase 2: Real-time state per simulated vehicle. */
export interface VehicleState {
  id: string;
  type: VehicleType;
  origin: ApproachId;
  destination: ApproachId;
  route: ApproachId[];
  laneIndex: number;
  position: Vector3Tuple;
  headingRad: number;
  speedMps: number;
  waitSeconds: number;
  stopped: boolean;
  braking?: boolean;
  rerouted: boolean;
  stranded: boolean;
}

/** Phase 2: Sampled time-series point computed from real simulation ticks. */
export interface MetricsHistoryPoint {
  timeSec: number;
  activeVehicles: number;
  totalQueued: number;
  throughput: number;
  avgWaitSeconds: number;
}

/** Phase 2: Per-approach computed metrics. */
export interface RoadMetrics {
  approachId: ApproachId;
  volumeCount: number;
  throughputCount: number;
  queueLength: number;
  avgWaitSeconds: number;
  utilizationRatio: number;
  isClosed: boolean;
}

export interface SimulationAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  timestampSec: number | null;
  approachId?: ApproachId;
}

/** Phase 2/3: Computed intersection-level metrics snapshot. */
export interface SimulationMetrics {
  elapsedSeconds: number;
  activePhase: SignalPhase;
  phaseRemainingSeconds: number;
  signalState: Record<'NS' | 'EW', LampColor>;
  totalVolume: number;
  throughput: number;
  activeVehicles: number;
  totalQueued: number;
  reroutedCount: number;
  strandedCount: number;
  avgWaitSeconds: number;
  maxQueueLength: number;
  levelOfService: LevelOfService;
  perRoad: Record<ApproachId, RoadMetrics>;
  alerts: SimulationAlert[];
}

/** Phase 3: Backend health & database status (never faked). */
export interface BackendHealth {
  status: 'ok' | 'degraded';
  service: string;
  databaseConnected: boolean;
  databaseDialect: string;
  databaseError?: string | null;
}

/** Phase 3: NetworkX route plan result for one origin-destination pair. */
export interface RoutePlan {
  origin: ApproachId;
  destination: ApproachId;
  reachable: boolean;
  status: 'direct' | 'rerouted' | 'no_route';
  path: string[];
  distanceMeters: number;
  travelTimeSeconds: number;
  baselineDistanceMeters: number;
  detourMeters: number;
  message: string;
}

export interface RoutingMatrix {
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
  routes: RoutePlan[];
  reroutedCount: number;
  unreachableCount: number;
}

/** Phase 3: Persistent scenario record stored in PostgreSQL (or dev SQLite). */
export interface ScenarioSummaryMetrics {
  elapsedSeconds: number;
  totalVolume: number;
  throughput: number;
  avgWaitSeconds: number;
  maxQueueLength: number;
  reroutedCount: number;
  levelOfService: LevelOfService;
}

export interface ScenarioRecord {
  id: string;
  name: string;
  description: string;
  config: SimulationConfig;
  createdAt: string;
  summaryMetrics?: ScenarioSummaryMetrics | null;
}

/** Phase 3/4: Side-by-side comparison between two saved scenarios. */
export interface ScenarioComparison {
  baselineScenarioId: string;
  modifiedScenarioId: string;
  baselineName: string;
  modifiedName: string;
  sameConditions: boolean;
  conditionWarnings: string[];
  deltaAvgWaitSeconds: number | null;
  deltaThroughput: number | null;
  deltaMaxQueueLength: number | null;
  deltaReroutedCount: number | null;
  outcome: 'improved' | 'worsened' | 'neutral' | 'incomplete';
}

/** Phase 4: Forecasting output evaluated against a naive baseline. */
export interface ForecastPoint {
  minuteOffset: number;
  actualVolume: number | null;
  predictedVolume: number;
  baselineVolume: number;
}

export interface ForecastMetadata {
  modelName: string;
  dataSourceLabel: 'Synthetic Simulation Data' | 'Authorized Historical Feed';
  horizonMinutes: number;
  modelMae: number;
  baselineMae: number;
  limitations: string[];
}

export interface WhatIfVariantInput {
  label: string;
  signalTimings: SignalTimingConfig;
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
}

export interface WhatIfSeriesPoint {
  timeSec: number;
  avgWaitSeconds: number;
  queueLength: number;
  throughput: number;
  activeVehicles: number;
}

export interface WhatIfRunSummary {
  label: string;
  seed: number;
  demandVehPerHour: number;
  durationSeconds: number;
  signalTimings: SignalTimingConfig;
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
  totalVolume: number;
  throughput: number;
  avgWaitSeconds: number;
  maxQueueLength: number;
  avgQueueLength: number;
  reroutedCount: number;
  strandedCount: number;
  levelOfService: LevelOfService;
  series: WhatIfSeriesPoint[];
}

export interface WhatIfComparisonResponse {
  seed: number;
  demandVehPerHour: number;
  durationSeconds: number;
  baseline: WhatIfRunSummary;
  modified: WhatIfRunSummary;
  deltaAvgWaitSeconds: number;
  deltaThroughput: number;
  deltaMaxQueueLength: number;
  deltaAvgQueueLength: number;
  deltaReroutedCount: number;
  outcome: 'improved' | 'worsened' | 'neutral';
  summaryMessage: string;
}

export interface ForecastEvalPoint {
  minuteOffset: number;
  split: 'train' | 'test';
  actualQueue: number;
  predictedQueue: number;
  baselineQueue: number;
}

export interface ForecastEvaluationResponse {
  modelName: string;
  baselineName: string;
  dataSourceLabel: 'Synthetic Simulation Data' | 'Authorized Historical Feed';
  horizonMinutes: number;
  trainSamples: number;
  testSamples: number;
  splitDescription: string;
  modelMae: number;
  modelRmse: number;
  baselineMae: number;
  baselineRmse: number;
  maeImprovementPercent: number;
  beatsBaseline: boolean;
  points: ForecastEvalPoint[];
  limitations: string[];
}
