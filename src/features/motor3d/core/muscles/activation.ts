import type { FaultSpec, MuscleRegion, MuscleSpec, Side, TempoPhase } from '../types';
import { clampScalar, oppositeSide } from '../skeleton/conventions';
import { MUSCLE_CHANNEL_COUNT, getMuscleChannelIndex } from './regions';

export interface MuscleActivationResult {
  /** 36 canales [0..1] para `uActivation[36]`. */
  muscleActivation: number[];
  /** 36 canales [0..1] para `uFault[36]` (rojo en modo error). */
  faultActivation: number[];
  /** Mapa resumido por región para leyenda HTML e inspección. */
  activeMuscles: Partial<Record<MuscleRegion, { left: number; right: number }>>;
}

function resolveMuscleLevel(
  level: MuscleSpec['level'],
  phase: TempoPhase,
  phaseProgress: number,
): number {
  if (typeof level === 'number') {
    return clampScalar(level, 0, 1);
  }
  const exact = level[phase];
  if (exact !== undefined) {
    // Suavizado ligero durante fases dinámicas si el mapa define picos
    return clampScalar(exact, 0, 1);
  }
  // Fallback razonable cuando solo se definieron algunas fases
  if (phase === 'enter') return clampScalar((level.hold ?? 0) * phaseProgress, 0, 1);
  if (phase === 'exit') return clampScalar((level.hold ?? 0) * (1 - phaseProgress), 0, 1);
  return 0;
}

export function computeMuscleActivation(
  specs: readonly MuscleSpec[],
  phase: TempoPhase,
  phaseProgress: number,
  mirrored: boolean,
  activeFault?: FaultSpec,
  faultAmount = 1,
): MuscleActivationResult {
  const muscleActivation = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
  const faultActivation = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
  const activeMuscles: Partial<Record<MuscleRegion, { left: number; right: number }>> = {};

  const setRegionSide = (region: MuscleRegion, side: Side, value: number) => {
    const idx = getMuscleChannelIndex(region, side);
    const nextVal = Math.max(muscleActivation[idx] ?? 0, value);
    muscleActivation[idx] = nextVal;
    const entry = activeMuscles[region] ?? { left: 0, right: 0 };
    entry[side] = Math.max(entry[side], nextVal);
    activeMuscles[region] = entry;
  };

  for (const spec of specs) {
    const val = resolveMuscleLevel(spec.level, phase, phaseProgress);
    if (val <= 0) continue;

    if (!spec.side || spec.side === 'both') {
      setRegionSide(spec.region, 'left', val);
      setRegionSide(spec.region, 'right', val);
    } else {
      const effectiveSide = mirrored ? oppositeSide(spec.side) : spec.side;
      setRegionSide(spec.region, effectiveSide, val);
    }
  }

  if (activeFault && faultAmount > 0) {
    const fVal = clampScalar(faultAmount, 0, 1);
    for (const region of activeFault.regions) {
      faultActivation[getMuscleChannelIndex(region, 'left')] = fVal;
      faultActivation[getMuscleChannelIndex(region, 'right')] = fVal;
    }
  }

  return {
    muscleActivation,
    faultActivation,
    activeMuscles,
  };
}
