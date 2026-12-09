import { z } from 'astro/zod';
import { sesionChecklistValues } from '@/lib/db/schema/dominio';

export const semanaNumSchema = z
  .number({ error: 'La semana debe ser un número entre 1 y 12.' })
  .int('La semana debe ser un número entero.')
  .min(1, 'La semana mínima es 1.')
  .max(12, 'La semana máxima es 12.');

export const sesionChecklistSchema = z.enum(sesionChecklistValues, {
  error: 'Selecciona una sesión válida (lun–sab).',
});

export const checklistSemanaSchema = z.object({
  semana: semanaNumSchema,
});

export const checklistMarcarSchema = z.object({
  semana: semanaNumSchema,
  sesion: sesionChecklistSchema,
  completada: z.boolean(),
});

export const checklistReiniciarSchema = z.object({
  semana: semanaNumSchema,
});

export type ChecklistSemanaInput = z.infer<typeof checklistSemanaSchema>;
export type ChecklistMarcarInput = z.infer<typeof checklistMarcarSchema>;
export type ChecklistReiniciarInput = z.infer<typeof checklistReiniciarSchema>;
