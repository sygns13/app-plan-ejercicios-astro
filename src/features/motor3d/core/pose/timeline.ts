import type { EaseCurve, TempoSpec, TimelineKey } from '../types';
import { clampScalar } from '../skeleton/conventions';
import { getTempoMarkNormalized } from '../tempo/clock';
import { applyEase } from '../tempo/curves';

export interface ResolvedTimelineKey {
  at: number;
  pose: string;
  ease: EaseCurve;
}

export interface TimelineEvaluation {
  poseA: string;
  poseB: string;
  rawWeight: number;
  weight: number;
}

const SPAN_EPS = 1e-9;

export function resolveTimeline(
  timeline: readonly TimelineKey[],
  tempo: TempoSpec,
): ResolvedTimelineKey[] {
  if (timeline.length === 0) {
    throw new Error('La línea de tiempo (timeline) debe contener al menos una clave.');
  }

  return timeline
    .map((item, idx) => ({
      idx,
      at:
        typeof item.at === 'number'
          ? clampScalar(item.at, 0, 1)
          : getTempoMarkNormalized(tempo, item.at),
      pose: item.pose,
      ease: item.ease ?? 'smooth',
    }))
    .sort((a, b) => (Math.abs(a.at - b.at) > SPAN_EPS ? a.at - b.at : a.idx - b.idx))
    .map(({ at, pose, ease }) => ({ at, pose, ease }));
}

/**
 * Evalúa la línea de tiempo en `u ∈ [0, 1]` devolviendo el par de poses adyacentes
 * y el peso interpolado con la curva de easing del tramo activo.
 */
export function evaluateTimeline(
  timeline: readonly TimelineKey[],
  tempo: TempoSpec,
  u: number,
): TimelineEvaluation {
  const keys = resolveTimeline(timeline, tempo);
  if (keys.length === 1) {
    return {
      poseA: keys[0]!.pose,
      poseB: keys[0]!.pose,
      rawWeight: 0,
      weight: 0,
    };
  }

  const uNorm = clampScalar(u, 0, 1);

  // Caso 1: u cae antes de la primera clave (si la primera clave tiene at > 0)
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  if (uNorm < first.at - SPAN_EPS) {
    const startAt = last.at >= 1 - SPAN_EPS ? last.at - 1 : last.at - 1;
    const span = first.at - startAt;
    const rawWeight = span > SPAN_EPS ? clampScalar((uNorm - startAt) / span, 0, 1) : 1;
    return {
      poseA: last.pose,
      poseB: first.pose,
      rawWeight,
      weight: applyEase(last.ease, rawWeight),
    };
  }

  // Caso 2: buscar tramo interior [k_i, k_{i+1}] con span > 0
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    const span = b.at - a.at;
    if (span <= SPAN_EPS) {
      // Claves coincidentes (p. ej. pausa de 0 s): avanzar a la siguiente clave
      continue;
    }
    if (uNorm <= b.at + SPAN_EPS) {
      const rawWeight = clampScalar((uNorm - a.at) / span, 0, 1);
      return {
        poseA: a.pose,
        poseB: b.pose,
        rawWeight,
        weight: applyEase(a.ease, rawWeight),
      };
    }
  }

  // Caso 3: u está después de la última clave (si last.at < 1) -> envuelve hacia first en 1 + first.at
  if (last.at < 1 - SPAN_EPS) {
    const endAt = 1 + first.at;
    const span = endAt - last.at;
    const rawWeight = span > SPAN_EPS ? clampScalar((uNorm - last.at) / span, 0, 1) : 0;
    return {
      poseA: last.pose,
      poseB: first.pose,
      rawWeight,
      weight: applyEase(last.ease, rawWeight),
    };
  }

  return {
    poseA: last.pose,
    poseB: last.pose,
    rawWeight: 0,
    weight: 0,
  };
}
