import { describe, expect, it } from 'vitest';
import { listRegisteredExercises } from '@/features/ejercicios/definitionsIndex';
import {
  ANGLE_COLOR_NEUTRAL,
  ANGLE_COLOR_OUT_OF_RANGE,
  ANGLE_COLOR_TARGET,
  buildAngleArcGeometries,
  getAngleColorHex,
  getTempoDurationSec,
  getTempoMarkNormalized,
  resolveExerciseDefinition,
  solveExerciseFrame,
  type SkeletonDefinition,
} from '@/features/motor3d/core';
import rawHombre from '@/features/motor3d/skeletons/hombre.json';
import rawMujer from '@/features/motor3d/skeletons/mujer.json';

const HOMBRE_SKEL = rawHombre as unknown as SkeletonDefinition;
const MUJER_SKEL = rawMujer as unknown as SkeletonDefinition;

function isFiniteVec3(v: readonly [number, number, number]): boolean {
  return Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
}

describe('T9.2 — Geometría de arcos 3D de ángulos articulares (RF-AVZ-02)', () => {
  it('mapea colores exactos: verde en objetivo, rojo fuera de rango y neutro sin objetivo activo', () => {
    expect(getAngleColorHex(true)).toBe(ANGLE_COLOR_TARGET);
    expect(getAngleColorHex(false)).toBe(ANGLE_COLOR_OUT_OF_RANGE);
    expect(getAngleColorHex(null)).toBe(ANGLE_COLOR_NEUTRAL);
  });

  it('construye arcos 3D válidos y sin NaN para todos los ángulos de los 38 ejercicios en hombre y mujer', () => {
    const all = listRegisteredExercises();
    expect(all.length).toBe(38);

    for (const def of all) {
      const resolved = resolveExerciseDefinition(def);
      const dur = getTempoDurationSec(resolved.tempo);
      const midTime = dur * 0.4;

      for (const skel of [HOMBRE_SKEL, MUJER_SKEL]) {
        const frame = solveExerciseFrame(resolved, skel, { timeSec: midTime });
        const arcs = buildAngleArcGeometries(frame);
        expect(arcs.length).toBe(frame.angles.length);

        for (const arc of arcs) {
          expect(isFiniteVec3(arc.vertex), `${def.id}/${arc.id} vertex`).toBe(true);
          expect(isFiniteVec3(arc.rayAEnd), `${def.id}/${arc.id} rayAEnd`).toBe(true);
          expect(isFiniteVec3(arc.rayBEnd), `${def.id}/${arc.id} rayBEnd`).toBe(true);
          expect(isFiniteVec3(arc.labelAnchorWorld), `${def.id}/${arc.id} labelAnchor`).toBe(true);
          expect(arc.arcPoints.length).toBe(17);
          for (const pt of arc.arcPoints) {
            expect(isFiniteVec3(pt), `${def.id}/${arc.id} arcPoint`).toBe(true);
          }
        }
      }
    }
  });

  it('pinta verde en la pose objetivo correcta de sentadilla_copa (abajo)', () => {
    const sentadilla = listRegisteredExercises().find((e) => e.id === 'sentadilla_copa')!;
    const resolved = resolveExerciseDefinition(sentadilla);
    const tAbajo =
      getTempoMarkNormalized(resolved.tempo, 'eccentricEnd') * getTempoDurationSec(resolved.tempo);
    const frame = solveExerciseFrame(resolved, HOMBRE_SKEL, { timeSec: tAbajo });
    const arcs = buildAngleArcGeometries(frame);

    expect(arcs.length).toBeGreaterThanOrEqual(3);
    for (const arc of arcs) {
      expect(arc.inTarget).toBe(true);
      expect(arc.colorHex).toBe(ANGLE_COLOR_TARGET);
    }
  });
});
