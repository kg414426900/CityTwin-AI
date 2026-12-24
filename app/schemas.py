from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ApproachId = Literal["north", "south", "east", "west"]
LevelOfService = Literal["A", "B", "C", "D", "E", "F"]
DataSourceMode = Literal["simulation", "authorized_feed"]


class SignalTimingSchema(BaseModel):
    nsGreenSeconds: float = Field(ge=3, le=120, default=12)
    ewGreenSeconds: float = Field(ge=3, le=120, default=12)
    yellowSeconds: float = Field(ge=1, le=10, default=3)
    allRedSeconds: float = Field(ge=0.5, le=5, default=1.5)


class SimulationConfigSchema(BaseModel):
    seed: int = Field(ge=0, le=2_147_483_647, default=2026)
    durationSeconds: int = Field(ge=60, le=86400, default=3600)
    demandVehPerHour: int = Field(ge=60, le=7600, default=1440)
    speedMultiplier: float = Field(ge=0.5, le=4.0, default=1.0)
    signalTimings: SignalTimingSchema = Field(default_factory=SignalTimingSchema)
    closedRoads: list[ApproachId] = Field(default_factory=list)
    isolatedRoads: list[ApproachId] = Field(default_factory=list)
    dataSourceMode: DataSourceMode = "simulation"


class ScenarioSummaryMetricsSchema(BaseModel):
    elapsedSeconds: float = Field(ge=0, default=0)
    totalVolume: int = Field(ge=0)
    throughput: int = Field(ge=0)
    avgWaitSeconds: float = Field(ge=0)
    maxQueueLength: int = Field(ge=0)
    reroutedCount: int = Field(ge=0, default=0)
    levelOfService: LevelOfService


class ScenarioCreateSchema(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    config: SimulationConfigSchema
    summaryMetrics: ScenarioSummaryMetricsSchema | None = None


class ScenarioRecordSchema(BaseModel):
    id: str
    name: str
    description: str
    config: SimulationConfigSchema
    summaryMetrics: ScenarioSummaryMetricsSchema | None = None
    createdAt: datetime


class ScenarioCompareRequestSchema(BaseModel):
    baselineScenarioId: str
    modifiedScenarioId: str


class ScenarioComparisonSchema(BaseModel):
    baselineScenarioId: str
    modifiedScenarioId: str
    baselineName: str
    modifiedName: str
    sameConditions: bool
    conditionWarnings: list[str]
    deltaAvgWaitSeconds: float | None
    deltaThroughput: int | None
    deltaMaxQueueLength: int | None
    deltaReroutedCount: int | None
    outcome: Literal["improved", "worsened", "neutral", "incomplete"]


class RoutePlanRequestSchema(BaseModel):
    origin: ApproachId
    destination: ApproachId
    closedRoads: list[ApproachId] = Field(default_factory=list)
    isolatedRoads: list[ApproachId] = Field(default_factory=list)


class RoutePlanResponseSchema(BaseModel):
    origin: ApproachId
    destination: ApproachId
    reachable: bool
    status: Literal["direct", "rerouted", "no_route"]
    path: list[str]
    distanceMeters: float
    travelTimeSeconds: float
    baselineDistanceMeters: float
    detourMeters: float
    message: str


class RoutingMatrixResponseSchema(BaseModel):
    closedRoads: list[ApproachId]
    isolatedRoads: list[ApproachId]
    routes: list[RoutePlanResponseSchema]
    reroutedCount: int
    unreachableCount: int


class HealthResponseSchema(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    databaseConnected: bool
    databaseDialect: str
    databaseError: str | None = None


class WhatIfVariantSchema(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    signalTimings: SignalTimingSchema = Field(default_factory=SignalTimingSchema)
    closedRoads: list[ApproachId] = Field(default_factory=list)
    isolatedRoads: list[ApproachId] = Field(default_factory=list)


class WhatIfRequestSchema(BaseModel):
    seed: int = Field(ge=0, le=2_147_483_647, default=2026)
    demandVehPerHour: int = Field(ge=60, le=6000, default=1800)
    durationSeconds: int = Field(ge=60, le=900, default=300)
    baseline: WhatIfVariantSchema
    modified: WhatIfVariantSchema


class WhatIfSeriesPointSchema(BaseModel):
    timeSec: int
    avgWaitSeconds: float
    queueLength: int
    throughput: int
    activeVehicles: int


class WhatIfRunSummarySchema(BaseModel):
    label: str
    seed: int
    demandVehPerHour: int
    durationSeconds: int
    signalTimings: SignalTimingSchema
    closedRoads: list[ApproachId]
    isolatedRoads: list[ApproachId]
    totalVolume: int
    throughput: int
    avgWaitSeconds: float
    maxQueueLength: int
    avgQueueLength: float
    reroutedCount: int
    strandedCount: int
    levelOfService: LevelOfService
    series: list[WhatIfSeriesPointSchema]


class WhatIfResponseSchema(BaseModel):
    seed: int
    demandVehPerHour: int
    durationSeconds: int
    baseline: WhatIfRunSummarySchema
    modified: WhatIfRunSummarySchema
    deltaAvgWaitSeconds: float
    deltaThroughput: int
    deltaMaxQueueLength: int
    deltaAvgQueueLength: float
    deltaReroutedCount: int
    outcome: Literal["improved", "worsened", "neutral"]
    summaryMessage: str


class ForecastRequestSchema(BaseModel):
    seed: int = Field(ge=0, le=2_147_483_647, default=2026)
    horizonMinutes: int = Field(ge=5, le=30, default=15)
    baseDemandVehPerHour: int = Field(ge=300, le=4000, default=1800)


class ForecastPointSchema(BaseModel):
    minuteOffset: int
    split: Literal["train", "test"]
    actualQueue: float
    predictedQueue: float
    baselineQueue: float


class ForecastEvaluationResponseSchema(BaseModel):
    modelName: str
    baselineName: str
    dataSourceLabel: Literal["Synthetic Simulation Data", "Authorized Historical Feed"]
    horizonMinutes: int
    trainSamples: int
    testSamples: int
    splitDescription: str
    modelMae: float
    modelRmse: float
    baselineMae: float
    baselineRmse: float
    maeImprovementPercent: float
    beatsBaseline: bool
    points: list[ForecastPointSchema]
    limitations: list[str]
