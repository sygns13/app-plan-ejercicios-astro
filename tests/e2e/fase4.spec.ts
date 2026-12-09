import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertCleanAccessibility(page: Page) {
  const axeResults = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = axeResults.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(seriousOrCritical).toEqual([]);
}

function getMondayLocalIso(offsetWeeks: number): string {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOfWeek = new Date(todayUtc).getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const mondayMs = todayUtc - daysSinceMonday * 86_400_000 + offsetWeeks * 7 * 86_400_000;
  const dt = new Date(mondayMs);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

test.describe('Fase 4 — Checklist en MySQL y Registro de Progreso', () => {
  test('flujo completo: anónimo → calendario personalizado + checklist + offline → precarga → CRUD → importar legacy CSV → exportar → eliminar', async ({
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

    await page.setViewportSize({ width: 1280, height: 900 });

    // 1. Sin sesión: /calendario navegable con checks deshabilitados y enlace Ingresar (RF-CAL-06)
    await page.goto('/calendario');
    await expect(page.getByText(/Vista de solo lectura para el checklist/)).toBeVisible();
    const anonCheckboxes = page.getByRole('checkbox', { name: 'Hecho' });
    await expect(anonCheckboxes).toHaveCount(6);
    await expect(anonCheckboxes.first()).toBeDisabled();

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase4/calendario-anonimo-1280px.png',
        fullPage: true,
      });
    }

    // 2. Sin sesión: /api/progreso/exportar responde 401 y /progreso redirige a /cuenta/ingresar
    const anonExport = await page.request.get('/api/progreso/exportar');
    expect(anonExport.status()).toBe(401);

    await page.goto('/progreso');
    await page.waitForURL('**/cuenta/ingresar?volver=%2Fprogreso');

    // 3. Crear cuenta nueva para el test
    const uniqueSuffix = `f4-${browserName}-${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
    const email = `${uniqueSuffix}@plan.test`;
    const password = 'ClaveSegura123!';

    await page.goto('/cuenta/crear?volver=%2Fperfil');
    await page.getByLabel('Nombre').fill(`Atleta F4 ${browserName}`);
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.waitForURL('**/perfil');

    // Configurar fechaInicioPlan hace 5 semanas (→ Semana 6 actual) y fechaPrimerViaje esta semana (→ Ciclo B sugerido)
    const startPlanIso = getMondayLocalIso(-5);
    const firstTripIso = getMondayLocalIso(0);
    await page.getByLabel('Fecha de inicio del plan').fill(startPlanIso);
    await page.getByLabel('Fecha del primer viaje a la costa').fill(firstTripIso);
    await page.getByRole('button', { name: 'Guardar perfil' }).click();
    await expect(page.getByText(/Perfil actualizado correctamente/)).toBeVisible();

    // 4. Abrir /calendario: debe abrir automáticamente en Semana 6 y Ciclo B (RF-CAL-03)
    await page.goto('/calendario');
    await expect(page.getByRole('button', { name: /Sem 6/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: /Semana B/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('🌊 Running 1 (Nivel del Mar)')).toBeVisible();

    // Marcar 2 sesiones y confirmar persistencia en MySQL tras recargar (RF-CAL-04)
    const checkboxes = page.getByRole('checkbox', { name: 'Hecho' });
    await Promise.all([
      page.waitForResponse((res) => /\/_actions\/checklist\.marcar/.test(res.url()) && res.ok()),
      checkboxes.nth(0).check(),
    ]);
    await expect(page.getByText('Progreso de esta semana: 1 / 6 sesiones')).toBeVisible();
    await Promise.all([
      page.waitForResponse((res) => /\/_actions\/checklist\.marcar/.test(res.url()) && res.ok()),
      checkboxes.nth(2).check(),
    ]);
    await expect(page.getByText('Progreso de esta semana: 2 / 6 sesiones')).toBeVisible();

    await page.reload();
    await expect(page.getByText('Progreso de esta semana: 2 / 6 sesiones')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Hecho' }).nth(0)).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Hecho' }).nth(2)).toBeChecked();

    await assertCleanAccessibility(page);
    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase4/calendario-sesion-1280px.png',
        fullPage: true,
      });
    }

    // 5. Simular fallo de red al marcar: debe revertir el check y mostrar "Sin conexión: no se guardó" (RF-CAL-07 / D14)
    const marcarActionPattern = /\/_actions\/checklist\.marcar/;
    await page.route(marcarActionPattern, (route) => route.abort());
    await page.getByRole('checkbox', { name: 'Hecho' }).nth(1).click();
    await expect(page.getByText('Sin conexión: no se guardó')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Hecho' }).nth(1)).not.toBeChecked();
    await expect(page.getByText('Progreso de esta semana: 2 / 6 sesiones')).toBeVisible();
    await page.unroute(marcarActionPattern);

    // 6. Reiniciar checks con confirmación modal (RF-CAL-05)
    await page.getByRole('button', { name: 'Reiniciar checks' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await Promise.all([
      page.waitForResponse((res) => /\/_actions\/checklist\.reiniciar/.test(res.url()) && res.ok()),
      page.getByRole('button', { name: 'Sí, reiniciar checks' }).click(),
    ]);
    await expect(page.getByText('Progreso de esta semana: 0 / 6 sesiones')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Progreso de esta semana: 0 / 6 sesiones')).toBeVisible();

    // 7. "Registrar sesión" desde la tarjeta del Miércoles (Sem 6, Ciclo B) → precarga completa (RF-CAL-08)
    const registerLinks = page.getByRole('link', { name: 'Registrar sesión' });
    await expect(registerLinks).toHaveCount(6);
    await registerLinks.nth(2).click();
    await page.waitForURL('**/progreso/nuevo?semana=6&ciclo=B&dia=mie');

    await expect(page.getByText(/Sesión precargada desde el calendario/)).toBeVisible();
    await expect(page.getByLabel('Semana (1–12)')).toHaveValue('6');
    await expect(page.getByLabel('Fase (derivada)')).toHaveValue(/Fase 2/);
    await expect(page.getByLabel('Ciclo / Ubicación')).toHaveValue('B');
    await expect(page.getByLabel('Día')).toHaveValue('mie');
    await expect(page.getByLabel('Tipo de sesión *')).toHaveValue('Running 1 (Nivel del Mar)');
    await expect(page.getByLabel('Lugar / Altitud')).toHaveValue('Viaje Costa • 0 m');
    await expect(page.getByLabel('Carga principal (kg)')).toHaveValue(/Continuo 25-35m/);
    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase4/progreso-nuevo-precarga-1280px.png',
        fullPage: true,
      });
    }

    // 8. Validación por campo (RF-REG-02): RPE fuera de rango → error en campo → corregir y guardar
    await page.getByLabel('Duración (min)').fill('32');
    await page.getByLabel('RPE (1–10)').fill('15');
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await expect(page.getByText(/El RPE debe estar entre 1 y 10/)).toBeVisible();

    await page.getByLabel('RPE (1–10)').fill('7.5');
    await page.getByLabel('Dolor articular (0–10)').fill('0');
    await page.getByLabel('Notas y sensaciones').fill('Buen ritmo en costa, cadencia fluida');
    await page.getByRole('button', { name: 'Guardar registro' }).click();

    await page.waitForURL('**/progreso?guardado=creado');
    await expect(page.getByText(/Registro guardado correctamente/)).toBeVisible();
    await expect(page.getByText('Running 1 (Nivel del Mar)').first()).toBeVisible();

    // 9. Editar el registro recién creado (RF-REG-01)
    await page.getByRole('link', { name: 'Editar' }).first().click();
    await page.waitForURL(/\/progreso\/\d+$/);
    await expect(page.getByRole('heading', { level: 1, name: /Editar registro/ })).toBeVisible();
    await assertCleanAccessibility(page);

    await page.getByLabel('Duración (min)').fill('35');
    await page.getByLabel('Notas y sensaciones').fill('Editado: 35 min cómodos en costa');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await page.waitForURL('**/progreso?guardado=actualizado');
    await expect(page.getByText('Editado: 35 min cómodos en costa').first()).toBeVisible();

    // 10. Importar el CSV legacy 06_registro_progreso.csv (previsualizar → confirmar, RF-REG-05)
    const legacyCsvPath = resolve(process.cwd(), '../06_registro_progreso.csv');
    await page.getByRole('button', { name: 'Importar CSV' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.locator('#csv-import-file').setInputFiles(legacyCsvPath);
    await page.getByRole('button', { name: 'Previsualizar CSV' }).click();

    await expect(
      page.getByRole('button', { name: /Confirmar importación \(18 filas\)/ }),
    ).toBeVisible();

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase4/progreso-importar-preview-1280px.png',
        fullPage: true,
      });
    }

    await page.getByRole('button', { name: /Confirmar importación \(18 filas\)/ }).click();
    await page.waitForURL('**/progreso?importadas=18');
    await expect(page.getByText(/Se importaron 18 registros desde CSV/)).toBeVisible();
    await expect(page.getByText(/Mostrando 19 de 19 registros/)).toBeVisible();

    // 11. Filtros por semana, fase y tipo de sesión (RF-REG-03)
    await page.getByLabel('Semana').selectOption('11');
    await page.getByLabel('Fase').selectOption('3');
    await page.getByLabel('Tipo de sesión').fill('META MONTANA');
    await expect(page.getByText(/Mostrando 1 de 19 registros/)).toBeVisible();
    await expect(page.getByText('Running 2 - META MONTANA').first()).toBeVisible();

    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page.getByText(/Mostrando 19 de 19 registros/)).toBeVisible();

    await assertCleanAccessibility(page);

    if (browserName === 'chromium') {
      await page.screenshot({
        path: 'test-results/fase4/progreso-lista-1280px.png',
        fullPage: true,
      });

      await page.setViewportSize({ width: 360, height: 800 });
      const hasOverflowMobile = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflowMobile).toBe(false);
      await page.screenshot({
        path: 'test-results/fase4/progreso-lista-360px.png',
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 900 });
    }

    // 12. Exportar CSV autenticado y verificar BOM, cabecera exacta y literales legacy (RF-REG-04)
    const exportRes = await page.request.get('/api/progreso/exportar');
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()['content-disposition']).toMatch(
      /attachment; filename="registro_progreso_\d{8}\.csv"/,
    );
    const exportedText = await exportRes.text();
    expect(exportedText.startsWith('\uFEFF')).toBe(true);
    const lines = exportedText.slice(1).trim().split(/\r?\n/);
    expect(lines[0]).toBe(
      'Semana,Fase,Ciclo_Ubicacion,Fecha,Dia,Tipo_Sesion,Lugar_Altitud,Duracion_min,RPE_1_10,Peso_Corporal_kg,Cintura_cm,Detalle_Ejercicios_o_Running,Carga_Principal_kg,Dolor_Articular_0_10,Notas_y_Sensaciones',
    );
    expect(lines).toHaveLength(20); // 1 cabecera + 19 registros
    expect(exportedText).toContain('Fase 1,Semana A (Sierra)');
    expect(exportedText).toContain('Fase 2,Semana B (Viaje Costa)');
    expect(exportedText).toContain(',Miercoles,');
    expect(exportedText).toContain(',Sabado,');

    // 13. Eliminar un registro con confirmación modal (RF-REG-01)
    await page.getByRole('button', { name: 'Eliminar' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(page.getByText(/eliminado correctamente/)).toBeVisible();
    await expect(page.getByText(/Mostrando 18 de 18 registros/)).toBeVisible();

    expect(externalRequests).toEqual([]);
  });
});
