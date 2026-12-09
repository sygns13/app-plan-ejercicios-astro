import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseRegistrosCsv, serializeRegistrosCsv } from '@/features/progreso/csv';
import { auth } from '@/lib/auth';
import { getChecklistSemana, resetChecklistSemana, setChecklistSesion } from '@/lib/db/checklist';
import { closeDb, db } from '@/lib/db/client';
import {
  createRegistro,
  deleteRegistro,
  getRegistroById,
  importRegistrosTransaction,
  listRegistros,
  listRegistrosForExport,
  updateRegistro,
} from '@/lib/db/registro';
import { checklistSesion, user, verification } from '@/lib/db/schema/index';

async function createTestUser(name: string, email: string): Promise<string> {
  const res = await auth.api.signUpEmail({
    body: {
      name,
      email,
      password: 'PasswordSegura123!',
    },
  });
  return res.user.id;
}

describe('Integración Fase 4 — Checklist en MySQL (bd_plan_hibrido_test)', () => {
  beforeAll(async () => {
    const [rows] = await db.execute(sql`SELECT DATABASE() AS dbName`);
    const currentDb = (rows as unknown as Array<{ dbName: string }>)[0]?.dbName;
    expect(currentDb).toBe('bd_plan_hibrido_test');
  });

  beforeEach(async () => {
    await db.delete(verification);
    await db.delete(user);
  });

  afterAll(async () => {
    await db.delete(verification);
    await db.delete(user);
    await closeDb();
  });

  it('persiste checklist por (usuario, semana, sesión), garantiza unicidad e impide duplicados', async () => {
    const userId = await createTestUser('Checklist Uno', 'chk-uno@plan.test');

    expect(await getChecklistSemana(userId, 1)).toEqual([]);

    await setChecklistSesion(userId, 1, 'lun', true);
    await setChecklistSesion(userId, 1, 'lun', true); // idempotente (onDuplicateKeyUpdate)
    await setChecklistSesion(userId, 1, 'mie', true);
    await setChecklistSesion(userId, 2, 'lun', true);

    const sem1 = await getChecklistSemana(userId, 1);
    expect(sem1.sort()).toEqual(['lun', 'mie']);

    // Verificar en BD que solo existen 2 filas para semana 1 (unicidad)
    const rowsSem1 = await db
      .select()
      .from(checklistSesion)
      .where(eq(checklistSesion.usuarioId, userId));
    expect(rowsSem1).toHaveLength(3); // 2 en sem 1 + 1 en sem 2

    // Desmarcar una sesión
    const afterUncheck = await setChecklistSesion(userId, 1, 'lun', false);
    expect(afterUncheck).toEqual(['mie']);

    // Reiniciar semana 1 no afecta semana 2
    const afterReset = await resetChecklistSemana(userId, 1);
    expect(afterReset).toEqual([]);
    expect(await getChecklistSemana(userId, 1)).toEqual([]);
    expect(await getChecklistSemana(userId, 2)).toEqual(['lun']);
  });

  it('mantiene aislamiento estricto del checklist entre Usuario A y Usuario B (RF-AUT-05)', async () => {
    const userA = await createTestUser('Atleta A', 'chk-a@plan.test');
    const userB = await createTestUser('Atleta B', 'chk-b@plan.test');

    await setChecklistSesion(userA, 3, 'lun', true);
    await setChecklistSesion(userA, 3, 'mar', true);
    await setChecklistSesion(userB, 3, 'sab', true);

    expect((await getChecklistSemana(userA, 3)).sort()).toEqual(['lun', 'mar']);
    expect(await getChecklistSemana(userB, 3)).toEqual(['sab']);

    // Reiniciar semana 3 de B no toca los checks de A
    await resetChecklistSemana(userB, 3);
    expect(await getChecklistSemana(userB, 3)).toEqual([]);
    expect((await getChecklistSemana(userA, 3)).sort()).toEqual(['lun', 'mar']);
  });

  it('CRUD de registro_entrenamiento, filtros y aislamiento total entre usuarios (RF-REG-01/03, RF-AUT-05)', async () => {
    const userA = await createTestUser('Progreso A', 'prog-a@plan.test');
    const userB = await createTestUser('Progreso B', 'prog-b@plan.test');

    const recA1 = await createRegistro(userA, {
      semanaNum: 1,
      fase: 1,
      ciclo: 'A',
      fecha: '2026-12-07',
      dia: 'lun',
      tipoSesion: 'Fuerza 1 - Pierna y Core',
      lugarAltitud: 'Casa (3000m)',
      duracionMin: 50,
      rpe: 7,
      pesoCorporalKg: 78.2,
      cinturaCm: 84.5,
      detalle: 'Sentadilla Copa + RDL',
      cargaPrincipal: 'Copa 12kg',
      dolorArticular: 0,
      notas: 'Buen inicio',
    });

    const recA2 = await createRegistro(userA, {
      semanaNum: 6,
      fase: 2,
      ciclo: 'B',
      fecha: '2027-01-13',
      dia: 'mie',
      tipoSesion: 'Running 1 - Costa',
      lugarAltitud: 'Costa (0m)',
      duracionMin: 30,
      rpe: 6.5,
      pesoCorporalKg: null,
      cinturaCm: null,
      detalle: '30 min fluido Zona 2',
      cargaPrincipal: null,
      dolorArticular: 1,
      notas: 'Cadencia ligera',
    });

    await createRegistro(userB, {
      semanaNum: 1,
      fase: 1,
      ciclo: 'A',
      fecha: '2026-12-08',
      dia: 'mar',
      tipoSesion: 'Fuerza 2 - Tren Superior',
      lugarAltitud: 'Casa (3000m)',
      duracionMin: 45,
      rpe: 7.5,
      pesoCorporalKg: 65,
      cinturaCm: null,
      detalle: 'Floor Press',
      cargaPrincipal: null,
      dolorArticular: 0,
      notas: null,
    });

    // Orden por fecha DESC: recA2 (2027-01-13) antes de recA1 (2026-12-07), sin mezclar userB
    const listA = await listRegistros(userA);
    expect(listA.map((r) => r.id)).toEqual([recA2.id, recA1.id]);

    // Filtros por semana, fase y tipo
    expect((await listRegistros(userA, { semanaNum: 6 })).map((r) => r.id)).toEqual([recA2.id]);
    expect((await listRegistros(userA, { fase: 1 })).map((r) => r.id)).toEqual([recA1.id]);
    expect((await listRegistros(userA, { tipoSesion: 'Costa' })).map((r) => r.id)).toEqual([
      recA2.id,
    ]);

    // Aislamiento: Usuario B NO puede leer, actualizar ni eliminar registros de Usuario A
    expect(await getRegistroById(userB, recA1.id)).toBeNull();
    expect(
      await updateRegistro(userB, recA1.id, {
        ...recA1,
        notas: 'Intento no autorizado',
      }),
    ).toBeNull();
    expect(await deleteRegistro(userB, recA1.id)).toBe(false);

    // Usuario A sí puede actualizar su propio registro
    const updated = await updateRegistro(userA, recA1.id, {
      ...recA1,
      rpe: 7.5,
      notas: 'Ajuste confirmado',
    });
    expect(updated?.rpe).toBe(7.5);
    expect(updated?.notas).toBe('Ajuste confirmado');

    // Usuario A sí puede eliminar su propio registro
    expect(await deleteRegistro(userA, recA1.id)).toBe(true);
    expect(await getRegistroById(userA, recA1.id)).toBeNull();
    expect((await listRegistros(userA)).map((r) => r.id)).toEqual([recA2.id]);
  });

  it('importa 06_registro_progreso.csv en transacción, exporta con formato legacy y conserva ida y vuelta (RF-REG-04/05/06)', async () => {
    const userA = await createTestUser('CSV User A', 'csv-a@plan.test');
    const userB = await createTestUser('CSV User B', 'csv-b@plan.test');

    const legacyPath = resolve(import.meta.dirname, '../../../06_registro_progreso.csv');
    const legacyContent = readFileSync(legacyPath, 'utf-8');
    const parsed = parseRegistrosCsv(legacyContent);
    expect(parsed.ok).toBe(true);
    expect(parsed.rows).toHaveLength(18);

    const insertedCount = await importRegistrosTransaction(
      userA,
      parsed.rows.map((r) => r.data),
    );
    expect(insertedCount).toBe(18);

    // Usuario B no recibe registros de A
    expect(await listRegistrosForExport(userB)).toEqual([]);

    // Exportar → re-importar produce datos idénticos
    const exportedRows = await listRegistrosForExport(userA);
    expect(exportedRows).toHaveLength(18);
    const exportedCsv = serializeRegistrosCsv(exportedRows);
    const reparsed = parseRegistrosCsv(exportedCsv);

    expect(reparsed.ok).toBe(true);
    expect(reparsed.errors).toEqual([]);
    expect(reparsed.rows.map((r) => r.data)).toEqual(parsed.rows.map((r) => r.data));
  });

  it('hace rollback transaccional completo si ocurre un error durante la importación CSV (RF-REG-05)', async () => {
    const userId = await createTestUser('Rollback User', 'rollback@plan.test');

    const sampleRows = [
      {
        semanaNum: 1,
        fase: 1,
        ciclo: 'A' as const,
        fecha: '2026-12-07',
        dia: 'lun' as const,
        tipoSesion: 'Fuerza 1',
        lugarAltitud: 'Casa (3000m)',
        duracionMin: 50,
        rpe: 7,
        pesoCorporalKg: 78,
        cinturaCm: null,
        detalle: 'Fila 1',
        cargaPrincipal: null,
        dolorArticular: 0,
        notas: null,
      },
      {
        semanaNum: 1,
        fase: 1,
        ciclo: 'A' as const,
        fecha: '2026-12-08',
        dia: 'mar' as const,
        tipoSesion: 'Fuerza 2',
        lugarAltitud: 'Casa (3000m)',
        duracionMin: 50,
        rpe: 7,
        pesoCorporalKg: null,
        cinturaCm: null,
        detalle: 'Fila 2',
        cargaPrincipal: null,
        dolorArticular: 0,
        notas: null,
      },
    ];

    await expect(
      importRegistrosTransaction(userId, sampleRows, {
        afterInsertHook: async () => {
          throw new Error('Fallo simulado dentro de transacción');
        },
      }),
    ).rejects.toThrow('Fallo simulado dentro de transacción');

    // Rollback garantizado: 0 filas persistidas en BD
    const remaining = await listRegistros(userId);
    expect(remaining).toHaveLength(0);
  });
});
