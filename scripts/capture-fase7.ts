import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import type { AvatarId } from '../src/features/motor3d/core';
import type { FpsStats } from '../src/features/motor3d/render/Quality';

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, 'test-results/fase7/puerta');
const PORT = 4329;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Reintentar hasta que levante
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`El servidor no respondió en ${url} tras ${timeoutMs} ms.`);
}

async function waitForStudioReady(page: import('@playwright/test').Page): Promise<void> {
  await page.locator('[data-testid="studio-stage-container"] canvas').waitFor({
    state: 'visible',
    timeout: 20000,
  });
  await page.waitForFunction(
    () => {
      const w = window as unknown as {
        __motor3d?: { getFrame: () => unknown };
      };
      return Boolean(w.__motor3d?.getFrame());
    },
    undefined,
    { timeout: 20000 },
  );
  await page.getByText('Cargando avatar 3D…').waitFor({ state: 'hidden', timeout: 20000 });
  await page.waitForTimeout(250);
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const server = spawn(process.execPath, ['--env-file-if-exists=.env', './dist/server/entry.mjs'], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DEV_TOOLS: 'true',
    },
    stdio: 'ignore',
  });

  try {
    await waitForServer(`${BASE_URL}/`);

    const browser = await chromium.launch({
      headless: true,
      args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11'],
    });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 920 } });
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      // 1. Medición de FPS sostenidos en escritorio para Hombre y Mujer (RNF-01)
      const fpsReport: Record<AvatarId, FpsStats & { browserRafFps: number; glRenderer: string }> =
        {
          hombre: {
            currentFps: 0,
            avgFps: 0,
            minFps: 0,
            samples: 0,
            browserRafFps: 0,
            glRenderer: '',
          },
          mujer: {
            currentFps: 0,
            avgFps: 0,
            minFps: 0,
            samples: 0,
            browserRafFps: 0,
            glRenderer: '',
          },
        };

      for (const avatar of ['hombre', 'mujer'] as const) {
        await page.goto(`${BASE_URL}/ejercicios/sentadilla_copa?avatar=${avatar}`, {
          waitUntil: 'networkidle',
        });
        await waitForStudioReady(page);

        // Medir rAF + Quality FpsSampler durante 2.2 segundos de animación continua
        const measured = (await page.evaluate(`(async () => {
          const canvas = document.querySelector('[data-testid="studio-stage-container"] canvas');
          const gl = canvas ? canvas.getContext('webgl2') : null;
          const dbg = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
          const glRenderer = (gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : (gl ? gl.getParameter(gl.RENDERER) : 'unknown')) || 'unknown';

          const start = performance.now();
          let frames = 0;
          await new Promise((done) => {
            requestAnimationFrame(function step() {
              frames++;
              if (performance.now() - start >= 2200) {
                done();
                return;
              }
              requestAnimationFrame(step);
            });
          });
          const elapsedSec = (performance.now() - start) / 1000;
          const internal = window.__motor3d?.getFps() ?? {
            currentFps: 0,
            avgFps: 0,
            minFps: 0,
            samples: 0,
          };
          return {
            ...internal,
            browserRafFps: Math.round((frames / elapsedSec) * 10) / 10,
            glRenderer: String(glRenderer),
          };
        })()`)) as FpsStats & { browserRafFps: number; glRenderer: string };
        fpsReport[avatar] = measured;

        // 2. Capturas obligatorias Puerta F7: frontal y lateral en `inicio` y `abajo` para cada avatar
        const stageBox = page.locator('[data-testid="studio-stage-container"]');
        for (const pose of ['inicio', 'abajo'] as const) {
          for (const view of ['frontal', 'lateral'] as const) {
            await page.evaluate(
              ({ p, v }) => {
                const w = window as unknown as {
                  __motor3d?: {
                    setPose: (poseName: string) => void;
                    setCameraPreset: (preset: 'frontal' | 'lateral') => void;
                  };
                };
                w.__motor3d?.setPose(p);
                w.__motor3d?.setCameraPreset(v);
              },
              { p: pose, v: view },
            );
            // Esperar a que termine la transición suave de cámara (~450 ms)
            await page.waitForTimeout(550);
            const fileName = `sentadilla_copa-${avatar}-${pose}-${view}.png`;
            await stageBox.screenshot({ path: resolve(OUT_DIR, fileName) });
            console.info(`Captura generada: ${fileName}`);
          }
        }
      }

      // 3. Capturas completas de interfaz del Estudio (1280px con ángulos, modo error, 360px móvil y Pose Lab)
      await page.setViewportSize({ width: 1280, height: 960 });
      await page.goto(`${BASE_URL}/ejercicios/sentadilla_copa?avatar=hombre`, {
        waitUntil: 'networkidle',
      });
      await waitForStudioReady(page);
      await page.evaluate(() => {
        const w = window as unknown as {
          __motor3d?: { setPose: (p: string) => void; setCameraPreset: (c: 'iso') => void };
        };
        w.__motor3d?.setPose('abajo');
        w.__motor3d?.setCameraPreset('iso');
      });
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: /Ángulos/ }).click();
      await page.waitForTimeout(150);
      await page.screenshot({
        path: resolve(OUT_DIR, 'estudio-1280px-escritorio.png'),
        fullPage: true,
      });

      await page.getByRole('button', { name: /Ver error común/ }).click();
      await page.waitForTimeout(200);
      await page.screenshot({
        path: resolve(OUT_DIR, 'estudio-1280px-modo-error.png'),
        fullPage: true,
      });

      await page.setViewportSize({ width: 360, height: 820 });
      await page.goto(`${BASE_URL}/ejercicios/sentadilla_copa?avatar=mujer`, {
        waitUntil: 'networkidle',
      });
      await waitForStudioReady(page);
      await page.evaluate(() => {
        const w = window as unknown as { __motor3d?: { setPose: (p: string) => void } };
        w.__motor3d?.setPose('abajo');
      });
      await page.locator('[data-testid="studio-stage-container"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(350);
      await page.screenshot({
        path: resolve(OUT_DIR, 'estudio-360px-movil.png'),
        fullPage: false,
      });

      await page.setViewportSize({ width: 1280, height: 960 });
      await page.goto(`${BASE_URL}/dev/pose-lab`, { waitUntil: 'networkidle' });
      await waitForStudioReady(page);
      await page.waitForTimeout(900);
      await page.screenshot({
        path: resolve(OUT_DIR, 'pose-lab-1280px.png'),
        fullPage: true,
      });

      const reportJsonPath = resolve(OUT_DIR, 'fps-report.json');
      writeFileSync(reportJsonPath, JSON.stringify(fpsReport, null, 2), 'utf8');
      console.info('Reporte FPS escritorio (Puerta F7):', JSON.stringify(fpsReport));

      if (consoleErrors.length > 0) {
        throw new Error(
          `Errores de consola detectados en capturas F7: ${consoleErrors.join(' | ')}`,
        );
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

await main();
