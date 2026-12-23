import { describe, expect, it } from 'vitest';
import {
  buildCompareSearchParams,
  parseCompareSearchParams,
} from '@/features/motor3d/studio/compareUrl';

describe('T9.4 — URL y modos del comparador /comparar (RF-AVZ-04)', () => {
  it('aplica valores por defecto seguros cuando la query está vacía o tiene IDs inválidos', () => {
    expect(parseCompareSearchParams('')).toEqual({
      mode: 'ejercicios',
      leftId: 'sentadilla_copa',
      rightId: 'peso_muerto_rumano',
    });

    expect(parseCompareSearchParams('?a=invalido&b=otro&modo=desconocido')).toEqual({
      mode: 'ejercicios',
      leftId: 'sentadilla_copa',
      rightId: 'peso_muerto_rumano',
    });
  });

  it('parsea correctamente los 3 modos y las variantes con sintaxis id:variante', () => {
    expect(
      parseCompareSearchParams('?a=puente_gluteo:barra&b=flexiones:inclinadas&modo=ejercicios'),
    ).toEqual({
      mode: 'ejercicios',
      leftId: 'puente_gluteo',
      leftVariant: 'barra',
      rightId: 'flexiones',
      rightVariant: 'inclinadas',
    });

    expect(parseCompareSearchParams('?a=sentadilla_copa&modo=error')).toEqual({
      mode: 'error',
      leftId: 'sentadilla_copa',
      rightId: 'sentadilla_copa',
    });

    expect(parseCompareSearchParams('?a=running_subida:power_hiking&modo=avatar')).toEqual({
      mode: 'avatar',
      leftId: 'running_subida',
      leftVariant: 'power_hiking',
      rightId: 'running_subida',
      rightVariant: 'power_hiking',
    });
  });

  it('serializa y re-parsea de forma idéntica (ida y vuelta)', () => {
    const original = {
      mode: 'ejercicios' as const,
      leftId: 'zancada_atras' as const,
      rightId: 'split_squat' as const,
    };
    const qs = buildCompareSearchParams(original);
    expect(parseCompareSearchParams(qs)).toEqual(original);
  });
});
