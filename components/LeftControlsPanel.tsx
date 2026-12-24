import { Camera, Layers, MousePointerClick } from 'lucide-react';
import { CAMERA_PRESET_LIST } from '../config/roadNetwork';
import type { CameraPresetId, SceneLayers } from '../types/traffic';

interface LeftControlsPanelProps {
  activePreset: CameraPresetId;
  onSelectPreset: (presetId: CameraPresetId) => void;
  layers: SceneLayers;
  onToggleLayer: (layer: keyof SceneLayers) => void;
}

const LAYER_ITEMS: { key: keyof SceneLayers; label: string; hint: string }[] = [
  { key: 'buildings', label: 'City Buildings', hint: 'Surrounding urban skyline blocks' },
  { key: 'streetProps', label: 'Signals & Street Props', hint: 'Mast arms, lamps, trees, bollards' },
  { key: 'previewVehicles', label: 'Simulated Vehicles', hint: 'Show or hide live vehicles' },
  { key: 'roadLabels', label: 'Road Labels', hint: 'Clickable N/S/E/W corridor badges' },
  { key: 'referenceGrid', label: 'Meter Grid', hint: '4m planning reference grid overlay' },
];

export function LeftControlsPanel({
  activePreset,
  onSelectPreset,
  layers,
  onToggleLayer,
}: LeftControlsPanelProps) {
  return (
    <aside
      aria-label="Scene and camera controls"
      className="cmd-panel cmd-scrollbar pointer-events-auto flex max-h-full w-48 lg:w-56 flex-col gap-2.5 overflow-y-auto rounded-lg p-2.5 lg:p-3"
    >
      {/* Camera Presets */}
      <section>
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Camera className="h-3.5 w-3.5 text-cyan-400" />
          <span>Camera Views</span>
        </div>
        <div className="grid grid-cols-1 gap-1">
          {CAMERA_PRESET_LIST.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
                className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition ${
                  active
                    ? 'border-cyan-400/45 bg-cyan-500/15 font-medium text-cyan-100'
                    : 'border-slate-700/60 bg-obsidian-900/50 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                <span>{preset.label}</span>
                {active && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />}
              </button>
            );
          })}
        </div>
      </section>

      <div className="h-px bg-slate-700/50" />

      {/* Layer toggles */}
      <section>
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Layers className="h-3.5 w-3.5 text-cyan-400" />
          <span>Scene Layers</span>
        </div>
        <div className="space-y-1.5">
          {LAYER_ITEMS.map((item) => {
            const enabled = layers[item.key];
            return (
              <label
                key={item.key}
                title={item.hint}
                className="flex cursor-pointer items-center justify-between rounded-md border border-transparent px-1.5 py-1 text-xs text-slate-300 transition hover:border-slate-700/60 hover:bg-obsidian-800/50"
              >
                <span className="truncate">{item.label}</span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => onToggleLayer(item.key)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-obsidian-950 accent-cyan-400"
                />
              </label>
            );
          })}
        </div>
      </section>

      <div className="h-px bg-slate-700/50" />

      {/* Interaction guide */}
      <section className="space-y-1 text-[11px] leading-relaxed text-slate-400">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <MousePointerClick className="h-3.5 w-3.5 text-cyan-400" />
          <span>Controls</span>
        </div>
        <p>Left drag: Orbit camera</p>
        <p>Scroll wheel: Zoom in / out</p>
        <p>Right drag: Pan viewport</p>
        <p>Click road: Inspect segment</p>
      </section>
    </aside>
  );
}
