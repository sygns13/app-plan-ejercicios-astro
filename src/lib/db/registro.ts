import { and, asc, desc, eq, like, sql } from 'drizzle-orm';
import type { RegistroInput } from '@/features/progreso/registroSchema';
import { db } from './client';
import {
  registroEntrenamiento,
  type CicloTipo,
  type DiaRegistro,
  type RegistroEntrenamientoRow,
} from './schema/index';

export interface RegistroEntrenamientoDTO extends RegistroInput {
  id: number;
  usuarioId: string;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ListRegistrosFilters {
  semanaNum?: number;
  fase?: number;
  tipoSesion?: string;
}

function toNullableNumber(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === '') {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function rowToDto(row: RegistroEntrenamientoRow): RegistroEntrenamientoDTO {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    semanaNum: row.semanaNum,
    fase: row.fase,
    ciclo: row.ciclo as CicloTipo,
    fecha: row.fecha ?? null,
    dia: row.dia as DiaRegistro,
    tipoSesion: row.tipoSesion,
    lugarAltitud: row.lugarAltitud ?? null,
    duracionMin: row.duracionMin ?? null,
    rpe: toNullableNumber(row.rpe),
    pesoCorporalKg: toNullableNumber(row.pesoCorporalKg),
    cinturaCm: toNullableNumber(row.cinturaCm),
    detalle: row.detalle ?? null,
    cargaPrincipal: row.cargaPrincipal ?? null,
    dolorArticular: row.dolorArticular ?? null,
    notas: row.notas ?? null,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

function inputToDbValues(usuarioId: string, input: RegistroInput) {
  return {
    usuarioId,
    semanaNum: input.semanaNum,
    fase: input.fase,
    ciclo: input.ciclo,
    fecha: input.fecha,
    dia: input.dia,
    tipoSesion: input.tipoSesion,
    lugarAltitud: input.lugarAltitud,
    duracionMin: input.duracionMin,
    rpe: input.rpe !== null ? input.rpe.toFixed(1) : null,
    pesoCorporalKg: input.pesoCorporalKg !== null ? input.pesoCorporalKg.toFixed(2) : null,
    cinturaCm: input.cinturaCm !== null ? input.cinturaCm.toFixed(1) : null,
    detalle: input.detalle,
    cargaPrincipal: input.cargaPrincipal,
    dolorArticular: input.dolorArticular,
    notas: input.notas,
  };
}

export async function listRegistros(
  usuarioId: string,
  filters: ListRegistrosFilters = {},
): Promise<RegistroEntrenamientoDTO[]> {
  const conditions = [eq(registroEntrenamiento.usuarioId, usuarioId)];

  if (filters.semanaNum !== undefined) {
    conditions.push(eq(registroEntrenamiento.semanaNum, filters.semanaNum));
  }
  if (filters.fase !== undefined) {
    conditions.push(eq(registroEntrenamiento.fase, filters.fase));
  }
  if (filters.tipoSesion && filters.tipoSesion.trim() !== '') {
    conditions.push(like(registroEntrenamiento.tipoSesion, `%${filters.tipoSesion.trim()}%`));
  }

  const rows = await db
    .select()
    .from(registroEntrenamiento)
    .where(and(...conditions))
    .orderBy(
      sql`(${registroEntrenamiento.fecha} IS NULL) ASC`,
      desc(registroEntrenamiento.fecha),
      desc(registroEntrenamiento.semanaNum),
      desc(registroEntrenamiento.id),
    );

  return rows.map(rowToDto);
}

export async function listRegistrosForExport(
  usuarioId: string,
): Promise<RegistroEntrenamientoDTO[]> {
  const rows = await db
    .select()
    .from(registroEntrenamiento)
    .where(eq(registroEntrenamiento.usuarioId, usuarioId))
    .orderBy(
      asc(registroEntrenamiento.semanaNum),
      sql`(${registroEntrenamiento.fecha} IS NULL) ASC`,
      asc(registroEntrenamiento.fecha),
      asc(registroEntrenamiento.id),
    );

  return rows.map(rowToDto);
}

export async function getRegistroById(
  usuarioId: string,
  id: number,
): Promise<RegistroEntrenamientoDTO | null> {
  const [row] = await db
    .select()
    .from(registroEntrenamiento)
    .where(and(eq(registroEntrenamiento.id, id), eq(registroEntrenamiento.usuarioId, usuarioId)))
    .limit(1);

  return row ? rowToDto(row) : null;
}

export async function createRegistro(
  usuarioId: string,
  input: RegistroInput,
): Promise<RegistroEntrenamientoDTO> {
  const [result] = await db.insert(registroEntrenamiento).values(inputToDbValues(usuarioId, input));
  const insertedId = Number(result.insertId);
  const created = await getRegistroById(usuarioId, insertedId);
  if (!created) {
    throw new Error('No se pudo recuperar el registro recién creado.');
  }
  return created;
}

export async function updateRegistro(
  usuarioId: string,
  id: number,
  input: RegistroInput,
): Promise<RegistroEntrenamientoDTO | null> {
  const existing = await getRegistroById(usuarioId, id);
  if (!existing) {
    return null;
  }

  const values = inputToDbValues(usuarioId, input);
  await db
    .update(registroEntrenamiento)
    .set({
      semanaNum: values.semanaNum,
      fase: values.fase,
      ciclo: values.ciclo,
      fecha: values.fecha,
      dia: values.dia,
      tipoSesion: values.tipoSesion,
      lugarAltitud: values.lugarAltitud,
      duracionMin: values.duracionMin,
      rpe: values.rpe,
      pesoCorporalKg: values.pesoCorporalKg,
      cinturaCm: values.cinturaCm,
      detalle: values.detalle,
      cargaPrincipal: values.cargaPrincipal,
      dolorArticular: values.dolorArticular,
      notas: values.notas,
      actualizadoEn: new Date(),
    })
    .where(and(eq(registroEntrenamiento.id, id), eq(registroEntrenamiento.usuarioId, usuarioId)));

  return getRegistroById(usuarioId, id);
}

export async function deleteRegistro(usuarioId: string, id: number): Promise<boolean> {
  const [result] = await db
    .delete(registroEntrenamiento)
    .where(and(eq(registroEntrenamiento.id, id), eq(registroEntrenamiento.usuarioId, usuarioId)));

  return result.affectedRows > 0;
}

/**
 * Inserta un lote de registros en una sola transacción (RF-REG-05).
 * Si cualquier inserción falla, MySQL hace rollback completo de todo el lote.
 */
export async function importRegistrosTransaction(
  usuarioId: string,
  rows: readonly RegistroInput[],
  options?: {
    afterInsertHook?: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<void>;
  },
): Promise<number> {
  if (rows.length === 0) {
    return 0;
  }

  return db.transaction(async (tx) => {
    const CHUNK_SIZE = 200;
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const slice = rows.slice(i, i + CHUNK_SIZE);
      await tx
        .insert(registroEntrenamiento)
        .values(slice.map((row) => inputToDbValues(usuarioId, row)));
    }

    if (options?.afterInsertHook) {
      await options.afterInsertHook(tx);
    }

    return rows.length;
  });
}
