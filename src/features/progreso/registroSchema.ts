import { z } from 'astro/zod';
import { getPhaseForWeek } from '@/data/plan';
import {
  cicloValues,
  diaRegistroValues,
  type CicloTipo,
  type DiaRegistro,
} from '@/lib/db/schema/dominio';
import { isValidIsoDate } from '@/lib/fechas';

export const DIA_LABELS: Readonly<Record<DiaRegistro, string>> = {
  lun: 'Lunes',
  mar: 'Martes',
  mie: 'Miércoles',
  jue: 'Jueves',
  vie: 'Viernes',
  sab: 'Sábado',
  dom: 'Domingo',
};

export const FASE_LABELS: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Fase 1 (Sem 1–4)',
  2: 'Fase 2 (Sem 5–8)',
  3: 'Fase 3 (Sem 9–12)',
};

export const CICLO_LABELS: Readonly<Record<CicloTipo, string>> = {
  A: 'Semana A (Sierra)',
  B: 'Semana B (Viaje Costa)',
};

function parseOptionalNumber(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) {
    return null;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : NaN;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') {
      return null;
    }
    const normalized = trimmed.replace(',', '.');
    if (!/^[+-]?\d+(\.\d+)?$/.test(normalized)) {
      return NaN;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

const optionalIsoDateSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => (val === '' || val === undefined ? null : val))
  .refine((val) => val === null || isValidIsoDate(val), {
    message: 'Ingresa una fecha válida (AAAA-MM-DD).',
  })
  .refine(
    (val) => {
      if (val === null) return true;
      const year = Number(val.slice(0, 4));
      return year >= 2020 && year <= 2100;
    },
    {
      message: 'La fecha debe estar entre 2020 y 2100.',
    },
  );

const optionalText = (maxLen: number, label: string) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed === '' ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= maxLen, {
      message: `${label} no puede superar ${maxLen} caracteres.`,
    });

const optionalIntInRange = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val) => parseOptionalNumber(val))
    .refine((val) => val === null || (Number.isInteger(val) && val >= min && val <= max), {
      message: `${label} debe ser un número entero entre ${min} y ${max}.`,
    });

const optionalDecimalInRange = (min: number, max: number, decimals: number, label: string) => {
  const factor = 10 ** decimals;
  return z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const parsed = parseOptionalNumber(val);
      if (parsed === null || Number.isNaN(parsed)) {
        return parsed;
      }
      return Math.round(parsed * factor) / factor;
    })
    .refine((val) => val === null || (Number.isFinite(val) && val >= min && val <= max), {
      message: `${label} debe estar entre ${min} y ${max}.`,
    });
};

const requiredIntInRange = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string()])
    .transform((val) => parseOptionalNumber(val))
    .refine(
      (val): val is number => val !== null && Number.isInteger(val) && val >= min && val <= max,
      {
        message: `${label} debe ser un número entero entre ${min} y ${max}.`,
      },
    );

export const registroBaseObjectSchema = z.object({
  semanaNum: requiredIntInRange(1, 12, 'La semana'),
  fase: requiredIntInRange(1, 3, 'La fase'),
  ciclo: z.enum(cicloValues, {
    error: 'Selecciona un ciclo válido (A o B).',
  }),
  fecha: optionalIsoDateSchema,
  dia: z.enum(diaRegistroValues, {
    error: 'Selecciona un día válido (lunes a domingo).',
  }),
  tipoSesion: z
    .string({ error: 'El tipo de sesión es obligatorio.' })
    .trim()
    .min(1, 'El tipo de sesión es obligatorio.')
    .max(80, 'El tipo de sesión no puede superar 80 caracteres.'),
  lugarAltitud: optionalText(80, 'El lugar/altitud'),
  duracionMin: optionalIntInRange(0, 1440, 'La duración (min)'),
  rpe: optionalDecimalInRange(1, 10, 1, 'El RPE'),
  pesoCorporalKg: optionalDecimalInRange(30, 250, 2, 'El peso corporal (kg)'),
  cinturaCm: optionalDecimalInRange(40, 200, 1, 'La cintura (cm)'),
  detalle: optionalText(5000, 'El detalle'),
  cargaPrincipal: optionalText(255, 'La carga principal'),
  dolorArticular: optionalIntInRange(0, 10, 'El dolor articular'),
  notas: optionalText(5000, 'Las notas'),
});

function validatePhaseMatchesWeek(
  data: { semanaNum: number; fase: number },
  ctx: z.RefinementCtx,
): void {
  const expectedPhase = getPhaseForWeek(data.semanaNum);
  if (data.fase !== expectedPhase) {
    ctx.addIssue({
      code: 'custom',
      path: ['fase'],
      message: `La fase (Fase ${data.fase}) no corresponde a la semana ${data.semanaNum} (esperado: Fase ${expectedPhase}).`,
    });
  }
}

export const registroInputSchema = registroBaseObjectSchema.superRefine(validatePhaseMatchesWeek);

export const registroActualizarSchema = registroBaseObjectSchema
  .extend({
    id: z.number().int().positive('Identificador de registro inválido.'),
  })
  .superRefine(validatePhaseMatchesWeek);

export const registroEliminarSchema = z.object({
  id: z.number().int().positive('Identificador de registro inválido.'),
});

export type RegistroInput = z.infer<typeof registroInputSchema>;
export type RegistroActualizarInput = z.infer<typeof registroActualizarSchema>;
