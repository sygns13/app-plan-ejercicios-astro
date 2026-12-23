import { isExerciseId, type ExerciseId } from '@/data/plan/enlaces';
import type { ExerciseDefinition } from '@/features/motor3d/core';

/**
 * Registro central de simulaciones 3D implementadas (`design.md` §3).
 * En Fase 7 se registra el ejercicio piloto `sentadilla_copa` (T7.6);
 * en Fase 8 se completan los lotes restantes.
 */
const REGISTRY = new Map<ExerciseId, ExerciseDefinition>();

export function registerExerciseDefinition(definition: ExerciseDefinition): void {
  REGISTRY.set(definition.id, definition);
}

export function getExerciseDefinition(id: string): ExerciseDefinition | null {
  if (!isExerciseId(id)) return null;
  return REGISTRY.get(id) ?? null;
}

export function hasExerciseDefinition(id: string): boolean {
  return isExerciseId(id) && REGISTRY.has(id);
}

export function listRegisteredExercises(): ExerciseDefinition[] {
  return [...REGISTRY.values()];
}
