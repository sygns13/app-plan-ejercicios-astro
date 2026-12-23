import { isExerciseId, type ExerciseId } from '@/data/plan/enlaces';

export type CompareMode = 'ejercicios' | 'error' | 'avatar';

export interface CompareQueryState {
  mode: CompareMode;
  leftId: ExerciseId;
  leftVariant?: string;
  rightId: ExerciseId;
  rightVariant?: string;
}

const VALID_MODES = new Set<CompareMode>(['ejercicios', 'error', 'avatar']);

function parseExerciseRef(raw: string | null): { id: ExerciseId; variant?: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const colonIdx = trimmed.indexOf(':');
  const rawId = colonIdx >= 0 ? trimmed.slice(0, colonIdx).trim() : trimmed;
  const rawVariant = colonIdx >= 0 ? trimmed.slice(colonIdx + 1).trim() : '';
  if (!isExerciseId(rawId)) return null;
  return {
    id: rawId,
    ...(rawVariant ? { variant: rawVariant } : {}),
  };
}

/**
 * Parsea la URL de `/comparar` (`?a=<id>[:variante]&b=<id>[:variante]&modo=ejercicios|error|avatar`)
 * devolviendo un estado siempre válido (`design.md` §4, `RF-AVZ-04`).
 */
export function parseCompareSearchParams(search: string): CompareQueryState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawMode = (params.get('modo') ?? '').trim().toLowerCase() as CompareMode;
  const mode: CompareMode = VALID_MODES.has(rawMode) ? rawMode : 'ejercicios';

  const parsedA = parseExerciseRef(params.get('a'));
  const parsedB = parseExerciseRef(params.get('b'));

  const leftId: ExerciseId = parsedA?.id ?? 'sentadilla_copa';
  const defaultRight: ExerciseId =
    mode === 'ejercicios'
      ? leftId === 'peso_muerto_rumano'
        ? 'sentadilla_copa'
        : 'peso_muerto_rumano'
      : leftId;
  const rightId: ExerciseId = mode === 'ejercicios' ? (parsedB?.id ?? defaultRight) : leftId;

  return {
    mode,
    leftId,
    ...(parsedA?.variant ? { leftVariant: parsedA.variant } : {}),
    rightId,
    ...(mode === 'ejercicios' && parsedB?.variant
      ? { rightVariant: parsedB.variant }
      : mode !== 'ejercicios' && parsedA?.variant
        ? { rightVariant: parsedA.variant }
        : {}),
  };
}

export function buildCompareSearchParams(state: CompareQueryState): string {
  const params = new URLSearchParams();
  params.set('modo', state.mode);
  params.set('a', state.leftVariant ? `${state.leftId}:${state.leftVariant}` : state.leftId);
  if (state.mode === 'ejercicios') {
    params.set('b', state.rightVariant ? `${state.rightId}:${state.rightVariant}` : state.rightId);
  }
  return `?${params.toString()}`;
}
