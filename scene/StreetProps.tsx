import { INTERSECTION_GEOMETRY, PHASE1_PREVIEW_SIGNAL_STATE } from '../config/roadNetwork';
import type { LampColor } from '../types/traffic';

interface StreetPropsProps {
  /** Phase 1 passes static preview state; Phase 2 passes live deterministic signal state. */
  signalState?: Record<'NS' | 'EW', LampColor>;
}

function SignalHead({ activeLamp }: { activeLamp: LampColor }) {
  return (
    <group>
      {/* Housing */}
      <mesh castShadow>
        <boxGeometry args={[0.48, 1.38, 0.36]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.5} />
      </mesh>
      {/* Red lamp */}
      <mesh position={[0, 0.4, 0.19]}>
        <circleGeometry args={[0.14, 16]} />
        <meshStandardMaterial
          color={activeLamp === 'red' ? '#ef4444' : '#3b1515'}
          emissive={activeLamp === 'red' ? '#ef4444' : '#000000'}
          emissiveIntensity={activeLamp === 'red' ? 2.4 : 0}
        />
      </mesh>
      {/* Yellow lamp */}
      <mesh position={[0, 0, 0.19]}>
        <circleGeometry args={[0.14, 16]} />
        <meshStandardMaterial
          color={activeLamp === 'yellow' ? '#f59e0b' : '#3b2c12'}
          emissive={activeLamp === 'yellow' ? '#f59e0b' : '#000000'}
          emissiveIntensity={activeLamp === 'yellow' ? 2.4 : 0}
        />
      </mesh>
      {/* Green lamp */}
      <mesh position={[0, -0.4, 0.19]}>
        <circleGeometry args={[0.14, 16]} />
        <meshStandardMaterial
          color={activeLamp === 'green' ? '#22c55e' : '#103522'}
          emissive={activeLamp === 'green' ? '#22c55e' : '#000000'}
          emissiveIntensity={activeLamp === 'green' ? 2.4 : 0}
        />
      </mesh>
    </group>
  );
}

/**
 * Cantilevered traffic signal mast arm placed at a corner plaza facing incoming traffic.
 */
function SignalMastArm({
  position,
  rotationY,
  activeLamp,
}: {
  position: [number, number, number];
  rotationY: number;
  activeLamp: LampColor;
}) {
  const baseY = INTERSECTION_GEOMETRY.sidewalkHeight;
  return (
    <group position={[position[0], baseY, position[2]]} rotation={[0, rotationY, 0]}>
      {/* Base flange */}
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.36, 0.3, 12]} />
        <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.65} />
      </mesh>
      {/* Vertical steel pole */}
      <mesh position={[0, 3.2, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.2, 6.2, 12]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.75} />
      </mesh>
      {/* Horizontal cantilever arm reaching over the inbound lanes */}
      <mesh position={[3.2, 5.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 6.4, 10]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.75} />
      </mesh>
      {/* Outer signal head (faces -Z toward approaching traffic in local frame) */}
      <group position={[5.6, 5.25, 0]} rotation={[0, Math.PI, 0]}>
        <SignalHead activeLamp={activeLamp} />
      </group>
      {/* Inner signal head */}
      <group position={[3.1, 5.25, 0]} rotation={[0, Math.PI, 0]}>
        <SignalHead activeLamp={activeLamp} />
      </group>
      {/* Pedestrian crossing box on pole */}
      <mesh position={[0, 2.5, -0.22]} castShadow>
        <boxGeometry args={[0.34, 0.48, 0.24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0, 2.5, -0.35]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.2, 0.28]} />
        <meshStandardMaterial
          color={activeLamp === 'green' ? '#e2e8f0' : '#f97316'}
          emissive={activeLamp === 'green' ? '#38bdf8' : '#ea580c'}
          emissiveIntensity={1.1}
        />
      </mesh>
    </group>
  );
}

function StreetLamp({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const baseY = INTERSECTION_GEOMETRY.sidewalkHeight;
  return (
    <group position={[position[0], baseY, position[2]]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 3.6, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.12, 7.2, 8]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.75} />
      </mesh>
      {/* Horizontal luminaire arm */}
      <mesh position={[0.9, 7.1, 0]} castShadow>
        <boxGeometry args={[1.9, 0.1, 0.12]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.7} />
      </mesh>
      {/* LED fixture */}
      <mesh position={[1.7, 7.0, 0]}>
        <boxGeometry args={[0.65, 0.08, 0.28]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive="#fcd34d"
          emissiveIntensity={2.0}
        />
      </mesh>
    </group>
  );
}

function UrbanTree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const baseY = INTERSECTION_GEOMETRY.sidewalkHeight;
  return (
    <group position={[position[0], baseY, position[2]]} scale={scale}>
      {/* Planter curb */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 0.4, 1.9]} />
        <meshStandardMaterial color="#475569" roughness={0.88} />
      </mesh>
      {/* Soil bed */}
      <mesh position={[0, 0.41, 0]}>
        <boxGeometry args={[1.55, 0.04, 1.55]} />
        <meshStandardMaterial color="#2b211a" roughness={1} />
      </mesh>
      {/* Trunk */}
      <mesh position={[0, 1.65, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 2.5, 8]} />
        <meshStandardMaterial color="#4e3629" roughness={0.95} />
      </mesh>
      {/* Multi-cluster foliage crown */}
      <mesh position={[0, 3.6, 0]} castShadow>
        <dodecahedronGeometry args={[1.35, 1]} />
        <meshStandardMaterial color="#1f4d3b" roughness={0.9} />
      </mesh>
      <mesh position={[0.6, 3.2, 0.4]} castShadow>
        <dodecahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial color="#245c44" roughness={0.9} />
      </mesh>
      <mesh position={[-0.55, 3.1, -0.35]} castShadow>
        <dodecahedronGeometry args={[0.8, 0]} />
        <meshStandardMaterial color="#1b4333" roughness={0.9} />
      </mesh>
    </group>
  );
}

function CornerBollards({ xSign, zSign }: { xSign: 1 | -1; zSign: 1 | -1 }) {
  const baseY = INTERSECTION_GEOMETRY.sidewalkHeight;
  const h = INTERSECTION_GEOMETRY.halfRoadWidth;
  return (
    <group>
      {[
        [xSign * (h + 1.1), zSign * (h + 1.1)],
        [xSign * (h + 2.5), zSign * (h + 1.0)],
        [xSign * (h + 1.0), zSign * (h + 2.5)],
      ].map(([x, z], idx) => (
        <mesh key={idx} position={[x, baseY + 0.45, z]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.9, 10]} />
          <meshStandardMaterial color="#64748b" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

export function StreetProps({
  signalState = PHASE1_PREVIEW_SIGNAL_STATE,
}: StreetPropsProps) {
  return (
    <group>
      {/* 4 Cantilevered Signal Mast Arms (local arm extends +X, signal lamps face -Z) */}
      {/* North inbound (driving +Z): far-side SW pole, arm reaches +X, lamps face -Z */}
      <SignalMastArm position={[-8.6, 0, 8.6]} rotationY={0} activeLamp={signalState.NS} />
      {/* South inbound (driving -Z): far-side NE pole, arm reaches -X, lamps face +Z */}
      <SignalMastArm position={[8.6, 0, -8.6]} rotationY={Math.PI} activeLamp={signalState.NS} />
      {/* East inbound (driving -X): far-side NW pole, arm reaches +Z, lamps face +X */}
      <SignalMastArm position={[-8.6, 0, -8.6]} rotationY={-Math.PI / 2} activeLamp={signalState.EW} />
      {/* West inbound (driving +X): far-side SE pole, arm reaches -Z, lamps face -X */}
      <SignalMastArm position={[8.6, 0, 8.6]} rotationY={Math.PI / 2} activeLamp={signalState.EW} />

      {/* Street Lamps along all 4 arms */}
      <StreetLamp position={[-9.2, 0, -24]} rotationY={0} />
      <StreetLamp position={[9.2, 0, -34]} rotationY={Math.PI} />
      <StreetLamp position={[9.2, 0, 24]} rotationY={Math.PI} />
      <StreetLamp position={[-9.2, 0, 34]} rotationY={0} />
      <StreetLamp position={[24, 0, -9.2]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[34, 0, 9.2]} rotationY={Math.PI / 2} />
      <StreetLamp position={[-24, 0, 9.2]} rotationY={Math.PI / 2} />
      <StreetLamp position={[-34, 0, -9.2]} rotationY={-Math.PI / 2} />

      {/* Sidewalk Trees */}
      <UrbanTree position={[-12.5, 0, -16]} scale={0.95} />
      <UrbanTree position={[-16, 0, -12]} scale={0.85} />
      <UrbanTree position={[12.5, 0, -16]} scale={1.0} />
      <UrbanTree position={[16.5, 0, -12.5]} scale={0.9} />
      <UrbanTree position={[-12.5, 0, 16]} scale={0.92} />
      <UrbanTree position={[-17, 0, 12.5]} scale={0.82} />
      <UrbanTree position={[13.5, 0, 13.5]} scale={0.88} />
      <UrbanTree position={[24, 0, 12.5]} scale={1.02} />
      <UrbanTree position={[12.5, 0, 24]} scale={0.96} />

      {/* Safety Bollards at all 4 corners */}
      <CornerBollards xSign={1} zSign={1} />
      <CornerBollards xSign={-1} zSign={1} />
      <CornerBollards xSign={1} zSign={-1} />
      <CornerBollards xSign={-1} zSign={-1} />
    </group>
  );
}
