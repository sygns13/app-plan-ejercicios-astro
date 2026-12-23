import type { ExerciseDefinition, FrameSample, SkeletonDefinition } from '../types';
import { getTempoDurationSec } from '../tempo/clock';
import { resolveTimeline } from '../pose/timeline';
import { resolveExerciseDefinition, solveExerciseFrame } from '../solver';

export interface SampleExerciseOptions {
  /** Mínimo de cuadros muestreados por ciclo (por defecto 240, design.md §5.9). */
  minFramesPerCycle?: number;
  /** Variante opcional a muestrear. */
  variantId?: string;
  /** Error opcional a muestrear. */
  faultId?: string;
  /** Si es false, desactiva el recorte de límites para inspeccionar la pose cruda. */
  clampLimits?: boolean;
}

export interface SampledExerciseRun {
  definition: ExerciseDefinition;
  durationSec: number;
  cyclesSampled: number;
  framesPerCycle: number;
  dtSec: number;
  samples: FrameSample[];
  /** Muestras tomadas exactamente en cada clave nombrada del timeline (`inicio`, `abajo`, etc.). */
  poseKeySamples: Record<string, FrameSample[]>;
}

/**
 * Ejecuta el solver en Node muestreando `>= 240` cuadros por ciclo (y al menos 60 fps)
 * sobre el esqueleto entregado; cuando `alternateSides` es verdadero muestrea 2 ciclos completos
 * para cubrir ambos lados (primario y espejado).
 */
export function sampleExercise(
  rawDefinition: ExerciseDefinition,
  skeleton: SkeletonDefinition,
  options: SampleExerciseOptions = {},
): SampledExerciseRun {
  const definition = resolveExerciseDefinition(rawDefinition, options.variantId);
  const durationSec = getTempoDurationSec(definition.tempo);
  const minFrames = Math.max(60, options.minFramesPerCycle ?? 240);
  const framesPerCycle = Math.max(minFrames, Math.ceil(durationSec * 60));
  const cyclesSampled = definition.alternateSides ? 2 : 1;
  const totalFrames = framesPerCycle * cyclesSampled;
  const dtSec = durationSec / framesPerCycle;

  const samples: FrameSample[] = [];
  for (let i = 0; i < totalFrames; i++) {
    const timeSec = i * dtSec;
    const frame = solveExerciseFrame(rawDefinition, skeleton, {
      timeSec,
      variantId: options.variantId,
      faultId: options.faultId,
      clampLimits: options.clampLimits,
    });
    samples.push({ index: i, frame });
  }

  // Capturar muestras exactas en los instantes `at` de cada pose clave del timeline
  const poseKeySamples: Record<string, FrameSample[]> = {};
  if (definition.tempo.kind !== 'sequence') {
    const resolvedKeys = resolveTimeline(definition.timeline, definition.tempo);
    for (let c = 0; c < cyclesSampled; c++) {
      for (const rk of resolvedKeys) {
        // Evitar caer en rk.at === 1.0 exacto para permanecer dentro de la repetición `c`
        const uSafe = rk.at >= 1 ? 1 - 1e-7 : rk.at;
        const tPose = (c + uSafe) * durationSec;
        const frame = solveExerciseFrame(rawDefinition, skeleton, {
          timeSec: tPose,
          variantId: options.variantId,
          faultId: options.faultId,
          clampLimits: options.clampLimits,
        });
        const list = poseKeySamples[rk.pose] ?? [];
        list.push({ index: -1 - list.length, frame });
        poseKeySamples[rk.pose] = list;
      }
    }
  } else {
    for (let c = 0; c < cyclesSampled; c++) {
      let segOffsetSec = 0;
      for (const seg of definition.tempo.segments) {
        const segDur = getTempoDurationSec(seg.tempo);
        const resolvedKeys = resolveTimeline(seg.timeline, seg.tempo);
        for (const rk of resolvedKeys) {
          const uSafe = rk.at >= 1 ? 1 - 1e-6 : rk.at;
          const tPose = c * durationSec + segOffsetSec + uSafe * segDur;
          const frame = solveExerciseFrame(rawDefinition, skeleton, {
            timeSec: tPose,
            variantId: options.variantId,
            faultId: options.faultId,
            clampLimits: options.clampLimits,
          });
          const list = poseKeySamples[rk.pose] ?? [];
          list.push({ index: -1 - list.length, frame });
          poseKeySamples[rk.pose] = list;
        }
        segOffsetSec += segDur;
      }
    }
  }

  return {
    definition,
    durationSec,
    cyclesSampled,
    framesPerCycle,
    dtSec,
    samples,
    poseKeySamples,
  };
}
