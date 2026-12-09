import { describe, expect, it } from 'vitest';

describe('Fase 1 — entorno integración', () => {
  it('ejecuta el proyecto de integración separado del proyecto unitario', () => {
    expect(typeof process.versions.node).toBe('string');
  });
});
