import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';
import { loadLocalEnv } from '../src/lib/db/loadEnv';

loadLocalEnv();

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, '.capturas/fase11');
const PORT = 4335;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const BASE_DEBUG_PORT = 9240;

interface LighthouseSummary {
  route: string;
  performance: number | null;
  accessibility: number;
  bestPractices: number | null;
  seo: number | null;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
}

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

async function launchAuditBrowser(debugPort?: number) {
  const gpuArgs = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11'];
  const args = debugPort ? [...gpuArgs, `--remote-debugging-port=${debugPort}`] : gpuArgs;
  try {
    return await chromium.launch({ headless: true, channel: 'chrome', args });
  } catch {
    return await chromium.launch({ headless: true, args });
  }
}

async function runLighthouseOnRoute(
  route: string,
  debugPort: number,
  fullCategories: boolean,
  extraHeaders?: Record<string, string>,
): Promise<LighthouseSummary> {
  const browser = await launchAuditBrowser(debugPort);
  try {
    const categories = fullCategories
      ? ['performance', 'accessibility', 'best-practices', 'seo']
      : ['accessibility'];
    const result = await lighthouse(`${BASE_URL}${route}`, {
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
      onlyCategories: categories,
      ...(extraHeaders ? { extraHeaders } : {}),
    });

    if (!result?.lhr) {
      throw new Error(`Lighthouse no devolvió LHR para ${route}`);
    }

    const lhr = result.lhr;
    const score = (id: string): number | null => {
      const raw = lhr.categories[id]?.score;
      return typeof raw === 'number' ? Math.round(raw * 100) : null;
    };

    return {
      route,
      performance: score('performance'),
      accessibility: score('accessibility') ?? 0,
      bestPractices: score('best-practices'),
      seo: score('seo'),
      lcpMs: lhr.audits['largest-contentful-paint']?.numericValue ?? null,
      cls: lhr.audits['cumulative-layout-shift']?.numericValue ?? null,
      tbtMs: lhr.audits['total-blocking-time']?.numericValue ?? null,
    };
  } finally {
    await browser.close();
  }
}

function collectFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function auditStaticCodeQuality() {
  const motor3dFiles = collectFilesRecursive(resolve(APP_ROOT, 'src/features/motor3d')).filter(
    (f) => f.endsWith('.ts') || f.endsWith('.tsx'),
  );
  const anyMatches: string[] = [];
  const anyPattern = /:\s*any\b|\bas\s+any\b|<any>|Array<any>/;
  for (const file of motor3dFiles) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (anyPattern.test(line)) {
        anyMatches.push(`${file}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  const coreFiles = collectFilesRecursive(resolve(APP_ROOT, 'src/features/motor3d/core')).filter(
    (f) => f.endsWith('.ts'),
  );
  const coreDomOrReactViolations: string[] = [];
  const forbiddenCorePattern =
    /from\s+['"](?:react|react-dom|@react-three\/[^'"]+)['"]|\bwindow\.|\bdocument\./;
  for (const file of coreFiles) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (forbiddenCorePattern.test(line)) {
        coreDomOrReactViolations.push(`${file}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  const licenciasPath = resolve(APP_ROOT, 'public/models/LICENCIAS.md');
  const licenciasText = existsSync(licenciasPath) ? readFileSync(licenciasPath, 'utf8') : '';
  const hasCc0 = /CC0\s+1\.0/i.test(licenciasText);
  const hasOriginUrls = /https:\/\/quaternius\.com/i.test(licenciasText);

  const gitignorePath = resolve(APP_ROOT, '.gitignore');
  const gitignoreText = existsSync(gitignorePath) ? readFileSync(gitignorePath, 'utf8') : '';
  const ignoresEnv = /^\.env$/m.test(gitignoreText);

  return {
    motor3dFileCount: motor3dFiles.length,
    anyMatches,
    coreFileCount: coreFiles.length,
    coreDomOrReactViolations,
    licenciasOk: hasCc0 && hasOriginUrls,
    ignoresEnv,
  };
}

function auditAssetBudgets() {
  const modelsDir = resolve(APP_ROOT, 'public/models');
  const hombreBytes = statSync(resolve(modelsDir, 'avatar-hombre.glb')).size;
  const mujerBytes = statSync(resolve(modelsDir, 'avatar-mujer.glb')).size;

  const previewFiles = collectFilesRecursive(resolve(APP_ROOT, 'public/previews')).filter((f) =>
    ['.webm', '.mp4', '.webp'].includes(extname(f).toLowerCase()),
  );
  let maxWebm = 0;
  let maxMp4 = 0;
  let maxWebp = 0;
  let totalPreviewBytes = 0;
  const oversized: Array<{ file: string; bytes: number }> = [];

  for (const file of previewFiles) {
    const size = statSync(file).size;
    totalPreviewBytes += size;
    const ext = extname(file).toLowerCase();
    if (ext === '.webm' && size > maxWebm) maxWebm = size;
    if (ext === '.mp4' && size > maxMp4) maxMp4 = size;
    if (ext === '.webp' && size > maxWebp) maxWebp = size;
    if (size > 400 * 1024) {
      oversized.push({ file, bytes: size });
    }
  }

  return {
    avatarHombreBytes: hombreBytes,
    avatarMujerBytes: mujerBytes,
    avatarLimitBytes: Math.round(2.5 * 1024 * 1024),
    avatarsWithinBudget: hombreBytes <= 2.5 * 1024 * 1024 && mujerBytes <= 2.5 * 1024 * 1024,
    previewFileCount: previewFiles.length,
    maxWebmBytes: maxWebm,
    maxMp4Bytes: maxMp4,
    maxWebpBytes: maxWebp,
    totalPreviewBytes,
    oversizedPreviews: oversized,
    previewsWithinBudget: previewFiles.length === 324 && oversized.length === 0,
  };
}

async function createAuditSessionCookie(): Promise<{
  email: string;
  cookieHeader: string;
  setCookieRaw: string;
  hasHttpOnly: boolean;
  hasSameSite: boolean;
}> {
  const email = `qa-f11-${Date.now()}@plan.test`;
  const password = 'QaPassword123!';
  const res = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: BASE_URL,
    },
    body: JSON.stringify({
      name: 'QA Fase 11',
      email,
      password,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`No se pudo crear usuario QA (${res.status}): ${body}`);
  }

  const getSetCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const rawCookies = getSetCookie ? getSetCookie.call(res.headers) : [];
  const joined =
    rawCookies.length > 0 ? rawCookies.join('; ') : (res.headers.get('set-cookie') ?? '');
  const cookieHeader = rawCookies
    .map((c) => c.split(';')[0]?.trim() ?? '')
    .filter(Boolean)
    .join('; ');

  return {
    email,
    cookieHeader: cookieHeader || (joined.split(';')[0] ?? ''),
    setCookieRaw: joined,
    hasHttpOnly: /httponly/i.test(joined),
    hasSameSite: /samesite=/i.test(joined),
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
    await fetch(`${BASE_URL}/calendario`).catch(() => {});

    // 1. Auditorías estáticas y de pesos (RNF-02, RNF-08, RNF-10)
    const staticQuality = auditStaticCodeQuality();
    const assetBudgets = auditAssetBudgets();

    // 2. Seguridad en vivo (RNF-07)
    const devPoseLabStatus = (await fetch(`${BASE_URL}/dev/pose-lab`)).status;
    const devRenderStatus = (await fetch(`${BASE_URL}/dev/render`)).status;
    const session = await createAuditSessionCookie();
    const csrfAstroResponse = await fetch(`${BASE_URL}/calendario`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://sitio-externo.invalid',
        Cookie: session.cookieHeader,
      },
      body: 'test=1',
    });
    const csrfAstroStatus = csrfAstroResponse.status;

    const csrfAuthResponse = await fetch(`${BASE_URL}/api/auth/sign-out`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://sitio-externo.invalid',
        Cookie: session.cookieHeader,
      },
      body: '{}',
    });
    const csrfAuthStatus = csrfAuthResponse.status;

    console.info(
      `[Puerta F11] Seguridad: /dev/pose-lab=${devPoseLabStatus}, /dev/render=${devRenderStatus}, CSRF-Astro=${csrfAstroStatus}, CSRF-Auth=${csrfAuthStatus}, HttpOnly=${session.hasHttpOnly}, SameSite=${session.hasSameSite}`,
    );

    // 3. Lighthouse móvil (build prod) en todas las rutas (RNF-03)
    const fullAuditRoutes = ['/', '/ejercicios'];
    const publicA11yRoutes = [
      '/guia/01-plan-12-semanas',
      '/guia/02-rutinas-fuerza-y-ejercicios',
      '/guia/03-plan-running-y-montana',
      '/guia/04-calentamiento-movilidad-y-viaje',
      '/guia/05-nutricion-recuperacion-validacion',
      '/calendario',
      '/ejercicios/sentadilla_copa',
      '/comparar',
      '/nutricion',
      '/cuenta/ingresar',
      '/cuenta/crear',
      '/cuenta/recuperar',
      '/cuenta/restablecer',
      '/sin-conexion',
    ];
    const authA11yRoutes = ['/perfil', '/progreso', '/progreso/nuevo'];

    const lighthouseResults: LighthouseSummary[] = [];
    let portOffset = 0;

    for (const route of fullAuditRoutes) {
      console.info(`[Puerta F11] Lighthouse completo (móvil) en ${route} ...`);
      const r = await runLighthouseOnRoute(route, BASE_DEBUG_PORT + portOffset++, true);
      console.info(
        `  → Perf=${r.performance}, A11y=${r.accessibility}, BP=${r.bestPractices}, SEO=${r.seo}`,
      );
      lighthouseResults.push(r);
    }

    for (const route of publicA11yRoutes) {
      const r = await runLighthouseOnRoute(route, BASE_DEBUG_PORT + portOffset++, false);
      console.info(`[Puerta F11] Lighthouse A11y ${route}: ${r.accessibility}`);
      lighthouseResults.push(r);
    }

    for (const route of authA11yRoutes) {
      const r = await runLighthouseOnRoute(route, BASE_DEBUG_PORT + portOffset++, false, {
        Cookie: session.cookieHeader,
      });
      console.info(`[Puerta F11] Lighthouse A11y (auth) ${route}: ${r.accessibility}`);
      lighthouseResults.push(r);
    }

    // 4. FPS escritorio en Estudio 3D (RNF-01), 0 Three.js en páginas sin 3D (RNF-02), 0 red externa (RNF-14), Responsive (RNF-06) y capturas finales
    const browser = await launchAuditBrowser();
    const externalRequests: string[] = [];
    const threeHitsOnNon3d: Array<{ route: string; url: string }> = [];
    const responsiveChecks: Array<{
      route: string;
      desktopOverflow: boolean;
      mobileOverflow: boolean;
    }> = [];
    const fpsResults: Record<'hombre' | 'mujer', { rafFps: number; glRenderer: string }> = {
      hombre: { rafFps: 0, glRenderer: '' },
      mujer: { rafFps: 0, glRenderer: '' },
    };

    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      // Aplicar cookie de sesión en el contexto
      const cookiePairs = session.cookieHeader
        .split(';')
        .map((pair) => pair.trim())
        .filter(Boolean);
      const playwrightCookies = cookiePairs.map((pair) => {
        const eqIdx = pair.indexOf('=');
        return {
          name: pair.slice(0, eqIdx),
          value: pair.slice(eqIdx + 1),
          url: BASE_URL,
        };
      });
      if (playwrightCookies.length > 0) {
        await context.addCookies(playwrightCookies);
      }

      const page = await context.newPage();
      let currentRouteForTrack = '/';
      let trackNon3d = false;

      page.on('request', (req) => {
        const url = req.url();
        if (
          (url.startsWith('http://') || url.startsWith('https://')) &&
          !url.startsWith(BASE_URL)
        ) {
          externalRequests.push(`${currentRouteForTrack} -> ${url}`);
        }
      });

      page.on('response', async (res) => {
        if (!trackNon3d) return;
        const url = res.url();
        if (url.endsWith('.js') && res.status() === 200) {
          const body = await res.text().catch(() => '');
          if (body.includes('WebGLRenderer') || body.includes('PCFSoftShadowMap')) {
            threeHitsOnNon3d.push({ route: currentRouteForTrack, url });
          }
        }
      });

      // Comprobar páginas sin 3D + responsive + capturas QA
      const non3dRoutesToCheck = [
        { route: '/', capture: '01-portada-1280.png' },
        { route: '/guia/02-rutinas-fuerza-y-ejercicios', capture: '02-guia-fuerza-1280.png' },
        {
          route: '/calendario',
          capture: '03-calendario-sesion-1280.png',
          mobileCapture: '08-movil-360-calendario.png',
        },
        { route: '/ejercicios', capture: '04-atlas-1280.png' },
        { route: '/nutricion', capture: null },
        { route: '/progreso', capture: '07-progreso-1280.png' },
        { route: '/perfil', capture: null },
      ] as const;

      for (const item of non3dRoutesToCheck) {
        currentRouteForTrack = item.route;
        trackNon3d = true;
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(`${BASE_URL}${item.route}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(300);

        const desktopOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        if (item.capture) {
          await page.screenshot({ path: resolve(OUT_DIR, item.capture) });
        }

        await page.setViewportSize({ width: 360, height: 820 });
        await page.waitForTimeout(200);
        const mobileOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        if ('mobileCapture' in item && item.mobileCapture) {
          await page.screenshot({ path: resolve(OUT_DIR, item.mobileCapture) });
        }

        responsiveChecks.push({ route: item.route, desktopOverflow, mobileOverflow });
      }

      // Medir FPS en Estudio 3D en producción (sin DEV_TOOLS) para ambos avatares
      trackNon3d = false;
      await page.setViewportSize({ width: 1280, height: 920 });
      for (const avatar of ['hombre', 'mujer'] as const) {
        currentRouteForTrack = `/ejercicios/sentadilla_copa?avatar=${avatar}`;
        await page.goto(`${BASE_URL}${currentRouteForTrack}`, { waitUntil: 'networkidle' });
        await page.locator('[data-testid="studio-stage-container"] canvas').waitFor({
          state: 'visible',
          timeout: 20_000,
        });
        await page.getByText('Cargando avatar 3D…').waitFor({ state: 'hidden', timeout: 20_000 });
        await page.waitForTimeout(500);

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
              if (performance.now() - start >= 2400) {
                done();
                return;
              }
              requestAnimationFrame(step);
            });
          });
          const elapsedSec = (performance.now() - start) / 1000;
          return {
            rafFps: Math.round((frames / elapsedSec) * 10) / 10,
            glRenderer: String(glRenderer),
          };
        })()`)) as { rafFps: number; glRenderer: string };

        fpsResults[avatar] = measured;

        if (avatar === 'hombre') {
          await page.getByRole('button', { name: /Ángulos/ }).click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: resolve(OUT_DIR, '05-estudio-3d-angulos-1280.png') });
        }
      }

      // Captura final de /comparar
      currentRouteForTrack = '/comparar?a=sentadilla_copa&modo=error';
      await page.goto(`${BASE_URL}${currentRouteForTrack}`, { waitUntil: 'networkidle' });
      await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForTimeout(900);
      await page.screenshot({ path: resolve(OUT_DIR, '06-comparar-1280.png') });

      await context.close();
    } finally {
      await browser.close();
    }

    const lhHome = lighthouseResults.find((r) => r.route === '/');
    const lhAtlas = lighthouseResults.find((r) => r.route === '/ejercicios');
    const allA11yPass = lighthouseResults.every((r) => r.accessibility >= 95);
    const allResponsivePass = responsiveChecks.every(
      (c) => !c.desktopOverflow && !c.mobileOverflow,
    );

    const passed =
      fpsResults.hombre.rafFps >= 55 &&
      fpsResults.mujer.rafFps >= 55 &&
      assetBudgets.avatarsWithinBudget &&
      assetBudgets.previewsWithinBudget &&
      threeHitsOnNon3d.length === 0 &&
      (lhHome?.performance ?? 0) >= 85 &&
      (lhAtlas?.performance ?? 0) >= 85 &&
      allA11yPass &&
      allResponsivePass &&
      devPoseLabStatus === 404 &&
      devRenderStatus === 404 &&
      csrfAstroStatus === 403 &&
      csrfAuthStatus === 403 &&
      session.hasHttpOnly &&
      session.hasSameSite &&
      staticQuality.anyMatches.length === 0 &&
      staticQuality.coreDomOrReactViolations.length === 0 &&
      staticQuality.licenciasOk &&
      staticQuality.ignoresEnv &&
      externalRequests.length === 0;

    const report = {
      generatedAt: new Date().toISOString(),
      fps: fpsResults,
      assetBudgets,
      threeHitsOnNon3d,
      lighthouse: lighthouseResults,
      responsiveChecks,
      security: {
        devPoseLabStatus,
        devRenderStatus,
        csrfAstroStatus,
        csrfAuthStatus,
        hasHttpOnly: session.hasHttpOnly,
        hasSameSite: session.hasSameSite,
        ignoresEnv: staticQuality.ignoresEnv,
      },
      codeQuality: {
        motor3dFileCount: staticQuality.motor3dFileCount,
        anyMatches: staticQuality.anyMatches,
        coreFileCount: staticQuality.coreFileCount,
        coreDomOrReactViolations: staticQuality.coreDomOrReactViolations,
        licenciasOk: staticQuality.licenciasOk,
      },
      externalRequests,
      passed,
    };

    writeFileSync(resolve(OUT_DIR, 'audit-fase11.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.info('\n[Puerta F11] Resumen guardado en .capturas/fase11/audit-fase11.json');
    console.info(
      `[Puerta F11] FPS: hombre=${fpsResults.hombre.rafFps}, mujer=${fpsResults.mujer.rafFps} | Perf: /=${lhHome?.performance}, /ejercicios=${lhAtlas?.performance} | Min A11y=${Math.min(...lighthouseResults.map((r) => r.accessibility))} | Passed=${passed}`,
    );

    if (!passed) {
      console.error('[Puerta F11] Falló uno o más criterios:', JSON.stringify(report, null, 2));
      process.exitCode = 1;
    }
  } finally {
    server.kill();
  }
}

void main().catch((err: unknown) => {
  console.error('[Puerta F11] Error inesperado:', err);
  process.exitCode = 1;
});
