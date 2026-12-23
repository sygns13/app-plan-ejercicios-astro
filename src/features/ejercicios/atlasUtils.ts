import type { PhaseLoads, PhaseNumber } from '@/data/plan/cargas';
import {
  getExerciseUrl,
  type ExerciseCategory,
  type ExerciseContext,
  type ExerciseId,
  type ExerciseOrigin,
} from '@/data/plan/enlaces';
import type { ExerciseVariantText } from './schema';

export type AtlasAvatarId = 'hombre' | 'mujer';
export type CategoryFilterValue = 'all' | ExerciseCategory;
export type ContextFilterValue = 'all' | ExerciseContext;

export interface AtlasExerciseItem {
  id: ExerciseId;
  orden: number;
  titulo: string;
  tituloCorto: string;
  categoria: ExerciseCategory;
  contextos: readonly ExerciseContext[];
  equipo: string;
  musculos: string;
  cue: string;
  cargas: PhaseLoads;
  variantes?: readonly ExerciseVariantText[];
  origen: ExerciseOrigin;
}

export interface AtlasFilterState {
  category: CategoryFilterValue;
  context: ContextFilterValue;
  query: string;
}

export interface AtlasPreviewPaths {
  stem: string;
  poster: string;
  webm: string;
  mp4: string;
}

export const ATLAS_CATEGORY_OPTIONS: readonly { value: CategoryFilterValue; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pierna', label: 'Pierna y Glúteo' },
  { value: 'torso', label: 'Torso y Espalda' },
  { value: 'brazos', label: 'Brazos Barra Z' },
  { value: 'core', label: 'Core y Rodillo' },
  { value: 'running', label: 'Running y Montaña' },
  { value: 'movilidad', label: 'Movilidad' },
  { value: 'estiramiento', label: 'Estiramiento' },
] as const;

export const ATLAS_CONTEXT_OPTIONS: readonly { value: ContextFilterValue; label: string }[] = [
  { value: 'all', label: 'Todos los contextos' },
  { value: 'F', label: 'Fuerza' },
  { value: 'CF', label: 'Calentamiento Fuerza' },
  { value: 'CR', label: 'Calentamiento Running' },
  { value: 'VC', label: 'Vuelta a la Calma' },
  { value: 'H', label: 'Rutina de Hotel' },
  { value: 'R', label: 'Running y Montaña' },
] as const;

export const ATLAS_CATEGORY_SHORT_LABELS: Readonly<Record<ExerciseCategory, string>> = {
  pierna: 'Pierna y Glúteo',
  torso: 'Torso y Espalda',
  brazos: 'Brazos',
  core: 'Core',
  running: 'Running',
  movilidad: 'Movilidad',
  estiramiento: 'Estiramiento',
};

export const ATLAS_PHASE_OPTIONS: readonly { value: PhaseNumber; label: string }[] = [
  { value: 1, label: 'Fase 1 (Sem 1-4)' },
  { value: 2, label: 'Fase 2 (Sem 5-8)' },
  { value: 3, label: 'Fase 3 (Sem 9-12)' },
] as const;

/**
 * Normaliza texto para búsqueda insensible a mayúsculas y tildes (`RF-ATL-04`).
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesQuery(item: AtlasExerciseItem, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const variantText = item.variantes?.map((v) => v.nombre).join(' ') ?? '';
  const haystack = normalizeSearchText(
    `${item.titulo} ${item.tituloCorto} ${item.equipo} ${item.musculos} ${item.cue} ${variantText}`,
  );
  return normalizedQuery
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

export function filterAtlasExercises(
  items: readonly AtlasExerciseItem[],
  filters: AtlasFilterState,
): AtlasExerciseItem[] {
  const normalizedQuery = normalizeSearchText(filters.query);

  return items.filter((item) => {
    if (filters.category !== 'all' && item.categoria !== filters.category) {
      return false;
    }
    if (filters.context !== 'all' && !item.contextos.includes(filters.context)) {
      return false;
    }
    return matchesQuery(item, normalizedQuery);
  });
}

export function computeCategoryCounts(
  items: readonly AtlasExerciseItem[],
  activeContext: ContextFilterValue,
  query: string,
): Record<CategoryFilterValue, number> {
  const counts: Record<CategoryFilterValue, number> = {
    all: 0,
    pierna: 0,
    torso: 0,
    brazos: 0,
    core: 0,
    running: 0,
    movilidad: 0,
    estiramiento: 0,
  };

  const normalizedQuery = normalizeSearchText(query);
  for (const item of items) {
    if (activeContext !== 'all' && !item.contextos.includes(activeContext)) continue;
    if (!matchesQuery(item, normalizedQuery)) continue;
    counts.all += 1;
    counts[item.categoria] += 1;
  }

  return counts;
}

export function computeContextCounts(
  items: readonly AtlasExerciseItem[],
  activeCategory: CategoryFilterValue,
  query: string,
): Record<ContextFilterValue, number> {
  const counts: Record<ContextFilterValue, number> = {
    all: 0,
    F: 0,
    CF: 0,
    CR: 0,
    VC: 0,
    H: 0,
    R: 0,
  };

  const normalizedQuery = normalizeSearchText(query);
  for (const item of items) {
    if (activeCategory !== 'all' && item.categoria !== activeCategory) continue;
    if (!matchesQuery(item, normalizedQuery)) continue;
    counts.all += 1;
    for (const ctx of item.contextos) {
      counts[ctx] += 1;
    }
  }

  return counts;
}

/**
 * Resuelve las rutas de previsualización (`/previews/<avatar>/<stem>.*`) sin importar Three.js (`RNF-02`).
 */
export function resolveAtlasPreviewPaths(
  avatarId: AtlasAvatarId,
  item: Pick<AtlasExerciseItem, 'id' | 'variantes'>,
  selectedVariantId?: string,
): AtlasPreviewPaths {
  const effectiveVariant = selectedVariantId ?? item.variantes?.[0]?.id;
  const stem = effectiveVariant ? `${item.id}--${effectiveVariant}` : item.id;
  const base = `/previews/${avatarId}/${stem}`;
  return {
    stem,
    poster: `${base}.webp`,
    webm: `${base}.webm`,
    mp4: `${base}.mp4`,
  };
}

export function resolveAtlasStudioHref(
  item: Pick<AtlasExerciseItem, 'id' | 'variantes'>,
  selectedVariantId?: string,
): string {
  const hasVariants = Boolean(item.variantes && item.variantes.length > 0);
  const variantParam =
    hasVariants && selectedVariantId && selectedVariantId !== item.variantes?.[0]?.id
      ? selectedVariantId
      : undefined;
  return getExerciseUrl(item.id, variantParam);
}
