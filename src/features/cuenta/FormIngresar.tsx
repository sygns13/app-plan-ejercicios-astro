import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { sanitizeReturnUrl } from '@/lib/returnUrl';
import { mapAuthErrorMessage } from './mensajesAuth';

export interface FormIngresarProps {
  volver?: string;
}

interface FieldErrors {
  email?: string;
  password?: string;
}

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

export function FormIngresar({ volver }: FormIngresarProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const returnTo = sanitizeReturnUrl(volver, '/perfil');
  const signupHref = volver
    ? `/cuenta/crear?volver=${encodeURIComponent(returnTo)}`
    : '/cuenta/crear';

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Ingresa un correo electrónico válido.';
    }
    if (!password) {
      errors.password = 'Ingresa tu contraseña.';
    }
    return errors;
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        setServerError(mapAuthErrorMessage(result.error));
        return;
      }

      window.location.assign(returnTo);
    } catch {
      setServerError('No se pudo conectar con el servidor. Inténtalo nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card accent="navy" className="mx-auto max-w-md">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && (
          <Banner variant="error" title="No se pudo ingresar:">
            {serverError}
          </Banner>
        )}

        <div>
          <label htmlFor="ingresar-email" className="text-navy block text-sm font-bold">
            Correo electrónico
          </label>
          <input
            id="ingresar-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'ingresar-email-error' : undefined}
            placeholder="demo@plan.local"
            className={INPUT_CLASS}
          />
          {fieldErrors.email && (
            <p id="ingresar-email-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ingresar-password" className="text-navy block text-sm font-bold">
              Contraseña
            </label>
            <a
              href="/cuenta/recuperar"
              className="text-teal-dark text-xs font-semibold underline hover:opacity-80"
            >
              ¿Olvidaste tu contraseña?
            </a>
          </div>
          <input
            id="ingresar-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'ingresar-password-error' : undefined}
            className={INPUT_CLASS}
          />
          {fieldErrors.password && (
            <p id="ingresar-password-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Ingresando...' : 'Ingresar'}
        </Button>

        <p className="text-muted pt-1 text-center text-sm">
          ¿Aún no tienes cuenta?{' '}
          <a href={signupHref} className="text-teal-dark font-bold underline hover:opacity-80">
            Crear cuenta
          </a>
        </p>
      </form>
    </Card>
  );
}
