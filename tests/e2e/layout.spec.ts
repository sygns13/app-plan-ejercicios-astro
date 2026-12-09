import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Layout base, portada / y accesibilidad', () => {
  test('escritorio 1280px: portada, aviso, 4 principios, equipo, sin peticiones externas y 0 violaciones axe críticas/serias', async ({
    page,
  }) => {
    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        if (!url.startsWith('http://localhost:4321') && !url.startsWith('http://127.0.0.1:4321')) {
          externalRequests.push(url);
        }
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page).toHaveTitle(/Plan Híbrido 12 Semanas/);
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación móvil' })).toBeHidden();

    // Aviso de validación profesional, 4 Principios y Equipo (acuerdos Puerta F0)
    await expect(page.getByText(/Guía inicial para validación profesional/)).toBeVisible();
    await expect(page.getByRole('heading', { name: /4 Principios Clave/ })).toBeVisible();
    await expect(page.getByText(/Primero articulaciones y tendones, luego ego/)).toBeVisible();
    await expect(page.getByText(/Constancia sobre perfección/)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Equipo Disponible/ })).toBeVisible();

    // Sin scroll horizontal
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // Captura de portada renovada
    await page.screenshot({
      path: 'test-results/fase2/inicio-1280px.png',
      fullPage: true,
    });

    // Auditoría axe-core (WCAG 2.2 AA: 0 críticas/serias)
    const axeResults = await new AxeBuilder({ page }).analyze();
    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(seriousOrCritical).toEqual([]);

    // Sin peticiones externas (RNF-14) ni errores de consola
    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('móvil 360px: muestra navegación inferior, sin scroll horizontal y 0 violaciones axe críticas/serias', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');

    await expect(page.getByRole('navigation', { name: 'Navegación móvil' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page }).analyze();
    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(seriousOrCritical).toEqual([]);
  });

  test('redirección de enlace profundo legacy #ej-<id> → /ejercicios/<id> (RF-EST-01)', async ({
    page,
  }) => {
    await page.goto('/#ej-sentadilla_copa', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/ejercicios/sentadilla_copa');
    expect(new URL(page.url()).pathname).toBe('/ejercicios/sentadilla_copa');
  });
});
