import { useEffect, useMemo } from 'react';
import { INTERSECTION_GEOMETRY } from '../config/roadNetwork';
import { createBuildingFacadeTextures } from './textures';

interface BuildingSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  facadeIdx: 0 | 1 | 2;
  hasPenthouse?: boolean;
  hasCyanCrown?: boolean;
  hasRetailCanopy?: boolean;
  canopySide?: 'north' | 'south' | 'east' | 'west';
  colorTint: string;
}

/**
 * Quadrant building layout designed carefully so the default SE overview camera
 * [36, 27, 40] has a clean, unobstructed sightline directly into the intersection.
 */
const BUILDINGS: BuildingSpec[] = [
  // NW Quadrant (-X, -Z): Tall modern downtown skyline backdrop
  {
    id: 'nw-tower-main',
    x: -22,
    z: -21,
    width: 15,
    depth: 13,
    height: 36,
    facadeIdx: 0,
    hasPenthouse: true,
    hasCyanCrown: true,
    hasRetailCanopy: true,
    canopySide: 'south',
    colorTint: '#9fb0c8',
  },
  {
    id: 'nw-tower-mid',
    x: -41,
    z: -19,
    width: 13,
    depth: 14,
    height: 24,
    facadeIdx: 1,
    hasPenthouse: true,
    colorTint: '#8da0b8',
  },
  {
    id: 'nw-rear-block',
    x: -24,
    z: -42,
    width: 17,
    depth: 14,
    height: 29,
    facadeIdx: 2,
    hasCyanCrown: true,
    colorTint: '#95a5bd',
  },

  // NE Quadrant (+X, -Z): Mixed mid/high-rise commercial corner
  {
    id: 'ne-tower-corner',
    x: 22,
    z: -22,
    width: 14,
    depth: 14,
    height: 30,
    facadeIdx: 1,
    hasPenthouse: true,
    hasCyanCrown: true,
    hasRetailCanopy: true,
    canopySide: 'south',
    colorTint: '#9ab0c7',
  },
  {
    id: 'ne-east-mid',
    x: 41,
    z: -20,
    width: 13,
    depth: 12,
    height: 18,
    facadeIdx: 2,
    hasPenthouse: true,
    colorTint: '#8899ae',
  },
  {
    id: 'ne-north-mid',
    x: 23,
    z: -43,
    width: 15,
    depth: 13,
    height: 22,
    facadeIdx: 0,
    colorTint: '#8fa3bc',
  },

  // SW Quadrant (-X, +Z): Mid-rise office & civic block
  {
    id: 'sw-office-main',
    x: -23,
    z: 22,
    width: 15,
    depth: 14,
    height: 22,
    facadeIdx: 2,
    hasPenthouse: true,
    hasRetailCanopy: true,
    canopySide: 'north',
    colorTint: '#9aaec4',
  },
  {
    id: 'sw-west-low',
    x: -43,
    z: 21,
    width: 13,
    depth: 13,
    height: 15,
    facadeIdx: 0,
    colorTint: '#8b9db5',
  },
  {
    id: 'sw-south-mid',
    x: -23,
    z: 43,
    width: 16,
    depth: 13,
    height: 25,
    facadeIdx: 1,
    hasCyanCrown: true,
    colorTint: '#96a8bf',
  },

  // SE Quadrant (+X, +Z): Intentionally pushed back & low near the camera to keep view open
  {
    id: 'se-east-pavilion',
    x: 46,
    z: 24,
    width: 13,
    depth: 12,
    height: 11,
    facadeIdx: 0,
    hasRetailCanopy: true,
    canopySide: 'west',
    colorTint: '#94a6bd',
  },
  {
    id: 'se-south-pavilion',
    x: 25,
    z: 47,
    width: 14,
    depth: 12,
    height: 12,
    facadeIdx: 1,
    hasPenthouse: true,
    colorTint: '#8b9fb5',
  },
];

export function CityBuildings() {
  const facades = useMemo(
    () => [
      createBuildingFacadeTextures(301, '#1c2636', '#0f172a', 0.42, 0.35),
      createBuildingFacadeTextures(409, '#192334', '#0e1624', 0.38, 0.55),
      createBuildingFacadeTextures(523, '#202b3d', '#111a2b', 0.34, 0.28),
    ],
    []
  );

  useEffect(() => {
    return () => {
      facades.forEach((f) => {
        f.map.dispose();
        f.emissiveMap.dispose();
      });
    };
  }, [facades]);

  const baseY = INTERSECTION_GEOMETRY.sidewalkHeight;

  return (
    <group>
      {BUILDINGS.map((b) => {
        const facade = facades[b.facadeIdx];
        const podiumHeight = 3.6;
        const bodyHeight = Math.max(4, b.height - podiumHeight);

        return (
          <group key={b.id} position={[b.x, baseY, b.z]}>
            {/* Ground-floor dark architectural podium */}
            <mesh position={[0, podiumHeight / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.width + 0.5, podiumHeight, b.depth + 0.5]} />
              <meshStandardMaterial color="#182235" roughness={0.78} metalness={0.18} />
            </mesh>

            {/* Illuminated storefront ribbon band */}
            <mesh position={[0, podiumHeight - 0.15, 0]}>
              <boxGeometry args={[b.width + 0.65, 0.18, b.depth + 0.65]} />
              <meshStandardMaterial
                color="#334155"
                emissive="#1e3a5f"
                emissiveIntensity={0.7}
                roughness={0.4}
              />
            </mesh>

            {/* Optional retail entry canopy */}
            {b.hasRetailCanopy && b.canopySide === 'south' && (
              <mesh position={[0, 3.2, b.depth / 2 + 1.0]} castShadow>
                <boxGeometry args={[b.width * 0.72, 0.22, 1.8]} />
                <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.4} />
              </mesh>
            )}
            {b.hasRetailCanopy && b.canopySide === 'north' && (
              <mesh position={[0, 3.2, -b.depth / 2 - 1.0]} castShadow>
                <boxGeometry args={[b.width * 0.72, 0.22, 1.8]} />
                <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.4} />
              </mesh>
            )}
            {b.hasRetailCanopy && b.canopySide === 'west' && (
              <mesh position={[-b.width / 2 - 1.0, 3.2, 0]} castShadow>
                <boxGeometry args={[1.8, 0.22, b.depth * 0.68]} />
                <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.4} />
              </mesh>
            )}

            {/* Main glass curtain-wall tower shaft */}
            <mesh position={[0, podiumHeight + bodyHeight / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.width, bodyHeight, b.depth]} />
              <meshStandardMaterial
                map={facade.map}
                emissiveMap={facade.emissiveMap}
                emissive="#dbeafe"
                emissiveIntensity={0.85}
                color={b.colorTint}
                roughness={0.42}
                metalness={0.35}
              />
            </mesh>

            {/* Roof parapet rim */}
            <mesh position={[0, b.height + 0.3, 0]} castShadow>
              <boxGeometry args={[b.width + 0.3, 0.6, b.depth + 0.3]} />
              <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.25} />
            </mesh>

            {/* Subtle restrained cyan architectural crown strip on landmark towers */}
            {b.hasCyanCrown && (
              <mesh position={[0, b.height + 0.56, 0]}>
                <boxGeometry args={[b.width + 0.42, 0.14, b.depth + 0.42]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#22d3ee"
                  emissiveIntensity={1.15}
                  roughness={0.25}
                />
              </mesh>
            )}

            {/* Rooftop mechanical penthouse / HVAC units */}
            {b.hasPenthouse && (
              <group position={[0, b.height + 0.6, 0]}>
                <mesh position={[-b.width * 0.14, 1.35, -b.depth * 0.1]} castShadow>
                  <boxGeometry args={[b.width * 0.42, 2.7, b.depth * 0.38]} />
                  <meshStandardMaterial color="#243144" roughness={0.8} metalness={0.2} />
                </mesh>
                <mesh position={[b.width * 0.24, 0.75, b.depth * 0.22]} castShadow>
                  <boxGeometry args={[2.1, 1.5, 1.9]} />
                  <meshStandardMaterial color="#334155" roughness={0.75} metalness={0.35} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}
