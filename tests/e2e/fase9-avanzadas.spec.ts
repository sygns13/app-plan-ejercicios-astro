import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function assertNoSeriousAxeViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(criticalOrSerious).toEqual([]);
}

async function waitForStudioReady(page: import('@playwright/test').Page) {
  const canvas = page.locator('[data-testid="studio-stage-container"] canvas');
  await expect(canvas).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(
    () => {
      const w = window as unknown as {
        __motor3d?: { getFrame: () => { u: number } | null };
      };
      return Boolean(w.__motor3d?.getFrame());
    },
    undefined,
    { timeout: 20000 },
  );
  await expect(page.getByText('Cargando avatar 3D…')).toBeHidden({ timeout: 20000 });
}

test.describe('Fase 9 — Funciones avanzadas (T9.1–T9.5)', () => {
  test.describe.configure({ mode: 'serial' });

  test('T9.1 + T9.2 + T9.5: modo error + silueta fantasma, arcos 3D + etiquetas 2D y grabación WebM determinista', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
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
    await page.goto('/ejercicios/sentadilla_copa');
    await waitForStudioReady(page);

    // Pausar en pose 'abajo' para verificaciones deterministas
    await page.evaluate(() => {
      const w = window as unknown as { __motor3d?: { setPose: (p: string) => void } };
      w.__motor3d?.setPose('abajo');
    });

    // T9.2: Activar ángulos (tecla 'a') y comprobar que OverlayCanvas 2D pinta píxeles no vacíos
    await page.keyboard.press('a');
    await expect(page.getByTestId('studio-angles-hud')).toBeVisible();
    await page.waitForTimeout(250);

    const overlayPaintedPixels = await page.evaluate(() => {
      const c = document.querySelector(
        '[data-testid="studio-overlay-canvas"]',
      ) as HTMLCanvasElement | null;
      if (!c) return 0;
      const ctx = c.getContext('2d');
      if (!ctx) return 0;
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let nonTransparent = 0;
      for (let i = 3; i < data.length; i += 4) {
        if ((data[i] ?? 0) > 20) nonTransparent++;
      }
      return nonTransparent;
    });
    expect(overlayPaintedPixels).toBeGreaterThan(200);

    // T9.1: Activar modo error (tecla 'e') → regiones rojas + silueta fantasma + texto explicativo
    await page.keyboard.press('e');
    await expect(page.getByTestId('studio-fault-banner')).toBeVisible();
    await expect(page.getByTestId('studio-fault-banner')).toContainText('Rodillas en valgo');

    await page.waitForFunction(
      () => {
        const w = window as unknown as {
          __motor3d?: {
            hasGhostActive?: () => boolean;
            getFrame?: () => { faultActivation: number[] } | null;
          };
        };
        const hasGhost = w.__motor3d?.hasGhostActive?.() ?? false;
        const maxFault = Math.max(...(w.__motor3d?.getFrame?.()?.faultActivation ?? [0]));
        return hasGhost && maxFault > 0.5;
      },
      undefined,
      { timeout: 15000 },
    );

    // Verificar toggle de silueta fantasma en el banner
    const ghostToggle = page.getByRole('button', { name: /Silueta correcta/ });
    await expect(ghostToggle).toHaveAttribute('aria-pressed', 'true');
    await ghostToggle.click();
    await expect(ghostToggle).toHaveAttribute('aria-pressed', 'false');
    await ghostToggle.click();
    await expect(ghostToggle).toHaveAttribute('aria-pressed', 'true');

    // Volver a técnica correcta para grabar un clip limpio con ángulos incrustados
    await page.getByRole('button', { name: 'Volver a técnica correcta' }).click();
    await expect(page.getByTestId('studio-fault-banner')).toBeHidden();

    // T9.5: Abrir modal de grabación con tecla 'r' y grabar clip .webm determinista
    await page.keyboard.press('r');
    await expect(page.getByTestId('record-modal-body')).toBeVisible();

    // Cambiar a modo por segundos (2 s) para que la prueba E2E sea rápida pero real
    await page.getByRole('button', { name: 'Por segundos' }).click();
    const secInput = page.getByLabel('Segundos:');
    await secInput.fill('2');

    const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
    await page.getByRole('button', { name: /Iniciar grabación \(WEBM\)/ }).click();
    const download = await downloadPromise;

    const suggested = download.suggestedFilename();
    expect(suggested).toMatch(/^sentadilla_copa_hombre_\d{8}-\d{4}\.webm$/);

    const filePath = await download.path();
    expect(filePath).not.toBeNull();
    const fs = await import('node:fs');
    const buf = fs.readFileSync(filePath!);
    expect(buf.byteLength).toBeGreaterThan(2000);
    // Firma EBML de contenedor Matroska / WebM: 0x1A 0x45 0xDF 0xA3
    expect(buf[0]).toBe(0x1a);
    expect(buf[1]).toBe(0x45);
    expect(buf[2]).toBe(0xdf);
    expect(buf[3]).toBe(0xa3);

    await expect(page.getByTestId('record-complete-summary')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    await page.waitForTimeout(200);
    await assertNoSeriousAxeViolations(page);

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('T9.3: contador series/reps, voz/pitido/silenciar (tecla V), cuenta regresiva en plancha y metrónomo en running', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Fuerza: Sentadilla Copa (Serie 1/3 · Rep X/12) + atajo V + persistencia
    await page.goto('/ejercicios/sentadilla_copa');
    await waitForStudioReady(page);

    const counterBadge = page.getByTestId('studio-counter-badge');
    await expect(counterBadge).toContainText('Serie 1/3 · Rep');

    await page.getByRole('button', { name: /Pitido/ }).click();
    await expect(page.getByRole('button', { name: /Pitido/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Tecla V alterna silencio y persiste en localStorage
    await page.keyboard.press('v');
    await expect(page.getByRole('button', { name: /Silencio/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const savedMuted = await page.evaluate(() => localStorage.getItem('plan_hibrido_voice'));
    expect(savedMuted).toBe('false');

    await page.keyboard.press('v');
    await expect(page.getByRole('button', { name: /Silencio/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // 2. Sostenido: Plancha Frontal muestra cuenta regresiva prescrita ("Mantén ... s")
    await page.goto('/ejercicios/plancha_frontal');
    await waitForStudioReady(page);
    await expect(page.getByTestId('studio-counter-badge')).toContainText(
      /Serie 1\/3 · Mantén \d+ s/,
    );

    // 3. Running: Running Plano muestra cadencia y toggle de metrónomo
    await page.goto('/ejercicios/running_plano');
    await waitForStudioReady(page);
    await expect(page.getByTestId('studio-counter-badge')).toContainText(/Cadencia 17\d ppm/);
    const metroBtn = page.getByRole('button', { name: /Metrónomo/ });
    await expect(metroBtn).toBeVisible();
    await metroBtn.click();
    await expect(metroBtn).toHaveAttribute('aria-pressed', 'true');
  });

  test('T9.4: /comparar usa un único Canvas con 2 vistas, 3 modos, sincronización, móvil apilado y 0 axe', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/comparar?a=sentadilla_copa&b=peso_muerto_rumano&modo=ejercicios');

    await expect(
      page.getByRole('heading', { level: 1, name: /Comparador 3D Lado a Lado/ }),
    ).toBeVisible();
    await expect(page.getByTestId('compare-stage-root')).toBeVisible({ timeout: 20000 });

    // Verificar exactamente UN único <canvas> WebGL2 (sin contar los 2 canvases 2D de overlay aria-hidden)
    const webglCanvasCount = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('[data-testid="compare-stage-root"] canvas')];
      return canvases.filter((c) => c.getAttribute('aria-hidden') !== 'true').length;
    });
    expect(webglCanvasCount).toBe(1);

    // En escritorio (1280 px) las vistas están lado a lado (misma coordenada Y, distinta X)
    const leftBoxDesktop = await page.getByTestId('compare-view-left').boundingBox();
    const rightBoxDesktop = await page.getByTestId('compare-view-right').boundingBox();
    expect(leftBoxDesktop).not.toBeNull();
    expect(rightBoxDesktop).not.toBeNull();
    expect(rightBoxDesktop!.x).toBeGreaterThan(leftBoxDesktop!.x + 100);
    expect(Math.abs(rightBoxDesktop!.y - leftBoxDesktop!.y)).toBeLessThan(10);

    // Probar los 3 modos: Correcto vs Error y Hombre vs Mujer
    await page.getByRole('button', { name: /Correcto vs\. Error/ }).click();
    await expect(page.getByText(/Qué observar en/)).toBeVisible();

    await page.getByRole('button', { name: /Hombre vs\. Mujer/ }).click();
    await expect(page.getByTestId('compare-stage-root')).toContainText('Hombre');
    await expect(page.getByTestId('compare-stage-root')).toContainText('Mujer');

    // Probar toggles de sincronización
    const syncTimeBtn = page.getByRole('button', { name: /Sincronizar tiempo/ });
    await expect(syncTimeBtn).toHaveAttribute('aria-pressed', 'true');
    await syncTimeBtn.click();
    await expect(syncTimeBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByLabel('Ciclo A:')).toBeVisible();
    await expect(page.getByLabel('Ciclo B:')).toBeVisible();

    // Pausar el comparador (frameloop="demand") antes de ejecutar axe-core
    await page.getByRole('button', { name: /Pausa/ }).click();
    await page.waitForTimeout(200);
    await assertNoSeriousAxeViolations(page);

    // Móvil 360 px: vistas apiladas verticalmente y sin scroll horizontal (RF-AVZ-04, RNF-06)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(150);
    const leftBoxMobile = await page.getByTestId('compare-view-left').boundingBox();
    const rightBoxMobile = await page.getByTestId('compare-view-right').boundingBox();
    expect(rightBoxMobile!.y).toBeGreaterThan(leftBoxMobile!.y + 150);
    const hasMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasMobileOverflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });
});
