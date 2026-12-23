import { describe, expect, it } from 'vitest';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import { validateExerciseBiomechanics } from '@/features/motor3d/core';
import {
  BOTH_AVATARS,
  assertExercisePassesBothAvatars,
  assertExerciseRegisteredAndAligned,
  assertFaultsTriggerViolations,
} from './_exerciseTestHelper';

describe('T8.5 — Lote calentamiento (9 ejercicios, 14 configuraciones)', { timeout: 60000 }, () => {
  it('movilidad_articular (secuencia_completa + hombros + cadera + tobillos) cumple §9 en ambos avatares', () => {
    assertExerciseRegisteredAndAligned('movilidad_articular');
    assertExercisePassesBothAvatars('movilidad_articular');
  });

  it('gato_camello cumple alineación cuadrupedia, rango columna >= 40° (4+ segmentos) y apoyos fijos', () => {
    assertExerciseRegisteredAndAligned('gato_camello');
    assertExercisePassesBothAvatars('gato_camello');

    const def = getExerciseDefinition('gato_camello')!;
    for (const avatar of BOTH_AVATARS) {
      const report = validateExerciseBiomechanics(def, avatar.skeleton, {
        minFramesPerCycle: 240,
      });
      const spineVals = report.run.samples.map(
        (s) =>
          s.frame.boneRotations.spine[0] +
          s.frame.boneRotations.chest[0] +
          s.frame.boneRotations.upperChest[0],
      );
      const neckVals = report.run.samples.map((s) => s.frame.boneRotations.neck[0]);
      const totalRange =
        Math.max(...spineVals) -
        Math.min(...spineVals) +
        (Math.max(...neckVals) - Math.min(...neckVals));
      expect(
        totalRange,
        `Rango columna+cuello en ${avatar.name} debe ser >= 40°`,
      ).toBeGreaterThanOrEqual(40);
    }
  });

  it('estiramiento_mundo cumple zancada larga, mano interna en suelo, rotación >= 45° y mirada siguiendo mano', () => {
    assertExerciseRegisteredAndAligned('estiramiento_mundo');
    assertExercisePassesBothAvatars('estiramiento_mundo');
  });

  it('sentadilla_aire (normal + tempo_3_1_1) cumple §9 en ambos avatares y error rodillas_valgo', () => {
    assertExerciseRegisteredAndAligned('sentadilla_aire');
    assertExercisePassesBothAvatars('sentadilla_aire');
    assertFaultsTriggerViolations('sentadilla_aire', {
      rodillas_valgo: /rodilla_sobre_2o_3er_dedo/i,
    });
  });

  it('retraccion_escapular cumple abducción horizontal 0 -> ~90°, codos 0-10° y retracción escapular >= 1.5 cm', () => {
    assertExerciseRegisteredAndAligned('retraccion_escapular');
    assertExercisePassesBothAvatars('retraccion_escapular');

    const def = getExerciseDefinition('retraccion_escapular')!;
    for (const avatar of BOTH_AVATARS) {
      const report = validateExerciseBiomechanics(def, avatar.skeleton, {
        minFramesPerCycle: 240,
      });
      const shZs = report.run.samples.map((s) => s.frame.boneWorldPositions.leftUpperArm[2]);
      const retractionCm = (Math.max(...shZs) - Math.min(...shZs)) * 100;
      expect(
        retractionCm,
        `Retracción escapular en ${avatar.name} debe ser >= 1.5 cm`,
      ).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('caminata_energica cumple ~120 ppm, contacto continuo sin vuelo y braceo opuesto en ambos avatares', () => {
    assertExerciseRegisteredAndAligned('caminata_energica');
    assertExercisePassesBothAvatars('caminata_energica');
  });

  it('balanceo_pierna (variantes frontal y lateral con pared) cumple §9 en ambos avatares', () => {
    assertExerciseRegisteredAndAligned('balanceo_pierna');
    assertExercisePassesBothAvatars('balanceo_pierna');
  });

  it('zancada_dinamica cumple alternancia adelante, rodilla 70-90° y vuelta a bipedestación en ambos avatares', () => {
    assertExerciseRegisteredAndAligned('zancada_dinamica');
    assertExercisePassesBothAvatars('zancada_dinamica');
  });

  it('skipping_bajo cumple cadera 30-50°, contacto de antepié y codos ~90° en ambos avatares', () => {
    assertExerciseRegisteredAndAligned('skipping_bajo');
    assertExercisePassesBothAvatars('skipping_bajo');
  });
});
