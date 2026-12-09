import { useState, type SyntheticEvent } from 'react';
import { Banner, Button, Card } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { sanitizeReturnUrl } from '@/lib/returnUrl';
import { mapAuthErrorMessage } from './mensajesAuth';

export interface FormCrearCuentaProps {
  volver?: string;
}

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-text shadow-2xs transition-colors focus:border-teal-dark focus:outline-2 focus:outline-teal';

export function FormCrearCuenta({ volver }: FormCrearCuentaProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const returnTo = sanitizeReturnUrl(volver, '/perfil');
  const loginHref = volver
    ? `/cuenta/ingresar?volver=${encodeURIComponent(returnTo)}`
    : '/cuenta/ingresar';

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      errors.name = 'Ingresa tu nombre (mínimo 2 caracteres).';
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Ingresa un correo electrónico válido.';
    }
    if (password.length < 8) {
      errors.password = 'La contraseña debe tener al menos 8 caracteres.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Las contraseñas no coinciden.';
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
      const result = await authClient.signUp.email({
        name: name.trim(),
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
    <Card accent="teal" className="mx-auto max-w-md">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && (
          <Banner variant="error" title="No se pudo crear la cuenta:">
            {serverError}
          </Banner>
        )}

        <div>
          <label htmlFor="crear-nombre" className="text-navy block text-sm font-bold">
            Nombre
          </label>
          <input
            id="crear-nombre"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'crear-nombre-error' : undefined}
            placeholder="Ej. Ana Torres"
            className={INPUT_CLASS}
          />
          {fieldErrors.name && (
            <p id="crear-nombre-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="crear-email" className="text-navy block text-sm font-bold">
            Correo electrónico
          </label>
          <input
            id="crear-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'crear-email-error' : undefined}
            placeholder="tu@correo.com"
            className={INPUT_CLASS}
          />
          {fieldErrors.email && (
            <p id="crear-email-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="crear-password" className="text-navy block text-sm font-bold">
            Contraseña
          </label>
          <input
            id="crear-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'crear-password-error' : 'crear-password-help'}
            className={INPUT_CLASS}
          />
          <p id="crear-password-help" className="text-muted mt-1 text-xs">
            Mínimo 8 caracteres.
          </p>
          {fieldErrors.password && (
            <p id="crear-password-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="crear-confirm-password" className="text-navy block text-sm font-bold">
            Confirmar contraseña
          </label>
          <input
            id="crear-confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={fieldErrors.confirmPassword ? 'crear-confirm-error' : undefined}
            className={INPUT_CLASS}
          />
          {fieldErrors.confirmPassword && (
            <p id="crear-confirm-error" className="mt-1 text-xs font-semibold text-[#B91C1C]">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Creando cuenta...' : 'Crear cuenta'}
        </Button>

        <p className="text-muted pt-1 text-center text-sm">
          ¿Ya tienes cuenta?{' '}
          <a href={loginHref} className="text-teal-dark font-bold underline hover:opacity-80">
            Ingresar
          </a>
        </p>
      </form>
    </Card>
  );
}
