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
  'T8.6 — Lote vuelta a la calma y hotel (7 ejercicios, 9 configuraciones, todos tempo hold)',
  { timeout: 60000 },
  () => {
    it('estiramiento_gemelos (rodilla_extendida + rodilla_flexionada con pared) cumple §9 en ambos avatares', () => {
      assertExerciseRegisteredAndAligned('estiramiento_gemelos');
      assertExercisePassesBothAvatars('estiramiento_gemelos');
    });

    it('estiramiento_psoas cumple extensión de cadera 10-20°, retroversión y tronco vertical en ambos avatares', () => {
      assertExerciseRegisteredAndAligned('estiramiento_psoas');
      assertExercisePassesBothAvatars('estiramiento_psoas');
    });

    it('estiramiento_isquios cumple talón en escalón 25 cm, rodilla 0-10° y espalda neutra en ambos avatares', () => {
      assertExerciseRegisteredAndAligned('estiramiento_isquios');
      assertExercisePassesBothAvatars('estiramiento_isquios');
    });

    it('estiramiento_figura4 cumple supino, tobillo sobre rodilla, tracción de muslo y cabeza apoyada', () => {
      assertExerciseRegisteredAndAligned('estiramiento_figura4');
      assertExercisePassesBothAvatars('estiramiento_figura4');
    });

    it('estiramiento_pectoral cumple brazo 90/90 en marco, rotación opuesta 15-30° y pies fijos', () => {
      assertExerciseRegisteredAndAligned('estiramiento_pectoral');
      assertExercisePassesBothAvatars('estiramiento_pectoral');
    });

    it('plancha_frontal cumple codos bajo hombros, alineación ±5°, respiración visible y error cadera_hundida', () => {
      assertExerciseRegisteredAndAligned('plancha_frontal');
      assertExercisePassesBothAvatars('plancha_frontal');

      const def = getExerciseDefinition('plancha_frontal')!;
      for (const avatar of BOTH_AVATARS) {
        const report = validateExerciseBiomechanics(def, avatar.skeleton, {
          minFramesPerCycle: 240,
        });
        const holdBreath = report.run.samples
          .filter((s) => s.frame.phase === 'hold')
          .map((s) => s.frame.breathPhase);
        expect(Math.max(...holdBreath) - Math.min(...holdBreath)).toBeGreaterThan(0.5);
      }

      assertFaultsTriggerViolations('plancha_frontal', {
        cadera_hundida: /hombro_cadera_tobillo_en_linea/i,
      });
    });

    it('plancha_lateral (izquierda + derecha) cumple codo bajo hombro, alineación ±5°, cadera elevada y error cadera_caida', () => {
      assertExerciseRegisteredAndAligned('plancha_lateral');
      assertExercisePassesBothAvatars('plancha_lateral');
      assertFaultsTriggerViolations('plancha_lateral', {
        cadera_caida: /alineacion_lateral_en_linea|cadera_elevada/i,
      });
    });
  },
);
