import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { mapAuthErrorMessage } from './mensajesAuth';

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

export function FormRecuperar() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);
    setServerError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError('Ingresa un correo electrónico válido.');
      return;
    }

    setSubmitting(true);
    try {
      const redirectTo = `${window.location.origin}/cuenta/restablecer`;
      const result = await authClient.requestPasswordReset({
        email: trimmedEmail.toLowerCase(),
        redirectTo,
      });

      if (result.error) {
        setServerError(mapAuthErrorMessage(result.error));
        return;
      }

      setSubmitted(true);
    } catch {
      setServerError('No se pudo conectar con el servidor. Inténtalo nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card accent="sky" className="mx-auto max-w-md">
      {submitted ? (
        <div className="space-y-4">
          <Banner variant="success" title="Solicitud enviada:">
            Si existe una cuenta con ese correo, generamos un enlace para restablecer tu contraseña.
            En entorno de desarrollo, el enlace aparece impreso en la consola del servidor con el
            prefijo <code>[DEV] reset</code>.
          </Banner>
          <p className="text-center text-sm">
            <a
              href="/cuenta/ingresar"
              className="text-teal-dark font-bold underline hover:opacity-80"
            >
              Volver a ingresar
            </a>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {serverError && (
            <Banner variant="error" title="No se pudo procesar la solicitud:">
              {serverError}
            </Banner>
          )}

          <p className="text-muted text-sm">
            Ingresa el correo de tu cuenta. En desarrollo local no se envían correos SMTP: el enlace
            de recuperación se imprime directamente en la consola del servidor.
          </p>

          <div>
            <label htmlFor="recuperar-email" className="text-navy block text-sm font-bold">
              Correo electrónico
            </label>
            <input
              id="recuperar-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? 'recuperar-email-error' : undefined}
              placeholder="tu@correo.com"
              className={INPUT_CLASS}
            />
            {fieldError && (
              <p id="recuperar-email-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
                {fieldError}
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
            {submitting ? 'Generando enlace...' : 'Solicitar enlace de recuperación'}
          </Button>

          <p className="text-muted pt-1 text-center text-sm">
            <a
              href="/cuenta/ingresar"
              className="text-teal-dark font-bold underline hover:opacity-80"
            >
              Volver a ingresar
            </a>
          </p>
        </form>
      )}
    </Card>
  );
}
