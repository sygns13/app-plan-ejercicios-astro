import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import { mapAuthErrorMessage } from '@/features/cuenta/mensajesAuth';
import { perfilActualizarSchema, preferenciasGuardarSchema } from '@/features/cuenta/perfilSchema';
import {
  buildProfileBadgeText,
  calculateAgeYears,
  formatHeightMeters,
  formatWeightKg,
  isValidIsoDate,
} from '@/lib/fechas';
import { buildLoginRedirectUrl, sanitizeReturnUrl } from '@/lib/returnUrl';

describe('fechas.ts', () => {
  it('valida fechas ISO reales incluyendo años bisiestos', () => {
    expect(isValidIsoDate('1991-06-15')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('15-06-1991')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
  });

  it('calcula edad considerando si ya cumplió años en el año en curso', () => {
    const today = new Date(2026, 11, 8); // 2026-12-08
    expect(calculateAgeYears('1991-06-15', today)).toBe(35);
    expect(calculateAgeYears('1991-12-08', today)).toBe(35);
    expect(calculateAgeYears('1991-12-09', today)).toBe(34);
    expect(calculateAgeYears('2030-01-01', today)).toBeNull();
  });

  it('formatea estatura, peso e insignias de perfil (completo, parcial y vacío)', () => {
    const today = new Date(2026, 11, 8);
    expect(formatHeightMeters(165)).toBe('1.65 m');
    expect(formatWeightKg('78.00')).toBe('78 kg');
    expect(formatWeightKg(72.5)).toBe('72.5 kg');

    expect(
      buildProfileBadgeText(
        'Cristian',
        { fechaNacimiento: '1991-06-15', estaturaCm: 165, pesoInicialKg: '78.00' },
        today,
      ),
    ).toBe('Cristian • 35 años • 1.65 m • 78 kg');

    expect(
      buildProfileBadgeText(
        'Ana',
        { fechaNacimiento: null, estaturaCm: 162, pesoInicialKg: null },
        today,
      ),
    ).toBe('Ana • 1.62 m');

    expect(
      buildProfileBadgeText(
        'Ana',
        { fechaNacimiento: null, estaturaCm: null, pesoInicialKg: null },
        today,
      ),
    ).toBe('Ana • Completa tu perfil');
  });
});

describe('returnUrl.ts', () => {
  it('permite rutas relativas internas y bloquea open redirects y bucles', () => {
    expect(sanitizeReturnUrl('/perfil')).toBe('/perfil');
    expect(sanitizeReturnUrl('/progreso?semana=4')).toBe('/progreso?semana=4');
    expect(sanitizeReturnUrl('https://evil.example/phish')).toBe('/perfil');
    expect(sanitizeReturnUrl('//evil.example/phish')).toBe('/perfil');
    expect(sanitizeReturnUrl('/\\evil.example')).toBe('/perfil');
    expect(sanitizeReturnUrl('/cuenta/ingresar')).toBe('/perfil');
    expect(sanitizeReturnUrl('/perfil\r\nSet-Cookie: x=1')).toBe('/perfil');
    expect(sanitizeReturnUrl(undefined, '/calendario')).toBe('/calendario');
  });

  it('construye la URL de redirección hacia /cuenta/ingresar con parámetro volver', () => {
    expect(buildLoginRedirectUrl('/perfil', '')).toBe('/cuenta/ingresar?volver=%2Fperfil');
    expect(buildLoginRedirectUrl('/progreso', '?fase=2')).toBe(
      '/cuenta/ingresar?volver=%2Fprogreso%3Ffase%3D2',
    );
  });
});

describe('mensajesAuth.ts', () => {
  it('traduce códigos y estados HTTP de Better Auth al español', () => {
    expect(mapAuthErrorMessage({ status: 429 })).toContain('Demasiados intentos');
    expect(mapAuthErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe(
      'Correo o contraseña incorrectos.',
    );
    expect(mapAuthErrorMessage({ code: 'USER_ALREADY_EXISTS' })).toContain('Ya existe una cuenta');
    expect(mapAuthErrorMessage({ message: 'Invalid token' })).toContain('enlace de recuperación');
  });
});

describe('perfilSchema.ts', () => {
  it('valida un perfil completo y convierte opcionales vacíos a null', () => {
    const ok = perfilActualizarSchema.safeParse({
      nombre: 'Atleta Demo',
      fechaNacimiento: '1991-06-15',
      estaturaCm: 165,
      pesoInicialKg: 78,
      avatar: 'hombre',
      fechaInicioPlan: '2026-12-07',
      fechaPrimerViaje: '2027-01-04',
      vozActiva: true,
      velocidadPreferida: 1,
    });
    expect(ok.success).toBe(true);

    const minimal = perfilActualizarSchema.safeParse({
      nombre: 'Ana',
      fechaNacimiento: '',
      estaturaCm: '',
      pesoInicialKg: '',
      avatar: 'mujer',
      fechaInicioPlan: '',
      fechaPrimerViaje: '',
      vozActiva: false,
      velocidadPreferida: '0.5',
    });
    expect(minimal.success).toBe(true);
    if (minimal.success) {
      expect(minimal.data.fechaNacimiento).toBeNull();
      expect(minimal.data.estaturaCm).toBeNull();
      expect(minimal.data.pesoInicialKg).toBeNull();
      expect(minimal.data.velocidadPreferida).toBe(0.5);
    }
  });

  it('rechaza valores fuera de rango de design §7', () => {
    const bad = perfilActualizarSchema.safeParse({
      nombre: 'A',
      fechaNacimiento: '1800-01-01',
      estaturaCm: 250,
      pesoInicialKg: 20,
      avatar: 'otro',
      fechaInicioPlan: '2026-02-30',
      fechaPrimerViaje: null,
      vozActiva: true,
      velocidadPreferida: 2,
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const fields = z.flattenError(bad.error).fieldErrors;
      expect(fields.nombre).toBeDefined();
      expect(fields.fechaNacimiento).toBeDefined();
      expect(fields.estaturaCm).toBeDefined();
      expect(fields.pesoInicialKg).toBeDefined();
      expect(fields.avatar).toBeDefined();
      expect(fields.fechaInicioPlan).toBeDefined();
      expect(fields.velocidadPreferida).toBeDefined();
    }

    expect(
      preferenciasGuardarSchema.safeParse({ avatar: 'mujer', velocidadPreferida: 1.5 }).success,
    ).toBe(true);
  });
});
