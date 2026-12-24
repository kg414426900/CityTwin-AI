import {
  AlertTriangle,
  Ban,
  Compass,
  GitFork,
  Info,
  Loader2,
  Route,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ROAD_SEGMENTS, ROAD_SEGMENT_LIST } from '../config/roadNetwork';
import type {
  ApproachId,
  RoutePlan,
  RoutingMatrix,
  SimulationMetrics,
} from '../types/traffic';

type ClosureMode = 'open' | 'bypass' | 'isolated';

interface RightInspectorPanelProps {
  selectedRoadId: ApproachId | null;
  onSelectRoad: (roadId: ApproachId | null) => void;
  metrics: SimulationMetrics;
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
  onSetRoadClosureMode: (roadId: ApproachId, mode: ClosureMode) => void;
  routingMatrix: RoutingMatrix | null;
  routingLoading: boolean;
  routingError: string | null;
}

export function RightInspectorPanel({
  selectedRoadId,
  onSelectRoad,
  metrics,
  closedRoads,
  isolatedRoads,
  onSetRoadClosureMode,
  routingMatrix,
  routingLoading,
  routingError,
}: RightInspectorPanelProps) {
  const selectedRoad = selectedRoadId ? ROAD_SEGMENTS[selectedRoadId] : null;
  const roadStats = selectedRoadId ? metrics.perRoad[selectedRoadId] : null;
  const activeLamp = selectedRoad
    ? metrics.signalState[selectedRoad.signalGroup]
    : null;

  const currentMode: ClosureMode = selectedRoadId
    ? isolatedRoads.includes(selectedRoadId)
      ? 'isolated'
      : closedRoads.includes(selectedRoadId)
        ? 'bypass'
        : 'open'
    : 'open';

  const affectedRoute: RoutePlan | undefined =
    selectedRoadId && routingMatrix
      ? routingMatrix.routes.find(
          (r) => r.origin === selectedRoadId || r.destination === selectedRoadId
        )
      : undefined;

  return (
    <aside
      aria-label="Road segment inspector"
      className="cmd-panel cmd-scrollbar pointer-events-auto flex max-h-full w-60 flex-col gap-2.5 overflow-y-auto rounded-lg p-2.5 lg:w-72 lg:p-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Compass className="h-3.5 w-3.5 text-cyan-400" />
          <span>Road Inspector</span>
        </div>
        {selectedRoad && (
          <button
            type="button"
            onClick={() => onSelectRoad(null)}
            className="rounded p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            title="Clear road selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {selectedRoad && roadStats && activeLamp ? (
        <div className="space-y-2.5">
          {/* Header */}
          <div className="rounded-md border border-cyan-500/35 bg-cyan-500/10 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold text-cyan-300">
                {selectedRoad.code}
              </span>
              <span className="rounded bg-obsidian-950/70 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                {selectedRoad.signalGroup} Group
              </span>
            </div>
            <h3 className="mt-1 text-sm font-semibold text-white">{selectedRoad.name}</h3>
            <p className="text-[11px] text-slate-300">{selectedRoad.corridor} Corridor</p>
          </div>

          {/* Phase 3: NetworkX Road Closure & Alternate Routing */}
          <div className="space-y-1.5 rounded-md border border-slate-700/70 bg-obsidian-950/60 p-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <GitFork className="h-3 w-3 text-cyan-400" />
                Corridor Access
              </span>
              {routingLoading && <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />}
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => onSetRoadClosureMode(selectedRoad.id, 'open')}
                className={`rounded border px-1 py-1 text-[10px] font-medium transition ${
                  currentMode === 'open'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700/70 bg-obsidian-900/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => onSetRoadClosureMode(selectedRoad.id, 'bypass')}
                title="Close main intersection arm; reroute via outer perimeter bypass"
                className={`rounded border px-1 py-1 text-[10px] font-medium transition ${
                  currentMode === 'bypass'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700/70 bg-obsidian-900/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                Reroute
              </button>
              <button
                type="button"
                onClick={() => onSetRoadClosureMode(selectedRoad.id, 'isolated')}
                title="Block corridor & bypasses (no route exists — queue vehicles)"
                className={`rounded border px-1 py-1 text-[10px] font-medium transition ${
                  currentMode === 'isolated'
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                    : 'border-slate-700/70 bg-obsidian-900/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                Block
              </button>
            </div>

            {routingError && (
              <div className="flex items-start gap-1.5 rounded border border-rose-500/35 bg-rose-950/50 px-2 py-1 text-[10px] text-rose-200">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{routingError}</span>
              </div>
            )}

            {!routingError && affectedRoute && (
              <div
                className={`rounded border px-2 py-1 text-[10px] leading-snug ${
                  affectedRoute.status === 'no_route'
                    ? 'border-rose-500/40 bg-rose-950/60 text-rose-200'
                    : affectedRoute.status === 'rerouted'
                      ? 'border-amber-500/40 bg-amber-950/50 text-amber-100'
                      : 'border-emerald-500/25 bg-emerald-950/30 text-emerald-200'
                }`}
              >
                <div className="flex items-center gap-1 font-mono text-[9px] font-semibold uppercase">
                  {affectedRoute.status === 'no_route' && <Ban className="h-2.5 w-2.5" />}
                  <span>
                    {affectedRoute.status === 'no_route'
                      ? 'No Connected Route'
                      : affectedRoute.status === 'rerouted'
                        ? `Bypass (+${affectedRoute.detourMeters.toFixed(0)} m)`
                        : 'Direct Route Open'}
                  </span>
                </div>
                <p className="mt-0.5 opacity-90">{affectedRoute.message}</p>
              </div>
            )}
          </div>

          {/* Live computed road metrics */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <SpecCell
              label="Live Signal"
              value={activeLamp.toUpperCase()}
              highlight={activeLamp}
            />
            <SpecCell label="Queue Length" value={`${roadStats.queueLength} veh`} />
            <SpecCell label="Volume (Spawned)" value={`${roadStats.volumeCount} veh`} />
            <SpecCell label="Throughput" value={`${roadStats.throughputCount} veh`} />
            <SpecCell label="Avg Wait" value={`${roadStats.avgWaitSeconds.toFixed(1)} s`} />
            <SpecCell label="Speed Limit" value={`${selectedRoad.speedLimitKmh} km/h`} />
          </div>

          {/* Static geometry specs */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <SpecCell label="Length" value={`${selectedRoad.lengthMeters} m`} />
            <SpecCell
              label="Lanes (In / Out)"
              value={`${selectedRoad.lanesInbound} / ${selectedRoad.lanesOutbound}`}
            />
            <SpecCell
              label="Design Cap."
              value={`${selectedRoad.capacityVehPerHour.toLocaleString()} vph`}
            />
            <SpecCell label="Road Width" value={`${selectedRoad.widthMeters} m`} />
          </div>

          {/* Allowed maneuvers */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Route className="h-3 w-3 text-cyan-400" />
              <span>Connected Turns</span>
            </div>
            <div className="space-y-1">
              {selectedRoad.allowedTurns.map((turn) => (
                <div
                  key={`${selectedRoad.id}-${turn.toApproach}`}
                  className="flex items-center justify-between rounded border border-slate-700/50 bg-obsidian-900/60 px-2 py-1 text-[11px]"
                >
                  <span className="capitalize text-slate-300">{turn.maneuver}</span>
                  <span className="font-mono text-cyan-300">
                    → {ROAD_SEGMENTS[turn.toApproach].code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="rounded-md border border-dashed border-slate-700/80 bg-obsidian-900/40 p-2.5 text-[11px] leading-relaxed text-slate-400">
            <Info className="mb-1.5 h-4 w-4 text-cyan-400" />
            Click any road arm to inspect live metrics or toggle NetworkX closures and alternate
            routing.
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ROAD_SEGMENT_LIST.map((road) => {
              const stats = metrics.perRoad[road.id];
              const lamp = metrics.signalState[road.signalGroup];
              const isIsolated = isolatedRoads.includes(road.id);
              const isClosed = closedRoads.includes(road.id);
              const dotColor = isIsolated
                ? 'bg-rose-500'
                : isClosed
                  ? 'bg-amber-400'
                  : lamp === 'green'
                    ? 'bg-emerald-400'
                    : lamp === 'yellow'
                      ? 'bg-amber-400'
                      : 'bg-rose-500';
              return (
                <button
                  key={road.id}
                  type="button"
                  onClick={() => onSelectRoad(road.id)}
                  className={`rounded-md border px-2 py-1.5 text-left transition ${
                    isIsolated
                      ? 'border-rose-500/45 bg-rose-950/35 hover:border-rose-400'
                      : isClosed
                        ? 'border-amber-500/45 bg-amber-950/30 hover:border-amber-400'
                        : 'border-slate-700/70 bg-obsidian-900/60 hover:border-cyan-400/50 hover:bg-cyan-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-cyan-300">{road.code}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                  </div>
                  <div className="truncate text-[11px] text-slate-200">{road.name}</div>
                  <div className="mt-0.5 font-mono text-[9px] text-slate-400">
                    {isIsolated
                      ? 'BLOCKED'
                      : isClosed
                        ? 'BYPASS'
                        : `Q: ${stats.queueLength} • ${stats.throughputCount} out`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="h-px bg-slate-700/50" />

      {/* Future integration hook status */}
      <div className="rounded-md border border-slate-700/60 bg-obsidian-950/50 p-2 text-[10px] leading-relaxed text-slate-400">
        <div className="mb-1 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-300">
          <ShieldAlert className="h-3 w-3 text-cyan-400" />
          <span>Data Source</span>
        </div>
        Mode: <span className="font-mono text-cyan-300">simulation</span> • FastAPI + NetworkX
        routing (Phase 3).
      </div>
    </aside>
  );
}

function SpecCell({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: 'green' | 'yellow' | 'red';
}) {
  return (
    <div className="rounded-md border border-slate-700/50 bg-obsidian-900/60 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wider text-slate-400">{label}</div>
      <div
        className={`mt-0.5 font-mono text-xs font-medium ${
          highlight === 'green'
            ? 'text-emerald-400'
            : highlight === 'yellow'
              ? 'text-amber-400'
              : highlight === 'red'
                ? 'text-rose-400'
                : 'text-slate-100'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
