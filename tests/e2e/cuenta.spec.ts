import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertCleanAccessibility(page: Page) {
  const axeResults = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = axeResults.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(seriousOrCritical).toEqual([]);
}

test.describe('Fase 3 — Flujo de cuentas, perfil y UserBadge', () => {
  test('redirección volver → crear cuenta → editar perfil → UserBadge en / → recuperar → salir → ingresar', async ({
    page,
    browserName,
  }) => {
    const externalRequests: string[] = [];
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

    const uniqueSuffix = `${browserName}-${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
    const email = `e2e-${uniqueSuffix}@plan.test`;
    const password = 'ClavePrueba123!';

    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Acceso sin sesión a ruta protegida /perfil → redirige a /cuenta/ingresar?volver=%2Fperfil
    await page.goto('/perfil');
    await page.waitForURL('**/cuenta/ingresar?volver=%2Fperfil');
    await expect(page.getByRole('heading', { level: 1, name: /Iniciar sesión/ })).toBeVisible();
    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase3/cuenta-ingresar-1280px.png',
        fullPage: true,
      });
    }

    // 2. Ir a crear cuenta preservando ?volver=%2Fperfil
    await page.getByRole('link', { name: 'Crear cuenta' }).click();
    await page.waitForURL('**/cuenta/crear?volver=%2Fperfil');
    await expect(page.getByRole('heading', { level: 1, name: /Crear cuenta/ })).toBeVisible();
    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase3/cuenta-crear-1280px.png',
        fullPage: true,
      });
    }

    await page.getByLabel('Nombre').fill(`Atleta ${browserName}`);
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();

    // Debe aterrizar en /perfil tras registrarse
    await page.waitForURL('**/perfil');
    await expect(page.getByRole('heading', { level: 1, name: /Perfil del atleta/ })).toBeVisible();

    // 3. Editar todos los campos de RF-AUT-04 y guardar
    await page.getByLabel('Nombre').fill('Lucía Sierra');
    await page.getByLabel('Fecha de nacimiento').fill('1991-06-15');
    await page.getByLabel('Estatura (cm)').fill('170');
    await page.getByLabel('Peso inicial (kg)').fill('72.5');
    await page.getByLabel('Fecha de inicio del plan').fill('2026-12-07');
    await page.getByLabel('Fecha del primer viaje a la costa').fill('2027-01-04');
    await page.getByLabel('Avatar preferido').selectOption('mujer');
    await page.getByLabel('Velocidad preferida').selectOption('0.5');
    await page.getByLabel(/Activar indicaciones de voz/).uncheck();
    await page.getByRole('button', { name: 'Guardar perfil' }).click();

    await expect(page.getByText(/Perfil actualizado correctamente/)).toBeVisible();

    // Recargar y confirmar persistencia en MySQL
    await page.reload();
    await expect(page.getByLabel('Nombre')).toHaveValue('Lucía Sierra');
    await expect(page.getByLabel('Fecha de nacimiento')).toHaveValue('1991-06-15');
    await expect(page.getByLabel('Estatura (cm)')).toHaveValue('170');
    await expect(page.getByLabel('Peso inicial (kg)')).toHaveValue('72.5');
    await expect(page.getByLabel('Fecha de inicio del plan')).toHaveValue('2026-12-07');
    await expect(page.getByLabel('Fecha del primer viaje a la costa')).toHaveValue('2027-01-04');
    await expect(page.getByLabel('Avatar preferido')).toHaveValue('mujer');
    await expect(page.getByLabel('Velocidad preferida')).toHaveValue('0.5');
    await expect(page.getByLabel(/Activar indicaciones de voz/)).not.toBeChecked();

    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase3/perfil-1280px.png',
        fullPage: true,
      });

      await page.setViewportSize({ width: 360, height: 800 });
      const hasOverflowMobile = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflowMobile).toBe(false);
      await page.screenshot({
        path: 'test-results/fase3/perfil-360px.png',
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 900 });
    }

    // 4. Comprobar UserBadge (server island) en la portada prerenderizada / (RF-AUT-06)
    await page.goto('/');
    const badge = page.getByTestId('user-badge');
    await expect(badge).toContainText('Lucía Sierra');
    await expect(badge).toContainText('1.70 m');
    await expect(badge).toContainText('72.5 kg');
    await expect(page.getByTestId('user-nav-action')).toHaveAttribute('href', '/perfil');

    // 5. Recuperación de contraseña (RF-AUT-02)
    await page.goto('/cuenta/recuperar');
    await expect(
      page.getByRole('heading', { level: 1, name: /Recuperar contraseña/ }),
    ).toBeVisible();
    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase3/cuenta-recuperar-1280px.png',
        fullPage: true,
      });
    }

    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: /Solicitar enlace de recuperación/ }).click();
    await expect(page.getByText(/\[DEV\] reset/)).toBeVisible();

    // 6. Cerrar sesión desde /perfil y verificar que vuelve al estado anónimo
    await page.goto('/perfil');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.waitForURL('**/');
    await expect(page.getByTestId('user-badge')).toContainText('Atleta híbrido • Plan 12 semanas');
    await expect(page.getByTestId('user-nav-action')).toHaveAttribute('href', '/cuenta/ingresar');

    // 7. Volver a /perfil sin sesión → redirige con volver → ingresar → regresa a /perfil (RF-AUT-03)
    await page.goto('/perfil');
    await page.waitForURL('**/cuenta/ingresar?volver=%2Fperfil');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill(password);
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/perfil');
    await expect(page.getByLabel('Nombre')).toHaveValue('Lucía Sierra');

    expect(externalRequests).toEqual([]);
  });
});
