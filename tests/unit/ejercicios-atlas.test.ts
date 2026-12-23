import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOADS_BY_EXERCISE } from '@/data/plan/cargas';
import { EXERCISE_CATALOG } from '@/data/plan/enlaces';
import {
  computeCategoryCounts,
  computeContextCounts,
  filterAtlasExercises,
  normalizeSearchText,
  resolveAtlasPreviewPaths,
  resolveAtlasStudioHref,
  type AtlasExerciseItem,
} from '@/features/ejercicios/atlasUtils';

const SAMPLE_ITEMS: AtlasExerciseItem[] = EXERCISE_CATALOG.map((c) => ({
  id: c.id,
  orden: c.order,
  titulo: c.name,
  tituloCorto: c.name,
  categoria: c.category,
  contextos: c.contexts,
  equipo: c.category === 'brazos' ? 'Barra Z / Mancuernas' : 'Equipo casa',
  musculos: c.category === 'pierna' ? 'Cuádriceps, Glúteo' : 'General',
  cue: `Ejecución técnica de ${c.name}`,
  cargas: LOADS_BY_EXERCISE[c.id],
  ...(c.variants
    ? { variantes: c.variants.map((v) => ({ id: v, nombre: v.replace(/_/g, ' ') })) }
    : {}),
  origen: c.origin,
}));

describe('Atlas de ejercicios — filtros, contadores y rutas (T10.3)', () => {
  it('calcula contadores exactos por categoría y por contexto sobre los 38 ejercicios', () => {
    const catCounts = computeCategoryCounts(SAMPLE_ITEMS, 'all', '');
    expect(catCounts.all).toBe(38);
    const sumCats =
      catCounts.pierna +
      catCounts.torso +
      catCounts.brazos +
      catCounts.core +
      catCounts.running +
      catCounts.movilidad +
      catCounts.estiramiento;
    expect(sumCats).toBe(38);
    expect(catCounts.pierna).toBe(8);
    expect(catCounts.torso).toBe(7);
    expect(catCounts.brazos).toBe(3);
    expect(catCounts.core).toBe(4);
    expect(catCounts.running).toBe(3);
    expect(catCounts.movilidad).toBe(8);
    expect(catCounts.estiramiento).toBe(5);

    const ctxCounts = computeContextCounts(SAMPLE_ITEMS, 'all', '');
    expect(ctxCounts.all).toBe(38);
    expect(ctxCounts.F).toBeGreaterThanOrEqual(19);
    expect(ctxCounts.R).toBe(3);
    expect(ctxCounts.VC).toBe(5);
    expect(ctxCounts.H).toBeGreaterThanOrEqual(7);
  });

  it('filtra combinando categoría, contexto y búsqueda insensible a tildes', () => {
    expect(normalizeSearchText('Glúteo / Piramidal')).toBe('gluteo / piramidal');

    const puente = filterAtlasExercises(SAMPLE_ITEMS, {
      category: 'pierna',
      context: 'H',
      query: 'puente',
    });
    expect(puente.map((i) => i.id)).toEqual(['puente_gluteo']);

    const zancadas = filterAtlasExercises(SAMPLE_ITEMS, {
      category: 'all',
      context: 'all',
      query: 'zancada',
    });
    expect(zancadas.map((i) => i.id)).toEqual(['zancada_atras', 'zancada_dinamica']);
  });

  it('resuelve rutas de previsualización y URL de estudio para ejercicios con y sin variantes', () => {
    const squat = SAMPLE_ITEMS.find((i) => i.id === 'sentadilla_copa')!;
    expect(resolveAtlasPreviewPaths('hombre', squat)).toEqual({
      stem: 'sentadilla_copa',
      poster: '/previews/hombre/sentadilla_copa.webp',
      webm: '/previews/hombre/sentadilla_copa.webm',
      mp4: '/previews/hombre/sentadilla_copa.mp4',
    });
    expect(resolveAtlasStudioHref(squat)).toBe('/ejercicios/sentadilla_copa');

    const bridge = SAMPLE_ITEMS.find((i) => i.id === 'puente_gluteo')!;
    expect(resolveAtlasPreviewPaths('mujer', bridge).poster).toBe(
      '/previews/mujer/puente_gluteo--barra.webp',
    );
    expect(resolveAtlasPreviewPaths('mujer', bridge, 'una_pierna').webm).toBe(
      '/previews/mujer/puente_gluteo--una_pierna.webm',
    );
    // Variante por defecto omite query; variante alterna incluye ?variante=
    expect(resolveAtlasStudioHref(bridge, 'barra')).toBe('/ejercicios/puente_gluteo');
    expect(resolveAtlasStudioHref(bridge, 'una_pierna')).toBe(
      '/ejercicios/puente_gluteo?variante=una_pierna',
    );
  });

  it('no importa Three.js ni @react-three/* en los módulos del Atlas (RNF-02)', () => {
    const appRoot = resolve(import.meta.dirname, '../..');
    for (const rel of [
      'src/features/ejercicios/atlasUtils.ts',
      'src/features/ejercicios/AtlasCard.tsx',
      'src/features/ejercicios/Atlas.tsx',
      'src/pages/ejercicios/index.astro',
    ]) {
      const code = readFileSync(resolve(appRoot, rel), 'utf8');
      expect(code).not.toMatch(/from ['"]three['"]/);
      expect(code).not.toMatch(/from ['"]@react-three\//);
      expect(code).not.toMatch(/motor3d\/core/);
      expect(code).not.toMatch(/motor3d\/render/);
    }
  });
});
