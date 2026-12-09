import type { Side, TempoEvent, TempoMark, TempoPhase, TempoSpec, TimelineKey } from '../types';
import { clampScalar } from '../skeleton/conventions';
import { breathWave, positiveMod } from './curves';

export const PHASE_COLORS = {
  eccentric: '#0D9488',
  pause: '#EA580C',
  concentric: '#0F766E',
  initial: '#475569',
} as const;

export interface TempoClockSnapshot {
  timeSec: number;
  durationSec: number;
  u: number;
  segmentIndex: number;
  segmentLabel?: string;
  segmentU: number;
  segmentTempo: TempoSpec;
  segmentTimeline?: TimelineKey[];
  rep: number;
  side: Side;
  mirrored: boolean;
  phase: TempoPhase;
  phaseProgress: number;
  phaseLabel: string;
  phaseColor: string;
  breathPhase: number;
  holdRemainingSec: number | null;
  speed: number;
  paused: boolean;
  events: TempoEvent[];
}

export interface TempoClockOptions {
  alternateSides?: boolean;
  initialSpeed?: number;
  paused?: boolean;
}

const EPS = 1e-9;
const MAX_U_EXCLUSIVE = 1 - 1e-9;

export function getTempoDurationSec(tempo: TempoSpec): number {
  let duration = 0;
  switch (tempo.kind) {
    case 'reps':
      duration = tempo.eccentric + tempo.bottomHold + tempo.concentric + tempo.topHold;
      break;
    case 'cycle':
      duration = tempo.periodSec;
      break;
    case 'hold':
      duration = tempo.enterSec + tempo.holdSec + tempo.exitSec;
      break;
    case 'sequence':
      for (const seg of tempo.segments) {
        duration += getTempoDurationSec(seg.tempo);
      }
      break;
  }
  if (!(duration > 0)) {
    throw new Error('La duración total del tempo debe ser mayor que 0 segundos.');
  }
  return duration;
}

export function getTempoMarkNormalized(tempo: TempoSpec, mark: TempoMark): number {
  if (mark === 'start') return 0;
  if (mark === 'end') return 1;

  const total = getTempoDurationSec(tempo);

  if (tempo.kind === 'reps') {
    if (tempo.startAt === 'top') {
      const eEnd = tempo.eccentric / total;
      const bEnd = (tempo.eccentric + tempo.bottomHold) / total;
      const cEnd = (tempo.eccentric + tempo.bottomHold + tempo.concentric) / total;
      switch (mark) {
        case 'eccentricEnd':
          return eEnd;
        case 'bottomHoldEnd':
          return bEnd;
        case 'concentricEnd':
          return cEnd;
        case 'topHoldEnd':
          return 1;
      }
    } else {
      const cEnd = tempo.concentric / total;
      const tEnd = (tempo.concentric + tempo.topHold) / total;
      const eEnd = (tempo.concentric + tempo.topHold + tempo.eccentric) / total;
      switch (mark) {
        case 'concentricEnd':
          return cEnd;
        case 'topHoldEnd':
          return tEnd;
        case 'eccentricEnd':
          return eEnd;
        case 'bottomHoldEnd':
          return 1;
      }
    }
  }

  if (tempo.kind === 'hold') {
    const enterEnd = tempo.enterSec / total;
    const holdEnd = (tempo.enterSec + tempo.holdSec) / total;
    switch (mark) {
      case 'eccentricEnd':
        return enterEnd;
      case 'bottomHoldEnd':
        return holdEnd;
      case 'concentricEnd':
      case 'topHoldEnd':
        return 1;
    }
  }

  switch (mark) {
    case 'eccentricEnd':
      return 0.25;
    case 'bottomHoldEnd':
      return 0.5;
    case 'concentricEnd':
      return 0.75;
    case 'topHoldEnd':
      return 1;
  }
}

interface LeafPhaseEval {
  phase: TempoPhase;
  phaseProgress: number;
  phaseLabel: string;
  phaseColor: string;
  breathPhase: number;
  holdRemainingSec: number | null;
}

function evaluateLeafPhase(tempo: TempoSpec, localSec: number, duration: number): LeafPhaseEval {
  if (tempo.kind === 'cycle') {
    return {
      phase: 'cycle',
      phaseProgress: clampScalar(localSec / duration, 0, 1),
      phaseLabel: 'CICLO CONTINUO (CADENCIA)',
      phaseColor: PHASE_COLORS.eccentric,
      breathPhase: breathWave(localSec, duration),
      holdRemainingSec: null,
    };
  }

  if (tempo.kind === 'hold') {
    const t1 = tempo.enterSec;
    const t2 = tempo.enterSec + tempo.holdSec;
    if (localSec < t1 && tempo.enterSec > 0) {
      return {
        phase: 'enter',
        phaseProgress: clampScalar(localSec / tempo.enterSec, 0, 1),
        phaseLabel: 'ENTRADA A LA POSICIÓN',
        phaseColor: PHASE_COLORS.eccentric,
        breathPhase: 0,
        holdRemainingSec: tempo.holdSec,
      };
    }
    if (localSec < t2 && tempo.holdSec > 0) {
      const inHold = localSec - t1;
      return {
        phase: 'hold',
        phaseProgress: clampScalar(inHold / tempo.holdSec, 0, 1),
        phaseLabel: 'MANTENIMIENTO (RESPIRA)',
        phaseColor: PHASE_COLORS.pause,
        breathPhase: breathWave(inHold, tempo.breathPeriodSec),
        holdRemainingSec: Math.max(0, tempo.holdSec - inHold),
      };
    }
    const inExit = localSec - t2;
    return {
      phase: 'exit',
      phaseProgress: tempo.exitSec > 0 ? clampScalar(inExit / tempo.exitSec, 0, 1) : 1,
      phaseLabel: 'SALIDA CONTROLADA',
      phaseColor: PHASE_COLORS.initial,
      breathPhase: 0,
      holdRemainingSec: 0,
    };
  }

  if (tempo.kind === 'reps') {
    const stages: Array<{
      phase: TempoPhase;
      dur: number;
      label: string;
      color: string;
    }> =
      tempo.startAt === 'top'
        ? [
            {
              phase: 'eccentric',
              dur: tempo.eccentric,
              label: 'FASE CONTROLADA (BAJA)',
              color: PHASE_COLORS.eccentric,
            },
            {
              phase: 'bottomHold',
              dur: tempo.bottomHold,
              label: 'PAUSA ISOMÉTRICA (CONTROL)',
              color: PHASE_COLORS.pause,
            },
            {
              phase: 'concentric',
              dur: tempo.concentric,
              label: 'FASE CONCÉNTRICA (SUBE FIRME)',
              color: PHASE_COLORS.concentric,
            },
            {
              phase: 'topHold',
              dur: tempo.topHold,
              label: 'POSICIÓN INICIAL (RESPIRA)',
              color: PHASE_COLORS.initial,
            },
          ]
        : [
            {
              phase: 'concentric',
              dur: tempo.concentric,
              label: 'FASE CONCÉNTRICA (SUBE FIRME)',
              color: PHASE_COLORS.concentric,
            },
            {
              phase: 'topHold',
              dur: tempo.topHold,
              label: 'PAUSA ISOMÉTRICA (CONTROL)',
              color: PHASE_COLORS.pause,
            },
            {
              phase: 'eccentric',
              dur: tempo.eccentric,
              label: 'FASE CONTROLADA (BAJA)',
              color: PHASE_COLORS.eccentric,
            },
            {
              phase: 'bottomHold',
              dur: tempo.bottomHold,
              label: 'POSICIÓN INICIAL (RESPIRA)',
              color: PHASE_COLORS.initial,
            },
          ];

    let cursor = 0;
    let fallbackStage = stages[stages.length - 1]!;
    for (const st of stages) {
      if (st.dur <= 0) continue;
      fallbackStage = st;
      if (localSec < cursor + st.dur - 1e-12) {
        const progress = clampScalar((localSec - cursor) / st.dur, 0, 1);
        return {
          phase: st.phase,
          phaseProgress: progress,
          phaseLabel: st.label,
          phaseColor: st.color,
          breathPhase:
            st.phase === 'eccentric'
              ? progress * 0.6
              : st.phase === 'concentric'
                ? (1 - progress) * 0.6
                : 0.25,
          holdRemainingSec: null,
        };
      }
      cursor += st.dur;
    }

    return {
      phase: fallbackStage.phase,
      phaseProgress: 1,
      phaseLabel: fallbackStage.label,
      phaseColor: fallbackStage.color,
      breathPhase: 0,
      holdRemainingSec: null,
    };
  }

  throw new Error('No se esperaba sequence en evaluateLeafPhase.');
}

export function evaluateTempoAtTime(
  tempo: TempoSpec,
  timeSec: number,
  options: {
    alternateSides?: boolean;
    speed?: number;
    paused?: boolean;
    events?: TempoEvent[];
  } = {},
): TempoClockSnapshot {
  const durationSec = getTempoDurationSec(tempo);
  const clampedTime = Math.max(0, timeSec);
  const rawCycles = clampedTime / durationSec;
  const nearestInt = Math.round(rawCycles);
  const rep =
    nearestInt > 0 && Math.abs(rawCycles - nearestInt) < 1e-11 ? nearestInt : Math.floor(rawCycles);
  const localSec = clampScalar(clampedTime - rep * durationSec, 0, durationSec);
  const u = Math.min(MAX_U_EXCLUSIVE, clampScalar(localSec / durationSec, 0, MAX_U_EXCLUSIVE));
  const mirrored = Boolean(options.alternateSides) && rep % 2 === 1;
  const side: Side = mirrored ? 'right' : 'left';

  if (tempo.kind === 'sequence') {
    if (tempo.segments.length === 0) {
      throw new Error('Un tempo de tipo sequence debe contener al menos un segmento.');
    }
    let segStart = 0;
    let activeIdx = tempo.segments.length - 1;
    let activeDur = getTempoDurationSec(tempo.segments[activeIdx]!.tempo);
    for (let i = 0; i < tempo.segments.length; i++) {
      const d = getTempoDurationSec(tempo.segments[i]!.tempo);
      if (localSec < segStart + d - 1e-12 || i === tempo.segments.length - 1) {
        activeIdx = i;
        activeDur = d;
        break;
      }
      segStart += d;
    }
    const seg = tempo.segments[activeIdx]!;
    const segLocalSec = clampScalar(localSec - segStart, 0, activeDur);
    const segmentU = Math.min(
      MAX_U_EXCLUSIVE,
      clampScalar(segLocalSec / activeDur, 0, MAX_U_EXCLUSIVE),
    );
    const leafEval =
      seg.tempo.kind === 'sequence'
        ? evaluateTempoAtTime(seg.tempo, segLocalSec)
        : evaluateLeafPhase(seg.tempo, segLocalSec, activeDur);

    return {
      timeSec: clampedTime,
      durationSec,
      u,
      segmentIndex: activeIdx,
      segmentLabel: `${seg.label} · ${leafEval.phaseLabel}`,
      segmentU,
      segmentTempo: seg.tempo,
      segmentTimeline: seg.timeline,
      rep,
      side,
      mirrored,
      phase: leafEval.phase,
      phaseProgress: leafEval.phaseProgress,
      phaseLabel: `${seg.label} · ${leafEval.phaseLabel}`,
      phaseColor: leafEval.phaseColor,
      breathPhase: leafEval.breathPhase,
      holdRemainingSec: leafEval.holdRemainingSec,
      speed: options.speed ?? 1,
      paused: options.paused ?? false,
      events: options.events ?? [],
    };
  }

  const leaf = evaluateLeafPhase(tempo, localSec, durationSec);
  return {
    timeSec: clampedTime,
    durationSec,
    u,
    segmentIndex: 0,
    segmentU: u,
    segmentTempo: tempo,
    rep,
    side,
    mirrored,
    phase: leaf.phase,
    phaseProgress: leaf.phaseProgress,
    phaseLabel: leaf.phaseLabel,
    phaseColor: leaf.phaseColor,
    breathPhase: leaf.breathPhase,
    holdRemainingSec: leaf.holdRemainingSec,
    speed: options.speed ?? 1,
    paused: options.paused ?? false,
    events: options.events ?? [],
  };
}

interface ScheduledEvent {
  at: number;
  order: number;
  event: TempoEvent;
}

function buildCycleEvents(
  tempo: TempoSpec,
  cycleIndex: number,
  durationSec: number,
): ScheduledEvent[] {
  const base = cycleIndex * durationSec;
  const list: ScheduledEvent[] = [];

  if (cycleIndex > 0) {
    list.push({ at: base, order: 0, event: 'repEnd' });
  }
  list.push({ at: base, order: 1, event: 'repStart' });

  if (tempo.kind === 'reps') {
    if (tempo.startAt === 'top') {
      const tEccEnd = base + tempo.eccentric;
      const tConcStart = tEccEnd + tempo.bottomHold;
      const tConcEnd = tConcStart + tempo.concentric;
      if (tempo.eccentric > 0) {
        list.push({ at: tEccEnd, order: 2, event: 'eccentricEnd' });
      }
      if (tempo.concentric > 0) {
        list.push({ at: tConcStart, order: 3, event: 'concentricStart' });
        if (tempo.topHold > 0) {
          list.push({ at: tConcEnd, order: 4, event: 'concentricEnd' });
        } else {
          list.push({ at: base + durationSec, order: -1, event: 'concentricEnd' });
        }
      }
    } else {
      if (tempo.concentric > 0) {
        list.push({ at: base, order: 2, event: 'concentricStart' });
        list.push({ at: base + tempo.concentric, order: 3, event: 'concentricEnd' });
      }
      if (tempo.eccentric > 0) {
        const tEccEnd = base + tempo.concentric + tempo.topHold + tempo.eccentric;
        if (tempo.bottomHold > 0) {
          list.push({ at: tEccEnd, order: 4, event: 'eccentricEnd' });
        } else {
          list.push({ at: base + durationSec, order: -1, event: 'eccentricEnd' });
        }
      }
    }
  } else if (tempo.kind === 'hold') {
    list.push({ at: base + tempo.enterSec, order: 2, event: 'holdStart' });
    list.push({ at: base + tempo.enterSec + tempo.holdSec, order: 3, event: 'holdEnd' });
  } else if (tempo.kind === 'sequence') {
    let cursor = 0;
    for (let i = 0; i < tempo.segments.length; i++) {
      if (i > 0) {
        list.push({ at: base + cursor, order: 2 + i, event: 'segmentChange' });
      }
      cursor += getTempoDurationSec(tempo.segments[i]!.tempo);
    }
  }

  return list;
}

export class TempoClock {
  private tempo: TempoSpec;
  private alternateSides: boolean;
  private speed: number;
  private paused: boolean;
  private timeSec = 0;
  private freshStart = true;

  constructor(tempo: TempoSpec, options: TempoClockOptions = {}) {
    getTempoDurationSec(tempo); // valida duración > 0
    this.tempo = tempo;
    this.alternateSides = Boolean(options.alternateSides);
    this.speed = this.validateSpeed(options.initialSpeed ?? 1);
    this.paused = Boolean(options.paused);
  }

  private validateSpeed(speed: number): number {
    if (!Number.isFinite(speed) || speed <= 0) {
      throw new Error('La velocidad del reloj de tempo debe ser un número positivo.');
    }
    return speed;
  }

  getSnapshot(events: TempoEvent[] = []): TempoClockSnapshot {
    return evaluateTempoAtTime(this.tempo, this.timeSec, {
      alternateSides: this.alternateSides,
      speed: this.speed,
      paused: this.paused,
      events,
    });
  }

  getSpeed(): number {
    return this.speed;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setSpeed(nextSpeed: number): TempoClockSnapshot {
    this.speed = this.validateSpeed(nextSpeed);
    return this.getSnapshot([]);
  }

  pause(): TempoClockSnapshot {
    this.paused = true;
    return this.getSnapshot([]);
  }

  play(): TempoClockSnapshot {
    this.paused = false;
    return this.getSnapshot([]);
  }

  togglePause(): TempoClockSnapshot {
    this.paused = !this.paused;
    return this.getSnapshot([]);
  }

  reset(): TempoClockSnapshot {
    this.timeSec = 0;
    this.freshStart = true;
    return this.getSnapshot([]);
  }

  /**
   * Posiciona directamente el tiempo absoluto (segundos en escala 1.0x) sin emitir eventos espurios.
   */
  setTime(nextTimeSec: number): TempoClockSnapshot {
    this.timeSec = Math.max(0, nextTimeSec);
    this.freshStart = this.timeSec === 0;
    return this.getSnapshot([]);
  }

  /**
   * Posiciona la barra de progreso `u ∈ [0, 1]` dentro de la repetición actual (o `rep` dada)
   * sin disparar eventos.
   */
  scrub(progress01: number, rep?: number): TempoClockSnapshot {
    const duration = getTempoDurationSec(this.tempo);
    const currentRep = rep ?? this.getSnapshot().rep;
    const clampedU = Math.min(MAX_U_EXCLUSIVE, clampScalar(progress01, 0, 1));
    this.timeSec = Math.max(0, currentRep * duration + clampedU * duration);
    this.freshStart = false;
    return this.getSnapshot([]);
  }

  /**
   * Avanza o retrocede un número entero de cuadros (`deltaFrames / fps` segundos de ciclo).
   * Si retrocede por debajo de 0, envuelve de forma continua dentro del período del ejercicio
   * (respetando la paridad de 2 ciclos si `alternateSides` está activo).
   */
  stepFrame(deltaFrames: number, fps = 60): TempoClockSnapshot {
    if (fps <= 0) {
      throw new Error('Los FPS para avance por cuadro deben ser mayores que 0.');
    }
    const duration = getTempoDurationSec(this.tempo);
    const dt = deltaFrames / fps;
    const rawNext = this.timeSec + dt;
    if (rawNext >= 0) {
      // Redondear a múltiplos de 1/(fps*1000) para evitar deriva de coma flotante tras 60 pasos
      this.timeSec = Math.round(rawNext * fps * 1000) / (fps * 1000);
    } else {
      const wrapPeriod = this.alternateSides ? duration * 2 : duration;
      this.timeSec = positiveMod(rawNext, wrapPeriod);
    }
    this.freshStart = false;
    return this.getSnapshot([]);
  }

  /**
   * Avanza el reloj con tiempo real transcurrido (`deltaRealSec`), escalado por `speed`,
   * y emite los eventos de tempo cruzados en orden cronológico.
   */
  tick(deltaRealSec: number): TempoClockSnapshot {
    if (this.paused || deltaRealSec <= 0) {
      return this.getSnapshot([]);
    }

    const duration = getTempoDurationSec(this.tempo);
    const prev = this.timeSec;
    const next = prev + deltaRealSec * this.speed;
    const includeZero = this.freshStart && prev === 0;

    const minCycle = Math.max(0, Math.floor(prev / duration) - 1);
    const maxCycle = Math.floor((next + EPS) / duration) + 1;
    const candidates: ScheduledEvent[] = [];

    for (let c = minCycle; c <= maxCycle; c++) {
      candidates.push(...buildCycleEvents(this.tempo, c, duration));
    }

    candidates.sort((a, b) => (Math.abs(a.at - b.at) > EPS ? a.at - b.at : a.order - b.order));

    const fired: TempoEvent[] = [];
    for (const item of candidates) {
      const startsAtZero = includeZero && Math.abs(item.at) <= EPS;
      const crossed = item.at > prev + EPS && item.at <= next + EPS;
      if (startsAtZero || crossed) {
        fired.push(item.event);
      }
    }

    this.timeSec = next;
    this.freshStart = false;
    return this.getSnapshot(fired);
  }
}
