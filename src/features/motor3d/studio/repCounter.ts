import type { PhaseNumber } from '@/data/plan/cargas';
import type { ExerciseStudioContent } from '@/features/ejercicios/schema';
import type { ExerciseDefinition, FrameResult, TempoEvent } from '../core';

export type CounterMode = 'reps' | 'hold' | 'cycle' | 'sequence';

export interface PrescriptionTarget {
  mode: CounterMode;
  sets: number;
  repsPerSet: number;
  holdTargetSec: number;
  cadenceSpm: number | null;
}

export interface RepCounterState {
  mode: CounterMode;
  currentSet: number;
  totalSets: number;
  currentRep: number;
  totalReps: number;
  completedSets: number;
  finishedAll: boolean;
  holdRemainingSec: number;
  holdTargetSec: number;
  holdActive: boolean;
  stepsCount: number;
  cadenceSpm: number | null;
  displayLabel: string;
}

export type RepCounterEvent =
  | { kind: 'tempoCue'; event: TempoEvent; text: string }
  | { kind: 'repComplete'; rep: number; totalReps: number; set: number; totalSets: number }
  | { kind: 'setComplete'; completedSet: number; totalSets: number }
  | { kind: 'workoutComplete'; totalSets: number }
  | { kind: 'holdTick'; secondsLeft: number }
  | { kind: 'stepBeat'; foot: 'left' | 'right' };

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function parseMaxFromRange(raw: string): number {
  const parts = raw
    .split(/[-–]/)
    .map((p) => Number.parseInt(p.replace(/[^\d]/g, ''), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (parts.length === 0) return 0;
  return Math.max(...parts);
}

/**
 * Extrae series, repeticiones (o segundos sostenidos) por fase a partir de la prescripción
 * del ejercicio (`RF-AVZ-03`, `design.md` §5.12). En rangos como `10-12` o `30-45 s`
 * usa el valor máximo por defecto (editable por el usuario).
 */
export function resolvePrescriptionTarget(
  content: Pick<ExerciseStudioContent, 'prescripciones' | 'categoria'>,
  definition: Pick<ExerciseDefinition, 'id' | 'category' | 'tempo'>,
  phase: PhaseNumber,
): PrescriptionTarget {
  const mode: CounterMode = definition.tempo.kind;
  const rawText = content.prescripciones.map((p) => p.texto).join(' | ');

  // Defaults seguros por fase y tipo
  let sets = phase === 3 ? 4 : 3;
  let repsPerSet = phase === 3 ? 10 : 12;
  let holdTargetSec = 30;
  let cadenceSpm: number | null = null;

  if (definition.tempo.kind === 'cycle') {
    const isStepCadence =
      definition.category === 'running' ||
      definition.id === 'caminata_energica' ||
      definition.id === 'skipping_bajo';
    if (isStepCadence) {
      cadenceSpm = Math.round(120 / definition.tempo.periodSec);
    }
    sets = 1;
    repsPerSet = 10;
  }

  if (definition.tempo.kind === 'hold') {
    // Buscar patrones como "3×30-45 s" o "20-30 s" o "30 s"
    const setsHoldMatch = /(\d+(?:-\d+)?)\s*[×x]\s*(\d+(?:-\d+)?)\s*s\b/i.exec(rawText);
    if (setsHoldMatch) {
      sets = clampInt(parseMaxFromRange(setsHoldMatch[1]!) || 2, 1, 10);
      holdTargetSec = clampInt(parseMaxFromRange(setsHoldMatch[2]!) || 30, 5, 180);
    } else {
      const onlyHoldMatch = /(\d+(?:-\d+)?)\s*s\b/i.exec(rawText);
      if (onlyHoldMatch) {
        holdTargetSec = clampInt(parseMaxFromRange(onlyHoldMatch[1]!) || 30, 5, 180);
      }
      const roundsMatch = /(\d+(?:-\d+)?)\s*(?:rondas|series)/i.exec(rawText);
      if (roundsMatch) {
        sets = clampInt(parseMaxFromRange(roundsMatch[1]!) || 2, 1, 10);
      } else {
        sets = 2;
      }
    }
    return {
      mode,
      sets,
      repsPerSet: 1,
      holdTargetSec,
      cadenceSpm: null,
    };
  }

  if (definition.tempo.kind === 'sequence') {
    sets = 1;
    repsPerSet = definition.tempo.segments.length;
    return { mode, sets, repsPerSet, holdTargetSec, cadenceSpm: null };
  }

  // Buscar patrones de fuerza "3×10-12 (F1) → 4×8-10 (F3)" o "3×12-15"
  const pairRegex = /(\d+(?:-\d+)?)\s*[×x]\s*(\d+(?:-\d+)?)(?:\s*(?:reps?|por\s+lado))?/gi;
  const matches = [...rawText.matchAll(pairRegex)].filter(
    // Evitar confundir "3×30 s" con repeticiones
    (m) => !/^\s*s\b/i.test(rawText.slice((m.index ?? 0) + m[0].length)),
  );

  if (matches.length >= 2) {
    // Primera pareja suele corresponder a F1 y la última a F3; F2 interpola o toma la primera/intermedia
    const picked =
      phase === 1
        ? matches[0]!
        : phase === 3
          ? matches[matches.length - 1]!
          : matches[Math.min(1, matches.length - 1)]!;
    sets = clampInt(parseMaxFromRange(picked[1]!) || sets, 1, 12);
    repsPerSet = clampInt(parseMaxFromRange(picked[2]!) || repsPerSet, 1, 50);
  } else if (matches.length === 1) {
    const only = matches[0]!;
    sets = clampInt(parseMaxFromRange(only[1]!) || sets, 1, 12);
    repsPerSet = clampInt(parseMaxFromRange(only[2]!) || repsPerSet, 1, 50);
  } else {
    const simpleReps = /(\d+(?:-\d+)?)\s*reps?\b/i.exec(rawText);
    if (simpleReps) {
      repsPerSet = clampInt(parseMaxFromRange(simpleReps[1]!) || 10, 1, 50);
      sets = 2;
    }
  }

  return {
    mode,
    sets,
    repsPerSet,
    holdTargetSec,
    cadenceSpm,
  };
}

export function formatCounterLabel(state: Omit<RepCounterState, 'displayLabel'>): string {
  if (state.mode === 'hold') {
    const secs = Math.ceil(Math.max(0, state.holdRemainingSec));
    if (state.finishedAll) {
      return `Serie ${state.totalSets}/${state.totalSets} · ¡Completado!`;
    }
    return `Serie ${state.currentSet}/${state.totalSets} · Mantén ${secs} s`;
  }

  if (state.mode === 'cycle') {
    if (state.cadenceSpm !== null) {
      return `Cadencia ${state.cadenceSpm} ppm · Pasos ${state.stepsCount}`;
    }
    return `Ciclos ${state.currentRep}`;
  }

  if (state.finishedAll) {
    return `Serie ${state.totalSets}/${state.totalSets} · ¡Completado!`;
  }

  return `Serie ${state.currentSet}/${state.totalSets} · Rep ${state.currentRep}/${state.totalReps}`;
}

const DEFAULT_TEMPO_CUES: Partial<Record<TempoEvent, string>> = {
  repStart: 'Baja controlado',
  eccentricEnd: 'Pausa',
  concentricStart: 'Sube firme',
  holdStart: 'Mantén la posición y respira',
  holdEnd: 'Sale controlado',
};

/**
 * Controlador determinista de conteo de series, repeticiones, cuenta regresiva en sostenidos
 * y pulsos de cadencia en running (`RF-AVZ-03`, `design.md` §5.12).
 */
export class RepCounterController {
  private mode: CounterMode;
  private totalSets: number;
  private totalReps: number;
  private holdTargetSec: number;
  private cadenceSpm: number | null;
  private voiceCues: Partial<Record<TempoEvent, string>>;

  private currentSet = 1;
  private currentRep = 0;
  private completedSets = 0;
  private finishedAll = false;
  private holdRemainingSec: number;
  private holdActive = false;
  private lastAnnouncedHoldSec: number | null = null;
  private stepsCount = 0;
  private lastHalfCycleBucket = -1;

  constructor(target: PrescriptionTarget, voiceCues?: Partial<Record<TempoEvent, string>>) {
    this.mode = target.mode;
    this.totalSets = clampInt(target.sets, 1, 20);
    this.totalReps = clampInt(target.repsPerSet, 1, 100);
    this.holdTargetSec = clampInt(target.holdTargetSec, 5, 300);
    this.cadenceSpm = target.cadenceSpm;
    this.holdRemainingSec = this.holdTargetSec;
    this.voiceCues = voiceCues ?? {};
  }

  getState(): RepCounterState {
    const base = {
      mode: this.mode,
      currentSet: this.currentSet,
      totalSets: this.totalSets,
      currentRep: this.currentRep,
      totalReps: this.totalReps,
      completedSets: this.completedSets,
      finishedAll: this.finishedAll,
      holdRemainingSec: this.holdRemainingSec,
      holdTargetSec: this.holdTargetSec,
      holdActive: this.holdActive,
      stepsCount: this.stepsCount,
      cadenceSpm: this.cadenceSpm,
    };
    return {
      ...base,
      displayLabel: formatCounterLabel(base),
    };
  }

  reset(): RepCounterState {
    this.currentSet = 1;
    this.currentRep = 0;
    this.completedSets = 0;
    this.finishedAll = false;
    this.holdRemainingSec = this.holdTargetSec;
    this.holdActive = false;
    this.lastAnnouncedHoldSec = null;
    this.stepsCount = 0;
    this.lastHalfCycleBucket = -1;
    return this.getState();
  }

  updateTargets(next: {
    sets?: number;
    repsPerSet?: number;
    holdTargetSec?: number;
  }): RepCounterState {
    if (next.sets !== undefined) {
      this.totalSets = clampInt(next.sets, 1, 20);
      this.currentSet = Math.min(this.currentSet, this.totalSets);
    }
    if (next.repsPerSet !== undefined) {
      this.totalReps = clampInt(next.repsPerSet, 1, 100);
      this.currentRep = Math.min(this.currentRep, this.totalReps);
    }
    if (next.holdTargetSec !== undefined) {
      this.holdTargetSec = clampInt(next.holdTargetSec, 5, 300);
      this.holdRemainingSec = this.holdTargetSec;
      this.lastAnnouncedHoldSec = null;
    }
    this.finishedAll = false;
    return this.getState();
  }

  /**
   * Indica si el reloj visual de un ejercicio `hold` debe seguir sosteniendo la postura
   * con respiración antes de pasar a la fase `exit` (acuerdo Puerta F8 / Option 1).
   */
  shouldKeepHoldingPose(): boolean {
    return this.mode === 'hold' && !this.finishedAll && this.holdRemainingSec > 0.05;
  }

  processFrame(
    frame: Pick<FrameResult, 'u' | 'rep' | 'phase' | 'events'>,
    deltaRealSec: number,
    isPlaying: boolean,
    speed: number,
  ): RepCounterEvent[] {
    if (!isPlaying) return [];
    const emitted: RepCounterEvent[] = [];

    // 1. Modo ciclo (running / caminata / skipping): metrónomo de cadencia 2 pasos por ciclo
    if (this.mode === 'cycle') {
      const bucket = frame.rep * 2 + (frame.u >= 0.5 ? 1 : 0);
      if (bucket !== this.lastHalfCycleBucket && bucket >= 0) {
        this.lastHalfCycleBucket = bucket;
        this.stepsCount++;
        emitted.push({
          kind: 'stepBeat',
          foot: bucket % 2 === 0 ? 'left' : 'right',
        });
      }
      if (frame.events.includes('repEnd')) {
        this.currentRep++;
      }
      return emitted;
    }

    // 2. Modo sostenido (planchas / estiramientos): cuenta regresiva prescrita (p. ej. 30 s → 0 s)
    if (this.mode === 'hold') {
      if (frame.phase === 'hold') {
        if (!this.holdActive) {
          this.holdActive = true;
          if (this.finishedAll) {
            this.reset();
            this.holdActive = true;
          }
          const cueText = this.voiceCues.repStart ?? DEFAULT_TEMPO_CUES.holdStart;
          if (cueText) {
            emitted.push({ kind: 'tempoCue', event: 'holdStart', text: cueText });
          }
        }

        const prevCeil = Math.ceil(this.holdRemainingSec);
        const dt = Math.max(0, deltaRealSec) * Math.max(0.25, speed);
        this.holdRemainingSec = Math.max(0, this.holdRemainingSec - dt);
        const nextCeil = Math.ceil(this.holdRemainingSec);

        if (nextCeil !== prevCeil && nextCeil > 0) {
          const halfMark = Math.floor(this.holdTargetSec / 2);
          const isMilestone =
            nextCeil <= 5 || nextCeil === 10 || (halfMark >= 12 && nextCeil === halfMark);
          if (isMilestone && this.lastAnnouncedHoldSec !== nextCeil) {
            this.lastAnnouncedHoldSec = nextCeil;
            emitted.push({ kind: 'holdTick', secondsLeft: nextCeil });
          }
        }

        if (this.holdRemainingSec <= 0 && prevCeil > 0) {
          this.completedSets++;
          emitted.push({
            kind: 'setComplete',
            completedSet: this.currentSet,
            totalSets: this.totalSets,
          });
          if (this.currentSet >= this.totalSets) {
            this.finishedAll = true;
            emitted.push({ kind: 'workoutComplete', totalSets: this.totalSets });
          } else {
            this.currentSet++;
          }
        }
      } else if (frame.phase === 'enter' && this.holdActive) {
        // Nueva entrada tras salir de la serie anterior: recargar contador para la siguiente serie
        this.holdActive = false;
        this.lastAnnouncedHoldSec = null;
        if (!this.finishedAll) {
          this.holdRemainingSec = this.holdTargetSec;
        }
      }
      return emitted;
    }

    // 3. Modo repeticiones / secuencia
    for (const ev of frame.events) {
      if (ev === 'repEnd') {
        if (this.finishedAll) {
          this.reset();
        }
        this.currentRep++;
        emitted.push({
          kind: 'repComplete',
          rep: this.currentRep,
          totalReps: this.totalReps,
          set: this.currentSet,
          totalSets: this.totalSets,
        });

        if (this.currentRep >= this.totalReps) {
          this.completedSets++;
          emitted.push({
            kind: 'setComplete',
            completedSet: this.currentSet,
            totalSets: this.totalSets,
          });
          if (this.currentSet >= this.totalSets) {
            this.finishedAll = true;
            emitted.push({ kind: 'workoutComplete', totalSets: this.totalSets });
          } else {
            this.currentSet++;
            this.currentRep = 0;
          }
        }
      } else if (
        ev === 'repStart' ||
        ev === 'eccentricEnd' ||
        ev === 'concentricStart' ||
        ev === 'concentricEnd' ||
        ev === 'segmentChange'
      ) {
        const text = this.voiceCues[ev] ?? DEFAULT_TEMPO_CUES[ev];
        if (text) {
          emitted.push({ kind: 'tempoCue', event: ev, text });
        }
      }
    }

    return emitted;
  }
}
