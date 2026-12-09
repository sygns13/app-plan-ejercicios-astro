import { and, eq } from 'drizzle-orm';
import { db } from './client';
import { checklistSesion, type SesionChecklist } from './schema/index';

export async function getChecklistSemana(
  usuarioId: string,
  semanaNum: number,
): Promise<SesionChecklist[]> {
  const rows = await db
    .select({ sesion: checklistSesion.sesion })
    .from(checklistSesion)
    .where(and(eq(checklistSesion.usuarioId, usuarioId), eq(checklistSesion.semanaNum, semanaNum)));

  return rows.map((row) => row.sesion);
}

export async function setChecklistSesion(
  usuarioId: string,
  semanaNum: number,
  sesion: SesionChecklist,
  completada: boolean,
): Promise<SesionChecklist[]> {
  if (completada) {
    await db
      .insert(checklistSesion)
      .values({
        usuarioId,
        semanaNum,
        sesion,
      })
      .onDuplicateKeyUpdate({
        set: {
          completadaEn: new Date(),
        },
      });
  } else {
    await db
      .delete(checklistSesion)
      .where(
        and(
          eq(checklistSesion.usuarioId, usuarioId),
          eq(checklistSesion.semanaNum, semanaNum),
          eq(checklistSesion.sesion, sesion),
        ),
      );
  }

  return getChecklistSemana(usuarioId, semanaNum);
}

export async function resetChecklistSemana(
  usuarioId: string,
  semanaNum: number,
): Promise<SesionChecklist[]> {
  await db
    .delete(checklistSesion)
    .where(and(eq(checklistSesion.usuarioId, usuarioId), eq(checklistSesion.semanaNum, semanaNum)));

  return [];
}
