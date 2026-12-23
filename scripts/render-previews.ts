import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import type { ExerciseId } from '../src/data/plan/enlaces';
import type { AvatarId } from '../src/features/motor3d/core';
import type { EncodedPreviewBundle } from '../src/features/motor3d/render/FrameRenderer';
import {
  PREVIEW_DEFAULT_FPS,
  PREVIEW_DEFAULT_HEIGHT,
  PREVIEW_DEFAULT_WIDTH,
  PREVIEW_MAX_BYTES,
  PREVIEW_PIPELINE_VERSION,
  type PreviewManifest,
  type PreviewManifestEntry,
} from '../src/features/motor3d/render/previewSpecs';
import {
  PREVIEW_MIN_POSTER_BYTES,
  PREVIEW_MIN_VIDEO_BYTES,
  computeAllExpectedPreviewHashes,
  type ExpectedEntryHashes,
} from './preview-hash';

const APP_ROOT = resolve(import.meta.dirname, '..');
const PREVIEWS_DIR = resolve(APP_ROOT, 'public/previews');
const MANIFEST_PATH = resolve(PREVIEWS_DIR, 'manifest.json');
const PORT = 4333;
const BASE_URL = `http://127.0.0.1:${PORT}`;

interface CliOptions {
  force: boolean;
  onlyExercises?: Set<string>;
  avatarFilter?: AvatarId;
  width: number;
  height: number;
  fps: number;
  concurrency: number;
}

function parseCliOptions(): CliOptions {
  const args = process.argv.slice(2);
  let force = false;
  let onlyExercises: Set<string> | undefined;
  let avatarFilter: AvatarId | undefined;
  let width = PREVIEW_DEFAULT_WIDTH;
  let height = PREVIEW_DEFAULT_HEIGHT;
  let fps = PREVIEW_DEFAULT_FPS;
  let concurrency = 2;

  for (const arg of args) {
    if (arg === '--force') {
      force = true;
    } else if (arg.startsWith('--only=')) {
      const list = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length > 0) onlyExercises = new Set(list);
    } else if (arg.startsWith('--avatar=')) {
      const val = arg.slice('--avatar='.length).trim();
      if (val === 'hombre' || val === 'mujer') avatarFilter = val;
    } else if (arg.startsWith('--w=')) {
      const n = Number(arg.slice('--w='.length));
      if (Number.isFinite(n) && n >= 160) width = Math.round(n);
    } else if (arg.startsWith('--h=')) {
      const n = Number(arg.slice('--h='.length));
      if (Number.isFinite(n) && n >= 120) height = Math.round(n);
    } else if (arg.startsWith('--fps=')) {
      const n = Number(arg.slice('--fps='.length));
      if (Number.isFinite(n) && n >= 15 && n <= 60) fps = Math.round(n);
    } else if (arg.startsWith('--concurrency=')) {
      const n = Number(arg.slice('--concurrency='.length));
      if (Number.isFinite(n) && n >= 1 && n <= 4) concurrency = Math.round(n);
    }
  }

  return {
    force,
    ...(onlyExercises ? { onlyExercises } : {}),
    ...(avatarFilter ? { avatarFilter } : {}),
    width,
    height,
    fps,
    concurrency,
  };
}

async function waitForServerReady(url: string, timeoutMs = 25_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // esperar arranque del servidor
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`El servidor Astro no respondió en ${url} tras ${timeoutMs} ms.`);
}

async function launchBrowserPreferringH264(): Promise<{ browser: Browser; label: string }> {
  // Intentar GPU hardware D3D11 primero (mucho más rápido), con respaldo automático a SwiftShader
  const attempts: Array<{ channel?: 'msedge' | 'chrome'; args: string[]; label: string }> = [
    {
      channel: 'chrome',
      args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
      label: 'channel:chrome (d3d11)',
    },
    {
      channel: 'msedge',
      args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
      label: 'channel:msedge (d3d11)',
    },
    {
      channel: 'chrome',
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
      label: 'channel:chrome (swiftshader)',
    },
    {
      channel: 'msedge',
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
      label: 'channel:msedge (swiftshader)',
    },
  ];

  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch({
        headless: true,
        ...(attempt.channel ? { channel: attempt.channel } : {}),
        args: attempt.args,
      });
      // Verificar rápidamente que WebGL2 funciona en este backend
      const testPage = await browser.newPage();
      const hasWebgl2 = await testPage.evaluate(() => {
        const c = document.createElement('canvas');
        return Boolean(c.getContext('webgl2'));
      });
      await testPage.close();
      if (hasWebgl2) {
        return { browser, label: attempt.label };
      }
      await browser.close();
    } catch {
      // probar siguiente configuración
    }
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });
  return { browser, label: 'playwright-chromium (swiftshader)' };
}

function loadExistingManifest(): PreviewManifest | null {
  if (!existsSync(MANIFEST_PATH)) return null;
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as PreviewManifest;
  } catch {
    return null;
  }
}

function isExistingEntryFresh(
  existing: PreviewManifestEntry | undefined,
  expected: ExpectedEntryHashes,
): boolean {
  if (!existing) return false;
  if (
    existing.entryHash !== expected.entryHash ||
    existing.definitionHash !== expected.definitionHash ||
    existing.glbHash !== expected.glbHash ||
    existing.pipelineVersion !== PREVIEW_PIPELINE_VERSION
  ) {
    return false;
  }
  const filesToCheck: Array<{ rel: string; min: number }> = [
    { rel: existing.files.poster.path, min: PREVIEW_MIN_POSTER_BYTES },
    { rel: existing.files.webm.path, min: PREVIEW_MIN_VIDEO_BYTES },
    ...(existing.files.mp4 ? [{ rel: existing.files.mp4.path, min: PREVIEW_MIN_VIDEO_BYTES }] : []),
  ];
  for (const item of filesToCheck) {
    const abs = resolve(APP_ROOT, 'public', item.rel.replace(/^\//, ''));
    if (!existsSync(abs)) return false;
    const size = statSync(abs).size;
    if (size < item.min || size > PREVIEW_MAX_BYTES) return false;
  }
  return Boolean(existing.files.mp4);
}

async function waitForPreviewRendererReady(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const w = window as unknown as {
        __previewRenderer?: { isReady: () => boolean };
      };
      return Boolean(w.__previewRenderer?.isReady());
    },
    undefined,
    { timeout: 30_000 },
  );
}

async function renderEntryOnPage(
  page: Page,
  item: ExpectedEntryHashes,
  opts: CliOptions,
): Promise<PreviewManifestEntry> {
  const { entry } = item;

  await page.evaluate(
    async (req: {
      exerciseId: ExerciseId;
      variantId?: string;
      avatarId: AvatarId;
      width: number;
      height: number;
      fps: number;
    }) => {
      const w = window as unknown as {
        __previewRenderer?: {
          configure: (next: typeof req) => Promise<void>;
        };
      };
      if (!w.__previewRenderer) throw new Error('window.__previewRenderer no encontrado');
      await w.__previewRenderer.configure(req);
    },
    {
      exerciseId: entry.exerciseId,
      ...(entry.variantId ? { variantId: entry.variantId } : {}),
      avatarId: entry.avatarId,
      width: opts.width,
      height: opts.height,
      fps: opts.fps,
    },
  );

  await waitForPreviewRendererReady(page);

  const bundle = await page.evaluate(async () => {
    const w = window as unknown as {
      __previewRenderer?: {
        renderCurrent: (formats?: readonly ('webm' | 'mp4')[]) => Promise<EncodedPreviewBundle>;
      };
    };
    if (!w.__previewRenderer) throw new Error('window.__previewRenderer no encontrado');
    return w.__previewRenderer.renderCurrent(['webm', 'mp4']);
  });

  const avatarDir = resolve(PREVIEWS_DIR, entry.avatarId);
  mkdirSync(avatarDir, { recursive: true });

  // Guardar póster WebP optimizado desde PNG determinista
  const pngBuffer = Buffer.from(bundle.posterPngBase64, 'base64');
  let webpQuality = 82;
  let webpBuffer = await sharp(pngBuffer).webp({ quality: webpQuality, effort: 5 }).toBuffer();
  while (webpBuffer.byteLength > PREVIEW_MAX_BYTES && webpQuality > 40) {
    webpQuality -= 10;
    webpBuffer = await sharp(pngBuffer).webp({ quality: webpQuality, effort: 5 }).toBuffer();
  }
  if (webpBuffer.byteLength < PREVIEW_MIN_POSTER_BYTES) {
    throw new Error(
      `Póster sospechosamente pequeño (${webpBuffer.byteLength} B < ${PREVIEW_MIN_POSTER_BYTES} B) — posible pérdida de contexto WebGL en ${entry.key}.`,
    );
  }
  if (webpBuffer.byteLength > PREVIEW_MAX_BYTES) {
    throw new Error(`El póster ${entry.relPoster} excede ${PREVIEW_MAX_BYTES} bytes.`);
  }
  const posterPath = resolve(PREVIEWS_DIR, entry.relPoster);
  writeFileSync(posterPath, webpBuffer);

  // Guardar WebM
  const webmBuffer = Buffer.from(bundle.webm.base64, 'base64');
  if (
    webmBuffer.byteLength < PREVIEW_MIN_VIDEO_BYTES ||
    webmBuffer.byteLength > PREVIEW_MAX_BYTES
  ) {
    throw new Error(
      `El clip ${entry.relWebm} pesa ${webmBuffer.byteLength} bytes (rango permitido ${PREVIEW_MIN_VIDEO_BYTES}..${PREVIEW_MAX_BYTES}).`,
    );
  }
  writeFileSync(resolve(PREVIEWS_DIR, entry.relWebm), webmBuffer);

  // Guardar MP4 si fue codificado
  let mp4Meta: { path: string; bytes: number; codec: string } | undefined;
  if (bundle.mp4) {
    const mp4Buffer = Buffer.from(bundle.mp4.base64, 'base64');
    if (
      mp4Buffer.byteLength < PREVIEW_MIN_VIDEO_BYTES ||
      mp4Buffer.byteLength > PREVIEW_MAX_BYTES
    ) {
      throw new Error(
        `El clip ${entry.relMp4} pesa ${mp4Buffer.byteLength} bytes (rango permitido ${PREVIEW_MIN_VIDEO_BYTES}..${PREVIEW_MAX_BYTES}).`,
      );
    }
    writeFileSync(resolve(PREVIEWS_DIR, entry.relMp4), mp4Buffer);
    mp4Meta = {
      path: `/previews/${entry.relMp4}`,
      bytes: mp4Buffer.byteLength,
      codec: bundle.mp4.codec,
    };
  }

  return {
    key: entry.key,
    exerciseId: entry.exerciseId,
    ...(entry.variantId ? { variantId: entry.variantId } : {}),
    avatarId: entry.avatarId,
    stem: entry.stem,
    definitionHash: item.definitionHash,
    glbHash: item.glbHash,
    entryHash: item.entryHash,
    pipelineVersion: PREVIEW_PIPELINE_VERSION,
    width: bundle.width,
    height: bundle.height,
    fps: bundle.fps,
    durationSec: Number(bundle.durationSec.toFixed(3)),
    totalFrames: bundle.totalFrames,
    posterU: Number(bundle.posterU.toFixed(4)),
    files: {
      poster: { path: `/previews/${entry.relPoster}`, bytes: webpBuffer.byteLength },
      webm: {
        path: `/previews/${entry.relWebm}`,
        bytes: webmBuffer.byteLength,
        codec: bundle.webm.codec,
      },
      ...(mp4Meta ? { mp4: mp4Meta } : {}),
    },
  };
}

function writeManifestOrdered(
  entriesMap: Map<string, PreviewManifestEntry>,
  orderedKeys: readonly string[],
  browserLabel: string,
): void {
  const entriesObj: Record<string, PreviewManifestEntry> = {};
  for (const key of orderedKeys) {
    const val = entriesMap.get(key);
    if (val) entriesObj[key] = val;
  }
  const manifest: PreviewManifest = {
    version: PREVIEW_PIPELINE_VERSION,
    generatedAt: new Date().toISOString(),
    browser: browserLabel,
    maxBytesLimit: PREVIEW_MAX_BYTES,
    totalEntries: Object.keys(entriesObj).length,
    entries: entriesObj,
  };
  mkdirSync(PREVIEWS_DIR, { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function main(): Promise<void> {
  const opts = parseCliOptions();
  const distEntry = resolve(APP_ROOT, 'dist/server/entry.mjs');
  if (!existsSync(distEntry)) {
    throw new Error(
      'Falta dist/server/entry.mjs. Ejecuta `npm run build` antes de `assets:previews`.',
    );
  }

  const allExpected = computeAllExpectedPreviewHashes(APP_ROOT);
  const existingManifest = loadExistingManifest();
  const manifestEntries = new Map<string, PreviewManifestEntry>();

  if (existingManifest?.entries) {
    for (const [k, v] of Object.entries(existingManifest.entries)) {
      manifestEntries.set(k, v);
    }
  }

  const targets = allExpected.filter((item) => {
    if (opts.avatarFilter && item.entry.avatarId !== opts.avatarFilter) return false;
    if (opts.onlyExercises && !opts.onlyExercises.has(item.entry.exerciseId)) return false;
    if (!opts.force && isExistingEntryFresh(manifestEntries.get(item.entry.key), item)) {
      return false;
    }
    return true;
  });

  console.info(
    `[assets:previews] Total catálogo: ${allExpected.length} | Pendientes de generar: ${targets.length} | Resolución: ${opts.width}x${opts.height}@${opts.fps}fps`,
  );

  if (targets.length === 0) {
    console.info('[assets:previews] Todas las previsualizaciones están vigentes y ≤ 400 kB.');
    return;
  }

  const server = spawn(process.execPath, ['--env-file-if-exists=.env', './dist/server/entry.mjs'], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DEV_TOOLS: 'true',
      BETTER_AUTH_URL: BASE_URL,
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL,
    },
    stdio: 'ignore',
  });

  const orderedKeys = allExpected.map((e) => e.entry.key);
  let browserLabel = 'unknown';

  try {
    await waitForServerReady(`${BASE_URL}/`);
    const launched = await launchBrowserPreferringH264();
    const { browser } = launched;
    browserLabel = launched.label;
    console.info(
      `[assets:previews] Navegador: ${browserLabel} | Concurrencia: ${opts.concurrency}`,
    );

    try {
      // Agrupar por avatar para maximizar reutilización del modelo .glb en memoria
      const queuesByAvatar: ExpectedEntryHashes[][] = [
        targets.filter((t) => t.entry.avatarId === 'hombre'),
        targets.filter((t) => t.entry.avatarId === 'mujer'),
      ].filter((q) => q.length > 0);

      let completed = 0;
      const startMs = Date.now();

      const RECYCLE_PAGE_EVERY = 10;

      const openFreshRenderPage = async (seed: ExpectedEntryHashes): Promise<Page> => {
        const page = await browser.newPage({
          viewport: { width: Math.max(opts.width, 640), height: Math.max(opts.height, 480) },
          deviceScaleFactor: 1,
        });
        const initUrl = new URL(`${BASE_URL}/dev/render`);
        initUrl.searchParams.set('ex', seed.entry.exerciseId);
        if (seed.entry.variantId) initUrl.searchParams.set('variante', seed.entry.variantId);
        initUrl.searchParams.set('avatar', seed.entry.avatarId);
        initUrl.searchParams.set('w', String(opts.width));
        initUrl.searchParams.set('h', String(opts.height));
        initUrl.searchParams.set('fps', String(opts.fps));

        await page.goto(initUrl.toString(), { waitUntil: 'domcontentloaded' });
        await waitForPreviewRendererReady(page);
        return page;
      };

      const runWorker = async (workerQueue: ExpectedEntryHashes[], workerId: number) => {
        if (workerQueue.length === 0) return;
        let page = await openFreshRenderPage(workerQueue[0]!);
        let renderedOnCurrentPage = 0;

        try {
          for (const item of workerQueue) {
            if (renderedOnCurrentPage >= RECYCLE_PAGE_EVERY) {
              await page.close();
              page = await openFreshRenderPage(item);
              renderedOnCurrentPage = 0;
            }

            let result: PreviewManifestEntry;
            try {
              result = await renderEntryOnPage(page, item, opts);
            } catch (firstErr) {
              console.warn(
                `[W${workerId}] Reintentando ${item.entry.key} en página fresca tras error: ${
                  firstErr instanceof Error ? firstErr.message : String(firstErr)
                }`,
              );
              await page.close().catch(() => {});
              page = await openFreshRenderPage(item);
              renderedOnCurrentPage = 0;
              result = await renderEntryOnPage(page, item, opts);
            }

            renderedOnCurrentPage += 1;
            manifestEntries.set(item.entry.key, result);
            completed += 1;

            const webmKb = (result.files.webm.bytes / 1000).toFixed(1);
            const mp4Kb = result.files.mp4
              ? `${(result.files.mp4.bytes / 1000).toFixed(1)}kB`
              : 'n/a';
            const webpKb = (result.files.poster.bytes / 1000).toFixed(1);
            console.info(
              `[W${workerId}] (${completed}/${targets.length}) ${item.entry.key} → webm:${webmKb}kB mp4:${mp4Kb} webp:${webpKb}kB (${result.totalFrames}f)`,
            );

            // Guardar progreso del manifest cada 6 entradas para reanudación segura
            if (completed % 6 === 0) {
              writeManifestOrdered(manifestEntries, orderedKeys, browserLabel);
            }
          }
        } finally {
          await page.close().catch(() => {});
        }
      };

      if (opts.concurrency >= 2 && queuesByAvatar.length === 2) {
        await Promise.all([runWorker(queuesByAvatar[0]!, 1), runWorker(queuesByAvatar[1]!, 2)]);
      } else {
        const flat = queuesByAvatar.flat();
        const workers: ExpectedEntryHashes[][] = Array.from(
          { length: Math.min(opts.concurrency, flat.length) },
          () => [],
        );
        flat.forEach((item, idx) => {
          workers[idx % workers.length]!.push(item);
        });
        await Promise.all(workers.map((q, idx) => runWorker(q, idx + 1)));
      }

      writeManifestOrdered(manifestEntries, orderedKeys, browserLabel);

      const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
      console.info(
        `[assets:previews] Completado: ${completed} entradas generadas en ${elapsedSec} s → ${MANIFEST_PATH}`,
      );
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

void main().catch((err: unknown) => {
  console.error('[assets:previews] Error fatal:', err);
  process.exitCode = 1;
});
