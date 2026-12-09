import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { auth } from '@/lib/auth';
import { closeDb, db } from '@/lib/db/client';
import { getPerfilAtleta, updatePerfilAtleta, updatePreferenciasAtleta } from '@/lib/db/perfil';
import { account, perfilAtleta, user, verification } from '@/lib/db/schema/index';
import { buildLoginRedirectUrl, sanitizeReturnUrl } from '@/lib/returnUrl';

function extractCookieHeader(response: Response): string {
  const cookies = response.headers.getSetCookie?.() ?? [];
  return cookies.map((c) => c.split(';')[0]).join('; ');
}

describe('Integración BD + Better Auth + Perfil (bd_plan_hibrido_test)', () => {
  beforeAll(async () => {
    const [rows] = await db.execute(sql`SELECT DATABASE() AS dbName`);
    const currentDb = (rows as unknown as Array<{ dbName: string }>)[0]?.dbName;
    expect(currentDb).toBe('bd_plan_hibrido_test');
  });

  beforeEach(async () => {
    await db.delete(verification);
    await db.delete(user);
  });

  afterAll(async () => {
    await db.delete(verification);
    await db.delete(user);
    await closeDb();
  });

  it('crea cuenta con contraseña hasheada, cookie httpOnly y perfil_atleta automático', async () => {
    const req = new Request('http://localhost:4321/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:4321',
        'x-forwarded-for': '198.51.100.10',
      },
      body: JSON.stringify({
        name: 'Usuario Uno',
        email: 'uno@plan.test',
        password: 'ClaveSegura123!',
      }),
    });

    const res = await auth.handler(req);
    expect(res.status).toBe(200);

    const setCookies = res.headers.getSetCookie?.() ?? [];
    expect(setCookies.length).toBeGreaterThan(0);
    expect(setCookies.some((c) => /httponly/i.test(c) && /samesite=lax/i.test(c))).toBe(true);

    const body = (await res.json()) as { user: { id: string; email: string } };
    const [acc] = await db
      .select({ password: account.password })
      .from(account)
      .where(eq(account.userId, body.user.id))
      .limit(1);
    expect(acc?.password).toBeTruthy();
    expect(acc?.password).not.toBe('ClaveSegura123!');

    const [perfilRow] = await db
      .select()
      .from(perfilAtleta)
      .where(eq(perfilAtleta.usuarioId, body.user.id))
      .limit(1);
    expect(perfilRow).toBeDefined();
    expect(perfilRow?.avatar).toBe('hombre');
    expect(perfilRow?.vozActiva).toBe(true);
    expect(perfilRow?.velocidadPreferida).toBe('1.00');
  });

  it('garantiza aislamiento de datos y sesiones entre Usuario A y Usuario B (RF-AUT-05)', async () => {
    const signUpA = await auth.handler(
      new Request('http://localhost:4321/api/auth/sign-up/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:4321',
          'x-forwarded-for': '198.51.100.11',
        },
        body: JSON.stringify({
          name: 'Atleta A',
          email: 'atleta-a@plan.test',
          password: 'PasswordA123!',
        }),
      }),
    );
    const cookieA = extractCookieHeader(signUpA);
    const dataA = (await signUpA.json()) as { user: { id: string } };

    const signUpB = await auth.handler(
      new Request('http://localhost:4321/api/auth/sign-up/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:4321',
          'x-forwarded-for': '198.51.100.12',
        },
        body: JSON.stringify({
          name: 'Atleta B',
          email: 'atleta-b@plan.test',
          password: 'PasswordB123!',
        }),
      }),
    );
    const cookieB = extractCookieHeader(signUpB);
    const dataB = (await signUpB.json()) as { user: { id: string } };

    // Actualizar perfil solo de A
    await updatePerfilAtleta(dataA.user.id, {
      nombre: 'Atleta A Editado',
      fechaNacimiento: '1990-05-10',
      estaturaCm: 175,
      pesoInicialKg: 74.5,
      avatar: 'mujer',
      fechaInicioPlan: '2026-12-07',
      fechaPrimerViaje: '2027-01-04',
      vozActiva: false,
      velocidadPreferida: 0.5,
    });

    // Sesión con cookie A siempre resuelve a A; cookie B a B; sin cookie es null
    const sessionA = await auth.api.getSession({ headers: new Headers({ cookie: cookieA }) });
    const sessionB = await auth.api.getSession({ headers: new Headers({ cookie: cookieB }) });
    const sessionAnon = await auth.api.getSession({ headers: new Headers() });

    expect(sessionA?.user.id).toBe(dataA.user.id);
    expect(sessionB?.user.id).toBe(dataB.user.id);
    expect(sessionAnon).toBeNull();

    // Verificar que los datos de B permanecen intactos y aislados de los de A
    const perfilA = await getPerfilAtleta(sessionA!.user.id);
    const perfilB = await getPerfilAtleta(sessionB!.user.id);

    expect(perfilA?.nombre).toBe('Atleta A Editado');
    expect(perfilA?.estaturaCm).toBe(175);
    expect(perfilA?.avatar).toBe('mujer');

    expect(perfilB?.nombre).toBe('Atleta B');
    expect(perfilB?.estaturaCm).toBeNull();
    expect(perfilB?.avatar).toBe('hombre');

    // Preferencias de B tampoco alteran a A
    await updatePreferenciasAtleta(sessionB!.user.id, { velocidadPreferida: 1.5 });
    expect((await getPerfilAtleta(sessionB!.user.id))?.velocidadPreferida).toBe(1.5);
    expect((await getPerfilAtleta(sessionA!.user.id))?.velocidadPreferida).toBe(0.5);
  });

  it('aplica rate limit en /api/auth/sign-in/email tras 5 intentos fallidos (RNF-07)', async () => {
    await auth.api.signUpEmail({
      body: {
        name: 'Rate Limit User',
        email: 'ratelimit@plan.test',
        password: 'ClaveValida123!',
      },
    });

    const ip = '203.0.113.77';
    const statuses: number[] = [];

    for (let i = 0; i < 6; i += 1) {
      const res = await auth.handler(
        new Request('http://localhost:4321/api/auth/sign-in/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost:4321',
            'x-forwarded-for': ip,
          },
          body: JSON.stringify({
            email: 'ratelimit@plan.test',
            password: 'PasswordIncorrecta!',
          }),
        }),
      );
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('flujo de recuperación y restablecimiento de contraseña imprime enlace [DEV] y cambia la clave (RF-AUT-02)', async () => {
    await auth.api.signUpEmail({
      body: {
        name: 'Reset User',
        email: 'reset@plan.test',
        password: 'ClaveOriginal123!',
      },
    });

    const capturedLogs: unknown[][] = [];
    const infoSpy = vi.spyOn(console, 'info').mockImplementation((...args: unknown[]) => {
      capturedLogs.push(args);
    });

    try {
      const reqReset = await auth.handler(
        new Request('http://localhost:4321/api/auth/request-password-reset', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost:4321',
            'x-forwarded-for': '198.51.100.30',
          },
          body: JSON.stringify({
            email: 'reset@plan.test',
            redirectTo: 'http://localhost:4321/cuenta/restablecer',
          }),
        }),
      );
      expect(reqReset.status).toBe(200);
    } finally {
      infoSpy.mockRestore();
    }

    const devLog = capturedLogs.find((args) => args[0] === '[DEV] reset');
    expect(devLog).toBeDefined();
    const resetUrl = String(devLog?.[2] ?? '');
    expect(resetUrl).toContain('http://localhost:4321/api/auth/reset-password/');

    // Seguir el callback para obtener el token en /cuenta/restablecer?token=...
    const callbackRes = await auth.handler(new Request(resetUrl, { method: 'GET' }));
    expect(callbackRes.status).toBe(302);
    const location = callbackRes.headers.get('location') ?? '';
    const token = new URL(location).searchParams.get('token');
    expect(token).toBeTruthy();

    // Restablecer contraseña
    const resetRes = await auth.handler(
      new Request('http://localhost:4321/api/auth/reset-password', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:4321',
          'x-forwarded-for': '198.51.100.31',
        },
        body: JSON.stringify({
          newPassword: 'ClaveNueva456!',
          token,
        }),
      }),
    );
    expect(resetRes.status).toBe(200);

    // Confirmar ingreso con la nueva clave
    const loginNew = await auth.handler(
      new Request('http://localhost:4321/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:4321',
          'x-forwarded-for': '198.51.100.32',
        },
        body: JSON.stringify({
          email: 'reset@plan.test',
          password: 'ClaveNueva456!',
        }),
      }),
    );
    expect(loginNew.status).toBe(200);
  });

  it('construye y sanitiza redirecciones con parámetro volver (RF-AUT-03)', () => {
    const redirect = buildLoginRedirectUrl('/perfil', '?tab=datos');
    expect(redirect).toBe('/cuenta/ingresar?volver=%2Fperfil%3Ftab%3Ddatos');
    const volver = new URL(redirect, 'http://localhost:4321').searchParams.get('volver');
    expect(sanitizeReturnUrl(volver)).toBe('/perfil?tab=datos');
    expect(sanitizeReturnUrl('https://externo.malicioso.test')).toBe('/perfil');
  });
});
