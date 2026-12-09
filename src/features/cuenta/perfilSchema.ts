import { z } from 'astro/zod';
import { isValidIsoDate } from '@/lib/fechas';

export const ALLOWED_SPEEDS = [0.5, 1, 1.5] as const;
export type VelocidadPreferida = (typeof ALLOWED_SPEEDS)[number];

const optionalIsoDateSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => (val === '' || val === undefined ? null : val))
  .refine((val) => val === null || isValidIsoDate(val), {
    message: 'Ingresa una fecha válida (AAAA-MM-DD).',
  });

const optionalBirthDateSchema = optionalIsoDateSchema.refine(
  (val) => {
    if (val === null) return true;
    const year = Number(val.slice(0, 4));
    const todayIso = new Date().toISOString().slice(0, 10);
    return year >= 1920 && val <= todayIso;
  },
  {
    message: 'La fecha de nacimiento debe estar entre 1920 y hoy.',
  },
);

const optionalHeightSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const num = typeof val === 'number' ? val : Number(val);
    return Number.isNaN(num) ? NaN : num;
  })
  .refine((val) => val === null || (Number.isInteger(val) && val >= 100 && val <= 230), {
    message: 'La estatura debe ser un número entero entre 100 y 230 cm.',
  });

const optionalWeightSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const normalized = typeof val === 'string' ? val.replace(',', '.') : val;
    const num = typeof normalized === 'number' ? normalized : Number(normalized);
    return Number.isNaN(num) ? NaN : Math.round(num * 100) / 100;
  })
  .refine((val) => val === null || (Number.isFinite(val) && val >= 30 && val <= 250), {
    message: 'El peso inicial debe estar entre 30 y 250 kg.',
  });

const speedSchema = z
  .union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((val): val is VelocidadPreferida => ALLOWED_SPEEDS.includes(val as VelocidadPreferida), {
    message: 'La velocidad preferida debe ser 0.5×, 1.0× o 1.5×.',
  });

export const perfilActualizarSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  fechaNacimiento: optionalBirthDateSchema,
  estaturaCm: optionalHeightSchema,
  pesoInicialKg: optionalWeightSchema,
  avatar: z.enum(['hombre', 'mujer'], {
    error: 'Selecciona un avatar válido (hombre o mujer).',
  }),
  fechaInicioPlan: optionalIsoDateSchema,
  fechaPrimerViaje: optionalIsoDateSchema,
  vozActiva: z.boolean(),
  velocidadPreferida: speedSchema,
});

export const preferenciasGuardarSchema = z.object({
  avatar: z.enum(['hombre', 'mujer']).optional(),
  vozActiva: z.boolean().optional(),
  velocidadPreferida: speedSchema.optional(),
});

export type PerfilActualizarInput = z.infer<typeof perfilActualizarSchema>;
export type PreferenciasGuardarInput = z.infer<typeof preferenciasGuardarSchema>;
