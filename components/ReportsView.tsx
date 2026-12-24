import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  Play,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  downloadWhatIfCsv,
  runForecastEvaluation,
  runWhatIfComparison,
  type WhatIfPayload,
} from '../api/client';
import { ROAD_SEGMENTS, ROAD_SEGMENT_LIST } from '../config/roadNetwork';
import type {
  ApproachId,
  ForecastEvaluationResponse,
  SimulationConfig,
  WhatIfComparisonResponse,
} from '../types/traffic';

interface ReportsViewProps {
  currentConfig: SimulationConfig;
  onApplyModifiedToTwin: (config: SimulationConfig) => void;
  onClose: () => void;
}

type ReportsSubTab = 'whatif' | 'forecast';

export function ReportsView({
  currentConfig,
  onApplyModifiedToTwin,
  onClose,
}: ReportsViewProps) {
  const [subTab, setSubTab] = useState<ReportsSubTab>('whatif');

  // Shared reproducible run settings
  const [seed, setSeed] = useState<number>(currentConfig.seed);
  const [demandVph, setDemandVph] = useState<number>(1800);
  const [durationSec, setDurationSec] = useState<number>(300);

  // Baseline vs Modified signal durations & closures
  const [baseNsGreen, setBaseNsGreen] = useState<number>(currentConfig.signalTimings.nsGreenSeconds);
  const [baseEwGreen, setBaseEwGreen] = useState<number>(currentConfig.signalTimings.ewGreenSeconds);

  const [modNsGreen, setModNsGreen] = useState<number>(22);
  const [modEwGreen, setModEwGreen] = useState<number>(10);
  const [modClosed, setModClosed] = useState<ApproachId[]>([...currentConfig.closedRoads]);
  const [modIsolated, setModIsolated] = useState<ApproachId[]>([...currentConfig.isolatedRoads]);

  const [whatIfLoading, setWhatIfLoading] = useState(false);
  const [whatIfError, setWhatIfError] = useState<string | null>(null);
  const [csvLoading, setCsvLoading] = useState(false);
  const [whatIfResult, setWhatIfResult] = useState<WhatIfComparisonResponse | null>(null);

  // Forecasting state
  const [horizonMinutes, setHorizonMinutes] = useState<number>(15);
  const [forecastDemand, setForecastDemand] = useState<number>(1800);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [forecastResult, setForecastResult] = useState<ForecastEvaluationResponse | null>(null);

  const buildPayload = (): WhatIfPayload => ({
    seed: Math.max(0, Math.floor(seed)),
    demandVehPerHour: Math.max(60, Math.min(6000, Math.floor(demandVph))),
    durationSeconds: Math.max(60, Math.min(900, Math.floor(durationSec))),
    baseline: {
      label: 'Baseline',
      signalTimings: {
        nsGreenSeconds: baseNsGreen,
        ewGreenSeconds: baseEwGreen,
        yellowSeconds: 3,
        allRedSeconds: 1.5,
      },
      closedRoads: [],
      isolatedRoads: [],
    },
    modified: {
      label: 'Modified',
      signalTimings: {
        nsGreenSeconds: modNsGreen,
        ewGreenSeconds: modEwGreen,
        yellowSeconds: 3,
        allRedSeconds: 1.5,
      },
      closedRoads: modClosed,
      isolatedRoads: modIsolated,
    },
  });

  const setModifiedRoadMode = (roadId: ApproachId, mode: 'open' | 'bypass' | 'isolated') => {
    setModClosed((prev) => {
      const next = prev.filter((r) => r !== roadId);
      return mode === 'bypass' ? [...next, roadId] : next;
    });
    setModIsolated((prev) => {
      const next = prev.filter((r) => r !== roadId);
      return mode === 'isolated' ? [...next, roadId] : next;
    });
  };

  const handleRunWhatIf = async () => {
    setWhatIfLoading(true);
    setWhatIfError(null);
    try {
      const res = await runWhatIfComparison(buildPayload());
      setWhatIfResult(res);
    } catch (err) {
      setWhatIfError(err instanceof Error ? err.message : 'Failed to run What-If simulation.');
    } finally {
      setWhatIfLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setCsvLoading(true);
    setWhatIfError(null);
    try {
      await downloadWhatIfCsv(buildPayload());
    } catch (err) {
      setWhatIfError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setCsvLoading(false);
    }
  };

  const handleRunForecast = async () => {
    setForecastLoading(true);
    setForecastError(null);
    try {
      const res = await runForecastEvaluation({
        seed: Math.max(0, Math.floor(seed)),
        horizonMinutes,
        baseDemandVehPerHour: forecastDemand,
      });
      setForecastResult(res);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Forecast evaluation failed.');
    } finally {
      setForecastLoading(false);
    }
  };

  const mergedChartData = useMemo(() => {
    if (!whatIfResult) return [];
    return whatIfResult.baseline.series.map((bp, idx) => {
      const mp = whatIfResult.modified.series[idx];
      return {
        timeSec: bp.timeSec,
        baselineWait: bp.avgWaitSeconds,
        modifiedWait: mp?.avgWaitSeconds ?? null,
        baselineQueue: bp.queueLength,
        modifiedQueue: mp?.queueLength ?? null,
      };
    });
  }, [whatIfResult]);

  const firstTestMinute = useMemo(() => {
    if (!forecastResult) return null;
    const pt = forecastResult.points.find((p) => p.split === 'test');
    return pt ? pt.minuteOffset : null;
  }, [forecastResult]);

  return (
    <section
      aria-label="What-If Simulator, Forecasting, and Reports"
      className="absolute inset-0 z-30 flex items-center justify-center bg-obsidian-950/75 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="cmd-panel flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-700/80">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                What-If Simulator, Forecasting &amp; Reports
              </h2>
              <p className="text-[11px] text-slate-400">
                All outputs are computed from deterministic simulation runs (not live city data).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-700/80 bg-obsidian-950/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSubTab('whatif')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                  subTab === 'whatif'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                What-If Comparison
              </button>
              <button
                type="button"
                onClick={() => setSubTab('forecast')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                  subTab === 'forecast'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <BrainCircuit className="h-3.5 w-3.5" />
                ML Forecasting
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-700 bg-obsidian-800/80 p-1.5 text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
              title="Return to 3D intersection view"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="cmd-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
          {subTab === 'whatif' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Controls column */}
              <div className="space-y-3 lg:col-span-4">
                {/* Shared identical conditions */}
                <div className="space-y-2.5 rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
                    Shared Run Conditions (Fair Comparison)
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Traffic Demand</span>
                      <span className="font-mono text-cyan-300">{demandVph} vph</span>
                    </div>
                    <input
                      type="range"
                      min={360}
                      max={4800}
                      step={120}
                      value={demandVph}
                      onChange={(e) => setDemandVph(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                    <div className="mt-1 flex gap-1">
                      {[
                        { label: 'Normal', value: 1200 },
                        { label: 'Moderate', value: 1800 },
                        { label: 'Rush Hour', value: 3240 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setDemandVph(p.value)}
                          className={`flex-1 rounded border px-1.5 py-0.5 text-[10px] transition ${
                            demandVph === p.value
                              ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                              : 'border-slate-700 bg-obsidian-950 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-slate-400">
                      Random Seed
                      <input
                        type="number"
                        min={0}
                        value={seed}
                        onChange={(e) => setSeed(Number(e.target.value))}
                        className="mt-1 w-full rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Duration (sec)
                      <select
                        value={durationSec}
                        onChange={(e) => setDurationSec(Number(e.target.value))}
                        className="mt-1 w-full rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                      >
                        <option value={120}>120 s (2 min)</option>
                        <option value={300}>300 s (5 min)</option>
                        <option value={600}>600 s (10 min)</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* Signal timings comparison */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5 rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Baseline (All Open)
                    </div>
                    <label className="block text-[10px] text-slate-400">
                      NS Green (s)
                      <input
                        type="number"
                        min={3}
                        max={90}
                        value={baseNsGreen}
                        onChange={(e) => setBaseNsGreen(Number(e.target.value))}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                      />
                    </label>
                    <label className="block text-[10px] text-slate-400">
                      EW Green (s)
                      <input
                        type="number"
                        min={3}
                        max={90}
                        value={baseEwGreen}
                        onChange={(e) => setBaseEwGreen(Number(e.target.value))}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-cyan-500/35 bg-cyan-950/15 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                      Modified Scenario
                    </div>
                    <label className="block text-[10px] text-slate-300">
                      NS Green (s)
                      <input
                        type="number"
                        min={3}
                        max={90}
                        value={modNsGreen}
                        onChange={(e) => setModNsGreen(Number(e.target.value))}
                        className="mt-0.5 w-full rounded border border-cyan-500/40 bg-obsidian-950 px-2 py-1 font-mono text-xs text-cyan-100"
                      />
                    </label>
                    <label className="block text-[10px] text-slate-300">
                      EW Green (s)
                      <input
                        type="number"
                        min={3}
                        max={90}
                        value={modEwGreen}
                        onChange={(e) => setModEwGreen(Number(e.target.value))}
                        className="mt-0.5 w-full rounded border border-cyan-500/40 bg-obsidian-950 px-2 py-1 font-mono text-xs text-cyan-100"
                      />
                    </label>
                  </div>
                </div>

                {/* Modified road closures */}
                <div className="space-y-1.5 rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    Modified Road Closures
                  </div>
                  {ROAD_SEGMENT_LIST.map((road) => {
                    const mode: 'open' | 'bypass' | 'isolated' = modIsolated.includes(road.id)
                      ? 'isolated'
                      : modClosed.includes(road.id)
                        ? 'bypass'
                        : 'open';
                    return (
                      <div key={road.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-slate-300">{road.code}</span>
                        <div className="flex gap-1">
                          {(['open', 'bypass', 'isolated'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setModifiedRoadMode(road.id, m)}
                              className={`rounded border px-1.5 py-0.5 text-[10px] capitalize transition ${
                                mode === m
                                  ? m === 'isolated'
                                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                    : m === 'bypass'
                                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                                      : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                                  : 'border-slate-700 bg-obsidian-950 text-slate-500 hover:text-slate-300'
                              }`}
                            >
                              {m === 'isolated' ? 'Block' : m === 'bypass' ? 'Reroute' : 'Open'}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Actions */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={whatIfLoading}
                    onClick={() => void handleRunWhatIf()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50"
                  >
                    {whatIfLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Run Baseline vs Modified
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={csvLoading}
                      onClick={() => void handleExportCsv()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-600 bg-obsidian-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-100 disabled:opacity-50"
                    >
                      {csvLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyModifiedToTwin({
                          seed,
                          demandVehPerHour: demandVph,
                          durationSeconds: durationSec,
                          speedMultiplier: currentConfig.speedMultiplier,
                          signalTimings: {
                            nsGreenSeconds: modNsGreen,
                            ewGreenSeconds: modEwGreen,
                            yellowSeconds: 3,
                            allRedSeconds: 1.5,
                          },
                          closedRoads: modClosed,
                          isolatedRoads: modIsolated,
                          dataSourceMode: 'simulation',
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25"
                    >
                      Load in 3D Twin
                    </button>
                  </div>
                </div>
              </div>

              {/* Results column */}
              <div className="space-y-3 lg:col-span-8">
                {whatIfError && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{whatIfError}</span>
                  </div>
                )}

                {!whatIfResult ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-obsidian-900/40 p-6 text-center text-xs text-slate-400">
                    <FlaskConical className="mb-2 h-7 w-7 text-cyan-400/70" />
                    <p className="font-medium text-slate-200">
                      Configure demand, signal timings, or road closures and click Run.
                    </p>
                    <p className="mt-1 max-w-md text-[11px] text-slate-500">
                      Both Baseline and Modified scenarios execute on the FastAPI backend using the
                      exact same seed, demand, and duration for a fair apples-to-apples comparison.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Outcome banner */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${
                        whatIfResult.outcome === 'improved'
                          ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-100'
                          : whatIfResult.outcome === 'worsened'
                            ? 'border-rose-500/45 bg-rose-950/45 text-rose-100'
                            : 'border-slate-600 bg-obsidian-900/70 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {whatIfResult.outcome === 'improved' ? (
                          <TrendingDown className="h-4 w-4 text-emerald-400" />
                        ) : whatIfResult.outcome === 'worsened' ? (
                          <TrendingUp className="h-4 w-4 text-rose-400" />
                        ) : null}
                        <div>
                          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider">
                            Outcome: {whatIfResult.outcome}
                          </div>
                          <p className="text-xs">{whatIfResult.summaryMessage}</p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] opacity-80">
                        Seed #{whatIfResult.seed} • {whatIfResult.demandVehPerHour} vph •{' '}
                        {whatIfResult.durationSeconds}s
                      </span>
                    </div>

                    {/* Side-by-side KPI comparison */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <CompareCard
                        label="Avg Wait Time"
                        baseVal={`${whatIfResult.baseline.avgWaitSeconds.toFixed(1)}s`}
                        modVal={`${whatIfResult.modified.avgWaitSeconds.toFixed(1)}s`}
                        delta={`${whatIfResult.deltaAvgWaitSeconds > 0 ? '+' : ''}${whatIfResult.deltaAvgWaitSeconds.toFixed(1)}s`}
                        good={whatIfResult.deltaAvgWaitSeconds < -0.2}
                        bad={whatIfResult.deltaAvgWaitSeconds > 0.2}
                      />
                      <CompareCard
                        label="Vehicles Served"
                        baseVal={`${whatIfResult.baseline.throughput}`}
                        modVal={`${whatIfResult.modified.throughput}`}
                        delta={`${whatIfResult.deltaThroughput > 0 ? '+' : ''}${whatIfResult.deltaThroughput}`}
                        good={whatIfResult.deltaThroughput > 0}
                        bad={whatIfResult.deltaThroughput < 0}
                      />
                      <CompareCard
                        label="Peak Queue"
                        baseVal={`${whatIfResult.baseline.maxQueueLength} veh`}
                        modVal={`${whatIfResult.modified.maxQueueLength} veh`}
                        delta={`${whatIfResult.deltaMaxQueueLength > 0 ? '+' : ''}${whatIfResult.deltaMaxQueueLength}`}
                        good={whatIfResult.deltaMaxQueueLength < 0}
                        bad={whatIfResult.deltaMaxQueueLength > 0}
                      />
                      <CompareCard
                        label="Rerouted (Bypass)"
                        baseVal={`${whatIfResult.baseline.reroutedCount}`}
                        modVal={`${whatIfResult.modified.reroutedCount}`}
                        delta={`${whatIfResult.deltaReroutedCount > 0 ? '+' : ''}${whatIfResult.deltaReroutedCount}`}
                        good={false}
                        bad={whatIfResult.deltaReroutedCount > 0}
                      />
                    </div>

                    {/* Charts */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3">
                        <div className="mb-2 text-[11px] font-semibold text-slate-200">
                          Average Waiting Time Over Time (s)
                        </div>
                        <div className="h-44">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={mergedChartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                              <XAxis
                                dataKey="timeSec"
                                tick={{ fill: '#94a3b8', fontSize: 10 }}
                                tickFormatter={(t) => `${t}s`}
                              />
                              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0b111c',
                                  border: '1px solid rgba(148,163,184,0.25)',
                                  fontSize: '11px',
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '10px' }} />
                              <Line
                                type="monotone"
                                dataKey="baselineWait"
                                name="Baseline"
                                stroke="#94a3b8"
                                strokeWidth={2}
                                dot={false}
                              />
                              <Line
                                type="monotone"
                                dataKey="modifiedWait"
                                name="Modified"
                                stroke="#22d3ee"
                                strokeWidth={2}
                                dot={false}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3">
                        <div className="mb-2 text-[11px] font-semibold text-slate-200">
                          Queue Length Over Time (veh)
                        </div>
                        <div className="h-44">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={mergedChartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                              <XAxis
                                dataKey="timeSec"
                                tick={{ fill: '#94a3b8', fontSize: 10 }}
                                tickFormatter={(t) => `${t}s`}
                              />
                              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0b111c',
                                  border: '1px solid rgba(148,163,184,0.25)',
                                  fontSize: '11px',
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '10px' }} />
                              <Line
                                type="monotone"
                                dataKey="baselineQueue"
                                name="Baseline"
                                stroke="#94a3b8"
                                strokeWidth={2}
                                dot={false}
                              />
                              <Line
                                type="monotone"
                                dataKey="modifiedQueue"
                                name="Modified"
                                stroke={whatIfResult.outcome === 'worsened' ? '#f43f5e' : '#34d399'}
                                strokeWidth={2}
                                dot={false}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>

                    {(whatIfResult.modified.closedRoads.length > 0 ||
                      whatIfResult.modified.isolatedRoads.length > 0) && (
                      <div className="rounded-md border border-slate-700/60 bg-obsidian-950/60 px-3 py-2 text-[11px] text-slate-300">
                        Active modified closures:{' '}
                        {whatIfResult.modified.closedRoads.map((r) => (
                          <span key={`c-${r}`} className="mr-2 font-mono text-amber-300">
                            {ROAD_SEGMENTS[r].code} (bypass)
                          </span>
                        ))}
                        {whatIfResult.modified.isolatedRoads.map((r) => (
                          <span key={`i-${r}`} className="mr-2 font-mono text-rose-300">
                            {ROAD_SEGMENTS[r].code} (blocked / no route)
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            /* ML Forecasting Sub-Tab */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-950/25 p-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="text-xs leading-relaxed text-amber-100">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                      Synthetic Simulation Data — Not Real-World Accuracy
                    </span>
                    <p className="mt-0.5 text-[11px] text-amber-100/85">
                      Trains a scikit-learn Ridge model on a 6-hour simulated demand curve (earlier
                      75%) and evaluates strictly on the held-out later 25% against a simple
                      persistence baseline.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[10px] text-slate-300">
                    Horizon
                    <select
                      value={horizonMinutes}
                      onChange={(e) => setHorizonMinutes(Number(e.target.value))}
                      className="ml-1.5 rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value={10}>10 min</option>
                      <option value={15}>15 min</option>
                      <option value={20}>20 min</option>
                      <option value={30}>30 min</option>
                    </select>
                  </label>
                  <label className="text-[10px] text-slate-300">
                    Base Demand
                    <select
                      value={forecastDemand}
                      onChange={(e) => setForecastDemand(Number(e.target.value))}
                      className="ml-1.5 rounded border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value={1200}>1200 vph</option>
                      <option value={1800}>1800 vph</option>
                      <option value={2400}>2400 vph</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={forecastLoading}
                    onClick={() => void handleRunForecast()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50"
                  >
                    {forecastLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BrainCircuit className="h-3.5 w-3.5" />
                    )}
                    Train &amp; Evaluate
                  </button>
                </div>
              </div>

              {forecastError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
                  {forecastError}
                </div>
              )}

              {!forecastResult ? (
                <div className="flex h-60 flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-obsidian-900/40 p-6 text-center text-xs text-slate-400">
                  <BrainCircuit className="mb-2 h-7 w-7 text-cyan-400/70" />
                  <p className="font-medium text-slate-200">
                    Click &ldquo;Train &amp; Evaluate&rdquo; to benchmark the Ridge model against the
                    naive baseline on held-out future simulation data.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <MetricBox
                      label="Data Source"
                      value={forecastResult.dataSourceLabel}
                      sub={`Horizon: +${forecastResult.horizonMinutes} min`}
                    />
                    <MetricBox
                      label="Ridge Model MAE"
                      value={`${forecastResult.modelMae.toFixed(2)} veh`}
                      sub={`RMSE: ${forecastResult.modelRmse.toFixed(2)}`}
                      accent={forecastResult.beatsBaseline ? 'good' : 'bad'}
                    />
                    <MetricBox
                      label="Naive Baseline MAE"
                      value={`${forecastResult.baselineMae.toFixed(2)} veh`}
                      sub={`RMSE: ${forecastResult.baselineRmse.toFixed(2)}`}
                    />
                    <MetricBox
                      label="vs Baseline (Test Split)"
                      value={`${forecastResult.maeImprovementPercent > 0 ? '+' : ''}${forecastResult.maeImprovementPercent.toFixed(1)}%`}
                      sub={`${forecastResult.trainSamples} train / ${forecastResult.testSamples} test`}
                      accent={forecastResult.beatsBaseline ? 'good' : 'bad'}
                    />
                  </div>

                  <div className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        Held-Out Future Queue Forecast vs Naive Baseline (veh)
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {forecastResult.splitDescription}
                      </span>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={forecastResult.points}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                          <XAxis
                            dataKey="minuteOffset"
                            tick={{ fill: '#94a3b8', fontSize: 10 }}
                            tickFormatter={(m) => `${m}m`}
                          />
                          <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0b111c',
                              border: '1px solid rgba(148,163,184,0.25)',
                              fontSize: '11px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '10px' }} />
                          {firstTestMinute !== null && (
                            <ReferenceLine
                              x={firstTestMinute}
                              stroke="#f59e0b"
                              strokeDasharray="4 4"
                              label={{
                                value: 'Held-out future →',
                                fill: '#fbbf24',
                                fontSize: 10,
                                position: 'insideTopRight',
                              }}
                            />
                          )}
                          <Line
                            type="monotone"
                            dataKey="actualQueue"
                            name="Simulated Actual"
                            stroke="#e2e8f0"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="predictedQueue"
                            name="Ridge Forecast"
                            stroke="#22d3ee"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="baselineQueue"
                            name="Naive Baseline"
                            stroke="#f97316"
                            strokeWidth={1.6}
                            strokeDasharray="4 3"
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-700/70 bg-obsidian-950/70 p-3">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                      Model Limitations &amp; Responsible Disclosure
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-400">
                      {forecastResult.limitations.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function CompareCard({
  label,
  baseVal,
  modVal,
  delta,
  good,
  bad,
}: {
  label: string;
  baseVal: string;
  modVal: string;
  delta: string;
  good: boolean;
  bad: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-2.5">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-1 flex items-baseline justify-between font-mono">
        <span className="text-sm font-semibold text-white">{modVal}</span>
        <span
          className={`text-[11px] font-semibold ${
            good ? 'text-emerald-400' : bad ? 'text-rose-400' : 'text-slate-400'
          }`}
        >
          {delta}
        </span>
      </div>
      <div className="mt-0.5 font-mono text-[9px] text-slate-500">Baseline: {baseVal}</div>
    </div>
  );
}

function MetricBox({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'good' | 'bad';
}) {
  return (
    <div className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-2.5">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div
        className={`mt-1 truncate font-mono text-sm font-semibold ${
          accent === 'good'
            ? 'text-emerald-300'
            : accent === 'bad'
              ? 'text-rose-300'
              : 'text-slate-100'
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 font-mono text-[9px] text-slate-400">{sub}</div>
    </div>
  );
}
