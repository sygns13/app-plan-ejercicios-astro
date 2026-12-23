import { describe, expect, it } from 'vitest';
import {
  getExerciseDefinition,
  listRegisteredExercises,
} from '@/features/ejercicios/definitionsIndex';
import {
  getMuscleChannelIndex,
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

const BASIC_EXERCISES_MIN_TWO_FAULTS = [
  'sentadilla_copa',
  'peso_muerto_rumano',
  'zancada_atras',
  'floor_press',
  'press_militar',
  'remo_barra',
  'rodillo_abdominal',
  'running_plano',
] as const;

describe('T9.1 — Modo error técnico (RF-AVZ-01): cobertura, regiones rojas y diferencia vs silueta fantasma', () => {
  it('cada ejercicio de fuerza tiene ≥ 1 error y los 8 básicos tienen ≥ 2 errores', () => {
    const all = listRegisteredExercises();
    const strengthExercises = all.filter((ex) => ex.contexts.includes('F'));
    expect(strengthExercises.length).toBeGreaterThanOrEqual(19);

    for (const ex of strengthExercises) {
      expect(
        ex.faults.length,
        `El ejercicio de fuerza '${ex.id}' debe tener al menos 1 error común (RF-AVZ-01)`,
      ).toBeGreaterThanOrEqual(1);
    }

    for (const basicId of BASIC_EXERCISES_MIN_TWO_FAULTS) {
      const def = getExerciseDefinition(basicId);
      expect(def, `Falta definición para '${basicId}'`).not.toBeNull();
      expect(
        def!.faults.length,
        `El ejercicio básico '${basicId}' debe tener ≥ 2 errores (RF-AVZ-01)`,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('el frame con fault activa los canales rojos (faultActivation > 0) y difiere posturalmente de la silueta fantasma correcta', () => {
    const sentadilla = getExerciseDefinition('sentadilla_copa')!;
    const resolved = resolveExerciseDefinition(sentadilla);
    const uAbajo = getTempoMarkNormalized(resolved.tempo, 'eccentricEnd');
    const timeSecAbajo = uAbajo * getTempoDurationSec(resolved.tempo);

    for (const skeleton of [HOMBRE_SKEL, MUJER_SKEL]) {
      for (const fault of resolved.faults) {
        const ghostFrame = solveExerciseFrame(resolved, skeleton, { timeSec: timeSecAbajo });
        const faultFrame = solveExerciseFrame(resolved, skeleton, {
          timeSec: timeSecAbajo,
          faultId: fault.id,
        });

        // 1. La silueta fantasma nunca tiene canales de error encendidos
        expect(Math.max(...ghostFrame.faultActivation)).toBe(0);

        // 2. El frame con error enciende exactamente los canales rojos de las regiones afectadas
        expect(fault.regions.length).toBeGreaterThan(0);
        for (const region of fault.regions) {
          const leftIdx = getMuscleChannelIndex(region, 'left');
          const rightIdx = getMuscleChannelIndex(region, 'right');
          expect(
            Math.max(faultFrame.faultActivation[leftIdx]!, faultFrame.faultActivation[rightIdx]!),
            `Región '${region}' del fault '${fault.id}' debe activarse en rojo`,
          ).toBeGreaterThan(0.5);
        }

        // 3. Existe desviación postural medible respecto a la técnica correcta (silueta fantasma)
        let maxBoneDisplacementCm = 0;
        for (const bone of Object.keys(
          ghostFrame.boneWorldPositions,
        ) as (keyof typeof ghostFrame.boneWorldPositions)[]) {
          const a = ghostFrame.boneWorldPositions[bone];
          const b = faultFrame.boneWorldPositions[bone];
          const dCm = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
          if (dCm > maxBoneDisplacementCm) {
            maxBoneDisplacementCm = dCm;
          }
        }
        expect(
          maxBoneDisplacementCm,
          `El fault '${fault.id}' en '${skeleton.id}' debe mostrar diferencia visual clara vs la silueta fantasma`,
        ).toBeGreaterThan(2.0);
      }
    }
  });
});
