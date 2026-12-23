import { describe, expect, it, vi } from 'vitest';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import { computeRecordingFramePlan } from '@/features/motor3d/render/FrameRenderer';
import { drawStudioOverlay2D } from '@/features/motor3d/render/OverlayCanvas';
import { buildRecordingFilename, ensureEvenDimension } from '@/features/motor3d/render/Recorder';

describe('T9.5 — Grabación determinista, nombres de archivo y superposición 2D (RF-AVZ-05)', () => {
  it('genera exactamente el nombre <id>_<avatar>_<AAAAMMDD-HHmm>.<ext>', () => {
    const fixedDate = new Date(2026, 11, 20, 9, 5, 0); // 2026-12-20 09:05 local
    expect(buildRecordingFilename('sentadilla_copa', 'hombre', 'webm', fixedDate)).toBe(
      'sentadilla_copa_hombre_20261220-0905.webm',
    );
    expect(buildRecordingFilename('running_plano', 'mujer', 'mp4', fixedDate)).toBe(
      'running_plano_mujer_20261220-0905.mp4',
    );
  });

  it('normaliza dimensiones a enteros pares para compatibilidad H.264/VP9', () => {
    expect(ensureEvenDimension(801)).toBe(800);
    expect(ensureEvenDimension(640)).toBe(640);
    expect(ensureEvenDimension(0, 480)).toBe(480);
  });

  it('calcula cuadros deterministas a 30 fps por N repeticiones y por N segundos', () => {
    const sentadilla = getExerciseDefinition('sentadilla_copa')!;
    const planReps = computeRecordingFramePlan(sentadilla.tempo, {
      durationMode: 'reps',
      reps: 3,
      fps: 30,
      speed: 1,
    });
    expect(planReps.fps).toBe(30);
    expect(planReps.totalFrames).toBe(Math.round(planReps.cycleDurationSec * 3 * 30));

    const planFast = computeRecordingFramePlan(sentadilla.tempo, {
      durationMode: 'reps',
      reps: 3,
      fps: 30,
      speed: 1.5,
    });
    expect(planFast.totalFrames).toBeLessThan(planReps.totalFrames);

    const planSecs = computeRecordingFramePlan(sentadilla.tempo, {
      durationMode: 'seconds',
      seconds: 4,
      fps: 30,
      speed: 1,
    });
    expect(planSecs.totalFrames).toBe(120);
    expect(planSecs.totalDurationSec).toBeCloseTo(4, 3);
  });

  it('dibuja título, fase, contador, error y etiquetas de ángulos en el canvas de superposición 2D', () => {
    const fillText = vi.fn();
    const fillRect = vi.fn();
    const clearRect = vi.fn();

    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      clearRect,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arcTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText,
      fillRect,
      measureText: (txt: string) => ({ width: txt.length * 7 }),
      textBaseline: 'middle',
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;

    drawStudioOverlay2D(mockCtx, 800, 480, {
      includeRecordingHud: true,
      title: '01. Sentadilla Copa',
      subtitle: 'Hombre · Fase 1',
      phaseLabel: 'FASE CONTROLADA (BAJA)',
      phaseColor: '#0D9488',
      cycleProgress: 0.45,
      counterText: 'Serie 1/3 · Rep 2/12',
      faultTitle: 'Rodillas en valgo',
      angleLabels: [
        {
          id: 'rodilla',
          label: 'Flexión de rodilla',
          degrees: 108,
          inTarget: true,
          colorHex: '#10B981',
          xNorm: 0.5,
          yNorm: 0.55,
          visible: true,
        },
      ],
    });

    const drawnTexts = fillText.mock.calls.map((c) => String(c[0]));
    expect(drawnTexts).toContain('01. Sentadilla Copa');
    expect(drawnTexts).toContain('FASE CONTROLADA (BAJA)');
    expect(drawnTexts).toContain('Serie 1/3 · Rep 2/12');
    expect(drawnTexts).toContain('⚠ Error: Rodillas en valgo');
    expect(drawnTexts).toContain('Flexión de rodilla');
    expect(drawnTexts).toContain('108°');
    expect(fillRect).toHaveBeenCalled();
  });
});
