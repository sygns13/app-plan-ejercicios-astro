import type { ExerciseId } from '@/data/plan/enlaces';
import {
  getTempoDurationSec,
  getTempoMarkNormalized,
  resolveExerciseDefinition,
  type AvatarId,
  type ExerciseDefinition,
} from '../core';

/** Versión del pipeline de previsualizaciones; incrementar si cambia iluminación, cámara o compresión. */
export const PREVIEW_PIPELINE_VERSION = 1;

/** Límite estricto por archivo de previsualización (`RNF-02`: ≤ 400 kB). */
export const PREVIEW_MAX_BYTES = 400_000;

export const PREVIEW_DEFAULT_WIDTH = 640;
export const PREVIEW_DEFAULT_HEIGHT = 480;
export const PREVIEW_DEFAULT_FPS = 30;
export const PREVIEW_AVATARS: readonly AvatarId[] = ['hombre', 'mujer'];

export interface PreviewConfigEntry {
  /** Clave única determinista `<avatar>/<stem>` usada en `manifest.json`. */
  key: string;
  exerciseId: ExerciseId;
  variantId?: string;
  avatarId: AvatarId;
  stem: string;
  relPoster: string;
  relWebm: string;
  relMp4: string;
}

export interface PreviewAssetPaths {
  stem: string;
  poster: string;
  webm: string;
  mp4: string;
}

export interface PreviewFramePlan {
  fps: number;
  cycleDurationSec: number;
  cycles: number;
  totalDurationSec: number;
  totalFrames: number;
  frameDurationSec: number;
  posterU: number;
  targetBitrateBps: number;
}

export interface PreviewManifestEntry {
  key: string;
  exerciseId: ExerciseId;
  variantId?: string;
  avatarId: AvatarId;
  stem: string;
  definitionHash: string;
  glbHash: string;
  entryHash: string;
  pipelineVersion: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  totalFrames: number;
  posterU: number;
  files: {
    poster: { path: string; bytes: number };
    webm: { path: string; bytes: number; codec: string };
    mp4?: { path: string; bytes: number; codec: string };
  };
}

export interface PreviewManifest {
  version: number;
  generatedAt: string;
  browser: string;
  maxBytesLimit: number;
  totalEntries: number;
  entries: Record<string, PreviewManifestEntry>;
}

/**
 * Construye el nombre base de archivo según `design.md` §3:
 * `<id>` si el ejercicio no tiene variantes, o `<id>--<variante>` si tiene variantes.
 */
export function buildPreviewFileStem(exerciseId: ExerciseId, variantId?: string): string {
  const cleanVariant = variantId?.trim();
  return cleanVariant ? `${exerciseId}--${cleanVariant}` : exerciseId;
}

/**
 * Devuelve las rutas públicas (`/previews/<avatar>/<stem>.*`) para un ejercicio y avatar.
 */
export function buildPreviewAssetPaths(
  avatarId: AvatarId,
  exerciseId: ExerciseId,
  variantId?: string,
): PreviewAssetPaths {
  const stem = buildPreviewFileStem(exerciseId, variantId);
  const base = `/previews/${avatarId}/${stem}`;
  return {
    stem,
    poster: `${base}.webp`,
    webm: `${base}.webm`,
    mp4: `${base}.mp4`,
  };
}

/**
 * Enumera de forma determinista todas las combinaciones `ejercicio × variante × avatar`
 * (38 ejercicios / 54 configuraciones × 2 avatares = 108 entradas).
 */
export function enumeratePreviewEntries(
  definitions: readonly ExerciseDefinition[],
): PreviewConfigEntry[] {
  const result: PreviewConfigEntry[] = [];

  for (const avatarId of PREVIEW_AVATARS) {
    for (const def of definitions) {
      const variantKeys = def.variants ? Object.keys(def.variants) : [];
      if (variantKeys.length === 0) {
        const stem = buildPreviewFileStem(def.id);
        result.push({
          key: `${avatarId}/${stem}`,
          exerciseId: def.id,
          avatarId,
          stem,
          relPoster: `${avatarId}/${stem}.webp`,
          relWebm: `${avatarId}/${stem}.webm`,
          relMp4: `${avatarId}/${stem}.mp4`,
        });
      } else {
        for (const variantId of variantKeys) {
          const stem = buildPreviewFileStem(def.id, variantId);
          result.push({
            key: `${avatarId}/${stem}`,
            exerciseId: def.id,
            variantId,
            avatarId,
            stem,
            relPoster: `${avatarId}/${stem}.webp`,
            relWebm: `${avatarId}/${stem}.webm`,
            relMp4: `${avatarId}/${stem}.mp4`,
          });
        }
      }
    }
  }

  return result;
}

/**
 * Elige el instante normalizado `u ∈ [0, 1)` más expresivo del movimiento para el póster `.webp`
 * (`design.md` §5.15): pico del movimiento en `reps`, mitad de la fase sostenida en `hold`,
 * fase de máximo impulso en `cycle` y pico del primer segmento en `sequence`.
 */
export function selectRepresentativePosterU(def: ExerciseDefinition): number {
  const { tempo } = def;

  if (tempo.kind === 'reps') {
    const peakMark = tempo.startAt === 'bottom' ? 'concentricEnd' : 'eccentricEnd';
    const markU = getTempoMarkNormalized(tempo, peakMark);
    return Number.isFinite(markU) ? Math.min(0.95, Math.max(0.05, markU)) : 0.5;
  }

  if (tempo.kind === 'hold') {
    const total = Math.max(0.1, tempo.enterSec + tempo.holdSec + tempo.exitSec);
    return Math.min(0.85, Math.max(0.15, (tempo.enterSec + tempo.holdSec * 0.5) / total));
  }

  if (tempo.kind === 'sequence') {
    const total = Math.max(0.1, getTempoDurationSec(tempo));
    const firstDur = tempo.segments[0] ? getTempoDurationSec(tempo.segments[0].tempo) : total * 0.3;
    return Math.min(0.85, Math.max(0.08, (firstDur * 0.5) / total));
  }

  // `cycle` (running, caminata, skipping, círculos): fase media de zancada/despliegue
  return 0.25;
}

/**
 * Calcula un bitrate objetivo conservador (en bits/seg) para que el video resultante se mantenga
 * nítido y con margen seguro por debajo de `PREVIEW_MAX_BYTES` (`400 kB`).
 */
export function computeTargetPreviewBitrateBps(
  durationSec: number,
  maxBytes: number = PREVIEW_MAX_BYTES,
): number {
  const safeDuration = Math.max(0.5, durationSec);
  // Reservar margen amplio para cabeceras y picos VBR (evita reintentos y mantiene peso ligero)
  const budgetBits = Math.floor(maxBytes * 0.58 * 8);
  const rawBps = Math.floor(budgetBits / safeDuration);
  return Math.max(95_000, Math.min(420_000, rawBps));
}

/**
 * Planifica el bucle perfecto de previsualización para un ejercicio (y variante opcional).
 * - Ciclos muy cortos (< 1.8 s, como running a 175–185 ppm) repiten un número entero de ciclos
 *   para obtener un bucle fluido de ~2 s sin saltos en `<video loop>`.
 * - Ciclos estándar usan exactamente 1 ciclo completo (`u: 0 → 1`).
 */
export function computePreviewFramePlan(
  definition: ExerciseDefinition,
  options?: { variantId?: string; fps?: number; maxBytes?: number },
): PreviewFramePlan {
  const resolved = resolveExerciseDefinition(definition, options?.variantId);
  const fps = Math.max(15, Math.min(60, Math.round(options?.fps ?? PREVIEW_DEFAULT_FPS)));
  const cycleDurationSec = Math.max(0.4, getTempoDurationSec(resolved.tempo));
  const cycles = cycleDurationSec < 1.8 ? Math.ceil(2.0 / cycleDurationSec) : 1;
  const rawTotalSec = cycleDurationSec * cycles;
  const totalFrames = Math.max(12, Math.round(rawTotalSec * fps));
  const totalDurationSec = totalFrames / fps;
  const posterU = selectRepresentativePosterU(resolved);
  const targetBitrateBps = computeTargetPreviewBitrateBps(
    totalDurationSec,
    options?.maxBytes ?? PREVIEW_MAX_BYTES,
  );

  return {
    fps,
    cycleDurationSec,
    cycles,
    totalDurationSec,
    totalFrames,
    frameDurationSec: 1 / fps,
    posterU,
    targetBitrateBps,
  };
}
