import type { PhaseLoads } from '@/data/plan/cargas';
import type {
  ExerciseCategory,
  ExerciseContext,
  ExerciseId,
  ExerciseOrigin,
} from '@/data/plan/enlaces';
import type { ExerciseDefinition } from '@/features/motor3d/core';

export interface ExerciseFaultText {
  id: string;
  titulo: string;
  descripcion: string;
}

export interface ExercisePrescriptionText {
  contexto: ExerciseContext;
  texto: string;
}

export interface ExerciseVariantText {
  id: string;
  nombre: string;
}

/**
 * Datos textuales y de cargas unificados que recibe el Estudio 3D desde la colección `ejercicios`
 * y `data/plan/cargas.ts` (RF-CON-03, RF-EST-05).
 */
export interface ExerciseStudioContent {
  id: ExerciseId;
  orden: number;
  titulo: string;
  tituloCorto: string;
  categoria: ExerciseCategory;
  contextos: ExerciseContext[];
  equipo: string;
  musculos: string;
  cue: string;
  consejos: string[];
  errores: ExerciseFaultText[];
  prescripciones: ExercisePrescriptionText[];
  variantes?: ExerciseVariantText[];
  origen: ExerciseOrigin;
  descripcion: string;
  cargas: PhaseLoads;
}

export const CONTEXT_LABELS: Record<ExerciseContext, string> = {
  F: 'Fuerza',
  CF: 'Calentamiento Fuerza',
  CR: 'Calentamiento Running',
  VC: 'Vuelta a la Calma',
  H: 'Rutina de Hotel',
  R: 'Running y Montaña',
};

/**
 * Verifica coherencia estructural entre una `ExerciseDefinition` 3D y su contenido Markdown.
 * Devuelve la lista de discrepancias encontradas (vacía si es 100 % consistente).
 */
export function checkExerciseContentAlignment(
  definition: ExerciseDefinition,
  content: Pick<ExerciseStudioContent, 'id' | 'categoria' | 'contextos' | 'errores' | 'variantes'>,
): string[] {
  const issues: string[] = [];

  if (definition.id !== content.id) {
    issues.push(`ID distinto: definición=${definition.id}, contenido=${content.id}`);
  }
  if (definition.category !== content.categoria) {
    issues.push(
      `Categoría distinta en ${definition.id}: definición=${definition.category}, contenido=${content.categoria}`,
    );
  }

  const contentFaultIds = new Set(content.errores.map((e) => e.id));
  for (const fault of definition.faults) {
    if (!contentFaultIds.has(fault.id)) {
      issues.push(
        `El fault '${fault.id}' de la definición ${definition.id} no tiene texto en errores[] del contenido.`,
      );
    }
  }

  if (definition.variants) {
    const contentVariantIds = new Set((content.variantes ?? []).map((v) => v.id));
    for (const variantKey of Object.keys(definition.variants)) {
      if (contentVariantIds.size > 0 && !contentVariantIds.has(variantKey)) {
        issues.push(
          `La variante '${variantKey}' de la definición ${definition.id} no figura en variantes[] del contenido.`,
        );
      }
    }
  }

  return issues;
}
