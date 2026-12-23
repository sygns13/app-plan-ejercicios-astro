import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOADS_BY_EXERCISE } from '@/data/plan/cargas';
import {
  getExerciseDefinition,
  hasExerciseDefinition,
  sentadillaCopaDefinition,
} from '@/features/ejercicios/definitionsIndex';
import { checkExerciseContentAlignment } from '@/features/ejercicios/schema';
import { validateExerciseBiomechanics, type SkeletonDefinition } from '@/features/motor3d/core';
import rawHombre from '@/features/motor3d/skeletons/hombre.json';
import rawMujer from '@/features/motor3d/skeletons/mujer.json';

const SKELETON_HOMBRE = rawHombre as unknown as SkeletonDefinition;
const SKELETON_MUJER = rawMujer as unknown as SkeletonDefinition;

describe('T7.6 — Piloto completo: Sentadilla Copa (requirements.md §9)', () => {
  it('está registrada en definitionsIndex y alineada con sentadilla_copa.md y cargas.ts', () => {
    expect(hasExerciseDefinition('sentadilla_copa')).toBe(true);
    expect(getExerciseDefinition('sentadilla_copa')).toBe(sentadillaCopaDefinition);
    expect(LOADS_BY_EXERCISE.sentadilla_copa).toEqual({
      1: '10-12 kg',
      2: '13-16 kg',
      3: '16-20+ kg',
    });

    const mdRaw = readFileSync(
      resolve(import.meta.dirname, '../../src/content/ejercicios/sentadilla_copa.md'),
      'utf8',
    );
    expect(mdRaw).toContain('id: rodillas_valgo');
    expect(mdRaw).toContain('id: talones_despegados');

    const alignmentIssues = checkExerciseContentAlignment(sentadillaCopaDefinition, {
      id: 'sentadilla_copa',
      categoria: 'pierna',
      contextos: ['F'],
      errores: [
        { id: 'rodillas_valgo', titulo: 'Rodillas en valgo', descripcion: '...' },
        { id: 'talones_despegados', titulo: 'Talones despegados', descripcion: '...' },
      ],
    });
    expect(alignmentIssues).toEqual([]);
  });

  it('supera los >= 240 cuadros de validación biomecánica y todos los criterios de §9 en avatar HOMBRE', () => {
    const report = validateExerciseBiomechanics(sentadillaCopaDefinition, SKELETON_HOMBRE, {
      minFramesPerCycle: 240,
    });
    expect(report.sampleCount).toBeGreaterThanOrEqual(240);
    expect(report.failures).toEqual([]);
    expect(report.passed).toBe(true);
  });

  it('supera los >= 240 cuadros de validación biomecánica y todos los criterios de §9 en avatar MUJER', () => {
    const report = validateExerciseBiomechanics(sentadillaCopaDefinition, SKELETON_MUJER, {
      minFramesPerCycle: 240,
    });
    expect(report.sampleCount).toBeGreaterThanOrEqual(240);
    expect(report.failures).toEqual([]);
    expect(report.passed).toBe(true);
  });

  it('anima los 2 errores comunes (rodillas_valgo y talones_despegados) disparando los criterios violados y activación roja', () => {
    for (const sk of [SKELETON_HOMBRE, SKELETON_MUJER]) {
      const valgoReport = validateExerciseBiomechanics(sentadillaCopaDefinition, sk, {
        faultId: 'rodillas_valgo',
        minFramesPerCycle: 120,
      });
      expect(valgoReport.passed).toBe(false);
      expect(valgoReport.failures.some((f) => f.message.includes('rodilla_sobre_2_3_dedo'))).toBe(
        true,
      );
      const bottomValgo = valgoReport.run.poseKeySamples.abajo?.[0]?.frame;
      expect(bottomValgo?.faultActivation.some((v) => v > 0.5)).toBe(true);

      const talonesReport = validateExerciseBiomechanics(sentadillaCopaDefinition, sk, {
        faultId: 'talones_despegados',
        minFramesPerCycle: 120,
      });
      expect(talonesReport.passed).toBe(false);
      expect(
        talonesReport.failures.some(
          (f) => f.kind === 'contactFixed' || f.message.includes('trunkFromVertical'),
        ),
      ).toBe(true);
      const bottomTalones = talonesReport.run.poseKeySamples.abajo?.[0]?.frame;
      expect(bottomTalones?.faultActivation.some((v) => v > 0.5)).toBe(true);
    }
  });
});
