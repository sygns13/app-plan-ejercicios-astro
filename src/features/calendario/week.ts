import {
  getPhaseForWeek,
  getWeekMeta,
  type PhaseNumber,
  type WeekCycleType,
  type WeekNumber,
} from '@/data/plan';
import type { DiaRegistro } from '@/lib/db/schema/dominio';
import { isValidIsoDate } from '@/lib/fechas';

const MS_PER_DAY = 86_400_000;

const DAY_OFFSET_FROM_MONDAY: Readonly<Record<DiaRegistro, number>> = {
  lun: 0,
  mar: 1,
  mie: 2,
  jue: 3,
  vie: 4,
  sab: 5,
  dom: 6,
};

function parseIsoToUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function formatUtcMsToIso(utcMs: number): string {
  const dt = new Date(utcMs);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalIsoDate(date: Date = new Date()): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Devuelve el lunes (en ms UTC a las 00:00:00Z) de la semana calendario que contiene `isoDate`.
 */
export function getMondayUtcMs(isoDate: string): number {
  const utcMs = parseIsoToUtcMs(isoDate);
  const dayOfWeek = new Date(utcMs).getUTCDay(); // 0=Dom, 1=Lun, ..., 6=Sab
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return utcMs - daysSinceMonday * MS_PER_DAY;
}

export function getMondayIso(isoDate: string): string | null {
  if (!isValidIsoDate(isoDate)) {
    return null;
  }
  return formatUtcMsToIso(getMondayUtcMs(isoDate));
}

export interface PlanScheduleProfile {
  fechaInicioPlan: string | null | undefined;
  fechaPrimerViaje: string | null | undefined;
}

export interface CalculatedCurrentWeek {
  week: WeekNumber;
  phase: PhaseNumber;
  suggestedCycle: WeekCycleType;
  isPersonalized: boolean;
}

/**
 * Calcula el ciclo A/B sugerido para una semana mostrada (`week`) según design.md §6.1:
 * - Si no hay `fechaInicioPlan`, recurre al ciclo por defecto del plan (`getWeekMeta(week).defaultCycle`).
 * - Si hay `fechaInicioPlan` pero `fechaPrimerViaje` es nula → `'A'`.
 * - Si ambas fechas existen:
 *     d = (lunesSemanaMostrada - lunesPrimerViaje) / 7
 *     tipo = (d >= 0 && d % 2 === 0) ? 'B' : 'A'
 */
export function getSuggestedCycleForWeek(
  week: WeekNumber,
  profile: PlanScheduleProfile,
): WeekCycleType {
  const startDate = profile.fechaInicioPlan;
  if (!startDate || !isValidIsoDate(startDate)) {
    return getWeekMeta(week).defaultCycle;
  }

  const firstTripDate = profile.fechaPrimerViaje;
  if (!firstTripDate || !isValidIsoDate(firstTripDate)) {
    return 'A';
  }

  const mondayStartMs = getMondayUtcMs(startDate);
  const mondayDisplayedMs = mondayStartMs + (week - 1) * 7 * MS_PER_DAY;
  const mondayFirstTripMs = getMondayUtcMs(firstTripDate);

  const diffWeeks = Math.round((mondayDisplayedMs - mondayFirstTripMs) / (7 * MS_PER_DAY));
  return diffWeeks >= 0 && diffWeeks % 2 === 0 ? 'B' : 'A';
}

/**
 * Calcula la semana actual (1–12), fase derivada y ciclo sugerido (design.md §6.1 / RF-CAL-03).
 */
export function calculateCurrentPlanWeek(
  profile: PlanScheduleProfile,
  today: Date | string = new Date(),
): CalculatedCurrentWeek {
  const startDate = profile.fechaInicioPlan;
  if (!startDate || !isValidIsoDate(startDate)) {
    return {
      week: 1,
      phase: 1,
      suggestedCycle: 'A',
      isPersonalized: false,
    };
  }

  const todayIso = typeof today === 'string' ? today : toLocalIsoDate(today);
  const effectiveTodayIso = isValidIsoDate(todayIso) ? todayIso : toLocalIsoDate(new Date());

  const mondayStartMs = getMondayUtcMs(startDate);
  const todayUtcMs = parseIsoToUtcMs(effectiveTodayIso);

  const rawWeek = Math.floor((todayUtcMs - mondayStartMs) / (7 * MS_PER_DAY)) + 1;
  const clampedWeek = Math.min(12, Math.max(1, rawWeek)) as WeekNumber;

  return {
    week: clampedWeek,
    phase: getPhaseForWeek(clampedWeek),
    suggestedCycle: getSuggestedCycleForWeek(clampedWeek, profile),
    isPersonalized: true,
  };
}

/**
 * Calcula la fecha ISO (`YYYY-MM-DD`) correspondiente a un día concreto de una semana del plan,
 * cuando el usuario tiene configurada `fechaInicioPlan`.
 */
export function getDateForPlanSession(
  fechaInicioPlan: string | null | undefined,
  week: WeekNumber,
  day: DiaRegistro,
): string | null {
  if (!fechaInicioPlan || !isValidIsoDate(fechaInicioPlan)) {
    return null;
  }
  const mondayStartMs = getMondayUtcMs(fechaInicioPlan);
  const targetMs = mondayStartMs + ((week - 1) * 7 + DAY_OFFSET_FROM_MONDAY[day]) * MS_PER_DAY;
  return formatUtcMsToIso(targetMs);
}
