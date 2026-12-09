import type { PhaseNumber } from './cargas';

export type WeekNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type WeekCycleType = 'A' | 'B';

export interface DeloadInfo {
  title: string;
  strengthGuidance: string;
  runningGuidance: string;
  goal: string;
  physioNote: string;
}

export interface WeekMeta {
  week: WeekNumber;
  phase: PhaseNumber;
  defaultCycle: WeekCycleType;
  isDeload: boolean;
  deload?: DeloadInfo;
}

export const WEEK_NUMBERS: readonly WeekNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function getPhaseForWeek(week: number): PhaseNumber {
  if (week <= 4) return 1;
  if (week <= 8) return 2;
  return 3;
}

export function isDeloadWeek(week: number): boolean {
  return week === 4 || week === 8 || week === 12;
}

export const DELOAD_BY_WEEK: Readonly<Partial<Record<WeekNumber, DeloadInfo>>> = {
  4: {
    title: 'Semana 4 — Descarga programada (Deload · Fin Fase 1)',
    strengthGuidance:
      'Mantén los mismos pesos y ejercicios de la Semana 3, pero baja a 2 series por ejercicio (en vez de 3) con RPE 6.',
    runningGuidance:
      'Reduce volumen ~25-30%; solo trote suave conversacional en Zona 2 (sin cuestas).',
    goal: 'Consolidar adaptación tendinosa antes de subir cargas en Fase 2.',
    physioNote:
      'Ideal para agendar tu 1.ª descarga muscular con fisioterapeuta (Jueves o Domingo).',
  },
  8: {
    title: 'Semana 8 — Descarga programada (Deload · Fin Fase 2 / Viaje Costa)',
    strengthGuidance:
      'Baja a 2 series por ejercicio (en vez de 3-4) manteniendo los mismos pesos en RPE 6-6.5.',
    runningGuidance:
      'Miércoles 30-35 min suaves en costa; Sábado caminata rápida o trote suave sin cuestas duras.',
    goal: 'Llegar fresco y con rodillas limpias a la Fase 3 (Montaña +400 m D+).',
    physioNote: 'Ideal para tu 2.ª descarga muscular física antes de iniciar el bloque de montaña.',
  },
  12: {
    title: 'Semana 12 — Descarga y cierre del ciclo (Deload · Fin Fase 3)',
    strengthGuidance: '2-3 series controladas RPE 7 (sin buscar récords de peso).',
    runningGuidance:
      'Disfrutar fluidez en costa y salida controlada de cierre antes de tu evaluación profesional.',
    goal: 'Consolidar resultados y planificar el siguiente bloque.',
    physioNote:
      'Si no agendaste descarga el Domingo de Sem 11 tras los +400 m D+, haz tu 3.ª descarga el Jueves de Sem 12.',
  },
};

export const WEEKS: readonly WeekMeta[] = WEEK_NUMBERS.map((week) => {
  const phase = getPhaseForWeek(week);
  // Doc 01: Sem 1-4 en diciembre son Semana A; desde Sem 5 alternan A (impar) / B (par)
  const defaultCycle: WeekCycleType = week >= 5 && week % 2 === 0 ? 'B' : 'A';
  const deload = DELOAD_BY_WEEK[week];
  return {
    week,
    phase,
    defaultCycle,
    isDeload: deload !== undefined,
    ...(deload ? { deload } : {}),
  };
});

export function getWeekMeta(week: WeekNumber): WeekMeta {
  return WEEKS[week - 1]!;
}
