import {
  Activity,
  BarChart3,
  Database,
  FileText,
  GitCompareArrows,
  LayoutGrid,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import type { BackendHealth, SimulationStatus, TabId } from '../types/traffic';

interface TopNavProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  simulationStatus: SimulationStatus;
  speedMultiplier: 1 | 2 | 4;
  elapsedSeconds: number;
  onStartSimulation: () => void;
  onPauseSimulation: () => void;
  onResetSimulation: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onResetCamera: () => void;
  showLeftPanel: boolean;
  onToggleLeftPanel: () => void;
  showRightPanel: boolean;
  onToggleRightPanel: () => void;
  showBottomBar: boolean;
  onToggleBottomBar: () => void;
  backendHealth: BackendHealth | null;
  backendChecking: boolean;
  backendError: string | null;
}

interface NavItem {
  id: TabId;
  label: string;
  icon: typeof LayoutGrid;
  availablePhase: number;
  enabled: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid, availablePhase: 1, enabled: true },
  {
    id: 'simulation',
    label: 'Traffic Simulation',
    icon: Activity,
    availablePhase: 2,
    enabled: true,
  },
  { id: 'scenarios', label: 'Scenarios', icon: GitCompareArrows, availablePhase: 3, enabled: true },
  { id: 'reports', label: 'Reports', icon: FileText, availablePhase: 4, enabled: true },
];

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TopNav({
  activeTab,
  onChangeTab,
  simulationStatus,
  speedMultiplier,
  elapsedSeconds,
  onStartSimulation,
  onPauseSimulation,
  onResetSimulation,
  onChangeSpeed,
  onResetCamera,
  showLeftPanel,
  onToggleLeftPanel,
  showRightPanel,
  onToggleRightPanel,
  showBottomBar,
  onToggleBottomBar,
  backendHealth,
  backendChecking,
  backendError,
}: TopNavProps) {
  const isRunning = simulationStatus === 'running';

  const apiBadge = backendChecking
    ? {
        dot: 'bg-slate-400 animate-pulse',
        text: 'API...',
        title: 'Checking FastAPI backend connection',
        cls: 'border-slate-700/70 text-slate-400',
      }
    : backendError || !backendHealth
      ? {
          dot: 'bg-rose-500',
          text: 'API Off',
          title: backendError || 'Backend unreachable',
          cls: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
        }
      : backendHealth.databaseConnected
        ? {
            dot: 'bg-emerald-400',
            text: backendHealth.databaseDialect === 'postgresql' ? 'PG OK' : 'SQLite OK',
            title: `FastAPI connected • DB: ${backendHealth.databaseDialect}`,
            cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
          }
        : {
            dot: 'bg-amber-400',
            text: 'DB Down',
            title: `FastAPI up, but database unavailable (${backendHealth.databaseError || 'disconnected'})`,
            cls: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
          };

  return (
    <header className="cmd-panel z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 sm:px-4">
      {/* Brand identity */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-cyan-300">
          <BarChart3 className="h-4 w-4" />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold tracking-tight text-slate-100">
              CityTwin AI
            </span>
            <span className="hidden rounded border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider text-cyan-300 sm:inline-block">
              Simulation
            </span>
            <span
              title={apiBadge.title}
              className={`hidden items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] md:inline-flex ${apiBadge.cls}`}
            >
              <Database className="h-2.5 w-2.5" />
              <span className={`h-1.5 w-1.5 rounded-full ${apiBadge.dot}`} />
              <span>{apiBadge.text}</span>
            </span>
          </div>
          <p className="hidden truncate text-[10px] text-slate-400 lg:block">
            Smart Traffic Command Center (Deterministic Twin — Not Live City Data)
          </p>
        </div>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Primary navigation" className="flex items-center gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!item.enabled}
              onClick={() => item.enabled && onChangeTab(item.id)}
              title={
                item.enabled
                  ? `${item.label}`
                  : `${item.label} — Scheduled for Phase ${item.availablePhase}`
              }
              className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition lg:gap-1.5 lg:px-2.5 lg:text-xs ${
                isActive
                  ? 'border border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                  : 'border border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden whitespace-nowrap sm:inline">{item.label}</span>
              {!item.enabled && (
                <span className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[9px] text-slate-400">
                  P{item.availablePhase}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Center/Right Simulation Controls + Viewport Actions */}
      <div className="flex items-center gap-1.5">
        {/* Simulation clock + Start/Pause/Reset */}
        <div className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-obsidian-950/70 p-0.5">
          <span
            className="hidden items-center gap-1.5 px-2 font-mono text-[11px] text-slate-300 sm:inline-flex"
            title="Elapsed simulation clock"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isRunning ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {formatClock(elapsedSeconds)}
          </span>

          {isRunning ? (
            <button
              type="button"
              onClick={onPauseSimulation}
              className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
              title="Pause traffic simulation"
            >
              <Pause className="h-3 w-3" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartSimulation}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
              title="Start / resume traffic simulation"
            >
              <Play className="h-3 w-3" />
              <span className="hidden sm:inline">Start</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetSimulation}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-obsidian-800/80 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            title="Reset simulation to deterministic initial state (t = 0)"
          >
            <RotateCw className="h-3 w-3" />
            <span className="hidden md:inline">Reset</span>
          </button>

          {/* Compact speed selector */}
          <div className="hidden items-center border-l border-slate-700/70 pl-1 sm:flex">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded px-1.5 py-1 font-mono text-[10px] font-medium transition ${
                  speedMultiplier === spd
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title={`Run simulation at ${spd}x speed`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onResetCamera}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-obsidian-800/80 px-2 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
          title="Reset camera to default overview angle"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">Reset View</span>
        </button>

        <div className="mx-0.5 hidden h-5 w-px bg-slate-700/60 sm:block" />

        <button
          type="button"
          onClick={onToggleLeftPanel}
          aria-pressed={showLeftPanel}
          title="Toggle camera & layers panel"
          className={`rounded-md border p-1.5 transition ${
            showLeftPanel
              ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-700/70 bg-obsidian-800/60 text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleRightPanel}
          aria-pressed={showRightPanel}
          title="Toggle road inspector panel"
          className={`rounded-md border p-1.5 transition ${
            showRightPanel
              ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-700/70 bg-obsidian-800/60 text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleBottomBar}
          aria-pressed={showBottomBar}
          title="Toggle analytics summary strip"
          className={`rounded-md border p-1.5 transition ${
            showBottomBar
              ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-700/70 bg-obsidian-800/60 text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelBottom className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
