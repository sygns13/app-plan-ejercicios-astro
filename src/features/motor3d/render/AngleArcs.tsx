import { Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Camera } from 'three';
import { buildAngleArcGeometries, type AngleArcGeometry, type FrameResult } from '../core';
import type { ProjectedAngleLabel } from './OverlayCanvas';

export interface AngleArcsProps {
  visible: boolean;
  frameRef: RefObject<FrameResult | null>;
  projectedLabelsRef?: RefObject<ProjectedAngleLabel[]>;
  onProjectedLabelsUpdated?: (labels: ProjectedAngleLabel[]) => void;
}

const TEMP_PROJ = new Vector3();

/**
 * Proyecta las etiquetas 3D de un conjunto de arcos angulares a coordenadas 2D normalizadas
 * del viewport (`[0, 1] × [0, 1]`) usando la cámara activa.
 */
export function projectAngleArcsToViewport(
  arcs: readonly AngleArcGeometry[],
  camera: Camera,
): ProjectedAngleLabel[] {
  return arcs.map((arc) => {
    TEMP_PROJ.set(arc.labelAnchorWorld[0], arc.labelAnchorWorld[1], arc.labelAnchorWorld[2]);
    TEMP_PROJ.project(camera);
    const visible = TEMP_PROJ.z >= -1 && TEMP_PROJ.z <= 1;
    return {
      id: arc.id,
      label: arc.label,
      degrees: arc.degrees,
      inTarget: arc.inTarget,
      colorHex: arc.colorHex,
      xNorm: (TEMP_PROJ.x + 1) * 0.5,
      yNorm: (1 - TEMP_PROJ.y) * 0.5,
      visible,
    };
  });
}

function flattenVec3List(points: readonly [number, number, number][]): number[] {
  const flat: number[] = [];
  for (const p of points) {
    flat.push(p[0], p[1], p[2]);
  }
  return flat;
}

interface Line2Like {
  geometry: {
    setPositions: (positions: number[]) => void;
  };
  material: {
    color: { set: (hex: string) => void };
  };
  visible: boolean;
}

interface SingleAngleArcProps {
  slotIndex: number;
  arcsRef: RefObject<AngleArcGeometry[]>;
}

const DEFAULT_ARC_POINTS: [number, number, number][] = Array.from({ length: 17 }, () => [0, 0, 0]);
const DEFAULT_RAY_POINTS: [number, number, number][] = [
  [0, 0, 0],
  [0, 0.1, 0],
  [0, 0, 0],
  [0.1, 0, 0],
];

function SingleAngleArc({ slotIndex, arcsRef }: SingleAngleArcProps) {
  const arcLineRef = useRef<Line2Like | null>(null);
  const rayLineRef = useRef<Line2Like | null>(null);

  useFrame(() => {
    const arc = arcsRef.current[slotIndex];
    const arcLine = arcLineRef.current;
    const rayLine = rayLineRef.current;
    if (!arcLine || !rayLine) return;

    if (!arc) {
      arcLine.visible = false;
      rayLine.visible = false;
      return;
    }

    arcLine.visible = true;
    rayLine.visible = true;
    arcLine.geometry.setPositions(flattenVec3List(arc.arcPoints));
    arcLine.material.color.set(arc.colorHex);

    rayLine.geometry.setPositions(flattenVec3List([arc.rayAEnd, arc.vertex, arc.rayBEnd]));
    rayLine.material.color.set(arc.colorHex);
  });

  return (
    <group>
      <Line
        ref={arcLineRef as never}
        points={DEFAULT_ARC_POINTS}
        color="#10B981"
        lineWidth={3}
        depthTest={false}
        renderOrder={10}
      />
      <Line
        ref={rayLineRef as never}
        points={DEFAULT_RAY_POINTS}
        color="#10B981"
        lineWidth={1.75}
        transparent
        opacity={0.78}
        depthTest={false}
        renderOrder={9}
      />
    </group>
  );
}

const MAX_ANGLE_SLOTS = 6;

/**
 * Renderiza en 3D los arcos y rayos articulares con `<Line>` de `@react-three/drei` (`design.md` §5.11)
 * y proyecta las anclas de etiqueta hacia `OverlayCanvas` en cada cuadro.
 */
export function AngleArcs({
  visible,
  frameRef,
  projectedLabelsRef,
  onProjectedLabelsUpdated,
}: AngleArcsProps) {
  const arcsRef = useRef<AngleArcGeometry[]>([]);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);

  const slots = useMemo(() => Array.from({ length: MAX_ANGLE_SLOTS }, (_, idx) => idx), []);

  const syncProjection = useCallback(() => {
    if (!visible || !frameRef.current) {
      arcsRef.current = [];
      if (projectedLabelsRef) {
        projectedLabelsRef.current = [];
      }
      onProjectedLabelsUpdated?.([]);
      return;
    }

    const arcs = buildAngleArcGeometries(frameRef.current);
    arcsRef.current = arcs;
    const projected = projectAngleArcsToViewport(arcs, camera);
    if (projectedLabelsRef) {
      projectedLabelsRef.current = projected;
    }
    onProjectedLabelsUpdated?.(projected);
  }, [camera, frameRef, onProjectedLabelsUpdated, projectedLabelsRef, visible]);

  useEffect(() => {
    syncProjection();
    invalidate();
  }, [invalidate, syncProjection, visible]);

  useFrame(() => {
    if (!visible) return;
    syncProjection();
  });

  if (!visible) {
    return null;
  }

  return (
    <group name="angle-arcs-group">
      {slots.map((slotIndex) => (
        <SingleAngleArc key={slotIndex} slotIndex={slotIndex} arcsRef={arcsRef} />
      ))}
    </group>
  );
}
