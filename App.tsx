import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealth, fetchRoutingMatrix } from './api/client';
import { BottomAnalyticsBar } from './components/BottomAnalyticsBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeftControlsPanel } from './components/LeftControlsPanel';
import { ReportsView } from './components/ReportsView';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { ScenariosView } from './components/ScenariosView';
import { TopNav } from './components/TopNav';
import { DEFAULT_SCENE_LAYERS } from './config/roadNetwork';
import { CityCanvas } from './scene/CityCanvas';
import type { VehicleRenderDescriptor } from './scene/TrafficVehicles';
import {
  DEFAULT_SIMULATION_CONFIG,
  TrafficSimulationEngine,
  getPhaseLabel,
} from './simulation/engine';
import type {
  ApproachId,
  BackendHealth,
  CameraPresetId,
  MetricsHistoryPoint,
  RoutingMatrix,
  ScenarioRecord,
  SceneLayers,
  SimulationConfig,
  SimulationMetrics,
  SimulationStatus,
  TabId,
} from './types/traffic';

function buildDescriptors(engine: TrafficSimulationEngine): VehicleRenderDescriptor[] {
  return engine.vehicles.map((v) => ({
    id: v.id,
    type: v.type,
    color: v.color,
  }));
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedRoadId, setSelectedRoadId] = useState<ApproachId | null>(null);
  const [cameraPresetId, setCameraPresetId] = useState<CameraPresetId>('overview');
  const [cameraCommandVersion, setCameraCommandVersion] = useState(0);
  const [layers, setLayers] = useState<SceneLayers>(DEFAULT_SCENE_LAYERS);

  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showBottomBar, setShowBottomBar] = useState(true);

  // Deterministic Phase 2/3 simulation engine stored in ref for smooth 60fps updates
  const engineRef = useRef<TrafficSimulationEngine>(
    new TrafficSimulationEngine(DEFAULT_SIMULATION_CONFIG)
  );
  const [simulationStatus, setSimulationStatus] = useState<SimulationStatus>('running');
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2 | 4>(1);
  const [closedRoads, setClosedRoads] = useState<ApproachId[]>([]);
  const [isolatedRoads, setIsolatedRoads] = useState<ApproachId[]>([]);

  const [metrics, setMetrics] = useState<SimulationMetrics>(() =>
    engineRef.current.getMetrics()
  );
  const [history, setHistory] = useState<MetricsHistoryPoint[]>(() => [
    ...engineRef.current.history,
  ]);
  const [vehicleDescriptors, setVehicleDescriptors] = useState<VehicleRenderDescriptor[]>(() =>
    buildDescriptors(engineRef.current)
  );

  // Phase 3: Real backend health & NetworkX routing state
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [backendChecking, setBackendChecking] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const [routingMatrix, setRoutingMatrix] = useState<RoutingMatrix | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingError, setRoutingError] = useState<string | null>(null);

  const lastDescSigRef = useRef(
    engineRef.current.vehicles.map((v) => v.id).join(',')
  );

  const checkBackendHealth = useCallback(async () => {
    setBackendChecking(true);
    setBackendError(null);
    try {
      const health = await fetchHealth();
      setBackendHealth(health);
    } catch (err) {
      setBackendHealth(null);
      setBackendError(err instanceof Error ? err.message : 'Backend unavailable.');
    } finally {
      setBackendChecking(false);
    }
  }, []);

  const refreshRoutingMatrix = useCallback(
    async (nextClosed: ApproachId[], nextIsolated: ApproachId[]) => {
      setRoutingLoading(true);
      setRoutingError(null);
      try {
        const matrix = await fetchRoutingMatrix(nextClosed, nextIsolated);
        setRoutingMatrix(matrix);
      } catch (err) {
        setRoutingMatrix(null);
        setRoutingError(err instanceof Error ? err.message : 'Routing service unavailable.');
      } finally {
        setRoutingLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void checkBackendHealth();
    void refreshRoutingMatrix([], []);
  }, [checkBackendHealth, refreshRoutingMatrix]);

  const syncFromEngine = useCallback(() => {
    const engine = engineRef.current;
    setMetrics(engine.getMetrics());
    setHistory([...engine.history]);

    const nextSig = engine.vehicles.map((v) => v.id).join(',');
    if (nextSig !== lastDescSigRef.current) {
      lastDescSigRef.current = nextSig;
      setVehicleDescriptors(buildDescriptors(engine));
    }
  }, []);

  const handleSetRoadClosureMode = useCallback(
    (roadId: ApproachId, mode: 'open' | 'bypass' | 'isolated') => {
      const nextClosed = closedRoads.filter((r) => r !== roadId);
      const nextIsolated = isolatedRoads.filter((r) => r !== roadId);

      if (mode === 'bypass') {
        nextClosed.push(roadId);
      } else if (mode === 'isolated') {
        nextIsolated.push(roadId);
      }

      setClosedRoads(nextClosed);
      setIsolatedRoads(nextIsolated);
      engineRef.current.setClosures(nextClosed, nextIsolated);
      syncFromEngine();
      void refreshRoutingMatrix(nextClosed, nextIsolated);
    },
    [closedRoads, isolatedRoads, refreshRoutingMatrix, syncFromEngine]
  );

  const handleReopenScenario = useCallback(
    (scenario: ScenarioRecord) => {
      const nextClosed = [...(scenario.config.closedRoads ?? [])];
      const nextIsolated = [...(scenario.config.isolatedRoads ?? [])];
      engineRef.current.applyConfigAndReset({
        ...scenario.config,
        closedRoads: nextClosed,
        isolatedRoads: nextIsolated,
      });
      setClosedRoads(nextClosed);
      setIsolatedRoads(nextIsolated);
      setSpeedMultiplier(
        scenario.config.speedMultiplier === 2 || scenario.config.speedMultiplier === 4
          ? scenario.config.speedMultiplier
          : 1
      );
      lastDescSigRef.current = engineRef.current.vehicles.map((v) => v.id).join(',');
      setVehicleDescriptors(buildDescriptors(engineRef.current));
      setMetrics(engineRef.current.getMetrics());
      setHistory([...engineRef.current.history]);
      setSimulationStatus('paused');
      setActiveTab('overview');
      void refreshRoutingMatrix(nextClosed, nextIsolated);
    },
    [refreshRoutingMatrix]
  );

  const handleApplyModifiedToTwin = useCallback(
    (nextConfig: SimulationConfig) => {
      engineRef.current.applyConfigAndReset(nextConfig);
      setClosedRoads([...nextConfig.closedRoads]);
      setIsolatedRoads([...nextConfig.isolatedRoads]);
      lastDescSigRef.current = engineRef.current.vehicles.map((v) => v.id).join(',');
      setVehicleDescriptors(buildDescriptors(engineRef.current));
      setMetrics(engineRef.current.getMetrics());
      setHistory([...engineRef.current.history]);
      setSimulationStatus('running');
      setActiveTab('overview');
      void refreshRoutingMatrix(nextConfig.closedRoads, nextConfig.isolatedRoads);
    },
    [refreshRoutingMatrix]
  );

  const handleStartSimulation = useCallback(() => {
    setSimulationStatus('running');
  }, []);

  const handlePauseSimulation = useCallback(() => {
    setSimulationStatus('paused');
    syncFromEngine();
  }, [syncFromEngine]);

  const handleResetSimulation = useCallback(() => {
    setSimulationStatus('paused');
    engineRef.current.reset();
    lastDescSigRef.current = engineRef.current.vehicles.map((v) => v.id).join(',');
    setVehicleDescriptors(buildDescriptors(engineRef.current));
    setMetrics(engineRef.current.getMetrics());
    setHistory([...engineRef.current.history]);
  }, []);

  const handleSelectPreset = useCallback((presetId: CameraPresetId) => {
    setCameraPresetId(presetId);
    setCameraCommandVersion((v) => v + 1);
  }, []);

  const handleResetCamera = useCallback(() => {
    setCameraPresetId('overview');
    setCameraCommandVersion((v) => v + 1);
  }, []);

  const handleToggleLayer = useCallback((layer: keyof SceneLayers) => {
    setLayers((prev) => ({
      ...prev,
      [layer]: !prev[layer],
    }));
  }, []);

  const phaseLabel = getPhaseLabel(metrics.activePhase);
  const statusBannerText =
    simulationStatus === 'running'
      ? `LIVE SIMULATION • ${phaseLabel} (${metrics.phaseRemainingSeconds.toFixed(0)}s) • ${metrics.activeVehicles} VEHICLES`
      : `PAUSED • ${phaseLabel} (${metrics.phaseRemainingSeconds.toFixed(0)}s) • PRESS START`;

  const hasBlockedAlert = isolatedRoads.length > 0;
  const hasBypassAlert = !hasBlockedAlert && closedRoads.length > 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-obsidian-950 text-slate-100">
      <TopNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        simulationStatus={simulationStatus}
        speedMultiplier={speedMultiplier}
        elapsedSeconds={metrics.elapsedSeconds}
        onStartSimulation={handleStartSimulation}
        onPauseSimulation={handlePauseSimulation}
        onResetSimulation={handleResetSimulation}
        onChangeSpeed={setSpeedMultiplier}
        onResetCamera={handleResetCamera}
        showLeftPanel={showLeftPanel}
        onToggleLeftPanel={() => setShowLeftPanel((v) => !v)}
        showRightPanel={showRightPanel}
        onToggleRightPanel={() => setShowRightPanel((v) => !v)}
        showBottomBar={showBottomBar}
        onToggleBottomBar={() => setShowBottomBar((v) => !v)}
        backendHealth={backendHealth}
        backendChecking={backendChecking}
        backendError={backendError}
      />

      {/* Main 3D viewport area with compact edge-anchored overlay panels */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary>
          <CityCanvas
            selectedRoadId={selectedRoadId}
            onSelectRoad={setSelectedRoadId}
            closedRoads={closedRoads}
            isolatedRoads={isolatedRoads}
            layers={layers}
            cameraPresetId={cameraPresetId}
            cameraCommandVersion={cameraCommandVersion}
            engineRef={engineRef}
            simulationStatus={simulationStatus}
            speedMultiplier={speedMultiplier}
            signalState={metrics.signalState}
            vehicleDescriptors={vehicleDescriptors}
            onSimulationTick={syncFromEngine}
          />
        </ErrorBoundary>

        {/* Subtle centered live phase indicator (non-blocking) */}
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-10 -translate-x-1/2">
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] tracking-wide backdrop-blur-md ${
              hasBlockedAlert
                ? 'border-rose-500/50 bg-rose-950/85 text-rose-100'
                : hasBypassAlert
                  ? 'border-amber-500/50 bg-amber-950/85 text-amber-100'
                  : 'border-slate-700/70 bg-obsidian-950/80 text-slate-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasBlockedAlert
                  ? 'bg-rose-400'
                  : simulationStatus === 'running'
                    ? 'animate-pulse bg-emerald-400'
                    : 'bg-amber-400'
              }`}
            />
            <span>
              {hasBlockedAlert
                ? `NO ROUTE ON ${isolatedRoads.map((r) => r.toUpperCase()).join(', ')} • QUEUING VEHICLES`
                : hasBypassAlert
                  ? `BYPASS REROUTING ACTIVE • ${statusBannerText}`
                  : statusBannerText}
            </span>
          </div>
        </div>

        {/* Left floating camera & layer controls */}
        {showLeftPanel && (
          <div className="pointer-events-none absolute bottom-3 left-3 top-3 z-20 hidden sm:flex sm:flex-col">
            <LeftControlsPanel
              activePreset={cameraPresetId}
              onSelectPreset={handleSelectPreset}
              layers={layers}
              onToggleLayer={handleToggleLayer}
            />
          </div>
        )}

        {/* Right floating road inspector */}
        {showRightPanel && (
          <div className="pointer-events-none absolute bottom-3 right-3 top-3 z-20 hidden md:flex md:flex-col">
            <RightInspectorPanel
              selectedRoadId={selectedRoadId}
              onSelectRoad={setSelectedRoadId}
              metrics={metrics}
              closedRoads={closedRoads}
              isolatedRoads={isolatedRoads}
              onSetRoadClosureMode={handleSetRoadClosureMode}
              routingMatrix={routingMatrix}
              routingLoading={routingLoading}
              routingError={routingError}
            />
          </div>
        )}

        {/* Phase 3: Scenario History, Persistence & Comparison overlay */}
        {activeTab === 'scenarios' && (
          <ScenariosView
            currentConfig={{
              ...engineRef.current.config,
              closedRoads,
              isolatedRoads,
            }}
            currentMetrics={metrics}
            backendHealth={backendHealth}
            backendError={backendError}
            onReopenScenario={handleReopenScenario}
            onClose={() => setActiveTab('overview')}
            onRetryHealth={() => void checkBackendHealth()}
          />
        )}

        {/* Phase 4: What-If Simulator, ML Forecasting & CSV Reports overlay */}
        {activeTab === 'reports' && (
          <ReportsView
            currentConfig={{
              ...engineRef.current.config,
              closedRoads,
              isolatedRoads,
            }}
            onApplyModifiedToTwin={handleApplyModifiedToTwin}
            onClose={() => setActiveTab('overview')}
          />
        )}
      </main>

      {showBottomBar && (
        <BottomAnalyticsBar
          selectedRoadId={selectedRoadId}
          metrics={metrics}
          history={history}
          simulationStatus={simulationStatus}
          seed={engineRef.current.config.seed}
        />
      )}
    </div>
  );
}
