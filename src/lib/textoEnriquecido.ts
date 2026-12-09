import { getExerciseUrl, isExerciseId } from '@/data/plan/enlaces';
import type { ExerciseId } from '@/data/plan/enlaces';

export type RichTextToken =
  | { type: 'text'; value: string }
  | { type: 'link'; exerciseId: ExerciseId; label: string; href: string };

const LINK_PATTERN = /\[\[([a-z0-9_]+)\|([^\]]+)\]\]/g;

/**
 * Convierte texto con marcadores `[[id|etiqueta]]` en tokens seguros (sin HTML crudo).
 * Si un `id` no existe en el catálogo de ejercicios, conserva el texto de la etiqueta como
 * texto plano (o lanza error en modo estricto) sin inyectar enlaces rotos.
 */
export function parseRichText(input: string, options: { strict?: boolean } = {}): RichTextToken[] {
  const tokens: RichTextToken[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(LINK_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const rawId = match[1] ?? '';
    const label = match[2] ?? '';

    if (matchIndex > lastIndex) {
      tokens.push({ type: 'text', value: input.slice(lastIndex, matchIndex) });
    }

    if (isExerciseId(rawId)) {
      tokens.push({
        type: 'link',
        exerciseId: rawId,
        label,
        href: getExerciseUrl(rawId),
      });
    } else {
      if (options.strict) {
        throw new Error(`ID de ejercicio desconocido en texto enriquecido: "${rawId}"`);
      }
      tokens.push({ type: 'text', value: label });
    }

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Extrae todos los IDs referenciados por marcadores `[[id|etiqueta]]` (incluidos los inválidos
 * para que las pruebas de integridad detecten errores tipográficos).
 */
export function extractRawExerciseIds(input: string): string[] {
  const ids: string[] = [];
  for (const match of input.matchAll(LINK_PATTERN)) {
    if (match[1]) {
      ids.push(match[1]);
    }
  }
  return ids;
}

/**
 * Devuelve solo el texto legible sin marcadores `[[id|...]]`.
 */
export function stripRichText(input: string): string {
  return parseRichText(input)
    .map((token) => (token.type === 'text' ? token.value : token.label))
    .join('');
}
