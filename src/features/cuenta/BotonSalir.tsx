import { useState } from 'react';
import { Button, type ButtonSize, type ButtonVariant } from '@/components/ui';
import { authClient } from '@/lib/auth-client';

export interface BotonSalirProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  redirectTo?: string;
}

export function BotonSalir({
  variant = 'secondary',
  size = 'md',
  className = '',
  redirectTo = '/',
}: BotonSalirProps) {
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      window.location.assign(redirectTo);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={signingOut}
      onClick={handleSignOut}
    >
      {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
    </Button>
  );
}
