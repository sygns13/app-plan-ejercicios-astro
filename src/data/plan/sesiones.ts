import { getLoad } from './cargas';
import { PHASE_META } from './fases';
import { getPhaseForWeek } from './semanas';
import type { WeekCycleType, WeekNumber } from './semanas';

export type SessionDayId = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab';

export type SessionCardType = 'strength-day' | 'run-day' | 'coast-day' | 'rest-day';

export type SessionTagVariant = 'tag-sierra' | 'tag-costa' | 'tag-montana';

export interface SessionCardData {
  id: SessionDayId;
  day: string;
  type: SessionCardType;
  tag: string;
  tagClass: SessionTagVariant;
  title: string;
  /** Ítems con sintaxis segura `[[id|texto]]` para enlazar a `/ejercicios/<id>`. */
  items: readonly string[];
  meta: string;
}

export const SESSION_DAY_IDS: readonly SessionDayId[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

/**
 * Replica literalmente `getScheduleData()` de `guia_visual_interactiva.html` (L949–L1020),
 * leyendo cargas desde `cargas.ts` (RF-CON-03) y enlazando ejercicios mediante `[[id|texto]]`
 * (incluyendo las 4 simulaciones del Viernes y Plancha Frontal aprobadas en Puerta F0).
 */
export function getSesiones(semana: WeekNumber, tipo: WeekCycleType): SessionCardData[] {
  const phase = getPhaseForWeek(semana);
  const p = PHASE_META[phase];
  const isCosta = tipo === 'B';

  return [
    {
      id: 'lun',
      day: 'Lunes',
      type: 'strength-day',
      tag: 'Casa • 3000 m',
      tagClass: 'tag-sierra',
      title: '🏋️ Fuerza 1: Tren Inferior + Core',
      items: [
        `[[sentadilla_copa|Sentadilla Copa]] (${getLoad('sentadilla_copa', phase)}) — ${p.strengthRep}`,
        `[[peso_muerto_rumano|Peso Muerto Rumano]] (${getLoad('peso_muerto_rumano', phase)}) — ${p.strengthRep}`,
        `[[zancada_atras|Zancadas Atrás]] (${getLoad('zancada_atras', phase)}) — 3×8-12 c/pierna`,
        `[[puente_gluteo|Puente de Glúteo]] (${getLoad('puente_gluteo', phase)}) — 3×12-15`,
        `[[elevacion_talones|Elevación Talones 1P]] (${getLoad('elevacion_talones', phase)}) — 3×12-15`,
        `[[rodillo_abdominal|Rodillo Abdominal]] + [[dead_bug|Dead Bug]] — 3 series`,
      ],
      meta: '45-55 min • Piernas frescas',
    },
    {
      id: 'mar',
      day: 'Martes',
      type: 'strength-day',
      tag: 'Casa • 3000 m',
      tagClass: 'tag-sierra',
      title: '🏋️ Fuerza 2: Tren Superior Completo',
      items: [
        `[[floor_press|Floor Press]] (${getLoad('floor_press', phase)}) — ${p.strengthRep}`,
        `[[remo_barra|Remo con Barra]] (${getLoad('remo_barra', phase)}) — ${p.strengthRep}`,
        `[[press_militar|Press Militar]] (${getLoad('press_militar', phase)}) — 3×8-10`,
        `[[remo_un_brazo|Remo a 1 Brazo]] (${getLoad('remo_un_brazo', phase)}) — 3×10-12`,
        `[[flexiones|Flexiones en Colchoneta]] — 3×RPE 7-8`,
        `[[elevaciones_laterales|Laterales]] (${getLoad('elevaciones_laterales', phase)}) + Barra Z [[curl_barra_z|Bíceps]] / [[press_frances_barra_z|Tríceps]]`,
      ],
      meta: '45-55 min • Piernas recuperan',
    },
    {
      id: 'mie',
      day: 'Miércoles',
      type: isCosta ? 'coast-day' : 'run-day',
      tag: isCosta ? '🌊 Viaje Costa • 0 m' : 'Calle Sierra • 3000 m',
      tagClass: isCosta ? 'tag-costa' : 'tag-sierra',
      title: isCosta ? '🌊 Running 1 (Nivel del Mar)' : '🏃 Running 1 (Base / Técnica)',
      items: isCosta ? p.runWedB : p.runWedA,
      meta: '48h tras piernas • Sin pesas',
    },
    {
      id: 'jue',
      day: 'Jueves',
      type: isCosta ? 'coast-day' : 'rest-day',
      tag: isCosta ? '🧳 Costa → Retorno' : 'Casa • 3000 m',
      tagClass: isCosta ? 'tag-costa' : 'tag-sierra',
      title: isCosta ? '🧳 Descanso Activo / Hotel (Viaje)' : '🧘 Descanso Activo / Movilidad',
      items: isCosta ? p.thuB : p.thuA,
      meta: '15-25 min • Cero estrés de gym',
    },
    {
      id: 'vie',
      day: 'Viernes',
      type: 'strength-day',
      tag: 'Casa • 3000 m',
      tagClass: 'tag-sierra',
      title: '🏋️ Fuerza 3: Full Body + Barra Z + Rodillo',
      items: [
        `[[peso_muerto_rumano_mancuernas|Peso Muerto Rumano]] (${getLoad('peso_muerto_rumano_mancuernas', phase)}) — ${p.strengthRep}`,
        `[[zancada_atras|Zancadas]] / [[split_squat|Split Squat]] (${getLoad('split_squat', phase)}) — 3×8-10`,
        `[[floor_press|Floor Press]] (${getLoad('floor_press', phase)}) + [[remo_barra_supino|Remo]] (${getLoad('remo_barra_supino', phase)})`,
        `[[press_militar|Press Militar]] (${getLoad('press_militar', phase)}) — 3×10-12`,
        `[[curl_martillo|Martillo]] (${getLoad('curl_martillo', phase)}) + [[elevaciones_laterales|Laterales]] (${getLoad('elevaciones_laterales', phase)})`,
        `[[rodillo_abdominal|Rodillo Abdominal]] + [[plancha_frontal|Plancha]] — 3 rondas`,
      ],
      meta: '50 min • Frecuencia 2 global',
    },
    {
      id: 'sab',
      day: 'Sábado',
      type: 'run-day',
      tag: '⛰️ Sierra / Montaña',
      tagClass: 'tag-montana',
      title: '⛰️ Running 2: Fondo / Cuestas / Montaña',
      items: p.sat,
      meta: 'Calentar 10 min • Enfriar 5 min',
    },
  ];
}
