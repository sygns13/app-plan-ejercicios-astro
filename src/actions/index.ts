import { ActionError, defineAction, type ActionAPIContext } from 'astro:actions';
import { z } from 'astro/zod';
import {
  checklistMarcarSchema,
  checklistReiniciarSchema,
  checklistSemanaSchema,
} from '@/features/calendario/checklistSchema';
import { perfilActualizarSchema, preferenciasGuardarSchema } from '@/features/cuenta/perfilSchema';
import { CSV_MAX_BYTES, parseRegistrosCsv } from '@/features/progreso/csv';
import {
  registroActualizarSchema,
  registroEliminarSchema,
  registroInputSchema,
} from '@/features/progreso/registroSchema';
import { getChecklistSemana, resetChecklistSemana, setChecklistSesion } from '@/lib/db/checklist';
import { getPerfilAtleta, updatePerfilAtleta, updatePreferenciasAtleta } from '@/lib/db/perfil';
import {
  createRegistro,
  deleteRegistro,
  importRegistrosTransaction,
  updateRegistro,
} from '@/lib/db/registro';

function requireUser(context: ActionAPIContext) {
  const currentUser = context.locals.user;
  if (!currentUser) {
    throw new ActionError({
      code: 'UNAUTHORIZED',
      message: 'Debes iniciar sesión para realizar esta acción.',
    });
  }
  return currentUser;
}

export const server = {
  checklist: {
    semana: defineAction({
      input: checklistSemanaSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        const sesiones = await getChecklistSemana(currentUser.id, input.semana);
        return {
          semana: input.semana,
          sesiones,
        };
      },
    }),
    marcar: defineAction({
      input: checklistMarcarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        const sesiones = await setChecklistSesion(
          currentUser.id,
          input.semana,
          input.sesion,
          input.completada,
        );
        return {
          semana: input.semana,
          sesion: input.sesion,
          completada: input.completada,
          sesiones,
        };
      },
    }),
    reiniciar: defineAction({
      input: checklistReiniciarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        const sesiones = await resetChecklistSemana(currentUser.id, input.semana);
        return {
          semana: input.semana,
          sesiones,
        };
      },
    }),
  },
  perfil: {
    obtener: defineAction({
      handler: async (_input, context) => {
        const currentUser = requireUser(context);
        const perfil = await getPerfilAtleta(currentUser.id);
        if (!perfil) {
          throw new ActionError({
            code: 'NOT_FOUND',
            message: 'No se encontró el perfil del usuario.',
          });
        }
        return perfil;
      },
    }),
    actualizar: defineAction({
      input: perfilActualizarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        return updatePerfilAtleta(currentUser.id, input);
      },
    }),
  },
  preferencias: {
    guardar: defineAction({
      input: preferenciasGuardarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        return updatePreferenciasAtleta(currentUser.id, input);
      },
    }),
  },
  registro: {
    crear: defineAction({
      input: registroInputSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        return createRegistro(currentUser.id, input);
      },
    }),
    actualizar: defineAction({
      input: registroActualizarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        const { id, ...fields } = input;
        const updated = await updateRegistro(currentUser.id, id, fields);
        if (!updated) {
          throw new ActionError({
            code: 'NOT_FOUND',
            message: 'No se encontró el registro solicitado.',
          });
        }
        return updated;
      },
    }),
    eliminar: defineAction({
      input: registroEliminarSchema,
      handler: async (input, context) => {
        const currentUser = requireUser(context);
        const deleted = await deleteRegistro(currentUser.id, input.id);
        if (!deleted) {
          throw new ActionError({
            code: 'NOT_FOUND',
            message: 'No se encontró el registro solicitado.',
          });
        }
        return { id: input.id, eliminado: true };
      },
    }),
    importar: defineAction({
      accept: 'form',
      input: z.object({
        archivo: z.instanceof(File, { message: 'Debes seleccionar un archivo CSV.' }),
        modo: z.enum(['previsualizar', 'confirmar']),
      }),
      handler: async (input, context) => {
        const currentUser = requireUser(context);

        if (input.archivo.size === 0) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message: 'El archivo CSV está vacío.',
          });
        }

        if (input.archivo.size > CSV_MAX_BYTES) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message: 'El archivo supera el límite máximo de 1 MB.',
          });
        }

        const text = await input.archivo.text();
        const parsed = parseRegistrosCsv(text, input.archivo.size);

        if (input.modo === 'previsualizar') {
          return {
            modo: 'previsualizar' as const,
            ok: parsed.ok,
            totalFilas: parsed.totalRows,
            filasValidas: parsed.validRows,
            errores: parsed.errors.slice(0, 100),
            totalErrores: parsed.errors.length,
            muestra: parsed.rows.slice(0, 20).map((row) => ({
              rowNumber: row.rowNumber,
              ...row.data,
            })),
          };
        }

        if (!parsed.ok || parsed.errors.length > 0) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message:
              parsed.errors[0]?.message ??
              'El archivo CSV contiene errores y no se puede importar.',
          });
        }

        const importadas = await importRegistrosTransaction(
          currentUser.id,
          parsed.rows.map((row) => row.data),
        );

        return {
          modo: 'confirmar' as const,
          ok: true,
          importadas,
        };
      },
    }),
  },
};
