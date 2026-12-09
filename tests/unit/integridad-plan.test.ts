import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EXERCISE_CATALOG,
  EXERCISE_IDS,
  GUIDE_SLUGS,
  LOADS_BY_EXERCISE,
  PHASE_LIST,
  WEEK_NUMBERS,
  getSesiones,
  isExerciseId,
} from '@/data/plan';
import { extractRawExerciseIds } from '@/lib/textoEnriquecido';

const APP_ROOT = resolve(import.meta.dirname, '../..');
const EXERCISES_CONTENT_DIR = resolve(APP_ROOT, 'src/content/ejercicios');
const GUIDES_CONTENT_DIR = resolve(APP_ROOT, 'src/content/guias');
const ASSETS_ILLUST_DIR = resolve(APP_ROOT, 'src/assets/ilustraciones');

const EXPECTED_ILLUSTRATIONS = [
  '01_sentadilla_copa.svg',
  '02_peso_muerto_rumano.svg',
  '03_zancadas_y_puente_gluteo.svg',
  '04_floor_press_y_flexiones.svg',
  '05_press_militar_y_laterales.svg',
  '06_remo_barra_y_mancuerna.svg',
  '07_biceps_triceps_barra_z.svg',
  '08_rodillo_abdominal_y_core.svg',
  '09_calentamiento_y_movilidad.svg',
  '10_tecnica_running_y_montana.svg',
  '10_tecnica_running_y_montana_ilustracion.jpg',
] as const;

describe('Integridad cruzada del contenido y datos del plan (T2.8)', () => {
  it('los 38 ejercicios existen 1:1 en enlaces.ts, cargas.ts y src/content/ejercicios/*.md', () => {
    const mdFiles = readdirSync(EXERCISES_CONTENT_DIR)
      .filter((f) => f.endsWith('.md'))
      .map((f) => f.replace(/\.md$/, ''))
      .sort();

    const expectedSorted = [...EXERCISE_IDS].sort();
    expect(mdFiles).toEqual(expectedSorted);
    expect(Object.keys(LOADS_BY_EXERCISE).sort()).toEqual(expectedSorted);
    expect(EXERCISE_CATALOG.map((c) => c.id).sort()).toEqual(expectedSorted);

    for (const id of EXERCISE_IDS) {
      const content = readFileSync(resolve(EXERCISES_CONTENT_DIR, `${id}.md`), 'utf8');
      expect(content).toContain(`id: ${id}`);
      expect(content).toContain('cue:');
      expect(content).toContain('consejos:');
      expect(content).toContain('prescripciones:');
    }
  });

  it('todos los enlaces [[id|texto]] en sesiones.ts y fases.ts apuntan a IDs existentes', () => {
    const referenced = new Set<string>();

    for (const phase of PHASE_LIST) {
      for (const line of [
        ...phase.runWedA,
        ...phase.runWedB,
        ...phase.thuA,
        ...phase.thuB,
        ...phase.sat,
      ]) {
        for (const id of extractRawExerciseIds(line)) {
          expect(isExerciseId(id), `ID inválido en PHASE_META: ${id}`).toBe(true);
          referenced.add(id);
        }
      }
    }

    for (const week of WEEK_NUMBERS) {
      for (const cycle of ['A', 'B'] as const) {
        for (const session of getSesiones(week, cycle)) {
          for (const item of session.items) {
            for (const id of extractRawExerciseIds(item)) {
              expect(isExerciseId(id), `ID inválido en sesiones.ts (${session.id}): ${id}`).toBe(
                true,
              );
              referenced.add(id);
            }
          }
        }
      }
    }

    // Todos los 18 legacy + 4 del Viernes + 3 de hotel/calentamiento usados en calendario están referenciados
    expect(referenced.size).toBeGreaterThanOrEqual(24);
  });

  it('las 5 guías MDX existen y todos sus enlaces /ejercicios/<id> son válidos', () => {
    const mdxFiles = readdirSync(GUIDES_CONTENT_DIR)
      .filter((f) => f.endsWith('.mdx'))
      .map((f) => f.replace(/\.mdx$/, ''))
      .sort();

    expect(mdxFiles).toEqual([...GUIDE_SLUGS].sort());

    const exerciseLinkRegex = /\/ejercicios\/([a-z0-9_]+)/g;
    const linkedInGuides = new Set<string>();

    for (const slug of GUIDE_SLUGS) {
      const raw = readFileSync(resolve(GUIDES_CONTENT_DIR, `${slug}.mdx`), 'utf8');
      for (const match of raw.matchAll(exerciseLinkRegex)) {
        const id = match[1]!;
        expect(isExerciseId(id), `Enlace roto en guía ${slug}: /ejercicios/${id}`).toBe(true);
        linkedInGuides.add(id);
      }
    }

    // Todas las 38 simulaciones están enlazadas al menos una vez desde las guías 02, 03 y 04
    expect([...linkedInGuides].sort()).toEqual([...EXERCISE_IDS].sort());
  });

  it('las 11 ilustraciones legacy están disponibles en src/assets/ilustraciones/', () => {
    for (const file of EXPECTED_ILLUSTRATIONS) {
      expect(existsSync(resolve(ASSETS_ILLUST_DIR, file)), `Falta ilustración: ${file}`).toBe(true);
    }
  });
});
