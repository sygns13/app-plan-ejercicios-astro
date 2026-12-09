import type { PhaseNumber } from './cargas';
import type { WeekCycleType, WeekNumber } from './semanas';

export interface RunningWeekPlan {
  week: WeekNumber;
  phase: PhaseNumber;
  cycle: WeekCycleType;
  wednesday: string;
  thursday: string;
  saturday: string;
}

/**
 * Progresión semana a semana (12 semanas) de `03_plan_running_y_montana.md`.
 */
export const RUNNING_WEEKS: readonly RunningWeekPlan[] = [
  {
    week: 1,
    phase: 1,
    cycle: 'A',
    wednesday: 'CaCo: 6 × (2 min trote suave RPE 6-7 + 2 min caminar rápido) — Total 24 min',
    thursday: 'Descanso activo / Movilidad',
    saturday: 'CaCo: 7 × (2 min trote suave + 2 min caminar) — Total 28 min',
  },
  {
    week: 2,
    phase: 1,
    cycle: 'A',
    wednesday: 'CaCo: 6 × (3 min trote suave + 2 min caminar) — Total 30 min',
    thursday: 'Descanso activo / Movilidad',
    saturday: 'CaCo: 6 × (3 min trote + 1.5 min caminar) — Total 27 min',
  },
  {
    week: 3,
    phase: 1,
    cycle: 'A',
    wednesday: 'CaCo: 5 × (4 min trote suave + 1.5 min caminar) — Total 27.5 min',
    thursday: 'Descanso activo / Movilidad',
    saturday:
      'CaCo: 5 × (5 min trote + 1.5 min caminar) — o Caminata rápida 50 min en base de montaña',
  },
  {
    week: 4,
    phase: 1,
    cycle: 'A',
    wednesday: 'CaCo: 4 × (6 min trote suave + 1.5 min caminar) — Total 30 min',
    thursday: 'Descanso activo / Movilidad',
    saturday: 'Prueba suave: 2 × (10 min trote continuo RPE 6-7 + 2 min caminar) — Total 24 min',
  },
  {
    week: 5,
    phase: 2,
    cycle: 'A',
    wednesday: 'Trote continuo: 25 min suaves (RPE 7)',
    thursday: 'Movilidad / Descanso',
    saturday:
      'Fondo + Cuestas suaves calle: 30 min (trote suave en plano, camina rápido si la cuesta es empinada)',
  },
  {
    week: 6,
    phase: 2,
    cycle: 'B',
    wednesday:
      '🌊 Costa (0 m): 30 min trote fluido Zona 2 + 4 rectas de 15 s rápidas-controladas (rec 45 s caminando)',
    thursday: 'Opcional Costa: 20 min trote muy suave o caminata 30 min',
    saturday:
      'Primer contacto Montaña: Subir ~150-200 m D+ en power-hiking + trote suave en tramos llanos; bajar caminando rápido/trote muy suave (~45 min total)',
  },
  {
    week: 7,
    phase: 2,
    cycle: 'A',
    wednesday: 'Trote continuo: 35 min suaves en calle (RPE 7)',
    thursday: 'Opcional: 20 min muy suaves RPE 6',
    saturday:
      'Cuestas en calle: 15 min trote plano + 6 × 45 s subida moderada (bajar caminando) + 10 min suave',
  },
  {
    week: 8,
    phase: 2,
    cycle: 'B',
    wednesday:
      '🌊 Costa (0 m): 35 min cómodos con foco en cadencia ligera (descarga suave de impacto)',
    thursday: 'Opcional Costa: Movilidad 15 min (descanso antes de Fase 3)',
    saturday:
      'Montaña Progresiva: Subir ~250 m D+ combinando power-hiking y trote suave; bajada controlada (~50-55 min total)',
  },
  {
    week: 9,
    phase: 3,
    cycle: 'A',
    wednesday:
      'Fartlek suave (calle): 10 min suave + 6 × (2 min ritmo ágil RPE 8 / 2 min trote suave) + 6 min suave (40 min)',
    thursday: '25 min trote muy suave RPE 6 (o movilidad si hay fatiga)',
    saturday:
      'Montaña: Subir ~300-350 m D+ (power-hiking en rampas, trote en descansos) + bajada técnica controlada (~60 min)',
  },
  {
    week: 10,
    phase: 3,
    cycle: 'B',
    wednesday:
      '🌊 Costa (0 m): 40 min aeróbico progresivo (primeros 25 min suaves RPE 7, últimos 15 min ritmo alegre controlado RPE 7.5-8)',
    thursday: 'Viaje: 20-25 min trote muy suave en costa o Movilidad en hotel',
    saturday:
      'Fondo ondulado calle (descarga montaña): 45 min trote continuo en calles con pendientes moderadas (RPE 7)',
  },
  {
    week: 11,
    phase: 3,
    cycle: 'A',
    wednesday:
      'Fartlek controlado: 10 min suave + 5 × (3 min RPE 8 / 2 min suave) + 5 min suave (40 min)',
    thursday: '25 min trote regenerativo RPE 6',
    saturday:
      '⛰️ META MONTAÑA COMPLETA (+400 m D+): Subida completa gestionando esfuerzo (RPE 7.5-8.5, power-hiking en zonas duras) + bajada técnica muy controlada',
  },
  {
    week: 12,
    phase: 3,
    cycle: 'B',
    wednesday:
      '🌊 Costa (0 m — Test de fluidez): 35-40 min rodando cómodo y disfrutando cuánto ha bajado tu esfuerzo percibido',
    thursday: 'Movilidad y estiramiento suave',
    saturday:
      '⛰️ Consolidación (+400 m D+ o 8-10 km mixtos): Sesión disfrutable para evaluar progreso antes de tu revisión profesional para el siguiente ciclo',
  },
];

export function getRunningWeek(week: WeekNumber): RunningWeekPlan {
  return RUNNING_WEEKS[week - 1]!;
}
