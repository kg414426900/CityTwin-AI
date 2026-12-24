import { useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { InternalVehicle, TrafficSimulationEngine } from '../simulation/engine';
import type { VehicleType } from '../types/traffic';

export interface VehicleRenderDescriptor {
  id: string;
  type: VehicleType;
  color: string;
}

interface TrafficVehiclesProps {
  engineRef: MutableRefObject<TrafficSimulationEngine>;
  vehicles: VehicleRenderDescriptor[];
}

function Wheel({
  position,
  radius = 0.34,
}: {
  position: [number, number, number];
  radius?: number;
}) {
  return (
    <group position={position} rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[radius, radius, 0.24, 14]} />
        <meshStandardMaterial color="#0b0f17" roughness={0.9} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[radius * 0.56, radius * 0.56, 0.26, 10]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.8} />
      </mesh>
    </group>
  );
}

function CarMesh({
  type,
  color,
  brakeMatLeftRef,
  brakeMatRightRef,
}: {
  type: Exclude<VehicleType, 'bus'>;
  color: string;
  brakeMatLeftRef: MutableRefObject<THREE.MeshStandardMaterial | null>;
  brakeMatRightRef: MutableRefObject<THREE.MeshStandardMaterial | null>;
}) {
  const dims =
    type === 'suv'
      ? { bodyL: 4.55, bodyW: 1.92, bodyH: 0.72, cabinL: 2.85, cabinH: 0.72, cabinZ: -0.25 }
      : type === 'hatchback'
        ? { bodyL: 3.9, bodyW: 1.76, bodyH: 0.58, cabinL: 2.25, cabinH: 0.62, cabinZ: -0.28 }
        : { bodyL: 4.4, bodyW: 1.82, bodyH: 0.56, cabinL: 2.2, cabinH: 0.56, cabinZ: -0.1 };

  const wheelZ = dims.bodyL * 0.31;
  const wheelX = dims.bodyW * 0.48;

  return (
    <group>
      {/* Lower chassis */}
      <mesh position={[0, 0.34 + dims.bodyH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dims.bodyW, dims.bodyH, dims.bodyL]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.55} />
      </mesh>
      {/* Cabin greenhouse */}
      <mesh
        position={[0, 0.34 + dims.bodyH + dims.cabinH / 2 - 0.04, dims.cabinZ]}
        castShadow
      >
        <boxGeometry args={[dims.bodyW * 0.86, dims.cabinH, dims.cabinL]} />
        <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.7} />
      </mesh>
      {/* Painted roof cap */}
      <mesh position={[0, 0.34 + dims.bodyH + dims.cabinH - 0.02, dims.cabinZ]} castShadow>
        <boxGeometry args={[dims.bodyW * 0.84, 0.08, dims.cabinL * 0.94]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.55} />
      </mesh>
      {/* Headlights (front faces +Z) */}
      <mesh position={[-dims.bodyW * 0.33, 0.62, dims.bodyL / 2 + 0.01]}>
        <boxGeometry args={[0.38, 0.14, 0.04]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={2.2} />
      </mesh>
      <mesh position={[dims.bodyW * 0.33, 0.62, dims.bodyL / 2 + 0.01]}>
        <boxGeometry args={[0.38, 0.14, 0.04]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={2.2} />
      </mesh>
      {/* Brake/Taillights (rear faces -Z, brighten when braking or stopped) */}
      <mesh position={[-dims.bodyW * 0.33, 0.64, -dims.bodyL / 2 - 0.01]}>
        <boxGeometry args={[0.42, 0.13, 0.04]} />
        <meshStandardMaterial
          ref={brakeMatLeftRef}
          color="#ef4444"
          emissive="#dc2626"
          emissiveIntensity={1.2}
        />
      </mesh>
      <mesh position={[dims.bodyW * 0.33, 0.64, -dims.bodyL / 2 - 0.01]}>
        <boxGeometry args={[0.42, 0.13, 0.04]} />
        <meshStandardMaterial
          ref={brakeMatRightRef}
          color="#ef4444"
          emissive="#dc2626"
          emissiveIntensity={1.2}
        />
      </mesh>
      {/* Four wheels */}
      <Wheel position={[-wheelX, 0.34, wheelZ]} />
      <Wheel position={[wheelX, 0.34, wheelZ]} />
      <Wheel position={[-wheelX, 0.34, -wheelZ]} />
      <Wheel position={[wheelX, 0.34, -wheelZ]} />
    </group>
  );
}

function TransitBusMesh({
  color,
  brakeMatLeftRef,
  brakeMatRightRef,
}: {
  color: string;
  brakeMatLeftRef: MutableRefObject<THREE.MeshStandardMaterial | null>;
  brakeMatRightRef: MutableRefObject<THREE.MeshStandardMaterial | null>;
}) {
  return (
    <group>
      {/* Main body shell */}
      <mesh position={[0, 1.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.55, 2.55, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.45} metalness={0.25} />
      </mesh>
      {/* Lower transit accent stripe */}
      <mesh position={[0, 0.92, 0]}>
        <boxGeometry args={[2.58, 0.95, 9.64]} />
        <meshStandardMaterial color={color} roughness={0.4} metalness={0.35} />
      </mesh>
      {/* Continuous tinted side windows */}
      <mesh position={[0, 2.02, -0.1]}>
        <boxGeometry args={[2.6, 0.88, 8.6]} />
        <meshStandardMaterial color="#0c1524" roughness={0.18} metalness={0.75} />
      </mesh>
      {/* Front windshield */}
      <mesh position={[0, 1.95, 4.81]}>
        <boxGeometry args={[2.25, 1.28, 0.04]} />
        <meshStandardMaterial color="#0f1b2e" roughness={0.16} metalness={0.8} />
      </mesh>
      {/* Cyan LED route destination display */}
      <mesh position={[0, 2.72, 4.82]}>
        <boxGeometry args={[1.4, 0.24, 0.04]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.6} />
      </mesh>
      {/* Rooftop HVAC units */}
      <mesh position={[0, 3.08, -1.6]} castShadow>
        <boxGeometry args={[1.65, 0.34, 2.4]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.65} />
      </mesh>
      <mesh position={[0, 3.06, 2.1]} castShadow>
        <boxGeometry args={[1.4, 0.3, 1.8]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.65} />
      </mesh>
      {/* Headlights */}
      <mesh position={[-0.85, 0.72, 4.82]}>
        <boxGeometry args={[0.42, 0.18, 0.04]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={2.2} />
      </mesh>
      <mesh position={[0.85, 0.72, 4.82]}>
        <boxGeometry args={[0.42, 0.18, 0.04]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={2.2} />
      </mesh>
      {/* Rear taillights */}
      <mesh position={[-0.85, 0.85, -4.82]}>
        <boxGeometry args={[0.44, 0.2, 0.04]} />
        <meshStandardMaterial
          ref={brakeMatLeftRef}
          color="#ef4444"
          emissive="#dc2626"
          emissiveIntensity={1.2}
        />
      </mesh>
      <mesh position={[0.85, 0.85, -4.82]}>
        <boxGeometry args={[0.44, 0.2, 0.04]} />
        <meshStandardMaterial
          ref={brakeMatRightRef}
          color="#ef4444"
          emissive="#dc2626"
          emissiveIntensity={1.2}
        />
      </mesh>
      {/* Bus wheels */}
      <Wheel position={[-1.22, 0.44, 2.85]} radius={0.44} />
      <Wheel position={[1.22, 0.44, 2.85]} radius={0.44} />
      <Wheel position={[-1.22, 0.44, -2.55]} radius={0.44} />
      <Wheel position={[1.22, 0.44, -2.55]} radius={0.44} />
    </group>
  );
}

function AnimatedVehicle({
  descriptor,
  engineRef,
}: {
  descriptor: VehicleRenderDescriptor;
  engineRef: MutableRefObject<TrafficSimulationEngine>;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const brakeMatLeftRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const brakeMatRightRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const state: InternalVehicle | undefined = engineRef.current.vehicles.find(
      (v) => v.id === descriptor.id
    );
    if (!state) return;

    group.position.set(state.position.x, state.position.y, state.position.z);
    group.rotation.y = state.headingRad;

    const emissiveLevel = state.stopped || state.braking ? 3.2 : 0.9;
    if (brakeMatLeftRef.current) {
      brakeMatLeftRef.current.emissiveIntensity = emissiveLevel;
    }
    if (brakeMatRightRef.current) {
      brakeMatRightRef.current.emissiveIntensity = emissiveLevel;
    }
  });

  // Set initial position directly from engine so the very first rendered frame is accurate
  const initial = engineRef.current.vehicles.find((v) => v.id === descriptor.id);
  const initPos: [number, number, number] = initial
    ? [initial.position.x, initial.position.y, initial.position.z]
    : [0, -10, 0];
  const initRotY = initial ? initial.headingRad : 0;

  return (
    <group ref={groupRef} position={initPos} rotation={[0, initRotY, 0]}>
      {descriptor.type === 'bus' ? (
        <TransitBusMesh
          color={descriptor.color}
          brakeMatLeftRef={brakeMatLeftRef}
          brakeMatRightRef={brakeMatRightRef}
        />
      ) : (
        <CarMesh
          type={descriptor.type}
          color={descriptor.color}
          brakeMatLeftRef={brakeMatLeftRef}
          brakeMatRightRef={brakeMatRightRef}
        />
      )}
    </group>
  );
}

export function TrafficVehicles({ engineRef, vehicles }: TrafficVehiclesProps) {
  return (
    <group>
      {vehicles.map((descriptor) => (
        <AnimatedVehicle key={descriptor.id} descriptor={descriptor} engineRef={engineRef} />
      ))}
    </group>
  );
}
