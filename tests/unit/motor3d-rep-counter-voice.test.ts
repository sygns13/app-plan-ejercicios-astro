import { describe, expect, it } from 'vitest';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import {
  RepCounterController,
  resolvePrescriptionTarget,
} from '@/features/motor3d/studio/repCounter';
import {
  VoiceCoach,
  selectSpanishVoice,
  type SpeechSynthLike,
  type SpeechVoiceLike,
} from '@/features/motor3d/studio/voice';

describe('T9.3 — Conteo de series/reps, cuenta regresiva, metrónomo y voz española (RF-AVZ-03)', () => {
  it('parsea prescripciones por fase usando el máximo de rangos (10-12 → 12, 30-45 s → 45 s)', () => {
    const sentadilla = getExerciseDefinition('sentadilla_copa')!;
    const sentContent = {
      categoria: 'pierna' as const,
      prescripciones: [
        { contexto: 'F' as const, texto: 'Lunes (Fuerza 1): 3×10-12 (F1) → 4×8-10 (F3)' },
      ],
    };
    const f1 = resolvePrescriptionTarget(sentContent, sentadilla, 1);
    const f3 = resolvePrescriptionTarget(sentContent, sentadilla, 3);
    expect(f1).toMatchObject({ mode: 'reps', sets: 3, repsPerSet: 12 });
    expect(f3).toMatchObject({ mode: 'reps', sets: 4, repsPerSet: 10 });

    const plancha = getExerciseDefinition('plancha_frontal')!;
    const planchaContent = {
      categoria: 'core' as const,
      prescripciones: [{ contexto: 'F' as const, texto: 'Viernes: 3×30-45 s · Descanso 60 s' }],
    };
    const holdTarget = resolvePrescriptionTarget(planchaContent, plancha, 1);
    expect(holdTarget).toMatchObject({ mode: 'hold', sets: 3, holdTargetSec: 45 });

    const run = getExerciseDefinition('running_plano')!;
    const runTarget = resolvePrescriptionTarget(
      { categoria: 'running', prescripciones: [] },
      run,
      1,
    );
    expect(runTarget.mode).toBe('cycle');
    expect(runTarget.cadenceSpm).toBeGreaterThanOrEqual(170);
    expect(runTarget.cadenceSpm).toBeLessThanOrEqual(180);
  });

  it('cuenta repeticiones y avanza series correctamente hasta completar el bloque', () => {
    const ctrl = new RepCounterController(
      { mode: 'reps', sets: 2, repsPerSet: 2, holdTargetSec: 30, cadenceSpm: null },
      { repStart: 'Baja controlado' },
    );

    expect(ctrl.getState().displayLabel).toBe('Serie 1/2 · Rep 0/2');

    const ev1 = ctrl.processFrame(
      { u: 0, rep: 1, phase: 'eccentric', events: ['repEnd', 'repStart'] },
      0.016,
      true,
      1,
    );
    expect(ev1.some((e) => e.kind === 'repComplete' && e.rep === 1)).toBe(true);
    expect(ctrl.getState().displayLabel).toBe('Serie 1/2 · Rep 1/2');

    const ev2 = ctrl.processFrame(
      { u: 0, rep: 2, phase: 'eccentric', events: ['repEnd'] },
      0.016,
      true,
      1,
    );
    expect(ev2.some((e) => e.kind === 'setComplete' && e.completedSet === 1)).toBe(true);
    expect(ctrl.getState().displayLabel).toBe('Serie 2/2 · Rep 0/2');

    ctrl.processFrame({ u: 0, rep: 3, phase: 'eccentric', events: ['repEnd'] }, 0.016, true, 1);
    const ev4 = ctrl.processFrame(
      { u: 0, rep: 4, phase: 'eccentric', events: ['repEnd'] },
      0.016,
      true,
      1,
    );
    expect(ev4.some((e) => e.kind === 'workoutComplete')).toBe(true);
    expect(ctrl.getState().finishedAll).toBe(true);
  });

  it('en ejercicios sostenidos ejecuta cuenta regresiva prescrita y emite hitos (mitad, 10 s y 5..1)', () => {
    const ctrl = new RepCounterController({
      mode: 'hold',
      sets: 1,
      repsPerSet: 1,
      holdTargetSec: 30,
      cadenceSpm: null,
    });

    const announced: number[] = [];
    for (let i = 0; i < 31; i++) {
      const evs = ctrl.processFrame({ u: 0.4, rep: 0, phase: 'hold', events: [] }, 1.0, true, 1);
      for (const e of evs) {
        if (e.kind === 'holdTick') announced.push(e.secondsLeft);
      }
    }

    expect(announced).toEqual([15, 10, 5, 4, 3, 2, 1]);
    expect(ctrl.getState().finishedAll).toBe(true);
    expect(ctrl.shouldKeepHoldingPose()).toBe(false);
  });

  it('en running emite 2 pulsos de metrónomo por ciclo (pie izquierdo y derecho)', () => {
    const ctrl = new RepCounterController({
      mode: 'cycle',
      sets: 1,
      repsPerSet: 1,
      holdTargetSec: 30,
      cadenceSpm: 175,
    });
    const evA = ctrl.processFrame({ u: 0.1, rep: 0, phase: 'cycle', events: [] }, 0.016, true, 1);
    const evB = ctrl.processFrame({ u: 0.6, rep: 0, phase: 'cycle', events: [] }, 0.016, true, 1);
    expect(evA).toEqual([{ kind: 'stepBeat', foot: 'left' }]);
    expect(evB).toEqual([{ kind: 'stepBeat', foot: 'right' }]);
    expect(ctrl.getState().stepsCount).toBe(2);
  });

  it('selecciona voces en español respetando es-PE → es-419 → es-US → es-MX → es-ES → cualquier es', () => {
    const listFull: SpeechVoiceLike[] = [
      { lang: 'en-US', name: 'English' },
      { lang: 'es-ES', name: 'España' },
      { lang: 'es-MX', name: 'México' },
      { lang: 'es-PE', name: 'Perú' },
    ];
    expect(selectSpanishVoice(listFull)?.lang).toBe('es-PE');

    const list419: SpeechVoiceLike[] = [
      { lang: 'es-ES', name: 'España' },
      { lang: 'es-419', name: 'Latam' },
      { lang: 'es-US', name: 'US' },
    ];
    expect(selectSpanishVoice(list419)?.lang).toBe('es-419');

    const listFallback: SpeechVoiceLike[] = [
      { lang: 'fr-FR', name: 'Français' },
      { lang: 'es-AR', name: 'Argentina' },
    ];
    expect(selectSpanishVoice(listFallback)?.lang).toBe('es-AR');
    expect(selectSpanishVoice([{ lang: 'en-US', name: 'English' }])).toBeNull();
  });

  it('evita solapamiento de voz a 1.5× cuando speechSynthesis está ocupado o en ventana mínima', () => {
    let fakeTimeMs = 1000;
    const fakeSynth: SpeechSynthLike = {
      speaking: false,
      getVoices: () => [{ lang: 'es-PE', name: 'Perú' }],
      speak: () => {},
      cancel: () => {},
    };

    const coach = new VoiceCoach({
      mode: 'voz',
      speed: 1.5,
      synth: fakeSynth,
      nowFn: () => fakeTimeMs,
    });

    // Primer cue pasa
    expect(coach.speak('Baja controlado', 'normal')).toBe(true);
    // Mientras está hablando, cualquier nuevo cue se descarta sin solaparse
    fakeSynth.speaking = true;
    fakeTimeMs += 200;
    expect(coach.speak('Pausa', 'normal')).toBe(false);
    expect(coach.speak('Repetición 1', 'high')).toBe(false);

    // Al terminar de hablar pero dentro de ventana mínima (< 700ms a 1.5x), cue normal se descarta
    fakeSynth.speaking = false;
    fakeTimeMs += 200; // +400ms total
    expect(coach.speak('Sube firme', 'normal')).toBe(false);

    // Tras pasar la ventana mínima (>= 700ms), pasa limpio
    fakeTimeMs += 400; // +800ms total
    expect(coach.speak('Sube firme', 'normal')).toBe(true);
    expect(coach.getSpokenHistory()).toEqual(['Baja controlado', 'Sube firme']);
  });
});
