import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const GUIDES = [
  {
    slug: '01-plan-12-semanas',
    heading: /Plan Maestro de 12 Semanas/,
    hasValidationBanner: true,
    minImages: 0,
  },
  {
    slug: '02-rutinas-fuerza-y-ejercicios',
    heading: /Rutinas de Fuerza en Casa/,
    hasValidationBanner: false,
    minImages: 8,
  },
  {
    slug: '03-plan-running-y-montana',
    heading: /Plan de Running y Retorno a la Montaña/,
    hasValidationBanner: false,
    minImages: 1,
  },
  {
    slug: '04-calentamiento-movilidad-y-viaje',
    heading: /Calentamiento, Movilidad y Protocolo de Viajes/,
    hasValidationBanner: false,
    minImages: 1,
  },
  {
    slug: '05-nutricion-recuperacion-validacion',
    heading: /Plan Nutricional Peruano/,
    hasValidationBanner: true,
    minImages: 0,
  },
] as const;

async function assertCleanAccessibility(page: import('@playwright/test').Page) {
  const axeResults = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = axeResults.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(seriousOrCritical).toEqual([]);
}

test.describe('Fase 2 — Guías MDX, Nutrición y Calendario', () => {
  for (const guide of GUIDES) {
    test(`guía /guia/${guide.slug}: contenido, ilustraciones, accesibilidad y captura`, async ({
      page,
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

      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/guia/${guide.slug}`);

      await expect(page.getByRole('heading', { level: 1, name: guide.heading })).toBeVisible();

      if (guide.hasValidationBanner) {
        await expect(page.getByText(/Guía inicial para validación profesional/)).toBeVisible();
      }

      if (guide.minImages > 0) {
        const imgs = page.locator('article img');
        const count = await imgs.count();
        expect(count).toBeGreaterThanOrEqual(guide.minImages);
        for (let i = 0; i < count; i++) {
          const img = imgs.nth(i);
          await img.scrollIntoViewIfNeeded();
          await expect
            .poll(
              () => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
              { message: `Imagen #${i} rota en ${guide.slug}` },
            )
            .toBe(true);
        }
      }

      if (guide.slug === '02-rutinas-fuerza-y-ejercicios') {
        // Cargas desde fuente única (<Carga />)
        await expect(page.getByText('10-12 kg → 16-20+ kg')).toBeVisible();
        await expect(page.getByText('0-4 kg → 8-12 kg')).toBeVisible();
        await expect(page.getByText('16-20 kg → 26-36 kg total')).toBeVisible();
      }

      if (guide.slug === '03-plan-running-y-montana') {
        // Enlace al esquema vectorial SVG debe resolver 200
        const svgHref = await page
          .getByRole('link', { name: /Ver esquema vectorial/ })
          .getAttribute('href');
        expect(svgHref).toBeTruthy();
        const res = await page.request.get(svgHref!);
        expect(res.status()).toBe(200);
      }

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
      expect(externalRequests).toEqual([]);

      await assertCleanAccessibility(page);

      await page.screenshot({
        path: `test-results/fase2/guia-${guide.slug}.png`,
        fullPage: true,
      });

      // Comprobar ausencia de scroll horizontal en móvil 360px
      await page.setViewportSize({ width: 360, height: 800 });
      const hasOverflowMobile = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflowMobile).toBe(false);
    });
  }

  test('/nutricion: 3 pestañas, 8 filas con Domingo, teclado, accesibilidad y captura', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/nutricion');

    await expect(
      page.getByRole('heading', { level: 1, name: /Plan Nutricional Peruano/ }),
    ).toBeVisible();
    await expect(
      page.getByText(/Guía nutricional inicial para validación profesional/),
    ).toBeVisible();

    // 8 filas (Lunes..Domingo, incluyendo Mié Costa y Domingo)
    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(8);
    await expect(rows.getByText('Domingo', { exact: true })).toBeVisible();
    await expect(rows.getByText(/Mié \(Viaje Costa\)/)).toBeVisible();

    await page.screenshot({
      path: 'test-results/fase2/nutricion-1280px.png',
      fullPage: true,
    });

    // Cambiar pestañas con clic y teclado
    const suplTab = page.getByRole('tab', { name: /Proteína Hidrolizada/ });
    await suplTab.click();
    await expect(suplTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/Creatina \(5 g TODOS los días\)/)).toBeVisible();

    await suplTab.press('ArrowRight');
    const deloadTab = page.getByRole('tab', { name: /Descargas Musculares/ });
    await expect(deloadTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/Semana 4 \(Fin Fase 1\)/)).toBeVisible();
    await page.waitForTimeout(220);

    await assertCleanAccessibility(page);
  });

  test('/calendario sin sesión: F1-A, F2-B, F3-A, deloads 4/8/12, checks deshabilitados con enlace Ingresar y capturas', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/calendario');

    await expect(
      page.getByRole('heading', { level: 1, name: /Calendario Interactivo/ }),
    ).toBeVisible();
    await expect(page.getByText('Progreso de esta semana: 0 / 6 sesiones')).toBeVisible();

    // Sin sesión: checks deshabilitados y enlace a Ingresar (RF-CAL-06)
    await expect(
      page
        .getByRole('link', { name: 'Ingresar' })
        .filter({ hasText: /^Ingresar$/ })
        .first(),
    ).toBeVisible();
    const checkboxes = page.getByRole('checkbox', { name: 'Hecho' });
    await expect(checkboxes).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      await expect(checkboxes.nth(i)).toBeDisabled();
    }
    await expect(page.getByRole('button', { name: 'Reiniciar checks' })).toBeDisabled();

    // Captura F1-A (Sem 1, Semana A)
    await expect(page.getByRole('link', { name: 'Sentadilla Copa' })).toHaveAttribute(
      'href',
      '/ejercicios/sentadilla_copa',
    );
    await page.screenshot({
      path: 'test-results/fase2/calendario-F1-A.png',
      fullPage: true,
    });

    // Deload Semana 4
    await page.getByRole('button', { name: /Sem 4/ }).click();
    await expect(page.getByText(/Semana 4 — Descarga programada/)).toBeVisible();

    // F2-B (Sem 6, Semana B Costa)
    await page.getByRole('button', { name: /Sem 6/ }).click();
    await page.getByRole('button', { name: /Semana B/ }).click();
    await expect(page.getByText('🌊 Running 1 (Nivel del Mar)')).toBeVisible();
    await page.screenshot({
      path: 'test-results/fase2/calendario-F2-B.png',
      fullPage: true,
      animations: 'disabled',
    });

    // F3-A (Sem 11, Semana A Sierra — Meta +400m D+)
    await page.getByRole('button', { name: /Sem 11/ }).click();
    await page.getByRole('button', { name: /Semana A/ }).click();
    await expect(page.getByText(/MONTAÑA \(\+300 a \+400 m D\+\)/)).toBeVisible();
    await page.screenshot({
      path: 'test-results/fase2/calendario-F3-A.png',
      fullPage: true,
      animations: 'disabled',
    });

    await assertCleanAccessibility(page);
  });
});
