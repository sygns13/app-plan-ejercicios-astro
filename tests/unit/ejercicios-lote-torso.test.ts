import { describe, it } from 'vitest';
import {
  assertExercisePassesBothAvatars,
  assertExerciseRegisteredAndAligned,
  assertFaultsTriggerViolations,
} from './_exerciseTestHelper';

describe(
  'T8.2 — Lote torso (7 ejercicios: 6 legacy/variantes + 1 Viernes)',
  { timeout: 30000 },
  () => {
    it('floor_press cumple alineación, §9 en ambos avatares (>= 240 cuadros) y 2 errores', () => {
      assertExerciseRegisteredAndAligned('floor_press');
      assertExercisePassesBothAvatars('floor_press');
      assertFaultsTriggerViolations('floor_press', {
        codos_abiertos_90: /shoulderAbduction/i,
        rebote_codo_suelo: /codos_apoyan_colchoneta_abajo|ground/i,
      });
    });

    it('flexiones (3 variantes: suelo, rodillas, inclinadas) cumple §9 en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('flexiones');
      assertExercisePassesBothAvatars('flexiones');
      assertFaultsTriggerViolations('flexiones', {
        cadera_hundida: /cuerpo_recto_hombro_cadera_apoyo/i,
        codos_abiertos: /shoulderAbduction/i,
      });
    });

    it('press_militar cumple alineación, §9 en ambos avatares (>= 240 cuadros) y 2 errores', () => {
      assertExerciseRegisteredAndAligned('press_militar');
      assertExercisePassesBothAvatars('press_militar');
      assertFaultsTriggerViolations('press_militar', {
        arqueo_lumbar: /spineFlexionSum/i,
        empuje_adelante: /mancuernas_sobre_mediopie_arriba/i,
      });
    });

    it('elevaciones_laterales cumple alineación, §9 en ambos avatares y error impulso_tronco', () => {
      assertExerciseRegisteredAndAligned('elevaciones_laterales');
      assertExercisePassesBothAvatars('elevaciones_laterales');
      assertFaultsTriggerViolations('elevaciones_laterales', {
        impulso_tronco: /trunkFromVertical|scapularElevation/i,
      });
    });

    it('remo_barra cumple alineación, §9 en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('remo_barra');
      assertExercisePassesBothAvatars('remo_barra');
      assertFaultsTriggerViolations('remo_barra', {
        tiron_lumbar: /trunkFromVertical/i,
        espalda_redondeada: /spineFlexionSum/i,
      });
    });

    it('remo_un_brazo cumple alineación, §9 (lados alternos) en ambos avatares y error rotacion_tronco', () => {
      assertExerciseRegisteredAndAligned('remo_un_brazo');
      assertExercisePassesBothAvatars('remo_un_brazo');
      assertFaultsTriggerViolations('remo_un_brazo', {
        rotacion_tronco: /trunkRotation/i,
      });
    });

    it('remo_barra_supino (Viernes P-077) cumple criterios confirmados en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('remo_barra_supino');
      assertExercisePassesBothAvatars('remo_barra_supino');
      assertFaultsTriggerViolations('remo_barra_supino', {
        tiron_lumbar: /trunkFromVertical/i,
        espalda_redondeada: /spineFlexionSum/i,
      });
    });
  },
);
