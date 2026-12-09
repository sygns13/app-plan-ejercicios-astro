const DEFAULT_RETURN_URL = '/perfil';

/**
 * Valida que el destino de redirección (`volver`) sea una ruta interna relativa
 * segura (empieza con `/` pero no con `//`, sin esquema ni caracteres de control).
 */
export function sanitizeReturnUrl(
  raw: string | null | undefined,
  fallback: string = DEFAULT_RETURN_URL,
): string {
  if (!raw) {
    return fallback;
  }

  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }

  // Evita caracteres de control o saltos de línea
  if (/[\r\n\0]/.test(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'http://local.invalid');
    if (parsed.origin !== 'http://local.invalid') {
      return fallback;
    }
    // Evita bucles hacia las propias pantallas de cuenta
    if (parsed.pathname.startsWith('/cuenta/')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function buildLoginRedirectUrl(pathname: string, search: string): string {
  const target = sanitizeReturnUrl(`${pathname}${search}`, '/');
  return `/cuenta/ingresar?volver=${encodeURIComponent(target)}`;
}
