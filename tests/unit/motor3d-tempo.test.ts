import { describe, expect, it } from 'vitest';
import type { TempoSpec } from '@/features/motor3d/core/types';
import {
  PHASE_COLORS,
  TempoClock,
  evaluateTempoAtTime,
  getTempoDurationSec,
  getTempoMarkNormalized,
} from '@/features/motor3d/core/tempo/clock';
import { applyEase, breathWave, positiveMod } from '@/features/motor3d/core/tempo/curves';

const GOBLET_TEMPO: TempoSpec = {
  kind: 'reps',
  eccentric: 3,
  bottomHold: 1,
  concentric: 1,
  topHold: 0.5,
  startAt: 'top',
};

const BRIDGE_TEMPO: TempoSpec = {
  kind: 'reps',
  eccentric: 2,
  bottomHold: 0.5,
  concentric: 1,
  topHold: 2,
  startAt: 'bottom',
};

describe('T5.2 — TempoClock y curvas de tempo', () => {
  it('evalúa curvas de easing, módulo positivo y onda de respiración', () => {
    expect(applyEase('linear', 0.25)).toBeCloseTo(0.25, 6);
    expect(applyEase('smooth', 0)).toBe(0);
    expect(applyEase('smooth', 0.5)).toBeCloseTo(0.5, 6);
    expect(applyEase('smooth', 1)).toBe(1);
    expect(applyEase('easeIn', 0.5)).toBeCloseTo(0.25, 6);
    expect(applyEase('easeOut', 0.5)).toBeCloseTo(0.75, 6);

    expect(positiveMod(-0.5, 4)).toBeCloseTo(3.5, 6);
    expect(breathWave(0, 4)).toBeCloseTo(0, 6);
    expect(breathWave(2, 4)).toBeCloseTo(1, 6);
    expect(breathWave(4, 4)).toBeCloseTo(0, 6);
  });

  it('calcula duraciones, marcas normalizadas, fases y colores en reps (top y bottom)', () => {
    expect(getTempoDurationSec(GOBLET_TEMPO)).toBeCloseTo(5.5, 6);
    expect(getTempoMarkNormalized(GOBLET_TEMPO, 'start')).toBe(0);
    expect(getTempoMarkNormalized(GOBLET_TEMPO, 'eccentricEnd')).toBeCloseTo(3 / 5.5, 6);
    expect(getTempoMarkNormalized(GOBLET_TEMPO, 'bottomHoldEnd')).toBeCloseTo(4 / 5.5, 6);
    expect(getTempoMarkNormalized(GOBLET_TEMPO, 'concentricEnd')).toBeCloseTo(5 / 5.5, 6);
    expect(getTempoMarkNormalized(GOBLET_TEMPO, 'end')).toBe(1);

    const ecc = evaluateTempoAtTime(GOBLET_TEMPO, 1.5);
    expect(ecc.phase).toBe('eccentric');
    expect(ecc.phaseColor).toBe(PHASE_COLORS.eccentric);

    const hold = evaluateTempoAtTime(GOBLET_TEMPO, 3.5);
    expect(hold.phase).toBe('bottomHold');
    expect(hold.phaseColor).toBe(PHASE_COLORS.pause);

    const conc = evaluateTempoAtTime(GOBLET_TEMPO, 4.5);
    expect(conc.phase).toBe('concentric');
    expect(conc.phaseColor).toBe(PHASE_COLORS.concentric);

    const top = evaluateTempoAtTime(GOBLET_TEMPO, 5.2);
    expect(top.phase).toBe('topHold');
    expect(top.phaseColor).toBe(PHASE_COLORS.initial);

    // startAt: 'bottom' (puente de glúteo con pausa arriba de 2 s)
    expect(getTempoMarkNormalized(BRIDGE_TEMPO, 'concentricEnd')).toBeCloseTo(1 / 5.5, 6);
    expect(getTempoMarkNormalized(BRIDGE_TEMPO, 'topHoldEnd')).toBeCloseTo(3 / 5.5, 6);
    const bridgePause = evaluateTempoAtTime(BRIDGE_TEMPO, 2.0);
    expect(bridgePause.phase).toBe('topHold');
    expect(bridgePause.phaseColor).toBe(PHASE_COLORS.pause);
  });

  it('emite todos los eventos en orden cronológico y alterna lados en cada repetición', () => {
    const clock = new TempoClock(GOBLET_TEMPO, { alternateSides: true });
    const collected: string[] = [];

    // Avanza 2 repeticiones completas (11.0 s) en pasos de 0.25 s
    for (let i = 0; i < 44; i++) {
      const snap = clock.tick(0.25);
      collected.push(...snap.events);
      if (i === 10) {
        // rep 0 -> lado primario izquierdo
        expect(snap.rep).toBe(0);
        expect(snap.side).toBe('left');
        expect(snap.mirrored).toBe(false);
      }
      if (i === 30) {
        // rep 1 -> lado alterno derecho espejado
        expect(snap.rep).toBe(1);
        expect(snap.side).toBe('right');
        expect(snap.mirrored).toBe(true);
      }
    }

    expect(collected).toEqual([
      // Rep 0
      'repStart',
      'eccentricEnd',
      'concentricStart',
      'concentricEnd',
      'repEnd',
      // Rep 1
      'repStart',
      'eccentricEnd',
      'concentricStart',
      'concentricEnd',
      'repEnd',
      // Frontera exacta a 11.0 s inicia Rep 2
      'repStart',
    ]);
  });

  it('soporta cambio de velocidad (0.5x / 1.0x / 1.5x) sin saltos, pausa, scrub y paso de cuadro', () => {
    const clock = new TempoClock({ kind: 'cycle', periodSec: 4 });

    const s1 = clock.tick(1.0); // 1.0 s -> u = 0.25
    expect(s1.u).toBeCloseTo(0.25, 5);

    // Cambiar velocidad a 1.5x no altera u
    const sSpeed = clock.setSpeed(1.5);
    expect(sSpeed.u).toBeCloseTo(0.25, 5);

    const s2 = clock.tick(1.0); // +1.5 s -> 2.5 s -> u = 0.625
    expect(s2.u).toBeCloseTo(0.625, 5);

    // Pausar congela tiempo y no emite eventos
    clock.pause();
    expect(clock.isPaused()).toBe(true);
    const sPaused = clock.tick(5.0);
    expect(sPaused.u).toBeCloseTo(0.625, 5);
    expect(sPaused.events).toEqual([]);

    // Reanudar a 0.5x
    clock.setSpeed(0.5);
    clock.play();
    const s3 = clock.tick(1.0); // +0.5 s -> 3.0 s -> u = 0.75
    expect(s3.u).toBeCloseTo(0.75, 5);

    // Scrub posiciona sin eventos
    const sScrub = clock.scrub(0.4);
    expect(sScrub.u).toBeCloseTo(0.4, 5);
    expect(sScrub.events).toEqual([]);

    // Paso cuadro a cuadro adelante y atrás (incluso cruzando 0 en reversa)
    clock.setTime(0);
    const backOne = clock.stepFrame(-1, 50); // -0.02 s desde 0 -> envuelve a 3.98 s
    expect(backOne.timeSec).toBeCloseTo(3.98, 5);
    const fwdOne = clock.stepFrame(1, 50); // vuelve a 4.00 s (inicio rep 1)
    expect(fwdOne.u).toBeCloseTo(0, 5);

    // togglePause, getSpeed, reset y validaciones de entrada
    expect(clock.getSpeed()).toBe(0.5);
    clock.togglePause();
    expect(clock.isPaused()).toBe(true);
    clock.togglePause();
    expect(clock.isPaused()).toBe(false);
    expect(clock.reset().timeSec).toBe(0);

    expect(() => clock.setSpeed(0)).toThrow();
    expect(() => clock.stepFrame(1, 0)).toThrow();
    expect(() => getTempoDurationSec({ kind: 'cycle', periodSec: 0 })).toThrow();

    // Marcas normalizadas para hold y cycle
    const holdSpec: TempoSpec = {
      kind: 'hold',
      enterSec: 2,
      holdSec: 6,
      exitSec: 2,
      breathPeriodSec: 3,
    };
    expect(getTempoMarkNormalized(holdSpec, 'eccentricEnd')).toBeCloseTo(0.2, 5);
    expect(getTempoMarkNormalized(holdSpec, 'bottomHoldEnd')).toBeCloseTo(0.8, 5);
    expect(getTempoMarkNormalized(holdSpec, 'concentricEnd')).toBe(1);

    const cycleSpec: TempoSpec = { kind: 'cycle', periodSec: 4 };
    expect(getTempoMarkNormalized(cycleSpec, 'eccentricEnd')).toBe(0.25);
    expect(getTempoMarkNormalized(cycleSpec, 'bottomHoldEnd')).toBe(0.5);
    expect(getTempoMarkNormalized(cycleSpec, 'concentricEnd')).toBe(0.75);
    expect(getTempoMarkNormalized(cycleSpec, 'topHoldEnd')).toBe(1);
  });

  it('soporta tempos de tipo hold (cuenta regresiva y respiración) y sequence (multi-segmento)', () => {
    const holdTempo: TempoSpec = {
      kind: 'hold',
      enterSec: 1,
      holdSec: 10,
      exitSec: 1,
      breathPeriodSec: 4,
    };
    const holdClock = new TempoClock(holdTempo);
    const midHold = holdClock.tick(3); // 2 s dentro del hold
    expect(midHold.phase).toBe('hold');
    expect(midHold.holdRemainingSec).toBeCloseTo(8, 5);
    expect(midHold.breathPhase).toBeCloseTo(1, 5); // mitad de período de 4 s = pico inspiración
    expect(midHold.events).toContain('holdStart');

    const seqTempo: TempoSpec = {
      kind: 'sequence',
      segments: [
        {
          label: 'Hombros',
          tempo: { kind: 'cycle', periodSec: 2 },
          timeline: [{ at: 0, pose: 'a' }],
        },
        {
          label: 'Cadera',
          tempo: { kind: 'cycle', periodSec: 3 },
          timeline: [{ at: 0, pose: 'b' }],
        },
      ],
    };
    const seqClock = new TempoClock(seqTempo);
    const seg2 = seqClock.tick(3.5);
    expect(seg2.segmentIndex).toBe(1);
    expect(seg2.phaseLabel).toContain('Cadera');
    expect(seg2.segmentU).toBeCloseTo(1.5 / 3, 5);
    expect(seg2.events).toContain('segmentChange');
  });
});
