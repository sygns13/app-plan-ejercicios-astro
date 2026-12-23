import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listRegisteredExercises } from '@/features/ejercicios/definitionsIndex';
import {
  PREVIEW_MAX_BYTES,
  PREVIEW_PIPELINE_VERSION,
  buildPreviewAssetPaths,
  buildPreviewFileStem,
  computePreviewFramePlan,
  computeTargetPreviewBitrateBps,
  enumeratePreviewEntries,
  selectRepresentativePosterU,
  type PreviewManifest,
} from '@/features/motor3d/render/previewSpecs';
import {
  computeAllExpectedPreviewHashes,
  computePreviewEntryHash,
  validatePreviewManifestOnDisk,
} from '../../scripts/preview-hash';

const APP_ROOT = resolve(import.meta.dirname, '../..');

describe('Previsualizaciones del Atlas — especificaciones y planificador (T10.1)', () => {
  const definitions = listRegisteredExercises();

  it('enumera exactamente 108 combinaciones deterministas (38 ejercicios / 54 configs × 2 avatares)', () => {
    expect(definitions).toHaveLength(38);
    const entries = enumeratePreviewEntries(definitions);
    expect(entries).toHaveLength(108);

    const uniqueKeys = new Set(entries.map((e) => e.key));
    expect(uniqueKeys.size).toBe(108);

    // Ejercicio sin variantes → <id>
    expect(buildPreviewFileStem('sentadilla_copa')).toBe('sentadilla_copa');
    expect(buildPreviewAssetPaths('hombre', 'sentadilla_copa')).toEqual({
      stem: 'sentadilla_copa',
      poster: '/previews/hombre/sentadilla_copa.webp',
      webm: '/previews/hombre/sentadilla_copa.webm',
      mp4: '/previews/hombre/sentadilla_copa.mp4',
    });

    // Ejercicio con variante → <id>--<variante>
    expect(buildPreviewFileStem('puente_gluteo', 'barra')).toBe('puente_gluteo--barra');
    expect(buildPreviewAssetPaths('mujer', 'puente_gluteo', 'sin_peso').poster).toBe(
      '/previews/mujer/puente_gluteo--sin_peso.webp',
    );
  });

  it('calcula plan de bucle, pose representativa de póster y bitrate acotado para los 38 ejercicios', () => {
    for (const def of definitions) {
      const variants = def.variants ? Object.keys(def.variants) : [undefined];
      for (const variantId of variants) {
        const plan = computePreviewFramePlan(def, { ...(variantId ? { variantId } : {}) });
        expect(plan.fps).toBe(30);
        expect(plan.totalFrames).toBeGreaterThanOrEqual(12);
        expect(plan.totalDurationSec).toBeGreaterThanOrEqual(1.5);
        expect(plan.posterU).toBeGreaterThanOrEqual(0.05);
        expect(plan.posterU).toBeLessThanOrEqual(0.95);
        expect(plan.targetBitrateBps).toBeGreaterThanOrEqual(95_000);
        expect(plan.targetBitrateBps).toBeLessThanOrEqual(420_000);
        // Presupuesto estimado de bits para la duración planificada <= límite de 400 kB
        const estimatedBytes = (plan.targetBitrateBps * plan.totalDurationSec) / 8;
        expect(estimatedBytes).toBeLessThanOrEqual(PREVIEW_MAX_BYTES * 0.9);
      }
    }

    // Running plano (ciclo ~0.686 s) repite 3 ciclos enteros para bucle fluido (~2.06 s)
    const runningDef = definitions.find((d) => d.id === 'running_plano')!;
    const runningPlan = computePreviewFramePlan(runningDef);
    expect(runningPlan.cycles).toBeGreaterThanOrEqual(3);
    expect(selectRepresentativePosterU(runningDef)).toBe(0.25);

    // Ciclo largo reduce bitrate proporcionalmente
    expect(computeTargetPreviewBitrateBps(16)).toBeLessThan(200_000);
  });

  it('detecta definiciones desactualizadas, archivos faltantes y archivos > 400 kB', () => {
    const expected = computeAllExpectedPreviewHashes(APP_ROOT);
    expect(expected).toHaveLength(108);

    const sandboxRoot = mkdtempSync(join(tmpdir(), 'plan-hibrido-previews-test-'));
    try {
      // Crear copia mínima de la estructura esperada en un directorio temporal
      mkdirSync(join(sandboxRoot, 'public/models'), { recursive: true });
      mkdirSync(join(sandboxRoot, 'public/previews/hombre'), { recursive: true });
      mkdirSync(join(sandboxRoot, 'public/previews/mujer'), { recursive: true });
      mkdirSync(join(sandboxRoot, 'src/features/ejercicios/definiciones'), { recursive: true });

      writeFileSync(join(sandboxRoot, 'public/models/avatar-hombre.glb'), 'fake-glb-h');
      writeFileSync(join(sandboxRoot, 'public/models/avatar-mujer.glb'), 'fake-glb-m');
      writeFileSync(
        join(sandboxRoot, 'src/features/ejercicios/definiciones/_helpers.ts'),
        'export const h = 1;',
      );
      for (const def of definitions) {
        writeFileSync(
          join(sandboxRoot, 'src/features/ejercicios/definiciones', `${def.id}.ts`),
          `export const id = '${def.id}';`,
        );
      }

      const sandboxExpected = computeAllExpectedPreviewHashes(sandboxRoot);
      const manifest: PreviewManifest = {
        version: PREVIEW_PIPELINE_VERSION,
        generatedAt: new Date().toISOString(),
        browser: 'test',
        maxBytesLimit: PREVIEW_MAX_BYTES,
        totalEntries: sandboxExpected.length,
        entries: {},
      };

      for (const item of sandboxExpected) {
        const posterAbs = join(sandboxRoot, 'public/previews', item.entry.relPoster);
        const webmAbs = join(sandboxRoot, 'public/previews', item.entry.relWebm);
        const mp4Abs = join(sandboxRoot, 'public/previews', item.entry.relMp4);
        writeFileSync(posterAbs, Buffer.alloc(4096, 1));
        writeFileSync(webmAbs, Buffer.alloc(32_768, 2));
        writeFileSync(mp4Abs, Buffer.alloc(32_768, 3));

        manifest.entries[item.entry.key] = {
          key: item.entry.key,
          exerciseId: item.entry.exerciseId,
          ...(item.entry.variantId ? { variantId: item.entry.variantId } : {}),
          avatarId: item.entry.avatarId,
          stem: item.entry.stem,
          definitionHash: item.definitionHash,
          glbHash: item.glbHash,
          entryHash: item.entryHash,
          pipelineVersion: PREVIEW_PIPELINE_VERSION,
          width: 640,
          height: 480,
          fps: 30,
          durationSec: 4,
          totalFrames: 120,
          posterU: 0.5,
          files: {
            poster: { path: `/previews/${item.entry.relPoster}`, bytes: 1024 },
            webm: { path: `/previews/${item.entry.relWebm}`, bytes: 2048, codec: 'vp9' },
            mp4: { path: `/previews/${item.entry.relMp4}`, bytes: 2048, codec: 'avc' },
          },
        };
      }

      writeFileSync(
        join(sandboxRoot, 'public/previews/manifest.json'),
        JSON.stringify(manifest, null, 2),
      );

      // 1. Todo vigente → ok
      const cleanReport = validatePreviewManifestOnDisk(sandboxRoot, { requireMp4: true });
      expect(cleanReport.ok).toBe(true);

      // 2. Modificar una definición → detecta desactualización en ambos avatares
      writeFileSync(
        join(sandboxRoot, 'src/features/ejercicios/definiciones/sentadilla_copa.ts'),
        'export const id = "sentadilla_copa_modificada";',
      );
      const staleReport = validatePreviewManifestOnDisk(sandboxRoot, { requireMp4: true });
      expect(staleReport.ok).toBe(false);
      expect(staleReport.staleEntries).toContain('hombre/sentadilla_copa');
      expect(staleReport.staleEntries).toContain('mujer/sentadilla_copa');

      // 3. Archivo > 400 kB → detecta exceso de presupuesto RNF-02
      writeFileSync(
        join(sandboxRoot, 'public/previews/hombre/dead_bug.webm'),
        Buffer.alloc(PREVIEW_MAX_BYTES + 100, 7),
      );
      const oversizeReport = validatePreviewManifestOnDisk(sandboxRoot, { requireMp4: true });
      expect(oversizeReport.oversizedFiles.some((f) => f.path.includes('dead_bug.webm'))).toBe(
        true,
      );

      // Hash cambia si cambia pipelineVersion
      expect(computePreviewEntryHash('a', 'b', 1)).not.toBe(computePreviewEntryHash('a', 'b', 2));
    } finally {
      rmSync(sandboxRoot, { recursive: true, force: true });
    }
  });

  it('valida que public/previews/manifest.json esté completo, vigente y con todos los archivos <= 400 kB', () => {
    const manifestPath = resolve(APP_ROOT, 'public/previews/manifest.json');
    if (!existsSync(manifestPath)) {
      throw new Error(
        'Falta public/previews/manifest.json. Ejecuta `npm run build && npm run assets:previews` (T10.2).',
      );
    }

    const report = validatePreviewManifestOnDisk(APP_ROOT, { requireMp4: true });
    expect(report.manifestExists).toBe(true);
    expect(report.totalExpected).toBe(108);
    expect(report.totalPresent).toBe(108);
    expect(report.missingEntries).toEqual([]);
    expect(report.staleEntries).toEqual([]);
    expect(report.missingFiles).toEqual([]);
    expect(report.emptyFiles).toEqual([]);
    expect(report.undersizedFiles).toEqual([]);
    expect(report.oversizedFiles).toEqual([]);
    expect(report.ok).toBe(true);
  });
});
