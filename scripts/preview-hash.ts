import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ExerciseId } from '../src/data/plan/enlaces';
import { listRegisteredExercises } from '../src/features/ejercicios/definitionsIndex';
import type { AvatarId } from '../src/features/motor3d/core';
import {
  PREVIEW_MAX_BYTES,
  PREVIEW_PIPELINE_VERSION,
  enumeratePreviewEntries,
  type PreviewConfigEntry,
  type PreviewManifest,
} from '../src/features/motor3d/render/previewSpecs';

function sha256Buffer(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Calcula el hash SHA-256 del modelo `.glb` del avatar indicado.
 */
export function computeAvatarGlbHash(appRoot: string, avatarId: AvatarId): string {
  const glbPath = resolve(appRoot, 'public/models', `avatar-${avatarId}.glb`);
  return sha256Buffer(readFileSync(glbPath));
}

/**
 * Calcula el hash SHA-256 del archivo fuente de definición del ejercicio (+ `_helpers.ts` + variante).
 */
export function computeDefinitionSourceHash(
  appRoot: string,
  exerciseId: ExerciseId,
  variantId?: string,
): string {
  const defPath = resolve(appRoot, 'src/features/ejercicios/definiciones', `${exerciseId}.ts`);
  const helpersPath = resolve(appRoot, 'src/features/ejercicios/definiciones/_helpers.ts');
  const hash = createHash('sha256');
  hash.update(`id:${exerciseId}\n`);
  hash.update(`variant:${variantId ?? ''}\n`);
  hash.update(readFileSync(defPath));
  if (existsSync(helpersPath)) {
    hash.update('\n---helpers---\n');
    hash.update(readFileSync(helpersPath));
  }
  return hash.digest('hex');
}

export function computePreviewEntryHash(
  definitionHash: string,
  glbHash: string,
  pipelineVersion: number = PREVIEW_PIPELINE_VERSION,
): string {
  return sha256Buffer(`v${pipelineVersion}:${definitionHash}:${glbHash}`);
}

export interface ExpectedEntryHashes {
  entry: PreviewConfigEntry;
  definitionHash: string;
  glbHash: string;
  entryHash: string;
}

export function computeAllExpectedPreviewHashes(appRoot: string): ExpectedEntryHashes[] {
  const definitions = listRegisteredExercises();
  const entries = enumeratePreviewEntries(definitions);
  const glbHashes: Record<AvatarId, string> = {
    hombre: computeAvatarGlbHash(appRoot, 'hombre'),
    mujer: computeAvatarGlbHash(appRoot, 'mujer'),
  };
  const defHashCache = new Map<string, string>();

  return entries.map((entry) => {
    const cacheKey = `${entry.exerciseId}::${entry.variantId ?? ''}`;
    let definitionHash = defHashCache.get(cacheKey);
    if (!definitionHash) {
      definitionHash = computeDefinitionSourceHash(appRoot, entry.exerciseId, entry.variantId);
      defHashCache.set(cacheKey, definitionHash);
    }
    const glbHash = glbHashes[entry.avatarId];
    const entryHash = computePreviewEntryHash(definitionHash, glbHash, PREVIEW_PIPELINE_VERSION);
    return { entry, definitionHash, glbHash, entryHash };
  });
}

export const PREVIEW_MIN_POSTER_BYTES = 2_500;
export const PREVIEW_MIN_VIDEO_BYTES = 20_000;

export interface ManifestValidationReport {
  manifestExists: boolean;
  totalExpected: number;
  totalPresent: number;
  missingEntries: string[];
  staleEntries: string[];
  missingFiles: string[];
  emptyFiles: string[];
  undersizedFiles: Array<{ path: string; bytes: number; minBytes: number }>;
  oversizedFiles: Array<{ path: string; bytes: number; limit: number }>;
  ok: boolean;
}

/**
 * Audita `public/previews/manifest.json` y los archivos generados en disco contra los hashes
 * actuales de definiciones y `.glb`, además del límite `≤ 400 kB` (`RNF-02`, `design.md` §5.15).
 */
export function validatePreviewManifestOnDisk(
  appRoot: string,
  options?: { requireMp4?: boolean },
): ManifestValidationReport {
  const expected = computeAllExpectedPreviewHashes(appRoot);
  const manifestPath = resolve(appRoot, 'public/previews/manifest.json');

  if (!existsSync(manifestPath)) {
    return {
      manifestExists: false,
      totalExpected: expected.length,
      totalPresent: 0,
      missingEntries: expected.map((e) => e.entry.key),
      staleEntries: [],
      missingFiles: [],
      emptyFiles: [],
      undersizedFiles: [],
      oversizedFiles: [],
      ok: false,
    };
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as PreviewManifest;
  const missingEntries: string[] = [];
  const staleEntries: string[] = [];
  const missingFiles: string[] = [];
  const emptyFiles: string[] = [];
  const undersizedFiles: Array<{ path: string; bytes: number; minBytes: number }> = [];
  const oversizedFiles: Array<{ path: string; bytes: number; limit: number }> = [];
  let totalPresent = 0;

  const checkFile = (relPublicPath: string, kind: 'poster' | 'video') => {
    const diskPath = resolve(appRoot, 'public', relPublicPath.replace(/^\//, ''));
    if (!existsSync(diskPath)) {
      missingFiles.push(relPublicPath);
      return;
    }
    const size = statSync(diskPath).size;
    const minBytes = kind === 'poster' ? PREVIEW_MIN_POSTER_BYTES : PREVIEW_MIN_VIDEO_BYTES;
    if (size === 0) {
      emptyFiles.push(relPublicPath);
    } else if (size < minBytes) {
      undersizedFiles.push({ path: relPublicPath, bytes: size, minBytes });
    } else if (size > PREVIEW_MAX_BYTES) {
      oversizedFiles.push({ path: relPublicPath, bytes: size, limit: PREVIEW_MAX_BYTES });
    }
  };

  for (const item of expected) {
    const recorded = manifest.entries?.[item.entry.key];
    if (!recorded) {
      missingEntries.push(item.entry.key);
      continue;
    }
    totalPresent += 1;

    if (
      recorded.entryHash !== item.entryHash ||
      recorded.definitionHash !== item.definitionHash ||
      recorded.glbHash !== item.glbHash ||
      recorded.pipelineVersion !== PREVIEW_PIPELINE_VERSION
    ) {
      staleEntries.push(item.entry.key);
    }

    checkFile(recorded.files.poster.path, 'poster');
    checkFile(recorded.files.webm.path, 'video');
    if (recorded.files.mp4) {
      checkFile(recorded.files.mp4.path, 'video');
    } else if (options?.requireMp4) {
      missingFiles.push(`/previews/${item.entry.relMp4}`);
    }
  }

  const ok =
    missingEntries.length === 0 &&
    staleEntries.length === 0 &&
    missingFiles.length === 0 &&
    emptyFiles.length === 0 &&
    undersizedFiles.length === 0 &&
    oversizedFiles.length === 0;

  return {
    manifestExists: true,
    totalExpected: expected.length,
    totalPresent,
    missingEntries,
    staleEntries,
    missingFiles,
    emptyFiles,
    undersizedFiles,
    oversizedFiles,
    ok,
  };
}
