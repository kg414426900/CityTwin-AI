import type {
  ApproachId,
  CameraPreset,
  LampColor,
  RoadSegment,
  SceneLayers,
} from '../types/traffic';

/**
 * Shared geometric constants (1 world unit = 1 meter).
 * Both the 3D scene and Phase 2 simulation engine read from these dimensions
 * so vehicle lanes, stop bars, and crosswalks align precisely.
 */
export const INTERSECTION_GEOMETRY = {
  worldHalfSize: 68,
  roadWidth: 14, // 2 inbound + 2 outbound lanes, each 3.2m + 0.6m median stripe
  laneWidth: 3.2,
  halfRoadWidth: 7,
  intersectionHalfSpan: 7,
  armLength: 56,
  sidewalkWidth: 4.5,
  sidewalkHeight: 0.18,
  crosswalkOffset: 8.6,
  crosswalkWidth: 2.8,
  stopBarOffset: 10.6,
} as const;

export const ROAD_SEGMENTS: Record<ApproachId, RoadSegment> = {
  north: {
    id: 'north',
    code: 'N-AVE',
    name: 'North Avenue',
    corridor: 'North–South',
    orientation: 'N',
    lengthMeters: INTERSECTION_GEOMETRY.armLength,
    widthMeters: INTERSECTION_GEOMETRY.roadWidth,
    lanesInbound: 2,
    lanesOutbound: 2,
    speedLimitKmh: 50,
    capacityVehPerHour: 1800,
    crosswalkWidthMeters: INTERSECTION_GEOMETRY.crosswalkWidth,
    signalGroup: 'NS',
    armCenter: [0, 0.04, -(INTERSECTION_GEOMETRY.intersectionHalfSpan + INTERSECTION_GEOMETRY.armLength / 2)],
    armSize: [INTERSECTION_GEOMETRY.roadWidth, INTERSECTION_GEOMETRY.armLength],
    labelPosition: [0, 1.4, -21],
    allowedTurns: [
      { toApproach: 'south', maneuver: 'through' },
      { toApproach: 'west', maneuver: 'right' },
      { toApproach: 'east', maneuver: 'left' },
    ],
    supportsClosure: true,
  },
  south: {
    id: 'south',
    code: 'S-AVE',
    name: 'South Avenue',
    corridor: 'North–South',
    orientation: 'S',
    lengthMeters: INTERSECTION_GEOMETRY.armLength,
    widthMeters: INTERSECTION_GEOMETRY.roadWidth,
    lanesInbound: 2,
    lanesOutbound: 2,
    speedLimitKmh: 50,
    capacityVehPerHour: 1800,
    crosswalkWidthMeters: INTERSECTION_GEOMETRY.crosswalkWidth,
    signalGroup: 'NS',
    armCenter: [0, 0.04, INTERSECTION_GEOMETRY.intersectionHalfSpan + INTERSECTION_GEOMETRY.armLength / 2],
    armSize: [INTERSECTION_GEOMETRY.roadWidth, INTERSECTION_GEOMETRY.armLength],
    labelPosition: [0, 1.4, 21],
    allowedTurns: [
      { toApproach: 'north', maneuver: 'through' },
      { toApproach: 'east', maneuver: 'right' },
      { toApproach: 'west', maneuver: 'left' },
    ],
    supportsClosure: true,
  },
  east: {
    id: 'east',
    code: 'E-BLVD',
    name: 'East Boulevard',
    corridor: 'East–West',
    orientation: 'E',
    lengthMeters: INTERSECTION_GEOMETRY.armLength,
    widthMeters: INTERSECTION_GEOMETRY.roadWidth,
    lanesInbound: 2,
    lanesOutbound: 2,
    speedLimitKmh: 60,
    capacityVehPerHour: 2000,
    crosswalkWidthMeters: INTERSECTION_GEOMETRY.crosswalkWidth,
    signalGroup: 'EW',
    armCenter: [INTERSECTION_GEOMETRY.intersectionHalfSpan + INTERSECTION_GEOMETRY.armLength / 2, 0.04, 0],
    armSize: [INTERSECTION_GEOMETRY.armLength, INTERSECTION_GEOMETRY.roadWidth],
    labelPosition: [21, 1.4, 0],
    allowedTurns: [
      { toApproach: 'west', maneuver: 'through' },
      { toApproach: 'north', maneuver: 'right' },
      { toApproach: 'south', maneuver: 'left' },
    ],
    supportsClosure: true,
  },
  west: {
    id: 'west',
    code: 'W-BLVD',
    name: 'West Boulevard',
    corridor: 'East–West',
    orientation: 'W',
    lengthMeters: INTERSECTION_GEOMETRY.armLength,
    widthMeters: INTERSECTION_GEOMETRY.roadWidth,
    lanesInbound: 2,
    lanesOutbound: 2,
    speedLimitKmh: 60,
    capacityVehPerHour: 2000,
    crosswalkWidthMeters: INTERSECTION_GEOMETRY.crosswalkWidth,
    signalGroup: 'EW',
    armCenter: [-(INTERSECTION_GEOMETRY.intersectionHalfSpan + INTERSECTION_GEOMETRY.armLength / 2), 0.04, 0],
    armSize: [INTERSECTION_GEOMETRY.armLength, INTERSECTION_GEOMETRY.roadWidth],
    labelPosition: [-21, 1.4, 0],
    allowedTurns: [
      { toApproach: 'east', maneuver: 'through' },
      { toApproach: 'south', maneuver: 'right' },
      { toApproach: 'north', maneuver: 'left' },
    ],
    supportsClosure: true,
  },
};

export const ROAD_SEGMENT_LIST: RoadSegment[] = [
  ROAD_SEGMENTS.north,
  ROAD_SEGMENTS.south,
  ROAD_SEGMENTS.east,
  ROAD_SEGMENTS.west,
];

/** Static geometry summary computed directly from ROAD_SEGMENTS (no mock values). */
export const NETWORK_GEOMETRY_SUMMARY = {
  totalApproaches: ROAD_SEGMENT_LIST.length,
  totalLanes: ROAD_SEGMENT_LIST.reduce((acc, r) => acc + r.lanesInbound + r.lanesOutbound, 0),
  totalCrosswalks: 4,
  totalSignalMastArms: 4,
  totalDesignCapacityVehPerHr: ROAD_SEGMENT_LIST.reduce((acc, r) => acc + r.capacityVehPerHour, 0),
  totalRoadLengthMeters: ROAD_SEGMENT_LIST.reduce((acc, r) => acc + r.lengthMeters, 0),
};

/**
 * Static Phase 1 visual preview state for the 3D signal heads.
 * Phase 2 replaces this with the deterministic signal phase controller.
 */
export const PHASE1_PREVIEW_SIGNAL_STATE: Record<'NS' | 'EW', LampColor> = {
  NS: 'green',
  EW: 'red',
};

export const CAMERA_PRESETS: Record<CameraPreset['id'], CameraPreset> = {
  overview: {
    id: 'overview',
    label: 'Command Overview',
    position: [36, 27, 40],
    target: [0, 2, 0],
    description: 'Elevated 3/4 view framing the intersection and skyline.',
  },
  top_down: {
    id: 'top_down',
    label: 'Top-Down Plan',
    position: [0, 58, 0.5],
    target: [0, 0, 0],
    description: 'Orthographic-style overhead view for lane inspection.',
  },
  north_approach: {
    id: 'north_approach',
    label: 'North Approach',
    position: [8, 12, -32],
    target: [0, 2, 0],
    description: 'Driver-corridor perspective looking south along North Avenue.',
  },
  street_corner: {
    id: 'street_corner',
    label: 'Street Level',
    position: [15.5, 5.2, 16.5],
    target: [-2, 1.8, -2],
    description: 'Pedestrian-corner angle showcasing crosswalks, bus, and signals.',
  },
};

export const CAMERA_PRESET_LIST: CameraPreset[] = [
  CAMERA_PRESETS.overview,
  CAMERA_PRESETS.top_down,
  CAMERA_PRESETS.north_approach,
  CAMERA_PRESETS.street_corner,
];

export const DEFAULT_SCENE_LAYERS: SceneLayers = {
  buildings: true,
  streetProps: true,
  previewVehicles: true,
  roadLabels: true,
  referenceGrid: false,
};
