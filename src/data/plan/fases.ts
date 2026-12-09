import type { PhaseNumber } from './cargas';

export interface PhaseMeta {
  phase: PhaseNumber;
  label: string;
  shortLabel: string;
  weeksRange: string;
  rpe: string;
  summary: string;
  strengthRep: string;
  runWedA: readonly string[];
  runWedB: readonly string[];
  thuA: readonly string[];
  thuB: readonly string[];
  sat: readonly string[];
}

/**
 * Transcripción literal de `phaseMeta` de `guia_visual_interactiva.html` (L904–L947),
 * reemplazando `<a class="ex-link" onclick="openStudio('...')">` por sintaxis segura
 * `[[id|texto]]` (lib/textoEnriquecido.ts) e incluyendo enlaces de Jueves Sem B
 * acordados en Puerta F0 (paridad.md §5.3).
 */
export const PHASE_META: Readonly<Record<PhaseNumber, PhaseMeta>> = {
  1: {
    phase: 1,
    label: 'Fase 1 (Sem 1-4: Base)',
    shortLabel: 'Fase 1 · Base',
    weeksRange: 'Sem 1-4',
    rpe: 'RPE 6.5-7',
    summary:
      'Fase 1 (Sem 1-4): 3 series × 10-12 reps (RPE 6.5-7) • Cargas iniciales (2-5 kg y combinaciones) • Running método CaCo.',
    strengthRep: '3×10-12 (RPE 7)',
    runWedA: [
      'Método CaCo en calle plana (3000m): 24-30 min totales',
      'Sem 1: 6×(2m trote + 2m caminar) → Sem 4: 4×(6m trote + 1.5m caminar)',
      'Ritmo conversacional (Zona 2) — [[running_plano|Ver 3D Plano]]',
    ],
    runWedB: [
      '🌊 CaCo fluido en la Costa (0 msnm): 24-30 min',
      'Aprovecha el aire cómodo para pasos cortos y cadencia ligera',
      '¡No aceleres de más para cuidar rodillas! — [[running_plano|Ver 3D Plano]]',
    ],
    thuA: [
      '15 min de movilidad dinámica + estiramiento suave',
      'Opcional: caminata tranquila de 25-30 min',
    ],
    thuB: [
      '🧳 Rutina Express de Hotel (15-20 min sin equipo)',
      '[[gato_camello|Gato-Camello]], [[sentadilla_aire|Sentadillas 3-1-1]], [[flexiones|Flexiones]] y [[dead_bug|Dead Bug]]',
      'Regreso a la sierra: agua y 7-8 h de sueño',
    ],
    sat: [
      'CaCo suave en calle (24-28 min) o caminata rápida 45-50 min en base de montaña (Sem 3-4)',
      'Aún NO correr la montaña de +400 m (protección articular)',
    ],
  },
  2: {
    phase: 2,
    label: 'Fase 2 (Sem 5-8: Construcción)',
    shortLabel: 'Fase 2 · Construcción',
    weeksRange: 'Sem 5-8',
    rpe: 'RPE 7.5-8',
    summary:
      'Fase 2 (Sem 5-8): 3-4 series × 8-12 reps (RPE 7.5-8) • Progresión +1 a +2 kg • Trote continuo + cuestas y +150-250 m D+.',
    strengthRep: '3-4×8-12 (RPE 7.5-8)',
    runWedA: [
      'Trote continuo en calle (3000m): 25 a 35 min en Zona 2 (RPE 7)',
      '[[running_plano|Ver simulación 3D de cadencia]]',
    ],
    runWedB: [
      '🌊 Costa (0 msnm): 30-35 min trote fluido Zona 2 + 4 rectas de 15 s',
      'Hidrátate con agua + electrolitos — [[running_plano|Ver 3D Plano]]',
    ],
    thuA: [
      'Descanso activo / movilidad 15 min',
      'Opcional desde Sem 6: trote regenerativo muy suave 20 min (RPE 6)',
    ],
    thuB: [
      '🌊 Opcional en Costa: 20 min trote muy suave temprano o Rutina Express de Hotel (15 min)',
      'Prioriza descanso al volver a 3000 msnm',
    ],
    sat: [
      'Sem 5 y 7: Fondo 30-35 min con cuestas controladas (6×45 s)',
      'Sem 6 y 8: Montaña (+150 a +250 m D+) — [[running_subida|Ver 3D Subida]] · [[running_bajada|Ver 3D Bajada]]',
    ],
  },
  3: {
    phase: 3,
    label: 'Fase 3 (Sem 9-12: Montaña +400m)',
    shortLabel: 'Fase 3 · Montaña +400m',
    weeksRange: 'Sem 9-12',
    rpe: 'RPE 8-8.5',
    summary:
      'Fase 3 (Sem 9-12): 4 series × 6-10 reps en básicos (RPE 8-8.5) • 3 días de running y retorno completo a +400 m D+.',
    strengthRep: '4×6-10 básicos / 3×10-15 acc (RPE 8)',
    runWedA: [
      'Fartlek suave en calle (3000m): 40 min totales',
      '10m suave + 5-6×(2-3m ágil RPE 8 / 2m suave) + 5m suave',
    ],
    runWedB: [
      '🌊 Costa (0 msnm): 35-40 min aeróbico progresivo (25m RPE 7 + 15m RPE 7.5-8)',
      'Disfruta la fluidez y la mejora en cadencia',
    ],
    thuA: ['25 min trote regenerativo muy suave (RPE 6) + movilidad'],
    thuB: ['🌊 20-25 min trote suave en costa o Movilidad en hotel si el viaje fue pesado'],
    sat: [
      '⛰️ MONTAÑA (+300 a +400 m D+): Power-hiking en rampas duras y trote en descansos',
      '[[running_subida|Ver 3D Subida]] · [[running_bajada|Ver 3D Bajada controlada]]',
    ],
  },
};

export const PHASE_LIST: readonly PhaseMeta[] = [PHASE_META[1], PHASE_META[2], PHASE_META[3]];
