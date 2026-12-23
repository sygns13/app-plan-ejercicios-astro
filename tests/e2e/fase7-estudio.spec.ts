import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function assertNoSeriousAxeViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(criticalOrSerious).toEqual([]);
}

test.describe('Fase 7 — Escenario, Estudio 3D, Sentadilla Copa y Pose Lab', () => {
  test('RNF-02: páginas sin 3D (/ y /calendario) NO descargan chunks de Three.js', async ({
    page,
  }) => {
    const loadedScriptUrls: string[] = [];
    const threeChunkHits: string[] = [];

    page.on('response', async (res) => {
      const url = res.url();
      if (url.endsWith('.js') && res.status() === 200) {
        loadedScriptUrls.push(url);
        const body = await res.text().catch(() => '');
        if (body.includes('WebGLRenderer') || body.includes('PCFSoftShadowMap')) {
          threeChunkHits.push(url);
        }
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Plan Híbrido 12 Semanas/ })).toBeVisible();

    await page.goto('/calendario');
    await expect(
      page.getByRole('heading', { level: 1, name: /Calendario Interactivo/ }),
    ).toBeVisible();

    expect(loadedScriptUrls.length).toBeGreaterThan(0);
    expect(threeChunkHits).toEqual([]);
  });

  test('/ejercicios/sentadilla_copa: render WebGL2, controles, presets, ángulos, errores, atajos, a11y y 0 red externa', async ({
    page,
  }) => {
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

    await expect(
      page.getByRole('heading', { level: 1, name: /01\. Sentadilla Copa/ }),
    ).toBeVisible();

    // Esperar a que el canvas WebGL y el avatar estén cargados y evaluando cuadros
    const canvas = page.locator('[data-testid="studio-stage-container"] canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(
      () => {
        const w = window as unknown as {
          __motor3d?: { getFrame: () => { u: number } | null };
        };
        return Boolean(w.__motor3d?.getFrame());
      },
      undefined,
      { timeout: 15000 },
    );
    await expect(page.getByText('Cargando avatar 3D…')).toBeHidden({ timeout: 15000 });

    // Verificar que el canvas WebGL2 no está vacío (tiene píxeles distintos del fondo uniforme)
    const nonUniformPixels = await page.evaluate(() => {
      const c = document.querySelector(
        '[data-testid="studio-stage-container"] canvas',
      ) as HTMLCanvasElement | null;
      if (!c) return false;
      const tmp = document.createElement('canvas');
      tmp.width = 64;
      tmp.height = 64;
      const ctx = tmp.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(c, 0, 0, 64, 64);
      const data = ctx.getImageData(0, 0, 64, 64).data;
      const r0 = data[0];
      const g0 = data[1];
      const b0 = data[2];
      let diffCount = 0;
      for (let i = 4; i < data.length; i += 4) {
        if (
          Math.abs((data[i] ?? 0) - (r0 ?? 0)) +
            Math.abs((data[i + 1] ?? 0) - (g0 ?? 0)) +
            Math.abs((data[i + 2] ?? 0) - (b0 ?? 0)) >
          18
        ) {
          diffCount++;
        }
      }
      return diffCount > 40;
    });
    expect(nonUniformPixels).toBe(true);

    // Carga sugerida desde fuente única cargas.ts (RF-CON-03 / RF-EST-05)
    await expect(page.getByTestId('studio-active-load')).toContainText('Fase 1: 10-12 kg');
    await page.getByRole('button', { name: 'F3' }).click();
    await expect(page.getByTestId('studio-active-load')).toContainText('Fase 3: 16-20+ kg');

    // Controles de tiempo: pausa, paso por cuadro (+1) y velocidades
    await page.getByRole('button', { name: /⏸ Pausa/ }).click();
    await expect(page.getByRole('button', { name: /▶ Reproducir/ })).toBeVisible();

    await page.evaluate(() => {
      const w = window as unknown as { __motor3d?: { setTime: (u: number) => void } };
      w.__motor3d?.setTime(0);
    });
    await expect(page.getByTestId('studio-scrubber-pct')).toHaveText('0%');

    await page.getByRole('button', { name: /\+1 cuadro/ }).click();
    const uAfterStep = await page.evaluate(() => {
      const w = window as unknown as { __motor3d?: { getFrame: () => { u: number } | null } };
      return w.__motor3d?.getFrame()?.u ?? 0;
    });
    expect(uAfterStep).toBeGreaterThan(0);

    // Posicionar en pose 'abajo' y activar Ángulos (tecla 'a')
    await page.evaluate(() => {
      const w = window as unknown as { __motor3d?: { setPose: (p: string) => void } };
      w.__motor3d?.setPose('abajo');
    });
    await page.keyboard.press('a');
    const anglesHud = page.getByTestId('studio-angles-hud');
    await expect(anglesHud).toBeVisible();
    await expect(anglesHud).toContainText('Flexión de rodilla');
    await expect(anglesHud).toContainText('Flexión de cadera');
    await expect(anglesHud).toContainText('Inclinación de tronco');

    // Activar modo error común (tecla 'e') y verificar banner explicativo
    await page.keyboard.press('e');
    await expect(page.getByTestId('studio-fault-banner')).toBeVisible();
    await expect(page.getByTestId('studio-fault-banner')).toContainText('Rodillas en valgo');

    // Presets de cámara
    await page.getByRole('button', { name: 'Lateral' }).click();
    await expect(page.getByRole('button', { name: 'Lateral' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('c');
    await expect(page.getByRole('button', { name: 'Frontal' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Preferencia de avatar en localStorage sin sesión (RF-EST-07)
    await page.getByRole('button', { name: /Mujer/ }).click();
    await expect(page.getByRole('button', { name: /Mujer/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const storedAvatar = await page.evaluate(() => localStorage.getItem('plan_hibrido_avatar'));
    expect(storedAvatar).toBe('mujer');

    // Esperar fin de transición CSS de 150 ms en Pill antes de auditar contraste con axe-core
    await page.waitForTimeout(250);
    await assertNoSeriousAxeViolations(page);

    // Responsive 360px sin scroll horizontal (RNF-06)
    await page.setViewportSize({ width: 360, height: 800 });
    const hasMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasMobileOverflow).toBe(false);

    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('RF-EST-10: fallback sin WebGL2 (?webgl=0) muestra aviso y ficha técnica sin cargar Three.js', async ({
    page,
  }) => {
    const threeLoaded: string[] = [];
    page.on('response', async (res) => {
      if (res.url().endsWith('.js') && res.status() === 200) {
        const txt = await res.text().catch(() => '');
        if (txt.includes('WebGLRenderer')) {
          threeLoaded.push(res.url());
        }
      }
    });

    await page.goto('/ejercicios/sentadilla_copa?webgl=0');
    await expect(page.getByTestId('studio-webgl-fallback')).toBeVisible();
    await expect(page.getByText(/Modo compatible sin WebGL2/)).toBeVisible();
    await expect(page.getByTestId('studio-active-load')).toContainText('10-12 kg');
    expect(threeLoaded).toEqual([]);
    await assertNoSeriousAxeViolations(page);
  });

  test('T7.5: /dev/pose-lab carga con DEV_TOOLS=true, valida checks en vivo y genera código TS', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dev/pose-lab');

    await expect(page.getByTestId('pose-lab-root')).toBeVisible();
    await expect(page.getByTestId('pose-lab-checks-panel')).toContainText(
      'Validación biomecánica en verde',
    );
    await expect(page.getByTestId('pose-lab-ts-output')).toContainText('inicio: {');
  });
});
