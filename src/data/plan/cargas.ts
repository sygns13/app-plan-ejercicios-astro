import type { ExerciseId } from './enlaces';

export type PhaseNumber = 1 | 2 | 3;

export type PhaseLoads = Readonly<Record<PhaseNumber, string>>;

/**
 * Fuente única de verdad para cargas por ejercicio y fase (RF-CON-03).
 *
 * Incluye los 18 ejercicios legacy (motor_3d_ejercicios.js), los 16 ejercicios de
 * calentamiento / vuelta a la calma / hotel (04_calentamiento_movilidad_y_viaje.md)
 * y los 4 ejercicios del Viernes aprobados en Puerta F0/F1.
 */
export const LOADS_BY_EXERCISE: Readonly<Record<ExerciseId, PhaseLoads>> = {
  // 1–18: legacy
  sentadilla_copa: {
    1: '10-12 kg',
    2: '13-16 kg',
    3: '16-20+ kg',
  },
  peso_muerto_rumano: {
    1: '20-25 kg total',
    2: '26-34 kg total',
    3: '32-45 kg total',
  },
  zancada_atras: {
    1: '4-6 kg c/u',
    2: '7-10 kg c/u',
    3: '10-14 kg c/u',
  },
  puente_gluteo: {
    1: '20-25 kg total',
    2: '28-35 kg total',
    3: '35-45+ kg total',
  },
  // Acuerdo Puerta F0: valores numéricos unificados
  elevacion_talones: {
    1: '0-4 kg',
    2: '5-8 kg',
    3: '8-12 kg',
  },
  floor_press: {
    1: '8-10 kg c/u',
    2: '11-14 kg c/u',
    3: '14-18 kg c/u',
  },
  flexiones: {
    1: 'Inclinadas / Rodillas',
    2: 'Suelo 3×8-12',
    3: 'Suelo tempo 3-1-1',
  },
  press_militar: {
    1: '5-7 kg c/u',
    2: '8-10 kg c/u',
    3: '10-13 kg c/u',
  },
  elevaciones_laterales: {
    1: '2-3 kg c/u',
    2: '4-5 kg c/u',
    3: '5-7 kg c/u',
  },
  remo_barra: {
    1: '18-22 kg total',
    2: '23-30 kg total',
    3: '28-38 kg total',
  },
  remo_un_brazo: {
    1: '8-10 kg',
    2: '11-14 kg',
    3: '14-18 kg',
  },
  curl_barra_z: {
    1: '12-16 kg total',
    2: '16-21 kg total',
    3: '20-26 kg total',
  },
  press_frances_barra_z: {
    1: '10-14 kg total',
    2: '14-19 kg total',
    3: '18-24 kg total',
  },
  rodillo_abdominal: {
    1: 'Tope pared (parcial)',
    2: 'Recorrido 75%',
    3: 'Recorrido completo',
  },
  dead_bug: {
    1: 'Peso corporal',
    2: 'Lento 3 s c/lado',
    3: 'Con mancuerna 2-4 kg',
  },
  running_plano: {
    1: 'Método CaCo (Z2)',
    2: 'Continuo 25-35m',
    3: 'Fartlek / Progresivo',
  },
  running_subida: {
    1: 'Solo caminata suave',
    2: '+150 a +250m D+',
    3: 'Meta +400m D+',
  },
  running_bajada: {
    1: 'Bajar caminando',
    2: 'Trote muy suave',
    3: 'Bajada técnica fluida',
  },

  // 19–34: movilidad, calentamiento, vuelta a la calma y hotel (sin carga externa)
  movilidad_articular: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  gato_camello: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_mundo: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  sentadilla_aire: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  retraccion_escapular: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  caminata_energica: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  balanceo_pierna: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  zancada_dinamica: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  skipping_bajo: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_gemelos: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_psoas: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_isquios: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_figura4: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  estiramiento_pectoral: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  plancha_frontal: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },
  plancha_lateral: { 1: 'Peso corporal', 2: 'Peso corporal', 3: 'Peso corporal' },

  // 35–38: ejercicios del Viernes aprobados en Puerta F0 y Puerta F1
  peso_muerto_rumano_mancuernas: {
    1: '8-10 kg c/u',
    2: '11-14 kg c/u',
    3: '14-18 kg c/u',
  },
  split_squat: {
    1: '4-6 kg c/u',
    2: '7-10 kg c/u',
    3: '10-14 kg c/u',
  },
  remo_barra_supino: {
    1: '16-20 kg total',
    2: '26-36 kg total',
    3: '26-36 kg total',
  },
  curl_martillo: {
    1: '5-7 kg c/u',
    2: '7-9 kg c/u',
    3: '9-12 kg c/u',
  },
};

export function getLoad(id: ExerciseId, phase: PhaseNumber): string {
  return LOADS_BY_EXERCISE[id][phase];
}

export interface LoadRangeOptions {
  /** Si es true, omite el sufijo compartido (" kg total", " kg c/u", " total") en el extremo inicial para replicar el formato conciso de las tablas legacy. */
  compact?: boolean;
  /** Omite " total" del extremo inicial pero mantiene " kg" (ej. "20-25 kg → 32-45 kg total"). */
  compactUnit?: 'none' | 'suffix' | 'full';
}

const SHARED_SUFFIXES = [' kg total', ' kg c/u', ' total', ' c/u'] as const;

export function formatLoadRange(
  id: ExerciseId,
  from: PhaseNumber = 1,
  to: PhaseNumber = 3,
  options: LoadRangeOptions = {},
): string {
  const start = LOADS_BY_EXERCISE[id][from];
  const end = LOADS_BY_EXERCISE[id][to];

  if (from === to || start === end) {
    return start;
  }

  const mode = options.compactUnit ?? (options.compact ? 'suffix' : 'none');

  if (mode === 'full') {
    for (const suffix of SHARED_SUFFIXES) {
      if (start.endsWith(suffix) && end.endsWith(suffix)) {
        return `${start.slice(0, -suffix.length)} → ${end}`;
      }
    }
  } else if (mode === 'suffix') {
    for (const suffix of [' total', ' c/u'] as const) {
      if (start.endsWith(suffix) && end.endsWith(suffix)) {
        return `${start.slice(0, -suffix.length)} → ${end}`;
      }
    }
  }

  return `${start} → ${end}`;
}
