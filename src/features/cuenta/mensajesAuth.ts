export interface AuthErrorLike {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}

const CODE_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Correo o contraseña incorrectos.',
  INVALID_PASSWORD: 'La contraseña ingresada no es correcta.',
  INVALID_EMAIL: 'Ingresa un correo electrónico válido.',
  USER_NOT_FOUND: 'No encontramos una cuenta registrada con ese correo.',
  USER_ALREADY_EXISTS: 'Ya existe una cuenta registrada con ese correo.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Ya existe una cuenta registrada con ese correo.',
  PASSWORD_TOO_SHORT: 'La contraseña debe tener al menos 8 caracteres.',
  PASSWORD_TOO_LONG: 'La contraseña excede la longitud máxima permitida.',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Espera un minuto antes de volver a intentarlo.',
  INVALID_TOKEN: 'El enlace de recuperación es inválido o ha expirado. Solicita uno nuevo.',
  EXPIRED_TOKEN: 'El enlace de recuperación ha expirado. Solicita uno nuevo.',
  SESSION_EXPIRED: 'Tu sesión expiró. Vuelve a iniciar sesión.',
  FAILED_TO_CREATE_USER: 'No se pudo crear la cuenta. Verifica tus datos e inténtalo nuevamente.',
  FAILED_TO_CREATE_SESSION: 'No se pudo iniciar sesión. Inténtalo nuevamente.',
};

export function mapAuthErrorMessage(
  error: AuthErrorLike | null | undefined,
  fallback = 'Ocurrió un error al procesar tu solicitud. Inténtalo nuevamente.',
): string {
  if (!error) {
    return fallback;
  }

  if (error.status === 429) {
    return CODE_MESSAGES.TOO_MANY_REQUESTS!;
  }

  if (error.code) {
    const normalized = error.code.toUpperCase();
    const mapped = CODE_MESSAGES[normalized];
    if (mapped) {
      return mapped;
    }
  }

  const rawMsg = error.message?.toLowerCase() ?? '';
  if (rawMsg.includes('invalid email or password') || rawMsg.includes('invalid credentials')) {
    return CODE_MESSAGES.INVALID_EMAIL_OR_PASSWORD!;
  }
  if (rawMsg.includes('already exists')) {
    return CODE_MESSAGES.USER_ALREADY_EXISTS!;
  }
  if (rawMsg.includes('too many requests') || rawMsg.includes('rate limit')) {
    return CODE_MESSAGES.TOO_MANY_REQUESTS!;
  }
  if (rawMsg.includes('password') && rawMsg.includes('short')) {
    return CODE_MESSAGES.PASSWORD_TOO_SHORT!;
  }
  if (rawMsg.includes('token')) {
    return CODE_MESSAGES.INVALID_TOKEN!;
  }
  if (rawMsg.includes('network') || rawMsg.includes('fetch')) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión.';
  }

  return fallback;
}
