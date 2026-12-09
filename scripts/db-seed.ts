import { eq } from 'drizzle-orm';
import { auth } from '../src/lib/auth';
import { closeDb, db } from '../src/lib/db/client';
import { loadLocalEnv } from '../src/lib/db/loadEnv';
import { perfilAtleta, user } from '../src/lib/db/schema/index';

loadLocalEnv();

const DEMO_USER = {
  name: 'Atleta Demo',
  email: 'demo@plan.local',
  password: 'Demo12345!',
} as const;

const DEMO_PROFILE = {
  fechaNacimiento: '1991-06-15',
  estaturaCm: 165,
  pesoInicialKg: '78.00',
  avatar: 'hombre' as const,
  fechaInicioPlan: '2026-12-07',
  fechaPrimerViaje: '2027-01-04',
  vozActiva: true,
  velocidadPreferida: '1.00',
};

async function main(): Promise<void> {
  try {
    const [existing] = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.email, DEMO_USER.email))
      .limit(1);

    let userId: string;

    if (existing) {
      userId = existing.id;
      console.info(`[db:seed] Usuario demo ya existe: ${DEMO_USER.email} (${userId})`);
    } else {
      const created = await auth.api.signUpEmail({
        body: {
          name: DEMO_USER.name,
          email: DEMO_USER.email,
          password: DEMO_USER.password,
        },
      });
      userId = created.user.id;
      console.info(`[db:seed] Usuario demo creado: ${DEMO_USER.email} (${userId})`);
    }

    await db
      .insert(perfilAtleta)
      .values({
        usuarioId: userId,
        ...DEMO_PROFILE,
      })
      .onDuplicateKeyUpdate({
        set: {
          ...DEMO_PROFILE,
          actualizadoEn: new Date(),
        },
      });

    console.info('[db:seed] Perfil del usuario demo listo.');
  } finally {
    await closeDb();
  }
}

await main();
