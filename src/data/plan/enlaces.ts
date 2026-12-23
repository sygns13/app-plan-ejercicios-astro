export type ExerciseCategory =
  'pierna' | 'torso' | 'brazos' | 'core' | 'running' | 'movilidad' | 'estiramiento';

export type ExerciseContext = 'F' | 'CF' | 'CR' | 'VC' | 'H' | 'R';

export type ExerciseOrigin = 'legacy' | 'doc04' | 'viernes';

export interface ExerciseCatalogItem {
  id: ExerciseId;
  order: number;
  name: string;
  category: ExerciseCategory;
  contexts: readonly ExerciseContext[];
  origin: ExerciseOrigin;
  variants?: readonly string[];
}

export const EXERCISE_IDS = [
  // 1–18: legacy (motor_3d_ejercicios.js)
  'sentadilla_copa',
  'peso_muerto_rumano',
  'zancada_atras',
  'puente_gluteo',
  'elevacion_talones',
  'floor_press',
  'flexiones',
  'press_militar',
  'elevaciones_laterales',
  'remo_barra',
  'remo_un_brazo',
  'curl_barra_z',
  'press_frances_barra_z',
  'rodillo_abdominal',
  'dead_bug',
  'running_plano',
  'running_subida',
  'running_bajada',
  // 19–34: calentamiento, vuelta a la calma y hotel (doc 04)
  'movilidad_articular',
  'gato_camello',
  'estiramiento_mundo',
  'sentadilla_aire',
  'retraccion_escapular',
  'caminata_energica',
  'balanceo_pierna',
  'zancada_dinamica',
  'skipping_bajo',
  'estiramiento_gemelos',
  'estiramiento_psoas',
  'estiramiento_isquios',
  'estiramiento_figura4',
  'estiramiento_pectoral',
  'plancha_frontal',
  'plancha_lateral',
  // 35–38: ampliación del Viernes aprobada en Puerta F0 (paridad.md §3B)
  'peso_muerto_rumano_mancuernas',
  'split_squat',
  'remo_barra_supino',
  'curl_martillo',
] as const;

export type ExerciseId = (typeof EXERCISE_IDS)[number];

const EXERCISE_ID_SET: ReadonlySet<string> = new Set(EXERCISE_IDS);

export function isExerciseId(value: string): value is ExerciseId {
  return EXERCISE_ID_SET.has(value);
}

export function getExerciseUrl(id: ExerciseId, variant?: string): string {
  const base = `/ejercicios/${id}`;
  return variant ? `${base}?variante=${encodeURIComponent(variant)}` : base;
}

export const EXERCISE_CATALOG: readonly ExerciseCatalogItem[] = [
  {
    id: 'sentadilla_copa',
    order: 1,
    name: 'Sentadilla Copa',
    category: 'pierna',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'peso_muerto_rumano',
    order: 2,
    name: 'Peso Muerto Rumano (barra)',
    category: 'pierna',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'zancada_atras',
    order: 3,
    name: 'Zancadas Atrás',
    category: 'pierna',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'puente_gluteo',
    order: 4,
    name: 'Puente de Glúteo',
    category: 'pierna',
    contexts: ['F', 'CF', 'H'],
    origin: 'legacy',
    variants: ['barra', 'sin_peso', 'una_pierna'],
  },
  {
    id: 'elevacion_talones',
    order: 5,
    name: 'Elevación de Talones',
    category: 'pierna',
    contexts: ['F', 'CR', 'H'],
    origin: 'legacy',
    variants: ['una_pierna_mancuerna', 'bilateral_dinamica', 'bilateral_lenta'],
  },
  {
    id: 'floor_press',
    order: 6,
    name: 'Floor Press',
    category: 'torso',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'flexiones',
    order: 7,
    name: 'Flexiones',
    category: 'torso',
    contexts: ['F', 'H'],
    origin: 'legacy',
    variants: ['suelo', 'rodillas', 'inclinadas'],
  },
  {
    id: 'press_militar',
    order: 8,
    name: 'Press Militar de pie',
    category: 'torso',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'elevaciones_laterales',
    order: 9,
    name: 'Elevaciones Laterales',
    category: 'torso',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'remo_barra',
    order: 10,
    name: 'Remo con Barra',
    category: 'torso',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'remo_un_brazo',
    order: 11,
    name: 'Remo a 1 Brazo',
    category: 'torso',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'curl_barra_z',
    order: 12,
    name: 'Curl Bíceps Barra Z',
    category: 'brazos',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'press_frances_barra_z',
    order: 13,
    name: 'Press Francés Barra Z',
    category: 'brazos',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'rodillo_abdominal',
    order: 14,
    name: 'Rodillo Abdominal',
    category: 'core',
    contexts: ['F'],
    origin: 'legacy',
    variants: ['f1_parcial', 'f2_75', 'f3_completo'],
  },
  {
    id: 'dead_bug',
    order: 15,
    name: 'Dead Bug',
    category: 'core',
    contexts: ['F'],
    origin: 'legacy',
  },
  {
    id: 'running_plano',
    order: 16,
    name: 'Running en Plano',
    category: 'running',
    contexts: ['R'],
    origin: 'legacy',
  },
  {
    id: 'running_subida',
    order: 17,
    name: 'Subida en Montaña',
    category: 'running',
    contexts: ['R'],
    origin: 'legacy',
    variants: ['trote', 'power_hiking'],
  },
  {
    id: 'running_bajada',
    order: 18,
    name: 'Bajada Controlada',
    category: 'running',
    contexts: ['R'],
    origin: 'legacy',
  },
  {
    id: 'movilidad_articular',
    order: 19,
    name: 'Movilidad Articular (hombros, cadera, tobillos)',
    category: 'movilidad',
    contexts: ['CF'],
    origin: 'doc04',
    variants: ['secuencia_completa', 'hombros', 'cadera', 'tobillos'],
  },
  {
    id: 'gato_camello',
    order: 20,
    name: 'Gato-Camello',
    category: 'movilidad',
    contexts: ['CF', 'H'],
    origin: 'doc04',
  },
  {
    id: 'estiramiento_mundo',
    order: 21,
    name: 'Estiramiento del Mundo',
    category: 'movilidad',
    contexts: ['CF', 'H'],
    origin: 'doc04',
  },
  {
    id: 'sentadilla_aire',
    order: 22,
    name: 'Sentadilla al Aire',
    category: 'pierna',
    contexts: ['CF', 'H'],
    origin: 'doc04',
    variants: ['normal', 'tempo_3_1_1'],
  },
  {
    id: 'retraccion_escapular',
    order: 23,
    name: 'Retracción Escapular (pull-apart sin banda)',
    category: 'movilidad',
    contexts: ['CF'],
    origin: 'doc04',
  },
  {
    id: 'caminata_energica',
    order: 24,
    name: 'Caminata Enérgica',
    category: 'movilidad',
    contexts: ['CR'],
    origin: 'doc04',
  },
  {
    id: 'balanceo_pierna',
    order: 25,
    name: 'Balanceo de Pierna (con apoyo en pared)',
    category: 'movilidad',
    contexts: ['CR'],
    origin: 'doc04',
    variants: ['frontal', 'lateral'],
  },
  {
    id: 'zancada_dinamica',
    order: 26,
    name: 'Zancada Dinámica Corta',
    category: 'movilidad',
    contexts: ['CR'],
    origin: 'doc04',
  },
  {
    id: 'skipping_bajo',
    order: 27,
    name: 'Skipping Bajo',
    category: 'movilidad',
    contexts: ['CR'],
    origin: 'doc04',
  },
  {
    id: 'estiramiento_gemelos',
    order: 28,
    name: 'Gemelos y Sóleo en Pared',
    category: 'estiramiento',
    contexts: ['VC'],
    origin: 'doc04',
    variants: ['rodilla_extendida', 'rodilla_flexionada'],
  },
  {
    id: 'estiramiento_psoas',
    order: 29,
    name: 'Flexores de Cadera (rodilla en colchoneta)',
    category: 'estiramiento',
    contexts: ['VC'],
    origin: 'doc04',
  },
  {
    id: 'estiramiento_isquios',
    order: 30,
    name: 'Isquiotibiales (pie en escalón)',
    category: 'estiramiento',
    contexts: ['VC'],
    origin: 'doc04',
  },
  {
    id: 'estiramiento_figura4',
    order: 31,
    name: 'Glúteo / Piramidal "Figura 4"',
    category: 'estiramiento',
    contexts: ['VC'],
    origin: 'doc04',
  },
  {
    id: 'estiramiento_pectoral',
    order: 32,
    name: 'Pectoral en Marco de Puerta',
    category: 'estiramiento',
    contexts: ['VC'],
    origin: 'doc04',
  },
  {
    id: 'plancha_frontal',
    order: 33,
    name: 'Plancha Frontal',
    category: 'core',
    contexts: ['F', 'H'],
    origin: 'doc04',
  },
  {
    id: 'plancha_lateral',
    order: 34,
    name: 'Plancha Lateral',
    category: 'core',
    contexts: ['H'],
    origin: 'doc04',
    variants: ['izquierda', 'derecha'],
  },
  {
    id: 'peso_muerto_rumano_mancuernas',
    order: 35,
    name: 'Peso Muerto Rumano con Mancuernas',
    category: 'pierna',
    contexts: ['F'],
    origin: 'viernes',
  },
  {
    id: 'split_squat',
    order: 36,
    name: 'Sentadilla Estática (Split Squat)',
    category: 'pierna',
    contexts: ['F'],
    origin: 'viernes',
  },
  {
    id: 'remo_barra_supino',
    order: 37,
    name: 'Remo Inclinado Agarre Supino',
    category: 'torso',
    contexts: ['F'],
    origin: 'viernes',
  },
  {
    id: 'curl_martillo',
    order: 38,
    name: 'Curl Martillo',
    category: 'brazos',
    contexts: ['F'],
    origin: 'viernes',
  },
] as const;

export const GUIDE_SLUGS = [
  '01-plan-12-semanas',
  '02-rutinas-fuerza-y-ejercicios',
  '03-plan-running-y-montana',
  '04-calentamiento-movilidad-y-viaje',
  '05-nutricion-recuperacion-validacion',
] as const;

export type GuideSlug = (typeof GUIDE_SLUGS)[number];

export interface GuideNavItem {
  slug: GuideSlug;
  order: number;
  shortTitle: string;
  icon: string;
}

export const GUIDE_NAV_ITEMS: readonly GuideNavItem[] = [
  { slug: '01-plan-12-semanas', order: 1, shortTitle: '01 · Plan 12 Semanas', icon: '📅' },
  {
    slug: '02-rutinas-fuerza-y-ejercicios',
    order: 2,
    shortTitle: '02 · Rutinas Fuerza',
    icon: '🏋️',
  },
  { slug: '03-plan-running-y-montana', order: 3, shortTitle: '03 · Running y Montaña', icon: '🏃' },
  {
    slug: '04-calentamiento-movilidad-y-viaje',
    order: 4,
    shortTitle: '04 · Movilidad y Viaje',
    icon: '🧘',
  },
  {
    slug: '05-nutricion-recuperacion-validacion',
    order: 5,
    shortTitle: '05 · Nutrición y Validación',
    icon: '🥗',
  },
];
