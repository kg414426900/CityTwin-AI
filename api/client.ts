import type {
  ApproachId,
  BackendHealth,
  ForecastEvaluationResponse,
  RoutingMatrix,
  ScenarioComparison,
  ScenarioRecord,
  ScenarioSummaryMetrics,
  SimulationConfig,
  WhatIfComparisonResponse,
  WhatIfVariantInput,
} from '../types/traffic';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8000/api/v1';

const REQUEST_TIMEOUT_MS = 6000;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    if (!response.ok) {
      let detail = `Request failed (HTTP ${response.status}).`;
      try {
        const body = (await response.json()) as { detail?: string };
        if (body?.detail) detail = body.detail;
      } catch {
        // Leave fallback status message
      }
      throw new ApiError(detail, response.status);
    }

    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Backend request timed out. Check if FastAPI is running on port 8000.');
    }
    throw new ApiError(
      'Unable to reach the CityTwin AI backend API. Start FastAPI on http://localhost:8000.'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function fetchHealth(): Promise<BackendHealth> {
  return requestJson<BackendHealth>('/health');
}

export function fetchRoutingMatrix(
  closedRoads: ApproachId[],
  isolatedRoads: ApproachId[]
): Promise<RoutingMatrix> {
  return requestJson<RoutingMatrix>('/routing/matrix', {
    method: 'POST',
    body: JSON.stringify({
      origin: 'north',
      destination: 'south',
      closedRoads,
      isolatedRoads,
    }),
  });
}

export function fetchScenarios(): Promise<ScenarioRecord[]> {
  return requestJson<ScenarioRecord[]>('/scenarios');
}

export function saveScenario(payload: {
  name: string;
  description: string;
  config: SimulationConfig;
  summaryMetrics: ScenarioSummaryMetrics;
}): Promise<ScenarioRecord> {
  return requestJson<ScenarioRecord>('/scenarios', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteScenario(scenarioId: string): Promise<void> {
  return requestJson<void>(`/scenarios/${encodeURIComponent(scenarioId)}`, {
    method: 'DELETE',
  });
}

export function compareScenarios(
  baselineScenarioId: string,
  modifiedScenarioId: string
): Promise<ScenarioComparison> {
  return requestJson<ScenarioComparison>('/scenarios/compare', {
    method: 'POST',
    body: JSON.stringify({ baselineScenarioId, modifiedScenarioId }),
  });
}

export interface WhatIfPayload {
  seed: number;
  demandVehPerHour: number;
  durationSeconds: number;
  baseline: WhatIfVariantInput;
  modified: WhatIfVariantInput;
}

export function runWhatIfComparison(payload: WhatIfPayload): Promise<WhatIfComparisonResponse> {
  return requestJson<WhatIfComparisonResponse>('/reports/what-if', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function downloadWhatIfCsv(payload: WhatIfPayload): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/reports/csv`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new ApiError(`CSV export failed (HTTP ${response.status}).`, response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `citytwin_whatif_seed${payload.seed}_${payload.demandVehPerHour}vph.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function runForecastEvaluation(payload: {
  seed: number;
  horizonMinutes: number;
  baseDemandVehPerHour: number;
}): Promise<ForecastEvaluationResponse> {
  return requestJson<ForecastEvaluationResponse>('/forecast/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
