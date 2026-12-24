import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Database,
  FolderOpen,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  compareScenarios,
  deleteScenario,
  fetchScenarios,
  getApiBaseUrl,
  saveScenario,
} from '../api/client';
import type {
  BackendHealth,
  ScenarioComparison,
  ScenarioRecord,
  SimulationConfig,
  SimulationMetrics,
} from '../types/traffic';

interface ScenariosViewProps {
  currentConfig: SimulationConfig;
  currentMetrics: SimulationMetrics;
  backendHealth: BackendHealth | null;
  backendError: string | null;
  onReopenScenario: (scenario: ScenarioRecord) => void;
  onClose: () => void;
  onRetryHealth: () => void;
}

export function ScenariosView({
  currentConfig,
  currentMetrics,
  backendHealth,
  backendError,
  onReopenScenario,
  onClose,
  onRetryHealth,
}: ScenariosViewProps) {
  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [baselineId, setBaselineId] = useState('');
  const [modifiedId, setModifiedId] = useState('');
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<ScenarioComparison | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const loadScenarios = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchScenarios();
      setScenarios(list);
      if (list.length >= 2) {
        setBaselineId((prev) => prev || list[1].id);
        setModifiedId((prev) => prev || list[0].id);
      } else if (list.length === 1) {
        setBaselineId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scenario history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Please enter a scenario name before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    setSaveSuccess(null);
    try {
      const saved = await saveScenario({
        name: name.trim(),
        description: description.trim(),
        config: currentConfig,
        summaryMetrics: {
          elapsedSeconds: Number(currentMetrics.elapsedSeconds.toFixed(1)),
          totalVolume: currentMetrics.totalVolume,
          throughput: currentMetrics.throughput,
          avgWaitSeconds: Number(currentMetrics.avgWaitSeconds.toFixed(2)),
          maxQueueLength: currentMetrics.maxQueueLength,
          reroutedCount: currentMetrics.reroutedCount,
          levelOfService: currentMetrics.levelOfService,
        },
      });
      setSaveSuccess(`Saved "${saved.name}" to ${backendHealth?.databaseDialect ?? 'database'}.`);
      setName('');
      setDescription('');
      await loadScenarios();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scenario.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (scenario: ScenarioRecord) => {
    setError(null);
    try {
      await deleteScenario(scenario.id);
      if (baselineId === scenario.id) setBaselineId('');
      if (modifiedId === scenario.id) setModifiedId('');
      setComparison(null);
      await loadScenarios();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete scenario.');
    }
  };

  const handleCompare = async () => {
    if (!baselineId || !modifiedId || baselineId === modifiedId) {
      setCompareError('Select two different scenarios to compare.');
      return;
    }
    setComparing(true);
    setCompareError(null);
    setComparison(null);
    try {
      const result = await compareScenarios(baselineId, modifiedId);
      setComparison(result);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Failed to compare scenarios.');
    } finally {
      setComparing(false);
    }
  };

  const dbWarning =
    backendError ||
    (backendHealth && !backendHealth.databaseConnected
      ? `Backend is reachable, but database is unavailable (${backendHealth.databaseError ?? 'disconnected'}).`
      : null);

  return (
    <section
      aria-label="Scenario history and comparison"
      className="absolute inset-0 z-30 flex items-center justify-center bg-obsidian-950/70 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="cmd-panel flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700/80">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/70 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="h-4 w-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">Scenario History &amp; Comparison</h2>
              <p className="text-[11px] text-slate-400">
                Persist deterministic simulation settings and results via FastAPI (
                <span className="font-mono text-slate-300">{getApiBaseUrl()}</span>)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded border border-slate-700 bg-obsidian-950/80 px-2 py-1 font-mono text-[10px] text-slate-300 sm:inline-flex">
              <Database className="h-3 w-3 text-cyan-400" />
              {backendHealth?.databaseConnected
                ? `Connected: ${backendHealth.databaseDialect}`
                : 'DB Offline'}
            </span>
            <button
              type="button"
              onClick={() => {
                onRetryHealth();
                void loadScenarios();
              }}
              className="rounded-md border border-slate-700 bg-obsidian-800/80 p-1.5 text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-200"
              title="Refresh scenarios from backend"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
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
        <div className="cmd-scrollbar grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12 sm:p-5">
          {/* Backend / DB unavailable banner */}
          {(dbWarning || error) && (
            <div className="col-span-full flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <div className="font-semibold">Backend / Database Notice</div>
                <p className="mt-0.5 text-rose-100/90">{error || dbWarning}</p>
                <p className="mt-1 font-mono text-[10px] text-rose-300/90">
                  Start FastAPI on port 8000 and ensure PostgreSQL (or dev SQLite DATABASE_URL) is
                  running.
                </p>
              </div>
            </div>
          )}

          {saveSuccess && (
            <div className="col-span-full rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
              {saveSuccess}
            </div>
          )}

          {/* Left column: Save current snapshot + Compare two saved scenarios */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleSave}
              className="space-y-2.5 rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Save className="h-3.5 w-3.5 text-cyan-400" />
                Save Current Simulation Snapshot
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded border border-slate-700/60 bg-obsidian-950/70 p-2 font-mono text-[10px] text-slate-300">
                <div>
                  <span className="text-slate-500">Seed</span> #{currentConfig.seed}
                </div>
                <div>
                  <span className="text-slate-500">Vol</span> {currentMetrics.totalVolume}
                </div>
                <div>
                  <span className="text-slate-500">Out</span> {currentMetrics.throughput}
                </div>
                <div>
                  <span className="text-slate-500">Wait</span>{' '}
                  {currentMetrics.avgWaitSeconds.toFixed(1)}s
                </div>
                <div>
                  <span className="text-slate-500">Peak Q</span> {currentMetrics.maxQueueLength}
                </div>
                <div>
                  <span className="text-slate-500">t=</span>
                  {Math.floor(currentMetrics.elapsedSeconds)}s
                </div>
              </div>
              <div className="text-[10px] text-slate-400">
                Closed (bypass):{' '}
                <span className="font-mono text-amber-300">
                  {currentConfig.closedRoads.length ? currentConfig.closedRoads.join(', ') : 'none'}
                </span>{' '}
                • Blocked:{' '}
                <span className="font-mono text-rose-300">
                  {currentConfig.isolatedRoads.length
                    ? currentConfig.isolatedRoads.join(', ')
                    : 'none'}
                </span>
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Scenario name (e.g. East Arm Closed)"
                required
                minLength={2}
                maxLength={120}
                className="w-full rounded-md border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes or hypothesis (optional)"
                rows={2}
                className="w-full rounded-md border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {saving ? 'Saving...' : 'Save Scenario to Database'}
              </button>
            </form>

            {/* Compare two scenarios */}
            <div className="space-y-2.5 rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <GitCompareArrows className="h-3.5 w-3.5 text-cyan-400" />
                Compare Saved Scenarios
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="text-[10px] text-slate-400">
                  Baseline
                  <select
                    value={baselineId}
                    onChange={(e) => setBaselineId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-obsidian-950 px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">Select baseline...</option>
                    {scenarios.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] text-slate-400">
                  Modified
                  <select
                    value={modifiedId}
                    onChange={(e) => setModifiedId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-obsidian-950 px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">Select modified...</option>
                    {scenarios.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                disabled={comparing || scenarios.length < 2}
                onClick={() => void handleCompare()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-600 bg-obsidian-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-100 disabled:opacity-50"
              >
                {comparing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Run Server Comparison
              </button>

              {compareError && (
                <p className="text-[11px] text-rose-300">{compareError}</p>
              )}

              {comparison && (
                <div
                  className={`space-y-2 rounded-md border p-2.5 text-xs ${
                    comparison.outcome === 'improved'
                      ? 'border-emerald-500/40 bg-emerald-950/35'
                      : comparison.outcome === 'worsened'
                        ? 'border-rose-500/40 bg-rose-950/35'
                        : 'border-slate-600 bg-obsidian-950/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-100">
                      Result:{' '}
                      <span className="uppercase">{comparison.outcome}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      {comparison.sameConditions ? 'Same conditions' : 'Conditions differ'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    <DeltaCell
                      label="Δ Avg Wait"
                      value={
                        comparison.deltaAvgWaitSeconds !== null
                          ? `${comparison.deltaAvgWaitSeconds > 0 ? '+' : ''}${comparison.deltaAvgWaitSeconds}s`
                          : '--'
                      }
                      good={
                        comparison.deltaAvgWaitSeconds !== null && comparison.deltaAvgWaitSeconds < 0
                      }
                      bad={
                        comparison.deltaAvgWaitSeconds !== null && comparison.deltaAvgWaitSeconds > 0
                      }
                    />
                    <DeltaCell
                      label="Δ Throughput"
                      value={
                        comparison.deltaThroughput !== null
                          ? `${comparison.deltaThroughput > 0 ? '+' : ''}${comparison.deltaThroughput}`
                          : '--'
                      }
                      good={comparison.deltaThroughput !== null && comparison.deltaThroughput > 0}
                      bad={comparison.deltaThroughput !== null && comparison.deltaThroughput < 0}
                    />
                    <DeltaCell
                      label="Δ Max Queue"
                      value={
                        comparison.deltaMaxQueueLength !== null
                          ? `${comparison.deltaMaxQueueLength > 0 ? '+' : ''}${comparison.deltaMaxQueueLength}`
                          : '--'
                      }
                      good={
                        comparison.deltaMaxQueueLength !== null && comparison.deltaMaxQueueLength < 0
                      }
                      bad={
                        comparison.deltaMaxQueueLength !== null && comparison.deltaMaxQueueLength > 0
                      }
                    />
                    <DeltaCell
                      label="Δ Rerouted"
                      value={
                        comparison.deltaReroutedCount !== null
                          ? `${comparison.deltaReroutedCount > 0 ? '+' : ''}${comparison.deltaReroutedCount}`
                          : '--'
                      }
                    />
                  </div>
                  {comparison.conditionWarnings.length > 0 && (
                    <ul className="list-disc pl-4 text-[10px] text-amber-200">
                      {comparison.conditionWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right column: Saved scenario history */}
          <div className="space-y-2.5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Saved Scenario History ({scenarios.length})
              </h3>
            </div>

            {loading ? (
              <div className="flex h-48 items-center justify-center rounded-lg border border-slate-700/60 bg-obsidian-900/40 text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
                Loading saved scenarios...
              </div>
            ) : scenarios.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-obsidian-900/40 p-6 text-center text-xs text-slate-400">
                <Database className="mb-2 h-6 w-6 text-slate-500" />
                <p>No saved scenarios found in the database yet.</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Save your current simulation snapshot using the form on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {scenarios.map((scenario) => (
                  <div
                    key={scenario.id}
                    className="rounded-lg border border-slate-700/70 bg-obsidian-900/70 p-3 transition hover:border-cyan-500/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-semibold text-white">
                          {scenario.name}
                        </h4>
                        {scenario.description && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {scenario.description}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onReopenScenario(scenario)}
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-500/25"
                        >
                          <FolderOpen className="h-3 w-3" />
                          Reopen
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(scenario)}
                          className="rounded-md border border-slate-700 bg-obsidian-950 p-1.5 text-slate-400 transition hover:border-rose-500/50 hover:text-rose-300"
                          title="Delete scenario"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-slate-300">
                      <span>Seed #{scenario.config.seed}</span>
                      <span>Demand {scenario.config.demandVehPerHour} vph</span>
                      <span>
                        Closed:{' '}
                        <span className="text-amber-300">
                          {scenario.config.closedRoads.length
                            ? scenario.config.closedRoads.join(',')
                            : 'none'}
                        </span>
                      </span>
                      <span>
                        Blocked:{' '}
                        <span className="text-rose-300">
                          {scenario.config.isolatedRoads?.length
                            ? scenario.config.isolatedRoads.join(',')
                            : 'none'}
                        </span>
                      </span>
                    </div>

                    {scenario.summaryMetrics && (
                      <div className="mt-2 grid grid-cols-5 gap-1.5 rounded border border-slate-700/60 bg-obsidian-950/70 px-2 py-1.5 font-mono text-[10px]">
                        <div>
                          <div className="text-[9px] text-slate-500">Wait</div>
                          <div className="text-slate-100">
                            {scenario.summaryMetrics.avgWaitSeconds.toFixed(1)}s
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-500">Throughput</div>
                          <div className="text-slate-100">{scenario.summaryMetrics.throughput}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-500">Max Q</div>
                          <div className="text-slate-100">
                            {scenario.summaryMetrics.maxQueueLength}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-500">Rerouted</div>
                          <div className="text-amber-300">
                            {scenario.summaryMetrics.reroutedCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-500">LOS</div>
                          <div className="text-cyan-300">
                            {scenario.summaryMetrics.levelOfService}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-1.5 text-[10px] text-slate-500">
                      Saved {new Date(scenario.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function DeltaCell({
  label,
  value,
  good,
  bad,
}: {
  label: string;
  value: string;
  good?: boolean;
  bad?: boolean;
}) {
  return (
    <div className="rounded border border-slate-700/60 bg-obsidian-950/70 px-2 py-1">
      <div className="text-[9px] text-slate-400">{label}</div>
      <div
        className={
          good ? 'text-emerald-300' : bad ? 'text-rose-300' : 'text-slate-200'
        }
      >
        {value}
      </div>
    </div>
  );
}
