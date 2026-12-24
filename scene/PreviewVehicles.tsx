import type { VehicleType } from '../types/traffic';

interface StaticVehicleSpec {
  id: string;
  type: VehicleType;
  position: [number, number, number];
  rotationY: number;
  color: string;
}

/**
 * Static showcase vehicles positioned in valid right-hand inbound lanes
 * strictly for Phase 1 scale and visual verification.
 * Phase 2 replaces these with dynamically simulated VehicleState objects.
 */
const PREVIEW_VEHICLES: StaticVehicleSpec[] = [
  // North inbound (x < 0, heading +Z -> rotationY = 0)
  { id: 'prev-n1', type: 'sedan', position: [-1.85, 0, -14.2], rotationY: 0, color: '#cbd5e1' },
  { id: 'prev-n2', type: 'suv', position: [-5.1, 0, -16.8], rotationY: 0, color: '#334155' },
  { id: 'prev-n3', type: 'hatchback', position: [-1.85, 0, -21.2], rotationY: 0, color: '#0e7490' },

  // South inbound (x > 0, heading -Z -> rotationY = Math.PI)
  { id: 'prev-s1', type: 'suv', position: [1.85, 0, 14.5], rotationY: Math.PI, color: '#475569' },
  { id: 'prev-s2', type: 'bus', position: [5.1, 0, 18.2], rotationY: Math.PI, color: '#0284c7' },

  // East inbound (z < 0, heading -X -> rotationY = -Math.PI / 2)
  { id: 'prev-e1', type: 'sedan', position: [14.2, 0, -1.85], rotationY: -Math.PI / 2, color: '#94a3b8' },
  { id: 'prev-e2', type: 'hatchback', position: [17.4, 0, -5.1], rotationY: -Math.PI / 2, color: '#b45309' },

  // West inbound (z > 0, heading +X -> rotationY = Math.PI / 2)
  { id: 'prev-w1', type: 'sedan', position: [-14.2, 0, 1.85], rotationY: Math.PI / 2, color: '#e2e8f0' },
  { id: 'prev-w2', type: 'suv', position: [-19.6, 0, 5.1], rotationY: Math.PI / 2, color: '#1e293b' },
];

function Wheel({ position, radius = 0.34 }: { position: [number, number, number]; radius?: number }) {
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

function CarMesh({ type, color }: { type: Exclude<VehicleType, 'bus'>; color: string }) {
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
      {/* Brake/Taillights (rear faces -Z) */}
      <mesh position={[-dims.bodyW * 0.33, 0.64, -dims.bodyL / 2 - 0.01]}>
        <boxGeometry args={[0.42, 0.13, 0.04]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.9} />
      </mesh>
      <mesh position={[dims.bodyW * 0.33, 0.64, -dims.bodyL / 2 - 0.01]}>
        <boxGeometry args={[0.42, 0.13, 0.04]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.9} />
      </mesh>
      {/* Four wheels */}
      <Wheel position={[-wheelX, 0.34, wheelZ]} />
      <Wheel position={[wheelX, 0.34, wheelZ]} />
      <Wheel position={[-wheelX, 0.34, -wheelZ]} />
      <Wheel position={[wheelX, 0.34, -wheelZ]} />
    </group>
  );
}

function TransitBusMesh({ color }: { color: string }) {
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
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={2.0} />
      </mesh>
      <mesh position={[0.85, 0.85, -4.82]}>
        <boxGeometry args={[0.44, 0.2, 0.04]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={2.0} />
      </mesh>
      {/* Bus wheels */}
      <Wheel position={[-1.22, 0.44, 2.85]} radius={0.44} />
      <Wheel position={[1.22, 0.44, 2.85]} radius={0.44} />
      <Wheel position={[-1.22, 0.44, -2.55]} radius={0.44} />
      <Wheel position={[1.22, 0.44, -2.55]} radius={0.44} />
    </group>
  );
}

export function PreviewVehicles() {
  return (
    <group>
      {PREVIEW_VEHICLES.map((v) => (
        <group key={v.id} position={v.position} rotation={[0, v.rotationY, 0]}>
          {v.type === 'bus' ? (
            <TransitBusMesh color={v.color} />
          ) : (
            <CarMesh type={v.type} color={v.color} />
          )}
        </group>
      ))}
    </group>
  );
}
