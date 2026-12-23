import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG, EXERCISE_IDS, LOADS_BY_EXERCISE } from '@/data/plan';
import {
  getExerciseDefinition,
  hasExerciseDefinition,
  listRegisteredExercises,
} from '@/features/ejercicios/definitionsIndex';
import { checkExerciseContentAlignment } from '@/features/ejercicios/schema';
import { parseExerciseMarkdownFrontmatter } from './_exerciseTestHelper';

describe('Puerta F8 — Integridad global del catálogo 3D completo (38 ejercicios)', () => {
  it('los 38 ejercicios del plan están registrados 1:1 en definitionsIndex.ts, cargas.ts y content/ejercicios/*.md', () => {
    expect(EXERCISE_IDS).toHaveLength(38);
    expect(EXERCISE_CATALOG).toHaveLength(38);

    const registeredIds = listRegisteredExercises()
      .map((d) => d.id)
      .sort();
    const expectedIds = [...EXERCISE_IDS].sort();

    expect(registeredIds).toEqual(expectedIds);

    for (const id of EXERCISE_IDS) {
      expect(hasExerciseDefinition(id), `${id} debe estar registrado`).toBe(true);
      const def = getExerciseDefinition(id)!;
      expect(LOADS_BY_EXERCISE[id], `${id} debe tener cargas en cargas.ts`).toBeDefined();

      const md = parseExerciseMarkdownFrontmatter(id);
      const issues = checkExerciseContentAlignment(def, md);
      expect(issues, `Desalineación en ${id}`).toEqual([]);

      const defVarIds = Object.keys(def.variants ?? {});
      const mdVarIds = (md.variantes ?? []).map((v) => v.id);
      const catItem = EXERCISE_CATALOG.find((c) => c.id === id);
      const catVarIds = [...(catItem?.variants ?? [])];

      expect(defVarIds, `Variantes def vs .md en ${id}`).toEqual(mdVarIds);
      expect(catVarIds, `Variantes enlaces.ts vs .md en ${id}`).toEqual(mdVarIds);

      const defFaultIds = new Set(def.faults.map((f) => f.id));
      for (const err of md.errores) {
        expect(
          defFaultIds.has(err.id),
          `Error '${err.id}' de ${id}.md debe existir en def.faults`,
        ).toBe(true);
      }
    }
  });

  it('todos los ejercicios sostenidos (estiramientos y planchas) usan tempo.kind === hold', () => {
    const expectedHoldIds = [
      'estiramiento_gemelos',
      'estiramiento_psoas',
      'estiramiento_isquios',
      'estiramiento_figura4',
      'estiramiento_pectoral',
      'plancha_frontal',
      'plancha_lateral',
    ] as const;

    for (const id of expectedHoldIds) {
      const def = getExerciseDefinition(id)!;
      expect(def.tempo.kind, `${id} debe usar tempo hold`).toBe('hold');
    }
  });

  it('el catálogo completo suma exactamente 54 configuraciones (ejercicios × variantes)', () => {
    let totalConfigs = 0;
    for (const id of EXERCISE_IDS) {
      const def = getExerciseDefinition(id)!;
      const vKeys = def.variants ? Object.keys(def.variants) : [];
      totalConfigs += vKeys.length > 0 ? vKeys.length : 1;
    }
    expect(totalConfigs).toBe(54);
  });
});
