import { actions } from 'astro:actions';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import { authClient } from '@/lib/auth-client';
import type { AvatarId } from '../core/types';

const ALLOWED_SPEEDS: readonly VelocidadPreferida[] = [0.5, 1, 1.5];

export const AVATAR_STORAGE_KEY = 'plan_hibrido_avatar';
export const SPEED_STORAGE_KEY = 'plan_hibrido_speed';
export const VOICE_STORAGE_KEY = 'plan_hibrido_voice';

function parseAvatar(raw: string | null | undefined): AvatarId | null {
  if (raw === 'hombre' || raw === 'mujer') return raw;
  return null;
}

function parseSpeed(raw: string | number | null | undefined): VelocidadPreferida | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (ALLOWED_SPEEDS.includes(num as VelocidadPreferida)) {
    return num as VelocidadPreferida;
  }
  return null;
}

function readInitialUrlParams(): {
  avatarFromUrl: AvatarId | null;
  variantFromUrl: string | undefined;
} {
  if (typeof window === 'undefined') {
    return { avatarFromUrl: null, variantFromUrl: undefined };
  }
  const params = new URLSearchParams(window.location.search);
  const avatarFromUrl = parseAvatar(params.get('avatar'));
  const rawVariant = params.get('variante')?.trim();
  return {
    avatarFromUrl,
    variantFromUrl: rawVariant ? rawVariant : undefined,
  };
}

function readInitialLocalAvatar(): AvatarId {
  const { avatarFromUrl } = readInitialUrlParams();
  if (avatarFromUrl) return avatarFromUrl;
  if (typeof window !== 'undefined') {
    try {
      const saved = parseAvatar(window.localStorage.getItem(AVATAR_STORAGE_KEY));
      if (saved) return saved;
    } catch {
      // Ignorar bloqueo de almacenamiento privado
    }
  }
  return 'hombre';
}

function readInitialLocalSpeed(): VelocidadPreferida {
  if (typeof window !== 'undefined') {
    try {
      const saved = parseSpeed(window.localStorage.getItem(SPEED_STORAGE_KEY));
      if (saved) return saved;
    } catch {
      // Ignorar bloqueo de almacenamiento privado
    }
  }
  return 1;
}

function readInitialLocalVoice(): boolean {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // Ignorar bloqueo de almacenamiento privado
    }
  }
  return true;
}

export interface StudioPreferencesState {
  avatarId: AvatarId;
  speed: VelocidadPreferida;
  voiceEnabled: boolean;
  initialVariantId: string | undefined;
  setAvatarId: (next: AvatarId) => void;
  setSpeed: (next: VelocidadPreferida) => void;
  setVoiceEnabled: (next: boolean) => void;
}

/**
 * Gestiona las preferencias del Estudio 3D (`RF-EST-07`, `RF-ATL-05`):
 * - Sin sesión: persiste avatar y velocidad en `localStorage`.
 * - Con sesión: hidrata desde `perfil_atleta` (salvo override `?avatar=` en URL) y guarda con `actions.preferencias.guardar`.
 */
export function useStudioPreferences(): StudioPreferencesState {
  const [urlOverrides] = useState(() => readInitialUrlParams());
  const [avatarId, setAvatarState] = useState<AvatarId>(() => readInitialLocalAvatar());
  const [speed, setSpeedState] = useState<VelocidadPreferida>(() => readInitialLocalSpeed());
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => readInitialLocalVoice());
  const isAuthenticatedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void authClient
      .getSession()
      .then((sessionRes) => {
        if (cancelled) return null;
        if (!sessionRes.data?.user) {
          isAuthenticatedRef.current = false;
          return null;
        }
        return actions.perfil.obtener();
      })
      .then((res) => {
        if (cancelled || !res) return;
        if (res.data && !res.error) {
          isAuthenticatedRef.current = true;
          if (!urlOverrides.avatarFromUrl) {
            setAvatarState(res.data.avatar);
            try {
              window.localStorage.setItem(AVATAR_STORAGE_KEY, res.data.avatar);
            } catch {
              // Ignorar errores de cuota/privacidad
            }
          }
          setSpeedState(res.data.velocidadPreferida);
          setVoiceEnabledState(res.data.vozActiva);
          try {
            window.localStorage.setItem(SPEED_STORAGE_KEY, String(res.data.velocidadPreferida));
            window.localStorage.setItem(VOICE_STORAGE_KEY, String(res.data.vozActiva));
          } catch {
            // Ignorar errores de cuota/privacidad
          }
        } else {
          isAuthenticatedRef.current = false;
        }
      })
      .catch(() => {
        isAuthenticatedRef.current = false;
      });

    return () => {
      cancelled = true;
    };
  }, [urlOverrides.avatarFromUrl]);

  const setAvatarId = useCallback((next: AvatarId) => {
    setAvatarState(next);
    try {
      window.localStorage.setItem(AVATAR_STORAGE_KEY, next);
    } catch {
      // Ignorar errores de cuota/privacidad
    }
    if (isAuthenticatedRef.current) {
      void actions.preferencias.guardar({ avatar: next }).catch(() => {
        // Degradación silenciosa si se pierde la red momentáneamente
      });
    }
  }, []);

  const setSpeed = useCallback((next: VelocidadPreferida) => {
    setSpeedState(next);
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, String(next));
    } catch {
      // Ignorar errores de cuota/privacidad
    }
    if (isAuthenticatedRef.current) {
      void actions.preferencias.guardar({ velocidadPreferida: next }).catch(() => {
        // Degradación silenciosa si se pierde la red momentáneamente
      });
    }
  }, []);

  const setVoiceEnabled = useCallback((next: boolean) => {
    setVoiceEnabledState(next);
    try {
      window.localStorage.setItem(VOICE_STORAGE_KEY, String(next));
    } catch {
      // Ignorar errores de cuota/privacidad
    }
    if (isAuthenticatedRef.current) {
      void actions.preferencias.guardar({ vozActiva: next }).catch(() => {
        // Degradación silenciosa si se pierde la red momentáneamente
      });
    }
  }, []);

  return {
    avatarId,
    speed,
    voiceEnabled,
    initialVariantId: urlOverrides.variantFromUrl,
    setAvatarId,
    setSpeed,
    setVoiceEnabled,
  };
}
