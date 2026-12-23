import { describe, it } from 'vitest';
import {
  assertExercisePassesBothAvatars,
  assertExerciseRegisteredAndAligned,
  assertFaultsTriggerViolations,
} from './_exerciseTestHelper';

describe(
  'T8.1 — Lote pierna (6 ejercicios: 4 legacy/variantes + 2 Viernes)',
  { timeout: 20000 },
  () => {
    it('peso_muerto_rumano cumple alineación, §9 en ambos avatares (>= 240 cuadros) y 2 errores', () => {
      assertExerciseRegisteredAndAligned('peso_muerto_rumano');
      assertExercisePassesBothAvatars('peso_muerto_rumano');
      assertFaultsTriggerViolations('peso_muerto_rumano', {
        espalda_redondeada: /spineFlexionSum/i,
        barra_alejada: /barra_pegada_piernas/i,
      });
    });

    it('zancada_atras cumple alineación, §9 (lados alternos) en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('zancada_atras');
      assertExercisePassesBothAvatars('zancada_atras');
      assertFaultsTriggerViolations('zancada_atras', {
        rodilla_delantera_valgo: /rodilla_delantera_alineada/i,
        rodilla_trasera_golpea: /rodilla_trasera_2_6_cm/i,
      });
    });

    it('puente_gluteo (3 variantes: barra, sin_peso, una_pierna) cumple §9 en ambos avatares y error lumbar', () => {
      assertExerciseRegisteredAndAligned('puente_gluteo');
      assertExercisePassesBothAvatars('puente_gluteo');
      assertFaultsTriggerViolations('puente_gluteo', {
        hiperextension_lumbar: /hombro_cadera_rodilla_en_linea|spineFlexionSum/i,
      });
    });

    it('elevacion_talones (3 variantes: 1 pierna, bilateral dinámica, bilateral lenta) cumple §9 y error', () => {
      assertExerciseRegisteredAndAligned('elevacion_talones');
      assertExercisePassesBothAvatars('elevacion_talones');
      assertFaultsTriggerViolations('elevacion_talones', {
        rebote_sin_control: /anklePlantarFlexion/i,
      });
    });

    it('peso_muerto_rumano_mancuernas (Viernes P-075) cumple criterios confirmados en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('peso_muerto_rumano_mancuernas');
      assertExercisePassesBothAvatars('peso_muerto_rumano_mancuernas');
      assertFaultsTriggerViolations('peso_muerto_rumano_mancuernas', {
        espalda_redondeada: /spineFlexionSum/i,
        mancuernas_alejadas: /mancuernas_pegadas_piernas/i,
      });
    });

    it('split_squat (Viernes P-076) cumple criterios confirmados en ambos avatares y 2 errores', () => {
      assertExerciseRegisteredAndAligned('split_squat');
      assertExercisePassesBothAvatars('split_squat');
      assertFaultsTriggerViolations('split_squat', {
        rodilla_delantera_valgo: /rodilla_delantera_alineada/i,
        talon_delantero_despegado: /contactFixed|trunkFromVertical/i,
      });
    });
  },
);
