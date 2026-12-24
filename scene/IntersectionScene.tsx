import { useEffect, useMemo, useState } from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { INTERSECTION_GEOMETRY, ROAD_SEGMENT_LIST } from '../config/roadNetwork';
import type { ApproachId } from '../types/traffic';
import { createAsphaltTexture, createSidewalkTexture } from './textures';

interface IntersectionSceneProps {
  selectedRoadId: ApproachId | null;
  onSelectRoad: (roadId: ApproachId | null) => void;
  closedRoads: ApproachId[];
  isolatedRoads: ApproachId[];
  showRoadLabels: boolean;
  showReferenceGrid: boolean;
}

/**
 * Generates an arrow triangle geometry for lane directional markings.
 */
function LaneArrow({
  position,
  rotationY,
}: {
  position: [number, number, number];
  rotationY: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0.7]}>
        <planeGeometry args={[0.26, 1.8]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.65} opacity={0.8} transparent />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[0, 0.032, -0.55]}>
        <circleGeometry args={[0.62, 3]} />
        <meshStandardMaterial
          color="#cbd5e1"
          roughness={0.65}
          opacity={0.8}
          transparent
        />
      </mesh>
    </group>
  );
}

/**
 * Zebra crosswalk stripes across a single approach.
 */
function Crosswalk({ axis, offset }: { axis: 'NS' | 'EW'; offset: number }) {
  const stripeCount = 8;
  const stripeWidth = 0.72;
  const stripeLength = INTERSECTION_GEOMETRY.crosswalkWidth;
  const roadW = INTERSECTION_GEOMETRY.roadWidth - 1.4;
  const spacing = roadW / (stripeCount - 1);

  return (
    <group>
      {Array.from({ length: stripeCount }).map((_, idx) => {
        const lateral = -roadW / 2 + idx * spacing;
        const pos: [number, number, number] =
          axis === 'NS' ? [lateral, 0.035, offset] : [offset, 0.035, lateral];
        const size: [number, number] =
          axis === 'NS' ? [stripeWidth, stripeLength] : [stripeLength, stripeWidth];
        return (
          <mesh key={idx} position={pos} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={size} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.6} opacity={0.92} transparent />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Dashed white lane divider stripes along an arm.
 */
function DashedLaneLine({
  axis,
  sign,
  lateralOffset,
}: {
  axis: 'NS' | 'EW';
  sign: 1 | -1;
  lateralOffset: number;
}) {
  const dashes = useMemo(() => {
    const items: number[] = [];
    for (let d = 14; d <= 60; d += 5.5) {
      items.push(d * sign);
    }
    return items;
  }, [sign]);

  return (
    <group>
      {dashes.map((posAlong, idx) => {
        const pos: [number, number, number] =
          axis === 'NS' ? [lateralOffset, 0.031, posAlong] : [posAlong, 0.031, lateralOffset];
        const size: [number, number] = axis === 'NS' ? [0.16, 2.5] : [2.5, 0.16];
        return (
          <mesh key={idx} position={pos} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={size} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.7} opacity={0.85} transparent />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Raised corner sidewalk pad with curb border and ADA corner tactile strip.
 */
function CornerSidewalk({
  xSign,
  zSign,
  texture,
}: {
  xSign: 1 | -1;
  zSign: 1 | -1;
  texture: ReturnType<typeof createSidewalkTexture>;
}) {
  const halfRoad = INTERSECTION_GEOMETRY.halfRoadWidth;
  const padSize = INTERSECTION_GEOMETRY.worldHalfSize - halfRoad;
  const cx = xSign * (halfRoad + padSize / 2);
  const cz = zSign * (halfRoad + padSize / 2);
  const h = INTERSECTION_GEOMETRY.sidewalkHeight;

  return (
    <group>
      {/* Main raised plaza slab */}
      <mesh position={[cx, h / 2, cz]} receiveShadow castShadow>
        <boxGeometry args={[padSize, h, padSize]} />
        <meshStandardMaterial map={texture} roughness={0.9} metalness={0.05} />
      </mesh>
      {/* Inner crisp granite curb lips facing the intersection */}
      <mesh
        position={[xSign * (halfRoad + 0.22), h + 0.01, cz]}
        receiveShadow
      >
        <boxGeometry args={[0.44, 0.04, padSize]} />
        <meshStandardMaterial color="#64748b" roughness={0.8} />
      </mesh>
      <mesh
        position={[cx, h + 0.01, zSign * (halfRoad + 0.22)]}
        receiveShadow
      >
        <boxGeometry args={[padSize, 0.04, 0.44]} />
        <meshStandardMaterial color="#64748b" roughness={0.8} />
      </mesh>
      {/* ADA tactile warning strips near crosswalk corners */}
      <mesh position={[xSign * (halfRoad + 1.05), h + 0.025, zSign * (halfRoad + 1.8)]}>
        <boxGeometry args={[0.7, 0.02, 2.2]} />
        <meshStandardMaterial color="#ca8a04" roughness={0.75} />
      </mesh>
      <mesh position={[xSign * (halfRoad + 1.8), h + 0.025, zSign * (halfRoad + 1.05)]}>
        <boxGeometry args={[2.2, 0.02, 0.7]} />
        <meshStandardMaterial color="#ca8a04" roughness={0.75} />
      </mesh>
    </group>
  );
}

export function IntersectionScene({
  selectedRoadId,
  onSelectRoad,
  closedRoads,
  isolatedRoads,
  showRoadLabels,
  showReferenceGrid,
}: IntersectionSceneProps) {
  const [hoveredRoadId, setHoveredRoadId] = useState<ApproachId | null>(null);

  const asphaltTexture = useMemo(() => createAsphaltTexture(), []);
  const sidewalkTexture = useMemo(() => createSidewalkTexture(), []);

  useEffect(() => {
    return () => {
      asphaltTexture.dispose();
      sidewalkTexture.dispose();
    };
  }, [asphaltTexture, sidewalkTexture]);

  useEffect(() => {
    document.body.style.cursor = hoveredRoadId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredRoadId]);

  const { roadWidth, worldHalfSize, crosswalkOffset, stopBarOffset, laneWidth } =
    INTERSECTION_GEOMETRY;
  const fullSpan = worldHalfSize * 2;
  const armMarkingLen = worldHalfSize - 11.2;
  const armMarkingCenter = 11.2 + armMarkingLen / 2;

  const handleRoadClick = (roadId: ApproachId) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelectRoad(selectedRoadId === roadId ? null : roadId);
  };

  return (
    <group>
      {/* Distant dark urban ground base */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.06, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoad(null);
        }}
      >
        <planeGeometry args={[280, 280]} />
        <meshStandardMaterial color="#0b111c" roughness={1} />
      </mesh>

      {/* Main Asphalt Roadway Base (Cross) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[roadWidth, fullSpan]} />
        <meshStandardMaterial map={asphaltTexture} roughness={0.86} metalness={0.08} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
        <planeGeometry args={[fullSpan, roadWidth]} />
        <meshStandardMaterial map={asphaltTexture} roughness={0.86} metalness={0.08} />
      </mesh>

      {/* Subtle intersection center guide box */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[roadWidth - 0.6, roadWidth - 0.6]} />
        <meshStandardMaterial color="#1d2430" roughness={0.82} opacity={0.65} transparent />
      </mesh>

      {/* Double yellow center dividers (all 4 arms) */}
      {([-0.19, 0.19] as const).map((stripe) => (
        <group key={stripe}>
          {/* North arm */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[stripe, 0.03, -armMarkingCenter]}>
            <planeGeometry args={[0.14, armMarkingLen]} />
            <meshStandardMaterial color="#eab308" roughness={0.65} />
          </mesh>
          {/* South arm */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[stripe, 0.03, armMarkingCenter]}>
            <planeGeometry args={[0.14, armMarkingLen]} />
            <meshStandardMaterial color="#eab308" roughness={0.65} />
          </mesh>
          {/* East arm */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[armMarkingCenter, 0.03, stripe]}>
            <planeGeometry args={[armMarkingLen, 0.14]} />
            <meshStandardMaterial color="#eab308" roughness={0.65} />
          </mesh>
          {/* West arm */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-armMarkingCenter, 0.03, stripe]}>
            <planeGeometry args={[armMarkingLen, 0.14]} />
            <meshStandardMaterial color="#eab308" roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* Dashed lane separators */}
      <DashedLaneLine axis="NS" sign={-1} lateralOffset={-laneWidth - 0.25} />
      <DashedLaneLine axis="NS" sign={-1} lateralOffset={laneWidth + 0.25} />
      <DashedLaneLine axis="NS" sign={1} lateralOffset={-laneWidth - 0.25} />
      <DashedLaneLine axis="NS" sign={1} lateralOffset={laneWidth + 0.25} />
      <DashedLaneLine axis="EW" sign={1} lateralOffset={-laneWidth - 0.25} />
      <DashedLaneLine axis="EW" sign={1} lateralOffset={laneWidth + 0.25} />
      <DashedLaneLine axis="EW" sign={-1} lateralOffset={-laneWidth - 0.25} />
      <DashedLaneLine axis="EW" sign={-1} lateralOffset={laneWidth + 0.25} />

      {/* Solid white stop bars on inbound approaches (right-hand traffic convention) */}
      {/* North inbound (x < 0, heading +Z) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3.35, 0.035, -stopBarOffset]}>
        <planeGeometry args={[6.1, 0.45]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
      </mesh>
      {/* South inbound (x > 0, heading -Z) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.35, 0.035, stopBarOffset]}>
        <planeGeometry args={[6.1, 0.45]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
      </mesh>
      {/* East inbound (z < 0, heading -X) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[stopBarOffset, 0.035, -3.35]}>
        <planeGeometry args={[0.45, 6.1]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
      </mesh>
      {/* West inbound (z > 0, heading +X) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-stopBarOffset, 0.035, 3.35]}>
        <planeGeometry args={[0.45, 6.1]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
      </mesh>

      {/* Directional lane arrows */}
      <LaneArrow position={[-1.9, 0, -25]} rotationY={Math.PI} />
      <LaneArrow position={[-5.1, 0, -25]} rotationY={Math.PI} />
      <LaneArrow position={[1.9, 0, 25]} rotationY={0} />
      <LaneArrow position={[5.1, 0, 25]} rotationY={0} />
      <LaneArrow position={[25, 0, -1.9]} rotationY={Math.PI / 2} />
      <LaneArrow position={[25, 0, -5.1]} rotationY={Math.PI / 2} />
      <LaneArrow position={[-25, 0, 1.9]} rotationY={-Math.PI / 2} />
      <LaneArrow position={[-25, 0, 5.1]} rotationY={-Math.PI / 2} />

      {/* Four Zebra Crosswalks */}
      <Crosswalk axis="NS" offset={-crosswalkOffset} />
      <Crosswalk axis="NS" offset={crosswalkOffset} />
      <Crosswalk axis="EW" offset={crosswalkOffset} />
      <Crosswalk axis="EW" offset={-crosswalkOffset} />

      {/* Four Corner Sidewalk Plazas */}
      <CornerSidewalk xSign={1} zSign={1} texture={sidewalkTexture} />
      <CornerSidewalk xSign={-1} zSign={1} texture={sidewalkTexture} />
      <CornerSidewalk xSign={1} zSign={-1} texture={sidewalkTexture} />
      <CornerSidewalk xSign={-1} zSign={-1} texture={sidewalkTexture} />

      {/* Subtle manhole covers near center */}
      {[
        [1.8, 0.025, 1.5],
        [-2.4, 0.025, -1.8],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.42, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.5} />
        </mesh>
      ))}

      {/* Interactive Road Selection & Closure Overlays */}
      {ROAD_SEGMENT_LIST.map((road) => {
        const isSelected = selectedRoadId === road.id;
        const isHovered = hoveredRoadId === road.id;
        const isIsolated = isolatedRoads.includes(road.id);
        const isClosed = closedRoads.includes(road.id);
        const overlayColor = isIsolated
          ? '#ef4444'
          : isClosed
            ? '#f59e0b'
            : isSelected
              ? '#22d3ee'
              : '#38bdf8';
        const overlayOpacity = isIsolated
          ? 0.34
          : isClosed
            ? 0.28
            : isSelected
              ? 0.2
              : isHovered
                ? 0.1
                : 0;

        return (
          <group key={road.id}>
            <mesh
              position={road.armCenter}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={handleRoadClick(road.id)}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredRoadId(road.id);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                setHoveredRoadId((curr) => (curr === road.id ? null : curr));
              }}
            >
              <planeGeometry args={road.armSize} />
              <meshBasicMaterial
                color={overlayColor}
                transparent
                opacity={overlayOpacity}
                depthWrite={false}
              />
            </mesh>

            {/* Crisp border outline when selected, closed, or blocked */}
            {(isSelected || isClosed || isIsolated) && (
              <mesh
                position={[road.armCenter[0], 0.06, road.armCenter[2]]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <planeGeometry args={[road.armSize[0] + 0.35, road.armSize[1] + 0.35]} />
                <meshBasicMaterial
                  color={isIsolated ? '#ef4444' : isClosed ? '#f59e0b' : '#22d3ee'}
                  wireframe
                  transparent
                  opacity={0.65}
                />
              </mesh>
            )}

            {/* Floating minimal road code pill */}
            {showRoadLabels && (
              <Html
                position={road.labelPosition}
                center
                distanceFactor={36}
                zIndexRange={[10, 0]}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoad(isSelected ? null : road.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono tracking-wider whitespace-nowrap border transition-all ${
                    isIsolated
                      ? 'bg-rose-950/90 border-rose-400 text-rose-200 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                      : isClosed
                        ? 'bg-amber-950/90 border-amber-400 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                        : isSelected
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                          : isHovered
                            ? 'bg-slate-900/90 border-cyan-400/60 text-cyan-200'
                            : 'bg-slate-950/75 border-slate-600/60 text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  {road.code}
                  {isIsolated ? ' • BLOCKED' : isClosed ? ' • BYPASS' : ''}
                </button>
              </Html>
            )}
          </group>
        );
      })}

      {/* Optional Reference Grid */}
      {showReferenceGrid && (
        <gridHelper args={[136, 34, '#22d3ee', '#1e293b']} position={[0, 0.05, 0]} />
      )}
    </group>
  );
}
