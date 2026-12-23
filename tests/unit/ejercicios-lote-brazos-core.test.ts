import { describe, it } from 'vitest';
import {
  assertExercisePassesBothAvatars,
  assertExerciseRegisteredAndAligned,
  assertFaultsTriggerViolations,
} from './_exerciseTestHelper';

describe(
  'T8.3 — Lote brazos y core (5 ejercicios: 4 legacy/variantes + 1 Viernes)',
  { timeout: 30000 },
  () => {
    it('curl_barra_z cumple alineación, §9 en ambos avatares (>= 240 cuadros) y error balanceo_tronco', () => {
      assertExerciseRegisteredAndAligned('curl_barra_z');
      assertExercisePassesBothAvatars('curl_barra_z');
      assertFaultsTriggerViolations('curl_barra_z', {
        balanceo_tronco: /trunkFromVertical/i,
      });
    });

    it('press_frances_barra_z cumple alineación, §9 en ambos avatares y error codos_abiertos', () => {
      assertExerciseRegisteredAndAligned('press_frances_barra_z');
      assertExercisePassesBothAvatars('press_frances_barra_z');
      assertFaultsTriggerViolations('press_frances_barra_z', {
        codos_abiertos: /codos_sin_abrirse/i,
      });
    });

    it('rodillo_abdominal (3 variantes f1_parcial/f2_75/f3_completo) cumple §9 en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('rodillo_abdominal');
      assertExercisePassesBothAvatars('rodillo_abdominal');
      assertFaultsTriggerViolations('rodillo_abdominal', {
        cadera_hundida_lumbar: /hombro_cadera_rodilla_en_linea_extendido|spineFlexionSum/i,
        cadera_atras_sin_extension: /hombro_cadera_rodilla_en_linea_extendido/i,
      });
    });

    it('dead_bug cumple alineación, §9 (lados alternos) en ambos avatares y error arco_lumbar', () => {
      assertExerciseRegisteredAndAligned('dead_bug');
      assertExercisePassesBothAvatars('dead_bug');
      assertFaultsTriggerViolations('dead_bug', {
        arco_lumbar: /pelvis_sin_rotar_ni_inclinar|spineFlexionSum/i,
      });
    });

    it('curl_martillo (Viernes P-078) cumple criterios confirmados en ambos avatares y error balanceo_tronco', () => {
      assertExerciseRegisteredAndAligned('curl_martillo');
      assertExercisePassesBothAvatars('curl_martillo');
      assertFaultsTriggerViolations('curl_martillo', {
        balanceo_tronco: /trunkFromVertical/i,
      });
    });
  },
);
