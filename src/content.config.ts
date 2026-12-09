import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { EXERCISE_IDS, GUIDE_SLUGS } from './data/plan/enlaces';

const exerciseCategorySchema = z.enum([
  'pierna',
  'torso',
  'brazos',
  'core',
  'running',
  'movilidad',
  'estiramiento',
]);

const exerciseContextSchema = z.enum(['F', 'CF', 'CR', 'VC', 'H', 'R']);

const ejercicios = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/ejercicios' }),
  schema: z.object({
    id: z.enum(EXERCISE_IDS),
    orden: z.number().int().min(1).max(38),
    titulo: z.string().min(1),
    tituloCorto: z.string().min(1),
    categoria: exerciseCategorySchema,
    contextos: z.array(exerciseContextSchema).min(1),
    equipo: z.string().min(1),
    musculos: z.string().min(1),
    cue: z.string().min(1),
    consejos: z.array(z.string().min(1)).min(1),
    errores: z.array(
      z.object({
        id: z.string().min(1),
        titulo: z.string().min(1),
        descripcion: z.string().min(1),
      }),
    ),
    prescripciones: z
      .array(
        z.object({
          contexto: exerciseContextSchema,
          texto: z.string().min(1),
        }),
      )
      .min(1),
    variantes: z
      .array(
        z.object({
          id: z.string().min(1),
          nombre: z.string().min(1),
        }),
      )
      .optional(),
    origen: z.enum(['legacy', 'doc04', 'viernes']),
  }),
});

const guias = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/guias' }),
  schema: z.object({
    slug: z.enum(GUIDE_SLUGS),
    orden: z.number().int().min(1).max(5),
    titulo: z.string().min(1),
    descripcion: z.string().min(1),
    archivoLegacy: z.string().min(1),
    mostrarAvisoValidacion: z.boolean().default(false),
  }),
});

export const collections = { ejercicios, guias };
