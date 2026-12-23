import { describe, expect, it } from 'vitest';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import { validateExerciseBiomechanics } from '@/features/motor3d/core';
import {
  BOTH_AVATARS,
  assertExercisePassesBothAvatars,
  assertExerciseRegisteredAndAligned,
  assertFaultsTriggerViolations,
} from './_exerciseTestHelper';

describe(
  'T8.4 — Lote running (3 ejercicios, 4 configuraciones con pendiente)',
  { timeout: 30000 },
  () => {
    it('running_plano cumple alineación, §9 (170-180 ppm, oscilación 5-8 cm) en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('running_plano');
      assertExercisePassesBothAvatars('running_plano');

      const def = getExerciseDefinition('running_plano')!;
      for (const avatar of BOTH_AVATARS) {
        const report = validateExerciseBiomechanics(def, avatar.skeleton, {
          minFramesPerCycle: 240,
        });
        const ys = report.run.samples.map((s) => s.frame.boneWorldPositions.hips[1]);
        const oscCm = (Math.max(...ys) - Math.min(...ys)) * 100;
        expect(
          oscCm,
          `Oscilación pélvica en ${avatar.name} debe estar entre 5 y 8 cm`,
        ).toBeGreaterThanOrEqual(5);
        expect(
          oscCm,
          `Oscilación pélvica en ${avatar.name} debe estar entre 5 y 8 cm`,
        ).toBeLessThanOrEqual(8);
      }

      assertFaultsTriggerViolations('running_plano', {
        sobrezancada_talon: /aterrizaje_bajo_cadera|trunkFromVertical/i,
        brazos_cruzados: /brazos_sin_cruzar_linea_media/i,
      });
    });

    it('running_subida (variantes trote + power_hiking en pendiente +12°) cumple §9 en ambos avatares y error zancada_larga', () => {
      assertExerciseRegisteredAndAligned('running_subida');
      assertExercisePassesBothAvatars('running_subida');
      assertFaultsTriggerViolations('running_subida', {
        zancada_larga: /zancada_corta_subida/i,
      });
    });

    it('running_bajada (pendiente -10°, cadencia >= 180 ppm) cumple §9 en ambos avatares y error tronco_atras_frenando', () => {
      assertExerciseRegisteredAndAligned('running_bajada');
      assertExercisePassesBothAvatars('running_bajada');
      assertFaultsTriggerViolations('running_bajada', {
        tronco_atras_frenando: /tronco_perpendicular_a_pendiente|kneeFlexion/i,
      });
    });
  },
);
