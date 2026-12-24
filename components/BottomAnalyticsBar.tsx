import { AlertCircle, Clock, Gauge, TrendingUp } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { ROAD_SEGMENTS } from '../config/roadNetwork';
import { getPhaseLabel } from '../simulation/engine';
import type {
  ApproachId,
  MetricsHistoryPoint,
  SimulationMetrics,
  SimulationStatus,
} from '../types/traffic';

interface BottomAnalyticsBarProps {
  selectedRoadId: ApproachId | null;
  metrics: SimulationMetrics;
  history: MetricsHistoryPoint[];
  simulationStatus: SimulationStatus;
  seed: number;
}

export function BottomAnalyticsBar({
  selectedRoadId,
  metrics,
  history,
  simulationStatus,
  seed,
}: BottomAnalyticsBarProps) {
  const selectedRoad = selectedRoadId ? ROAD_SEGMENTS[selectedRoadId] : null;
  const phaseLabel = getPhaseLabel(metrics.activePhase);
  const phaseColor = phaseLabel.includes('GREEN')
    ? 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10'
    : phaseLabel.includes('YELLOW')
      ? 'text-amber-300 border-amber-400/35 bg-amber-500/10'
      : 'text-rose-300 border-rose-400/35 bg-rose-500/10';

  const statusText =
    simulationStatus === 'running'
      ? `Running • seed #${seed}`
      : simulationStatus === 'paused'
        ? `Paused • seed #${seed}`
        : `Ready • seed #${seed}`;

  return (
    <footer
      aria-label="Analytics summary area"
      className="cmd-panel z-20 grid shrink-0 grid-cols-1 gap-2 border-x-0 border-b-0 px-3 py-2 sm:grid-cols-2 lg:grid-cols-4 sm:px-4"
    >
      {/* Card 1: Traffic Volume + live Recharts sparkline from real history */}
      <div className="flex flex-col justify-between rounded-lg border border-cyan-500/25 bg-obsidian-900/70 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Traffic Volume
          </span>
          <TrendingUp className="h-3.5 w-3.5 text-cyan-400" />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div>
            <div className="font-mono text-lg font-semibold leading-none text-slate-100">
              {metrics.totalVolume}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-400">
              {metrics.activeVehicles} active • {metrics.throughput} exited
            </div>
          </div>
          <div className="h-9 w-24 shrink-0">
            {history.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history}>
                  <YAxis domain={[0, 'dataMax + 2']} hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b111c',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: '6px',
                      fontSize: '10px',
                      padding: '4px 6px',
                    }}
                    labelFormatter={(t) => `t=${t}s`}
                    formatter={(value: number) => [value, 'Active']}
                  />
                  <Line
                    type="monotone"
                    dataKey="activeVehicles"
                    stroke="#22d3ee"
                    strokeWidth={1.75}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-slate-700/70 font-mono text-[9px] text-slate-500">
                sampling
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Card 2: Average Waiting Time */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-700/60 bg-obsidian-900/70 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Avg Waiting Time
          </span>
          <Clock className="h-3.5 w-3.5 text-cyan-400" />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-semibold leading-none text-slate-100">
            {metrics.avgWaitSeconds.toFixed(1)} s
          </span>
          <span className="rounded border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
            LOS {metrics.levelOfService}
          </span>
        </div>
        <p className="mt-1 font-mono text-[10px] text-slate-400">
          {metrics.totalQueued} vehicle{metrics.totalQueued === 1 ? '' : 's'} currently stopped at
          red
        </p>
      </div>

      {/* Card 3: Intersection Performance & Live Signal */}
      <div className="flex flex-col justify-between rounded-lg border border-cyan-500/25 bg-obsidian-900/70 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Queue &amp; Signal
          </span>
          <Gauge className="h-3.5 w-3.5 text-cyan-400" />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-3 font-mono">
            <div>
              <div className="text-lg font-semibold leading-none text-cyan-300">
                {metrics.totalQueued}
              </div>
              <div className="mt-0.5 text-[9px] text-slate-400">Total Q</div>
            </div>
            <div>
              <div className="text-sm font-semibold leading-none text-slate-100">
                {metrics.maxQueueLength}
              </div>
              <div className="mt-0.5 text-[9px] text-slate-400">Peak Arm</div>
            </div>
          </div>
          <div className={`rounded border px-2 py-1 text-right font-mono ${phaseColor}`}>
            <div className="text-[10px] font-semibold leading-none">{phaseLabel}</div>
            <div className="mt-0.5 text-[9px] opacity-85">
              {metrics.phaseRemainingSeconds.toFixed(1)}s left
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Live Simulation Status & Alerts */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-700/60 bg-obsidian-900/70 px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            System Alerts
          </span>
          <AlertCircle
            className={`h-3.5 w-3.5 ${
              metrics.alerts.length > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          />
        </div>
        <ul className="mt-1 space-y-0.5 text-[10px] leading-snug text-slate-300">
          <li className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                simulationStatus === 'running' ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="truncate">
              {statusText}
              {metrics.reroutedCount > 0 ? ` • ${metrics.reroutedCount} rerouted` : ''}
            </span>
          </li>
          {metrics.alerts.length > 0 ? (
            <li
              className={`flex items-center gap-1.5 ${
                metrics.alerts[0].severity === 'critical' ? 'text-rose-300' : 'text-amber-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  metrics.alerts[0].severity === 'critical' ? 'bg-rose-500' : 'bg-amber-400'
                }`}
              />
              <span className="truncate">{metrics.alerts[0].title}</span>
            </li>
          ) : (
            <li className="flex items-center gap-1.5 text-slate-400">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/70" />
              <span className="truncate">
                {selectedRoad
                  ? `Inspecting ${selectedRoad.name} (${selectedRoad.code})`
                  : 'All approaches operating normally.'}
              </span>
            </li>
          )}
        </ul>
      </div>
    </footer>
  );
}
