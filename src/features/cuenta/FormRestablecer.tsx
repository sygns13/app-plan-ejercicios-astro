import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { mapAuthErrorMessage } from './mensajesAuth';

export interface FormRestablecerProps {
  token: string;
  tokenError?: string;
}

interface FieldErrors {
  newPassword?: string;
  confirmPassword?: string;
}

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

export function FormRestablecer({ token, tokenError }: FormRestablecerProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!token || tokenError) {
    return (
      <Card accent="coral" className="mx-auto max-w-md space-y-4">
        <Banner variant="error" title="Enlace inválido o expirado:">
          {mapAuthErrorMessage(
            { code: tokenError || 'INVALID_TOKEN' },
            'El enlace de recuperación no es válido o ya expiró.',
          )}
        </Banner>
        <p className="text-center text-sm">
          <a
            href="/cuenta/recuperar"
            className="text-teal-dark font-bold underline hover:opacity-80"
          >
            Solicitar un nuevo enlace de recuperación
          </a>
        </p>
      </Card>
    );
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const errors: FieldErrors = {};
    if (newPassword.length < 8) {
      errors.newPassword = 'La nueva contraseña debe tener al menos 8 caracteres.';
    }
    if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'Las contraseñas no coinciden.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (result.error) {
        setServerError(mapAuthErrorMessage(result.error));
        return;
      }

      setDone(true);
    } catch {
      setServerError('No se pudo conectar con el servidor. Inténtalo nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card accent="teal" className="mx-auto max-w-md">
      {done ? (
        <div className="space-y-4">
          <Banner variant="success" title="Contraseña actualizada:">
            Tu contraseña se cambió correctamente. Ya puedes ingresar con tu nueva clave.
          </Banner>
          <p className="text-center text-sm">
            <a
              href="/cuenta/ingresar"
              className="text-teal-dark font-bold underline hover:opacity-80"
            >
              Ir a ingresar
            </a>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {serverError && (
            <Banner variant="error" title="No se pudo restablecer la contraseña:">
              {serverError}
            </Banner>
          )}

          <div>
            <label htmlFor="restablecer-password" className="text-navy block text-sm font-bold">
              Nueva contraseña
            </label>
            <input
              id="restablecer-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.newPassword)}
              aria-describedby={
                fieldErrors.newPassword ? 'restablecer-password-error' : 'restablecer-password-help'
              }
              className={INPUT_CLASS}
            />
            <p id="restablecer-password-help" className="text-muted mt-1 text-xs">
              Mínimo 8 caracteres.
            </p>
            {fieldErrors.newPassword && (
              <p
                id="restablecer-password-error"
                className="mt-1 text-xs font-semibold text-[#B91C1C]"
              >
                {fieldErrors.newPassword}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="restablecer-confirm" className="text-navy block text-sm font-bold">
              Confirmar nueva contraseña
            </label>
            <input
              id="restablecer-confirm"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? 'restablecer-confirm-error' : undefined
              }
              className={INPUT_CLASS}
            />
            {fieldErrors.confirmPassword && (
              <p
                id="restablecer-confirm-error"
                className="mt-1 text-xs font-semibold text-[#B91C1C]"
              >
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? 'Guardando...' : 'Guardar nueva contraseña'}
          </Button>
        </form>
      )}
    </Card>
  );
}
