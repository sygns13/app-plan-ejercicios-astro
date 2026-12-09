import { describe, expect, it } from 'vitest';
import { extractRawExerciseIds, parseRichText, stripRichText } from '@/lib/textoEnriquecido';

describe('lib/textoEnriquecido (T2.2)', () => {
  it('devuelve un único token de texto cuando no hay marcadores', () => {
    expect(parseRichText('45-55 min • Piernas frescas')).toEqual([
      { type: 'text', value: '45-55 min • Piernas frescas' },
    ]);
  });

  it('convierte un marcador válido en enlace hacia /ejercicios/<id>', () => {
    expect(parseRichText('[[sentadilla_copa|Sentadilla Copa]] (10-12 kg)')).toEqual([
      {
        type: 'link',
        exerciseId: 'sentadilla_copa',
        label: 'Sentadilla Copa',
        href: '/ejercicios/sentadilla_copa',
      },
      { type: 'text', value: ' (10-12 kg)' },
    ]);
  });

  it('soporta múltiples enlaces en una misma línea incluyendo tildes y paréntesis', () => {
    const input =
      '[[elevaciones_laterales|Laterales]] (2-3 kg c/u) + Barra Z [[curl_barra_z|Bíceps]] / [[press_frances_barra_z|Tríceps]]';
    const tokens = parseRichText(input);

    expect(tokens.filter((t) => t.type === 'link')).toEqual([
      {
        type: 'link',
        exerciseId: 'elevaciones_laterales',
        label: 'Laterales',
        href: '/ejercicios/elevaciones_laterales',
      },
      {
        type: 'link',
        exerciseId: 'curl_barra_z',
        label: 'Bíceps',
        href: '/ejercicios/curl_barra_z',
      },
      {
        type: 'link',
        exerciseId: 'press_frances_barra_z',
        label: 'Tríceps',
        href: '/ejercicios/press_frances_barra_z',
      },
    ]);
    expect(stripRichText(input)).toBe('Laterales (2-3 kg c/u) + Barra Z Bíceps / Tríceps');
  });

  it('degrada a texto plano un id desconocido en modo normal y lanza en modo estricto', () => {
    const raw = 'Ver [[ejercicio_falso|Ejercicio Falso]] hoy';
    expect(parseRichText(raw)).toEqual([
      { type: 'text', value: 'Ver ' },
      { type: 'text', value: 'Ejercicio Falso' },
      { type: 'text', value: ' hoy' },
    ]);
    expect(() => parseRichText(raw, { strict: true })).toThrow(/ejercicio_falso/);
    expect(extractRawExerciseIds(raw)).toEqual(['ejercicio_falso']);
  });

  it('no interpreta ni ejecuta HTML crudo', () => {
    const malicious = '<script>alert(1)</script> [[dead_bug|Dead Bug]]';
    const tokens = parseRichText(malicious);
    expect(tokens[0]).toEqual({ type: 'text', value: '<script>alert(1)</script> ' });
    expect(tokens[1]).toEqual({
      type: 'link',
      exerciseId: 'dead_bug',
      label: 'Dead Bug',
      href: '/ejercicios/dead_bug',
    });
  });

  it('devuelve lista vacía para cadena vacía', () => {
    expect(parseRichText('')).toEqual([]);
  });
});
