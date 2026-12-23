import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, '.capturas/fase10');
const PORT = 4334;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DEBUG_PORT = 9229;

async function waitForServerReady(url: string, timeoutMs = 25_000): Promise<void> {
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
  throw new Error(`El servidor no respondió en ${url} tras ${timeoutMs} ms.`);
}

async function launchAuditBrowser(debugPort: number) {
  try {
    return await chromium.launch({
      headless: true,
      channel: 'chrome',
      args: [`--remote-debugging-port=${debugPort}`],
    });
  } catch {
    return await chromium.launch({
      headless: true,
      args: [`--remote-debugging-port=${debugPort}`],
    });
  }
}

async function auditUrlInFreshBrowser(url: string, debugPort: number) {
  const browser = await launchAuditBrowser(debugPort);
  try {
    return await runLighthouseMobile(url, debugPort);
  } finally {
    await browser.close();
  }
}
async function runLighthouseMobile(
  url: string,
  debugPort: number,
): Promise<{
  url: string;
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
  lcpSnippet?: string;
}> {
  const runnerResult = await lighthouse(url, {
    port: debugPort,
    output: 'json',
    logLevel: 'error',
    formFactor: 'mobile',
    screenEmulation: {
      mobile: true,
      width: 412,
      height: 823,
      deviceScaleFactor: 1.75,
      disabled: false,
    },
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  });

  if (!runnerResult?.lhr) {
    throw new Error(`Lighthouse no devolvió LHR para ${url}`);
  }

  const lhr = runnerResult.lhr;
  const toScore = (id: string) => Math.round((lhr.categories[id]?.score ?? 0) * 100);

  const lcpAudit = lhr.audits['largest-contentful-paint-element'];
  const lcpNode = (
    lcpAudit?.details as
      { items?: Array<{ items?: Array<{ node?: { snippet?: string } }> }> } | undefined
  )?.items?.[0]?.items?.[0]?.node?.snippet;

  return {
    url,
    performance: toScore('performance'),
    accessibility: toScore('accessibility'),
    bestPractices: toScore('best-practices'),
    seo: toScore('seo'),
    lcpMs: lhr.audits['largest-contentful-paint']?.numericValue ?? null,
    cls: lhr.audits['cumulative-layout-shift']?.numericValue ?? null,
    tbtMs: lhr.audits['total-blocking-time']?.numericValue ?? null,
    ...(lcpNode ? { lcpSnippet: lcpNode } : {}),
  };
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const server = spawn(process.execPath, ['--env-file-if-exists=.env', './dist/server/entry.mjs'], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DEV_TOOLS: 'false',
      BETTER_AUTH_URL: BASE_URL,
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL,
    },
    stdio: 'ignore',
  });

  try {
    await waitForServerReady(`${BASE_URL}/`);
    // Calentar una ruta SSR para evitar medir el arranque frío del servidor Node en el primer hit
    await fetch(`${BASE_URL}/calendario`).catch(() => {});

    // 1. Auditoría Lighthouse móvil en `/` y `/ejercicios` en sesiones limpias independientes (RNF-03)
    console.info('[Puerta F10] Ejecutando Lighthouse móvil en / ...');
    const lhHome = await auditUrlInFreshBrowser(`${BASE_URL}/`, DEBUG_PORT);
    console.info('[Puerta F10] Lighthouse /:', lhHome);

    console.info('[Puerta F10] Ejecutando Lighthouse móvil en /ejercicios ...');
    const lhAtlas = await auditUrlInFreshBrowser(`${BASE_URL}/ejercicios`, DEBUG_PORT + 1);
    console.info('[Puerta F10] Lighthouse /ejercicios:', lhAtlas);

    // 2. Verificar que /dev/render devuelve 404 con DEV_TOOLS=false
    const devRenderRes = await fetch(`${BASE_URL}/dev/render`);
    const devRenderStatus = devRenderRes.status;
    console.info(`[Puerta F10] /dev/render con DEV_TOOLS=false → HTTP ${devRenderStatus}`);

    // 3. Capturas visuales de Fase 10
    const browser = await launchAuditBrowser(DEBUG_PORT + 2);
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(`${BASE_URL}/ejercicios`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(OUT_DIR, '01-atlas-1280px.png') });

      // Estado filtrado + avatar Mujer + Fase 3
      await page.getByRole('button', { name: 'Fase 3 (Sem 9-12)' }).click();
      await page.getByRole('button', { name: /Mujer/ }).click();
      await page.getByTestId('atlas-cat-running').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: resolve(OUT_DIR, '02-atlas-mujer-running-1280px.png') });

      // Atlas en móvil 360 px
      await page.setViewportSize({ width: 360, height: 840 });
      await page.getByTestId('atlas-cat-all').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: resolve(OUT_DIR, '03-atlas-360px.png') });

      // Página /sin-conexion en 1280 px y 360 px
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${BASE_URL}/sin-conexion`, { waitUntil: 'networkidle' });
      await page.screenshot({ path: resolve(OUT_DIR, '04-sin-conexion-1280px.png') });

      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: resolve(OUT_DIR, '05-sin-conexion-360px.png') });

      // Portada con tarjeta Atlas 3D
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.screenshot({ path: resolve(OUT_DIR, '06-inicio-con-atlas-1280px.png') });

      await page.close();

      const report = {
        generatedAt: new Date().toISOString(),
        devRenderStatusWhenDisabled: devRenderStatus,
        lighthouse: {
          home: lhHome,
          ejercicios: lhAtlas,
        },
        thresholds: {
          performanceMin: 85,
          accessibilityMin: 95,
        },
        passed:
          devRenderStatus === 404 &&
          lhHome.performance >= 85 &&
          lhHome.accessibility >= 95 &&
          lhAtlas.performance >= 85 &&
          lhAtlas.accessibility >= 95,
      };

      writeFileSync(resolve(OUT_DIR, 'audit-fase10.json'), `${JSON.stringify(report, null, 2)}\n`);
      console.info('[Puerta F10] Reporte guardado en .capturas/fase10/audit-fase10.json');

      if (!report.passed) {
        console.error('[Puerta F10] Algún umbral de Lighthouse o DEV_TOOLS no se cumplió:', report);
        process.exitCode = 1;
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

void main().catch((err: unknown) => {
  console.error('[Puerta F10] Error en auditoría:', err);
  process.exitCode = 1;
});
