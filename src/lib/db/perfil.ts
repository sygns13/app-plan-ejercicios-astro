import { eq } from 'drizzle-orm';
import type {
  PerfilActualizarInput,
  PreferenciasGuardarInput,
  VelocidadPreferida,
} from '@/features/cuenta/perfilSchema';
import { db } from './client';
import { perfilAtleta, user, type AvatarOption } from './schema/index';

export interface PerfilAtletaDTO {
  usuarioId: string;
  nombre: string;
  email: string;
  fechaNacimiento: string | null;
  estaturaCm: number | null;
  pesoInicialKg: number | null;
  avatar: AvatarOption;
  fechaInicioPlan: string | null;
  fechaPrimerViaje: string | null;
  vozActiva: boolean;
  velocidadPreferida: VelocidadPreferida;
}

function normalizeSpeed(raw: string | number | null | undefined): VelocidadPreferida {
  const num = Number(raw);
  if (num === 0.5 || num === 1 || num === 1.5) {
    return num;
  }
  return 1;
}

export async function ensurePerfilAtleta(usuarioId: string): Promise<void> {
  await db.insert(perfilAtleta).values({ usuarioId }).onDuplicateKeyUpdate({ set: { usuarioId } });
}

export async function getPerfilAtleta(usuarioId: string): Promise<PerfilAtletaDTO | null> {
  const [userRow] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
    })
    .from(user)
    .where(eq(user.id, usuarioId))
    .limit(1);

  if (!userRow) {
    return null;
  }

  let [perfilRow] = await db
    .select()
    .from(perfilAtleta)
    .where(eq(perfilAtleta.usuarioId, usuarioId))
    .limit(1);

  if (!perfilRow) {
    await ensurePerfilAtleta(usuarioId);
    [perfilRow] = await db
      .select()
      .from(perfilAtleta)
      .where(eq(perfilAtleta.usuarioId, usuarioId))
      .limit(1);
  }

  return {
    usuarioId: userRow.id,
    nombre: userRow.name,
    email: userRow.email,
    fechaNacimiento: perfilRow?.fechaNacimiento ?? null,
    estaturaCm: perfilRow?.estaturaCm ?? null,
    pesoInicialKg:
      perfilRow?.pesoInicialKg !== null && perfilRow?.pesoInicialKg !== undefined
        ? Number(perfilRow.pesoInicialKg)
        : null,
    avatar: perfilRow?.avatar ?? 'hombre',
    fechaInicioPlan: perfilRow?.fechaInicioPlan ?? null,
    fechaPrimerViaje: perfilRow?.fechaPrimerViaje ?? null,
    vozActiva: perfilRow?.vozActiva ?? true,
    velocidadPreferida: normalizeSpeed(perfilRow?.velocidadPreferida),
  };
}

export async function updatePerfilAtleta(
  usuarioId: string,
  input: PerfilActualizarInput,
): Promise<PerfilAtletaDTO> {
  const pesoDecimal = input.pesoInicialKg !== null ? input.pesoInicialKg.toFixed(2) : null;
  const velocidadDecimal = input.velocidadPreferida.toFixed(2);

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        name: input.nombre,
        updatedAt: new Date(),
      })
      .where(eq(user.id, usuarioId));

    await tx
      .insert(perfilAtleta)
      .values({
        usuarioId,
        fechaNacimiento: input.fechaNacimiento,
        estaturaCm: input.estaturaCm,
        pesoInicialKg: pesoDecimal,
        avatar: input.avatar,
        fechaInicioPlan: input.fechaInicioPlan,
        fechaPrimerViaje: input.fechaPrimerViaje,
        vozActiva: input.vozActiva,
        velocidadPreferida: velocidadDecimal,
      })
      .onDuplicateKeyUpdate({
        set: {
          fechaNacimiento: input.fechaNacimiento,
          estaturaCm: input.estaturaCm,
          pesoInicialKg: pesoDecimal,
          avatar: input.avatar,
          fechaInicioPlan: input.fechaInicioPlan,
          fechaPrimerViaje: input.fechaPrimerViaje,
          vozActiva: input.vozActiva,
          velocidadPreferida: velocidadDecimal,
          actualizadoEn: new Date(),
        },
      });
  });

  const updated = await getPerfilAtleta(usuarioId);
  if (!updated) {
    throw new Error('No se encontró el usuario al actualizar el perfil.');
  }
  return updated;
}

export async function updatePreferenciasAtleta(
  usuarioId: string,
  input: PreferenciasGuardarInput,
): Promise<PerfilAtletaDTO> {
  await ensurePerfilAtleta(usuarioId);

  const patch: Partial<typeof perfilAtleta.$inferInsert> = {
    actualizadoEn: new Date(),
  };

  if (input.avatar !== undefined) {
    patch.avatar = input.avatar;
  }
  if (input.vozActiva !== undefined) {
    patch.vozActiva = input.vozActiva;
  }
  if (input.velocidadPreferida !== undefined) {
    patch.velocidadPreferida = input.velocidadPreferida.toFixed(2);
  }

  await db.update(perfilAtleta).set(patch).where(eq(perfilAtleta.usuarioId, usuarioId));

  const updated = await getPerfilAtleta(usuarioId);
  if (!updated) {
    throw new Error('No se encontró el usuario al guardar preferencias.');
  }
  return updated;
}
