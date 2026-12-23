import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect } from 'vitest';
import {
  LOADS_BY_EXERCISE,
  type ExerciseCategory,
  type ExerciseContext,
  type ExerciseId,
} from '@/data/plan';
import {
  getExerciseDefinition,
  hasExerciseDefinition,
} from '@/features/ejercicios/definitionsIndex';
import { checkExerciseContentAlignment } from '@/features/ejercicios/schema';
import {
  resolveExerciseDefinition,
  validateExerciseBiomechanics,
  type SkeletonDefinition,
} from '@/features/motor3d/core';
import rawHombre from '@/features/motor3d/skeletons/hombre.json';
import rawMujer from '@/features/motor3d/skeletons/mujer.json';

export const SKELETON_HOMBRE = rawHombre as unknown as SkeletonDefinition;
export const SKELETON_MUJER = rawMujer as unknown as SkeletonDefinition;

export const BOTH_AVATARS: ReadonlyArray<{
  name: 'hombre' | 'mujer';
  skeleton: SkeletonDefinition;
}> = [
  { name: 'hombre', skeleton: SKELETON_HOMBRE },
  { name: 'mujer', skeleton: SKELETON_MUJER },
];

interface ParsedExerciseFrontmatter {
  id: ExerciseId;
  categoria: ExerciseCategory;
  contextos: ExerciseContext[];
  errores: Array<{ id: string; titulo: string; descripcion: string }>;
  variantes?: Array<{ id: string; nombre: string }>;
}

/**
 * Extrae `id`, `categoria`, `contextos`, `errores[]` y `variantes[]` del frontmatter YAML
 * de `src/content/ejercicios/<id>.md` para auditar coherencia 1:1 con `ExerciseDefinition`.
 */
export function parseExerciseMarkdownFrontmatter(id: ExerciseId): ParsedExerciseFrontmatter {
  const mdPath = resolve(import.meta.dirname, `../../src/content/ejercicios/${id}.md`);
  const raw = readFileSync(mdPath, 'utf8');
  const fm = raw.split(/^---\s*$/m)[1] ?? '';

  const catMatch = fm.match(/^categoria:\s*(\S+)/m);
  const ctxMatch = fm.match(/^contextos:\s*\[([^\]]*)\]/m);

  const erroresBlock =
    fm.split(/^errores:/m)[1]?.split(/^(prescripciones|variantes|origen):/m)[0] ?? '';
  const errorIds = [...erroresBlock.matchAll(/^\s*-\s+id:\s*(\S+)/gm)].map((m) => m[1]!);

  const variantesBlock = fm.split(/^variantes:/m)[1]?.split(/^origen:/m)[0] ?? '';
  const variantIds = [...variantesBlock.matchAll(/^\s*-\s+id:\s*(\S+)/gm)].map((m) => m[1]!);

  const contextos = (ctxMatch?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean) as ExerciseContext[];

  return {
    id,
    categoria: (catMatch?.[1] ?? 'pierna') as ExerciseCategory,
    contextos,
    errores: errorIds.map((eid) => ({ id: eid, titulo: eid, descripcion: eid })),
    ...(variantIds.length > 0
      ? { variantes: variantIds.map((vid) => ({ id: vid, nombre: vid })) }
      : {}),
  };
}

/**
 * Verifica registro, carga en `cargas.ts` y alineación exacta con `<id>.md`
 * (incluyendo que todo error/variante del `.md` exista en la definición y viceversa).
 */
export function assertExerciseRegisteredAndAligned(id: ExerciseId): void {
  expect(hasExerciseDefinition(id), `${id} debe estar registrado en definitionsIndex.ts`).toBe(
    true,
  );
  const def = getExerciseDefinition(id);
  expect(def, `No se obtuvo ExerciseDefinition para ${id}`).not.toBeNull();
  expect(LOADS_BY_EXERCISE[id], `${id} debe tener cargas en cargas.ts`).toBeDefined();

  const md = parseExerciseMarkdownFrontmatter(id);
  const issues = checkExerciseContentAlignment(def!, md);
  expect(issues, `Desalineación contenido↔definición en ${id}`).toEqual([]);

  // Comprobar también que todos los errores declarados en .md estén simulados en def.faults
  const defFaultIds = new Set(def!.faults.map((f) => f.id));
  for (const err of md.errores) {
    expect(
      defFaultIds.has(err.id),
      `El error '${err.id}' de ${id}.md debe estar simulado en def.faults`,
    ).toBe(true);
  }

  // Comprobar paridad exacta de variantes en ambas direcciones
  const mdVarIds = (md.variantes ?? []).map((v) => v.id);
  const defVarIds = Object.keys(def!.variants ?? {});
  expect(defVarIds, `Variantes de ${id} deben coincidir con ${id}.md`).toEqual(mdVarIds);
}

/**
 * Ejecuta validación biomecánica completa (`>= 240` cuadros) en `hombre` y `mujer`
 * para el ejercicio (o todas sus variantes) exigiendo 0 fallos.
 */
export function assertExercisePassesBothAvatars(id: ExerciseId): void {
  const def = getExerciseDefinition(id)!;
  const variantKeys = def.variants ? Object.keys(def.variants) : [undefined];

  for (const variantId of variantKeys) {
    for (const avatar of BOTH_AVATARS) {
      const report = validateExerciseBiomechanics(def, avatar.skeleton, {
        minFramesPerCycle: 240,
        ...(variantId ? { variantId } : {}),
      });
      const tag = `${id}${variantId ? `[${variantId}]` : ''} (${avatar.name})`;
      expect(report.sampleCount, `${tag} debe muestrear >= 240 cuadros`).toBeGreaterThanOrEqual(
        240,
      );
      expect(report.failures, `Fallos biomecánicos en ${tag}`).toEqual([]);
      expect(report.passed, `${tag} debe aprobar validación biomecánica`).toBe(true);
    }
  }
}

/**
 * Comprueba que cada error común (`fault`) declarado en el ejercicio rompa deliberadamente
 * al menos un criterio biomecánico y encienda la activación roja (`faultActivation > 0.5`) en ambos avatares.
 */
export function assertFaultsTriggerViolations(
  id: ExerciseId,
  expectedFaultCheckHints?: Record<string, RegExp>,
): void {
  const baseDef = getExerciseDefinition(id)!;
  const defaultVariant = baseDef.variants ? Object.keys(baseDef.variants)[0] : undefined;
  const resolved = resolveExerciseDefinition(baseDef, defaultVariant);

  for (const fault of resolved.faults) {
    for (const avatar of BOTH_AVATARS) {
      const report = validateExerciseBiomechanics(baseDef, avatar.skeleton, {
        ...(defaultVariant ? { variantId: defaultVariant } : {}),
        faultId: fault.id,
        minFramesPerCycle: 90,
      });
      const tag = `${id} fault=${fault.id} (${avatar.name})`;
      expect(report.passed, `${tag} debe disparar fallo biomecánico`).toBe(false);

      const hint = expectedFaultCheckHints?.[fault.id];
      if (hint) {
        expect(
          report.failures.some((f) => hint.test(`${f.kind}:${f.message}`)),
          `${tag}: ninguno de los fallos (${report.failures.map((f) => `${f.kind}:${f.message}`).join(' | ')}) coincidió con ${hint}`,
        ).toBe(true);
      }

      const hasRedHighlight = report.run.samples.some((s) =>
        s.frame.faultActivation.some((v) => v > 0.5),
      );
      expect(hasRedHighlight, `${tag} debe encender canales rojos en faultActivation`).toBe(true);
    }
  }
}
