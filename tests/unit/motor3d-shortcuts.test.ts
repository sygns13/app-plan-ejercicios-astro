import { describe, expect, it } from 'vitest';
import { resolveStudioShortcut } from '@/features/motor3d/studio/shortcuts';

describe('T7.3 — Atajos de teclado del Estudio 3D (RF-EST-09)', () => {
  it('mapea Espacio, flechas, 1/2/3, C, E, A, V y R a sus acciones exactas', () => {
    expect(resolveStudioShortcut({ key: ' ', targetTagName: 'DIV' })).toEqual({
      type: 'togglePlay',
    });
    expect(resolveStudioShortcut({ key: 'ArrowLeft' })).toEqual({
      type: 'stepFrame',
      delta: -1,
    });
    expect(resolveStudioShortcut({ key: 'ArrowRight' })).toEqual({
      type: 'stepFrame',
      delta: 1,
    });
    expect(resolveStudioShortcut({ key: '1' })).toEqual({ type: 'setSpeed', speed: 0.5 });
    expect(resolveStudioShortcut({ key: '2' })).toEqual({ type: 'setSpeed', speed: 1 });
    expect(resolveStudioShortcut({ key: '3' })).toEqual({ type: 'setSpeed', speed: 1.5 });
    expect(resolveStudioShortcut({ key: 'c' })).toEqual({ type: 'cycleCamera' });
    expect(resolveStudioShortcut({ key: 'C' })).toEqual({ type: 'cycleCamera' });
    expect(resolveStudioShortcut({ key: 'e' })).toEqual({ type: 'toggleFault' });
    expect(resolveStudioShortcut({ key: 'A' })).toEqual({ type: 'toggleAngles' });
    expect(resolveStudioShortcut({ key: 'v' })).toEqual({ type: 'toggleVoice' });
    expect(resolveStudioShortcut({ key: 'R' })).toEqual({ type: 'triggerRecord' });
  });

  it('ignora modificadores del sistema, campos editables y evita doble disparo de Espacio en botones', () => {
    expect(resolveStudioShortcut({ key: 'c', ctrlKey: true })).toBeNull();
    expect(resolveStudioShortcut({ key: 'r', metaKey: true })).toBeNull();
    expect(resolveStudioShortcut({ key: '1', altKey: true })).toBeNull();
    expect(resolveStudioShortcut({ key: 'ArrowLeft', targetTagName: 'INPUT' })).toBeNull();
    expect(resolveStudioShortcut({ key: 'e', targetTagName: 'SELECT' })).toBeNull();
    expect(resolveStudioShortcut({ key: 'a', targetTagName: 'TEXTAREA' })).toBeNull();
    expect(resolveStudioShortcut({ key: 'c', targetIsContentEditable: true })).toBeNull();
    expect(resolveStudioShortcut({ key: ' ', targetTagName: 'BUTTON' })).toBeNull();
    // Otros atajos de letra sí funcionan aunque el foco esté en un botón
    expect(resolveStudioShortcut({ key: 'c', targetTagName: 'BUTTON' })).toEqual({
      type: 'cycleCamera',
    });
  });
});
