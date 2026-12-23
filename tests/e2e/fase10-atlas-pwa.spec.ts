import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function assertNoSeriousAxeViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(criticalOrSerious).toEqual([]);
}

test.describe('Fase 10 — Atlas de Ejercicios y PWA (T10.3–T10.4)', () => {
  test.describe.configure({ mode: 'serial' });

  test('T10.3: Atlas /ejercicios completo — 38 tarjetas, filtros, contadores, cargas por fase, velocidad global, sin Three.js y accesible', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const externalRequests: string[] = [];
    const requestedUrls: string[] = [];
    const consoleErrors: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      requestedUrls.push(url);
      if (
        (url.startsWith('http://') || url.startsWith('https://')) &&
        !url.startsWith('http://localhost:4321') &&
        !url.startsWith('http://127.0.0.1:4321')
      ) {
        externalRequests.push(url);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/ejercicios');
    await expect(page.getByTestId('atlas-root')).toBeVisible();

    // 1. Verifica las 38 tarjetas y contadores exactos de categoría
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(38);
    await expect(page.getByTestId('atlas-cat-all')).toContainText('Todos (38)');
    await expect(page.getByTestId('atlas-cat-pierna')).toContainText('Pierna y Glúteo (8)');
    await expect(page.getByTestId('atlas-cat-running')).toContainText('Running y Montaña (3)');

    // 2. Verificar que /ejercicios NO carga Three.js ni LoadedStudio (`RNF-02`)
    const loadedThreeOrStudio = requestedUrls.filter((u) =>
      /LoadedStudio|three|@react-three|SceneEnvironment|Stage\./i.test(u),
    );
    expect(loadedThreeOrStudio).toEqual([]);

    // 3. Verificar que las tarjetas visibles montan <video> en bucle y cargan póster .webp válido
    const firstCard = page.getByTestId('atlas-card-sentadilla_copa');
    await expect(firstCard).toBeVisible();
    await expect(firstCard.locator('img')).toHaveAttribute(
      'src',
      '/previews/hombre/sentadilla_copa.webp',
    );
    const firstVideo = firstCard.locator('video');
    await expect(firstVideo).toBeVisible({ timeout: 10_000 });

    // 4. Cambiar fase (Fase 1 → Fase 3) actualiza la carga desde la fuente única (`RF-CON-03`, `RF-ATL-01`)
    await expect(page.getByTestId('atlas-load-sentadilla_copa')).toContainText('F1: 10-12 kg');
    await page.getByRole('button', { name: 'Fase 3 (Sem 9-12)' }).click();
    await expect(page.getByTestId('atlas-load-sentadilla_copa')).toContainText('F3: 16-20+ kg');

    // 5. Cambiar avatar a Mujer actualiza las previsualizaciones
    await page.getByRole('button', { name: /Mujer/ }).click();
    await expect(firstCard.locator('img')).toHaveAttribute(
      'src',
      '/previews/mujer/sentadilla_copa.webp',
    );

    // 6. Velocidad global 0.5× aplicada al video y propagada al Estudio 3D (`RF-ATL-05`)
    await page.getByRole('button', { name: '0.5× Lenta' }).click();
    await expect
      .poll(async () => firstVideo.evaluate((v: HTMLVideoElement) => v.playbackRate))
      .toBe(0.5);

    // 7. Filtros combinados: categoría + contexto + búsqueda sin tildes (`RF-ATL-04`)
    await page.getByTestId('atlas-cat-pierna').click();
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(8);

    await page.getByTestId('atlas-ctx-H').click();
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(3);

    await page.getByLabel('Buscar:').fill('puente');
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(1);
    await expect(page.getByTestId('atlas-card-puente_gluteo')).toBeVisible();

    // Selector rápido de variante en tarjeta actualiza póster y enlace al estudio
    await page.getByRole('button', { name: /1 pierna/i }).click();
    await expect(page.getByTestId('atlas-card-puente_gluteo').locator('img')).toHaveAttribute(
      'src',
      '/previews/mujer/puente_gluteo--una_pierna.webp',
    );

    // Limpiar filtros y comprobar accesibilidad en 1280 px y 360 px sin scroll horizontal
    await page.getByRole('button', { name: 'Limpiar' }).click();
    await page.getByTestId('atlas-ctx-all').click();
    await page.getByTestId('atlas-cat-all').click();
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(38);
    await page.waitForTimeout(220);

    await assertNoSeriousAxeViolations(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(200);
    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalScroll).toBe(false);
    await assertNoSeriousAxeViolations(page);

    // 8. Pulsar tarjeta abre Estudio 3D heredando la velocidad global 0.5× y avatar Mujer (`RF-ATL-05`, `RF-ATL-06`)
    await page.setViewportSize({ width: 1280, height: 900 });
    await firstCard.locator('a').first().click();
    await expect(page).toHaveURL(/\/ejercicios\/sentadilla_copa$/);
    await expect(page.getByRole('button', { name: '0.5×' })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 20_000 },
    );

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('T10.3 (RF-ATL-03): con prefers-reduced-motion: reduce solo muestra póster estático sin <video>', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    try {
      await page.goto('/ejercicios');
      await expect(page.getByTestId('atlas-root')).toBeVisible();
      await expect(page.getByTestId('atlas-results-summary')).toContainText('Movimiento reducido');

      const firstCard = page.getByTestId('atlas-card-sentadilla_copa');
      await expect(firstCard.locator('img')).toBeVisible();
      await expect(firstCard.locator('video')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('T10.4: PWA instalable (manifest + íconos + SW activo), contenido offline y rutas con datos → /sin-conexion', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    try {
      // 1. Verificar manifest.webmanifest e íconos PNG/SVG (RF-PWA-01)
      const manifestRes = await page.request.get('/manifest.webmanifest');
      expect(manifestRes.status()).toBe(200);
      const manifest = (await manifestRes.json()) as {
        name: string;
        short_name: string;
        display: string;
        background_color: string;
        theme_color: string;
        start_url: string;
        icons: Array<{ src: string; sizes: string; type: string }>;
      };
      expect(manifest.name).toBe('Plan Híbrido 12 Semanas — Fuerza + Running 3D');
      expect(manifest.short_name).toBe('Plan Híbrido 3D');
      expect(manifest.display).toBe('standalone');
      expect(manifest.background_color).toBe('#0F172A');
      expect(manifest.theme_color).toBe('#0F172A');
      expect(manifest.icons.some((i) => i.sizes === '192x192')).toBe(true);
      expect(manifest.icons.some((i) => i.sizes === '512x512')).toBe(true);

      for (const icon of manifest.icons) {
        const iconRes = await page.request.get(icon.src);
        expect(iconRes.status()).toBe(200);
      }

      // 2. Verificar que /sin-conexion renderiza y cumple WCAG 2.2 AA
      await page.goto('/sin-conexion');
      await expect(page.getByTestId('offline-page')).toBeVisible();
      await assertNoSeriousAxeViolations(page);

      // 3. Abrir portada y guía para registrar y activar el Service Worker
      await page.goto('/');
      const swState = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return 'unsupported';
        const reg = await navigator.serviceWorker.ready;
        return reg.active?.state ?? 'none';
      });
      expect(swState).toBe('activated');

      // Recargar para asegurar que la página está controlada por el SW
      await page.reload({ waitUntil: 'networkidle' });
      const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
      expect(hasController).toBe(true);

      // Visitar una guía prerenderizada para confirmar disponibilidad offline
      await page.goto('/guia/01-plan-12-semanas', { waitUntil: 'networkidle' });
      await expect(page.locator('h1')).toContainText(/Plan Maestro de 12 Semanas/i);

      // 4. Simular pérdida total de red (`offline = true`)
      await context.setOffline(true);

      // 4a. Contenido estático/prerenderizado sigue disponible sin conexión (RF-PWA-02)
      await page.goto('/guia/01-plan-12-semanas');
      await expect(page.locator('h1')).toContainText(/Plan Maestro de 12 Semanas/i);

      await page.goto('/ejercicios');
      await expect(page.getByTestId('atlas-root')).toBeVisible();

      // 4b. Rutas personales con datos (/calendario, /progreso) van a red → sin conexión muestran /sin-conexion (D14)
      await page.goto('/calendario');
      await expect(page.getByTestId('offline-page')).toBeVisible();
      await expect(page.locator('h1')).toContainText('Sin conexión');

      await page.goto('/progreso');
      await expect(page.getByTestId('offline-page')).toBeVisible();

      // 4c. /api/* nunca es cacheada por el SW (D14)
      const apiOfflineFailed = await page.evaluate(async () => {
        try {
          const res = await fetch('/api/auth/get-session');
          return !res.ok;
        } catch {
          return true;
        }
      });
      expect(apiOfflineFailed).toBe(true);

      await context.setOffline(false);
    } finally {
      await context.close();
    }
  });
});
