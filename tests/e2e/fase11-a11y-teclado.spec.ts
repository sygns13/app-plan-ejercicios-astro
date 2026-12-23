import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertZeroSeriousOrCriticalAxe(page: Page, contextLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    severe,
    `Violaciones axe críticas/serias en ${contextLabel}: ${JSON.stringify(
      severe.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
    )}`,
  ).toEqual([]);
}

test.describe('Fase 11 (T11.2) — Accesibilidad WCAG 2.2 AA (axe) y navegación completa con teclado', () => {
  test('axe WCAG 2.2 AA sin violaciones críticas/serias en todas las rutas públicas y autenticadas (1280 px y 360 px)', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Rutas públicas sin sesión
    const publicRoutes = [
      '/',
      '/guia/01-plan-12-semanas',
      '/guia/02-rutinas-fuerza-y-ejercicios',
      '/guia/03-plan-running-y-montana',
      '/guia/04-calentamiento-movilidad-y-viaje',
      '/guia/05-nutricion-recuperacion-validacion',
      '/calendario',
      '/ejercicios',
      '/nutricion',
      '/comparar',
      '/cuenta/ingresar',
      '/cuenta/crear',
      '/cuenta/recuperar',
      '/cuenta/restablecer',
      '/sin-conexion',
    ];

    for (const route of publicRoutes) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(route, { waitUntil: 'networkidle' });
      await assertZeroSeriousOrCriticalAxe(page, `${route} (1280px)`);
    }

    // Comprobar además móvil 360 px en vistas clave que aún no se auditaron en 360 px
    for (const route of ['/cuenta/ingresar', '/cuenta/restablecer', '/comparar', '/sin-conexion']) {
      await page.setViewportSize({ width: 360, height: 820 });
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Scroll horizontal en ${route} a 360px`).toBe(false);
      await assertZeroSeriousOrCriticalAxe(page, `${route} (360px)`);
    }

    // 2. Crear usuario temporal y auditar rutas autenticadas (/perfil, /progreso, /progreso/nuevo, /progreso/[id])
    await page.setViewportSize({ width: 1280, height: 900 });
    const email = `a11y-f11-${Date.now()}@plan.test`;
    const password = 'A11yPassword123!';
    await page.goto('/cuenta/crear');
    await page.getByLabel('Nombre').fill('Atleta Accesible');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/cuenta/'));

    for (const authRoute of ['/perfil', '/progreso', '/progreso/nuevo']) {
      await page.goto(authRoute, { waitUntil: 'networkidle' });
      await assertZeroSeriousOrCriticalAxe(page, `${authRoute} (1280px auth)`);
    }

    // Crear un registro y auditar /progreso/[id] (edición) y /progreso/999999 (404 accesible)
    await page.goto('/progreso/nuevo');
    await page.getByLabel('Tipo de sesión').fill('Fuerza 1 — Tren Inferior');
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await page.waitForURL('**/progreso?guardado=creado');

    const editLink = page.getByRole('link', { name: /Editar/ }).first();
    await expect(editLink).toBeVisible();
    await editLink.click();
    await page.waitForURL(/\/progreso\/\d+$/);
    await assertZeroSeriousOrCriticalAxe(page, '/progreso/[id] (1280px auth)');

    await page.goto('/progreso/999999');
    await assertZeroSeriousOrCriticalAxe(page, '/progreso/999999 (404 auth)');
  });

  test('navegación completa con teclado: enlace de salto, foco visible, pestañas, Atlas y atajos del Estudio 3D', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Enlace de salto ("Saltar al contenido principal") + indicador focus-visible en /
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Saltar al contenido principal' });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();

    const outlineWidth = await skipLink.evaluate((el) => getComputedStyle(el).outlineWidth);
    expect(Number.parseFloat(outlineWidth)).toBeGreaterThanOrEqual(2);

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#contenido-principal$/);

    // 2. Navegación por pestañas con teclado (ArrowRight / ArrowLeft) en /nutricion
    await page.goto('/nutricion', { waitUntil: 'networkidle' });
    const firstTab = page.getByRole('tab').first();
    await firstTab.focus();
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    const secondTab = page.getByRole('tab').nth(1);
    await expect(secondTab).toBeFocused();
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    const thirdTab = page.getByRole('tab').nth(2);
    await expect(thirdTab).toBeFocused();
    await expect(thirdTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(secondTab).toBeFocused();

    // 3. Atlas /ejercicios operable 100 % con teclado (búsqueda + abrir ejercicio con Enter)
    await page.goto('/ejercicios', { waitUntil: 'networkidle' });
    const searchInput = page.getByLabel('Buscar:');
    await searchInput.focus();
    await page.keyboard.type('sentadilla copa');
    await expect(page.locator('[data-testid^="atlas-card-"]')).toHaveCount(1);

    const cardLink = page
      .getByTestId('atlas-card-sentadilla_copa')
      .getByRole('link', { name: /Abrir estudio 3D/i });
    await cardLink.focus();
    await expect(cardLink).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/ejercicios/sentadilla_copa**');

    // 4. Estudio 3D: esperar carga y probar todos los atajos de teclado de RF-EST-09
    await page.locator('[data-testid="studio-stage-container"] canvas').waitFor({
      state: 'visible',
      timeout: 20_000,
    });
    await page.getByText('Cargando avatar 3D…').waitFor({ state: 'hidden', timeout: 20_000 });

    // Mover foco al cuerpo para disparar atajos globales del estudio
    await page.locator('h1').click();

    // Espacio → pausa/reproduce
    const playPauseBtn = page.getByRole('button', { name: /Pausa|Reproducir/ });
    const initialPlayLabel = await playPauseBtn.textContent();
    await page.keyboard.press('Space');
    await expect(playPauseBtn).not.toHaveText(initialPlayLabel ?? '');

    // Flecha derecha → avanza 1 cuadro en pausa
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');

    // 1 / 2 / 3 → velocidades 0.5× / 1.0× / 1.5×
    await page.keyboard.press('1');
    await expect(page.getByRole('button', { name: '0.5×' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('3');
    await expect(page.getByRole('button', { name: '1.5×' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('2');
    await expect(page.getByRole('button', { name: '1.0×' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // C → cambia preset de cámara
    await page.keyboard.press('c');
    await expect(page.getByRole('button', { name: /Lateral/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // E → recorre error 1 → error 2 → desactivado
    await page.keyboard.press('e');
    await expect(page.getByTestId('studio-fault-banner')).toContainText(/Rodillas en valgo/i);
    await page.keyboard.press('e');
    await expect(page.getByTestId('studio-fault-banner')).toContainText(/Talones despegados/i);
    await page.keyboard.press('e');
    await expect(page.getByTestId('studio-fault-banner')).toBeHidden();

    // A → activa y desactiva ángulos
    await page.keyboard.press('a');
    await expect(page.getByTestId('studio-angles-hud')).toBeVisible();
    await page.keyboard.press('a');
    await expect(page.getByTestId('studio-angles-hud')).toBeHidden();

    // V → alterna voz
    const voiceBtn = page.getByRole('button', { name: /Voz/ });
    const voiceBefore = await voiceBtn.getAttribute('aria-pressed');
    await page.keyboard.press('v');
    await expect(voiceBtn).toHaveAttribute(
      'aria-pressed',
      voiceBefore === 'true' ? 'false' : 'true',
    );

    // R → abre modal de grabación y Escape lo cierra restaurando accesibilidad
    await page.keyboard.press('r');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await assertZeroSeriousOrCriticalAxe(page, '/ejercicios/sentadilla_copa + modal grabación');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});
