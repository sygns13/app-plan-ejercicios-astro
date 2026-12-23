import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, '.capturas/fase9');
const PORT = 4332;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServerReady(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // esperar arranque
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Servidor no respondió en ${url} tras ${timeoutMs} ms.`);
}

async function waitForStudioReady(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="studio-stage-container"] canvas', { timeout: 20_000 });
  await page.waitForFunction(
    () => {
      const w = window as unknown as {
        __motor3d?: { getFrame: () => { u: number } | null };
      };
      return Boolean(w.__motor3d?.getFrame());
    },
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForFunction(
    () => !document.body.innerText.includes('Cargando avatar 3D…'),
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(300);
}

async function launchBrowserPreferringH264(): Promise<{ browser: Browser; label: string }> {
  // Intentar Edge o Chrome del sistema primero para disponer de codificador H.264 WebCodecs (MP4)
  for (const channel of ['msedge', 'chrome'] as const) {
    try {
      const browser = await chromium.launch({
        headless: true,
        channel,
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
      });
      return { browser, label: `channel:${channel}` };
    } catch {
      // probar siguiente
    }
  }
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });
  return { browser, label: 'playwright-chromium' };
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
      BETTER_AUTH_URL: BASE_URL,
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL,
    },
    stdio: 'ignore',
  });

  try {
    await waitForServerReady(`${BASE_URL}/`);
    const { browser, label } = await launchBrowserPreferringH264();
    console.info(`[Puerta F9] Navegador activo: ${label}`);

    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

      // 1. Captura T9.1 — Modo error + silueta fantasma
      await page.goto(`${BASE_URL}/ejercicios/sentadilla_copa`);
      await waitForStudioReady(page);
      await page.evaluate(() => {
        const w = window as unknown as {
          __motor3d?: { setPose: (p: string) => void; setFault?: (f: string | null) => void };
        };
        w.__motor3d?.setPose('abajo');
        w.__motor3d?.setFault?.('rodillas_valgo');
      });
      await page.waitForFunction(
        () => {
          const w = window as unknown as { __motor3d?: { hasGhostActive?: () => boolean } };
          return Boolean(w.__motor3d?.hasGhostActive?.());
        },
        undefined,
        { timeout: 15_000 },
      );
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, '01-modo-error-fantasma.png') });

      // 2. Captura T9.2 — Arcos 3D + etiquetas 2D en técnica correcta
      await page.evaluate(() => {
        const w = window as unknown as { __motor3d?: { setFault?: (f: string | null) => void } };
        w.__motor3d?.setFault?.(null);
      });
      await page.keyboard.press('a');
      await page.waitForTimeout(350);
      await page.screenshot({ path: resolve(OUT_DIR, '02-angulos-3d-2d.png') });

      // 3. Clips de muestra T9.5 (WebM + MP4 con superposiciones incrustadas: título, fase, contador y ángulos)
      const webmRes = await page.evaluate(async () => {
        const w = window as unknown as {
          __motor3d?: {
            recordClip?: (opts: {
              format: 'webm' | 'mp4';
              durationMode: 'reps' | 'seconds';
              reps?: number;
              seconds?: number;
              includeAngles?: boolean;
            }) => Promise<{
              filename: string;
              mimeType: string;
              bytes: number;
              engine: string;
              codec: string;
              totalFrames: number;
              base64: string;
            }>;
          };
        };
        if (!w.__motor3d?.recordClip) throw new Error('recordClip no disponible');
        return w.__motor3d.recordClip({
          format: 'webm',
          durationMode: 'reps',
          reps: 1,
          includeAngles: true,
        });
      });

      const webmBuf = Buffer.from(webmRes.base64, 'base64');
      const webmPath = resolve(OUT_DIR, webmRes.filename);
      writeFileSync(webmPath, webmBuf);
      const webmHeaderHex = webmBuf.subarray(0, 4).toString('hex');
      console.info(
        `[Puerta F9] Clip WebM generado: ${webmPath} (${webmBuf.byteLength} bytes, ${webmRes.totalFrames} cuadros, ${webmRes.engine}/${webmRes.codec}, header=${webmHeaderHex})`,
      );

      let mp4Summary: Record<string, unknown> = { supported: false };
      try {
        const mp4Res = await page.evaluate(async () => {
          const w = window as unknown as {
            __motor3d?: {
              recordClip?: (opts: {
                format: 'webm' | 'mp4';
                durationMode: 'reps' | 'seconds';
                reps?: number;
                seconds?: number;
                includeAngles?: boolean;
              }) => Promise<{
                filename: string;
                mimeType: string;
                bytes: number;
                engine: string;
                codec: string;
                totalFrames: number;
                base64: string;
              }>;
            };
          };
          if (!w.__motor3d?.recordClip) throw new Error('recordClip no disponible');
          return w.__motor3d.recordClip({
            format: 'mp4',
            durationMode: 'reps',
            reps: 1,
            includeAngles: true,
          });
        });

        const mp4Buf = Buffer.from(mp4Res.base64, 'base64');
        const mp4Path = resolve(OUT_DIR, mp4Res.filename);
        writeFileSync(mp4Path, mp4Buf);
        const ftypTag = mp4Buf.subarray(4, 8).toString('ascii');
        console.info(
          `[Puerta F9] Clip MP4 generado: ${mp4Path} (${mp4Buf.byteLength} bytes, ${mp4Res.totalFrames} cuadros, ${mp4Res.engine}/${mp4Res.codec}, box=${ftypTag})`,
        );
        mp4Summary = {
          supported: true,
          filename: mp4Res.filename,
          bytes: mp4Buf.byteLength,
          engine: mp4Res.engine,
          codec: mp4Res.codec,
          totalFrames: mp4Res.totalFrames,
          boxTag: ftypTag,
        };
      } catch (mp4Err) {
        const msg = mp4Err instanceof Error ? mp4Err.message : String(mp4Err);
        console.warn(`[Puerta F9] MP4 no disponible en ${label}: ${msg}`);
        mp4Summary = { supported: false, error: msg };
      }

      // 4. Captura T9.3 — Sostenido (Plancha frontal con cuenta regresiva y controles de audio)
      await page.goto(`${BASE_URL}/ejercicios/plancha_frontal`);
      await waitForStudioReady(page);
      await page.locator('[data-testid="studio-counter-badge"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await page.screenshot({ path: resolve(OUT_DIR, '03-conteo-voz-plancha.png') });

      // 5. Captura T9.4 — /comparar en escritorio (Correcto vs Error) y en móvil 360px (Hombre vs Mujer)
      await page.goto(`${BASE_URL}/comparar?a=sentadilla_copa&modo=error`);
      await page.waitForSelector('[data-testid="compare-stage-root"][data-ready="true"]', {
        timeout: 20_000,
      });
      // Posicionar en el punto bajo (~50% del ciclo) para mostrar claramente el contraste Correcto vs Error
      await page.locator('#compare-scrubber-sync').fill('50');
      await page.locator('#compare-scrubber-sync').dispatchEvent('change');
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(OUT_DIR, '04-comparar-error-1280.png') });

      await page.setViewportSize({ width: 360, height: 860 });
      await page.goto(`${BASE_URL}/comparar?a=sentadilla_copa&modo=avatar`);
      await page.waitForSelector('[data-testid="compare-stage-root"][data-ready="true"]', {
        timeout: 20_000,
      });
      await page.waitForTimeout(500);
      await page.screenshot({
        path: resolve(OUT_DIR, '05-comparar-avatar-360.png'),
        fullPage: true,
      });

      writeFileSync(
        resolve(OUT_DIR, 'manifest-fase9.json'),
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            browser: label,
            webm: {
              filename: webmRes.filename,
              bytes: webmBuf.byteLength,
              engine: webmRes.engine,
              codec: webmRes.codec,
              totalFrames: webmRes.totalFrames,
              headerHex: webmHeaderHex,
            },
            mp4: mp4Summary,
          },
          null,
          2,
        ),
      );
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

void main();
