import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  datetime,
  decimal,
  index,
  mysqlEnum,
  mysqlTable,
  smallint,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { user } from './auth';

export const avatarValues = ['hombre', 'mujer'] as const;
export type AvatarOption = (typeof avatarValues)[number];

export const sesionChecklistValues = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'] as const;
export type SesionChecklist = (typeof sesionChecklistValues)[number];

export const diaRegistroValues = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'] as const;
export type DiaRegistro = (typeof diaRegistroValues)[number];

export const cicloValues = ['A', 'B'] as const;
export type CicloTipo = (typeof cicloValues)[number];

export const perfilAtleta = mysqlTable('perfil_atleta', {
  usuarioId: varchar('usuario_id', { length: 36 })
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  fechaNacimiento: date('fecha_nacimiento', { mode: 'string' }),
  estaturaCm: smallint('estatura_cm', { unsigned: true }),
  pesoInicialKg: decimal('peso_inicial_kg', { precision: 5, scale: 2 }),
  avatar: mysqlEnum('avatar', avatarValues).notNull().default('hombre'),
  fechaInicioPlan: date('fecha_inicio_plan', { mode: 'string' }),
  fechaPrimerViaje: date('fecha_primer_viaje', { mode: 'string' }),
  vozActiva: boolean('voz_activa').notNull().default(true),
  velocidadPreferida: decimal('velocidad_preferida', { precision: 3, scale: 2 })
    .notNull()
    .default('1.00'),
  creadoEn: datetime('creado_en', { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
  actualizadoEn: datetime('actualizado_en', { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date()),
});

export const checklistSesion = mysqlTable(
  'checklist_sesion',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    usuarioId: varchar('usuario_id', { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    semanaNum: tinyint('semana_num', { unsigned: true }).notNull(),
    sesion: mysqlEnum('sesion', sesionChecklistValues).notNull(),
    completadaEn: datetime('completada_en', { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex('uq_checklist_usuario_semana_sesion').on(
      table.usuarioId,
      table.semanaNum,
      table.sesion,
    ),
  ],
);

export const registroEntrenamiento = mysqlTable(
  'registro_entrenamiento',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    usuarioId: varchar('usuario_id', { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    semanaNum: tinyint('semana_num', { unsigned: true }).notNull(),
    fase: tinyint('fase', { unsigned: true }).notNull(),
    ciclo: mysqlEnum('ciclo', cicloValues).notNull(),
    fecha: date('fecha', { mode: 'string' }),
    dia: mysqlEnum('dia', diaRegistroValues).notNull(),
    tipoSesion: varchar('tipo_sesion', { length: 80 }).notNull(),
    lugarAltitud: varchar('lugar_altitud', { length: 80 }),
    duracionMin: smallint('duracion_min', { unsigned: true }),
    rpe: decimal('rpe', { precision: 3, scale: 1 }),
    pesoCorporalKg: decimal('peso_corporal_kg', { precision: 5, scale: 2 }),
    cinturaCm: decimal('cintura_cm', { precision: 5, scale: 1 }),
    detalle: text('detalle'),
    cargaPrincipal: varchar('carga_principal', { length: 255 }),
    dolorArticular: tinyint('dolor_articular', { unsigned: true }),
    notas: text('notas'),
    creadoEn: datetime('creado_en', { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    actualizadoEn: datetime('actualizado_en', { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date()),
  },
  (table) => [index('idx_registro_usuario_fecha').on(table.usuarioId, table.fecha)],
);

export const perfilAtletaRelations = relations(perfilAtleta, ({ one }) => ({
  user: one(user, {
    fields: [perfilAtleta.usuarioId],
    references: [user.id],
  }),
}));

export const checklistSesionRelations = relations(checklistSesion, ({ one }) => ({
  user: one(user, {
    fields: [checklistSesion.usuarioId],
    references: [user.id],
  }),
}));

export const registroEntrenamientoRelations = relations(registroEntrenamiento, ({ one }) => ({
  user: one(user, {
    fields: [registroEntrenamiento.usuarioId],
    references: [user.id],
  }),
}));

export type PerfilAtletaRow = typeof perfilAtleta.$inferSelect;
export type ChecklistSesionRow = typeof checklistSesion.$inferSelect;
export type RegistroEntrenamientoRow = typeof registroEntrenamiento.$inferSelect;
