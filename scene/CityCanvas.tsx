import { useEffect, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAMERA_PRESETS } from '../config/roadNetwork';
import type { TrafficSimulationEngine } from '../simulation/engine';
import type {
  ApproachId,
  CameraPresetId,
  LampColor,
  SceneLayers,
  SimulationStatus,
} from '../types/traffic';
import { CityBuildings } from './CityBuildings';
import { IntersectionScene } from './IntersectionScene';
import { StreetProps } from './StreetProps';
import { TrafficVehicles, type VehicleRenderDescriptor } from './TrafficVehicles';

interface CityCanvasProps {
  selectedRoadId: ApproachId | null;
  onSelectRoad: (roadId: ApproachId | null) => void;
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
  layers: SceneLayers;
  cameraPresetId: CameraPresetId;
  cameraCommandVersion: number;
  engineRef: MutableRefObject<TrafficSimulationEngine>;
  simulationStatus: SimulationStatus;
  speedMultiplier: number;
  signalState: Record<'NS' | 'EW', LampColor>;
  vehicleDescriptors: VehicleRenderDescriptor[];
  onSimulationTick: () => void;
}

function SimulationDriver({
  engineRef,
  simulationStatus,
  speedMultiplier,
  onSimulationTick,
}: {
  engineRef: MutableRefObject<TrafficSimulationEngine>;
  simulationStatus: SimulationStatus;
  speedMultiplier: number;
  onSimulationTick: () => void;
}) {
  const syncTimerRef = useRef(0);
  const lastVehicleSignatureRef = useRef('');
  const lastPhaseRef = useRef(engineRef.current.activePhase);

  useFrame((_, delta) => {
    if (simulationStatus !== 'running') return;

    // Substep simulation so speed multipliers (2x / 4x) never jump across stop bars
    const clampedDt = Math.min(0.05, delta);
    let remaining = clampedDt * speedMultiplier;
    const maxStep = 0.04;
    while (remaining > 0) {
      const stepDt = Math.min(maxStep, remaining);
      engineRef.current.step(stepDt);
      remaining -= stepDt;
    }

    syncTimerRef.current += clampedDt;
    const currentSignature = engineRef.current.vehicles.map((v) => v.id).join(',');
    const phaseChanged = engineRef.current.activePhase !== lastPhaseRef.current;
    const listChanged = currentSignature !== lastVehicleSignatureRef.current;

    // Push immediate update on spawn/despawn or signal change; throttle metrics to ~4 Hz
    if (listChanged || phaseChanged || syncTimerRef.current >= 0.25) {
      lastVehicleSignatureRef.current = currentSignature;
      lastPhaseRef.current = engineRef.current.activePhase;
      syncTimerRef.current = 0;
      onSimulationTick();
    }
  });

  return null;
}

function CameraRig({
  presetId,
  commandVersion,
}: {
  presetId: CameraPresetId;
  commandVersion: number;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const isAnimatingRef = useRef(false);
  const targetPosRef = useRef(new THREE.Vector3(...CAMERA_PRESETS.overview.position));
  const targetLookRef = useRef(new THREE.Vector3(...CAMERA_PRESETS.overview.target));

  useEffect(() => {
    const preset = CAMERA_PRESETS[presetId];
    targetPosRef.current.set(...preset.position);
    targetLookRef.current.set(...preset.target);
    isAnimatingRef.current = commandVersion > 0;
  }, [presetId, commandVersion]);

  useFrame((_, delta) => {
    if (!isAnimatingRef.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(targetPosRef.current, t);
    controlsRef.current.target.lerp(targetLookRef.current, t);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(targetPosRef.current) < 0.15 &&
      controlsRef.current.target.distanceTo(targetLookRef.current) < 0.1
    ) {
      isAnimatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={10}
      maxDistance={95}
      maxPolarAngle={Math.PI / 2 - 0.06}
      target={CAMERA_PRESETS.overview.target}
      onStart={() => {
        // Immediately yield camera control when the user orbits or zooms.
        isAnimatingRef.current = false;
      }}
    />
  );
}

export function CityCanvas({
  selectedRoadId,
  onSelectRoad,
  closedRoads,
  isolatedRoads,
  layers,
  cameraPresetId,
  cameraCommandVersion,
  engineRef,
  simulationStatus,
  speedMultiplier,
  signalState,
  vehicleDescriptors,
  onSimulationTick,
}: CityCanvasProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{
        position: CAMERA_PRESETS.overview.position,
        fov: 42,
        near: 0.5,
        far: 320,
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onSelectRoad(null)}
    >
      {/* Twilight navy backdrop & atmospheric depth fog */}
      <color attach="background" args={['#0a1220']} />
      <fog attach="fog" args={['#0a1220', 74, 190]} />

      {/* Balanced urban twilight lighting rig */}
      <hemisphereLight args={['#93c5fd', '#1e293b', 0.78]} />
      <ambientLight intensity={0.34} color="#cbd5e1" />

      {/* Primary directional key light with crisp shadow map */}
      <directionalLight
        position={[44, 66, 36]}
        intensity={1.9}
        color="#e0f2fe"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={10}
        shadow-camera-far={165}
        shadow-bias={-0.0005}
      />

      {/* Restrained cool cyan rim light for dark glass silhouettes */}
      <directionalLight position={[-48, 30, -40]} intensity={0.72} color="#38bdf8" />

      {/* Warm intersection center pool simulating LED mast lighting */}
      <pointLight position={[0, 15, 0]} intensity={32} distance={48} decay={2} color="#fde68a" />

      <SimulationDriver
        engineRef={engineRef}
        simulationStatus={simulationStatus}
        speedMultiplier={speedMultiplier}
        onSimulationTick={onSimulationTick}
      />

      <CameraRig presetId={cameraPresetId} commandVersion={cameraCommandVersion} />

      <IntersectionScene
        selectedRoadId={selectedRoadId}
        onSelectRoad={onSelectRoad}
        closedRoads={closedRoads}
        isolatedRoads={isolatedRoads}
        showRoadLabels={layers.roadLabels}
        showReferenceGrid={layers.referenceGrid}
      />

      {layers.buildings && <CityBuildings />}
      {layers.streetProps && <StreetProps signalState={signalState} />}
      {layers.previewVehicles && (
        <TrafficVehicles engineRef={engineRef} vehicles={vehicleDescriptors} />
      )}
    </Canvas>
  );
}
