import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';

export type StudioShortcutAction =
  | { type: 'togglePlay' }
  | { type: 'stepFrame'; delta: -1 | 1 }
  | { type: 'setSpeed'; speed: VelocidadPreferida }
  | { type: 'cycleCamera' }
  | { type: 'toggleFault' }
  | { type: 'toggleAngles' }
  | { type: 'toggleVoice' }
  | { type: 'triggerRecord' };

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  targetTagName?: string;
  targetIsContentEditable?: boolean;
}

const INTERACTIVE_OR_EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const NATIVE_SPACE_ACTIVATION_TAGS = new Set(['BUTTON', 'A', 'SUMMARY']);

/**
 * Traduce un evento de teclado a una acción del Estudio 3D (`RF-EST-09`),
 * evitando colisiones con entradas de formulario, enlaces o combinaciones del navegador.
 */
export function resolveStudioShortcut(event: ShortcutKeyEventLike): StudioShortcutAction | null {
  if (event.ctrlKey || event.altKey || event.metaKey) {
    return null;
  }

  const tag = (event.targetTagName ?? '').toUpperCase();
  if (event.targetIsContentEditable || INTERACTIVE_OR_EDITABLE_TAGS.has(tag)) {
    return null;
  }

  if (event.key === ' ' || event.key === 'Spacebar') {
    // Si el foco está sobre un botón o enlace, Espacio ya activa ese control nativamente
    if (NATIVE_SPACE_ACTIVATION_TAGS.has(tag)) {
      return null;
    }
    return { type: 'togglePlay' };
  }

  switch (event.key) {
    case 'ArrowLeft':
      return { type: 'stepFrame', delta: -1 };
    case 'ArrowRight':
      return { type: 'stepFrame', delta: 1 };
    case '1':
      return { type: 'setSpeed', speed: 0.5 };
    case '2':
      return { type: 'setSpeed', speed: 1 };
    case '3':
      return { type: 'setSpeed', speed: 1.5 };
    case 'c':
    case 'C':
      return { type: 'cycleCamera' };
    case 'e':
    case 'E':
      return { type: 'toggleFault' };
    case 'a':
    case 'A':
      return { type: 'toggleAngles' };
    case 'v':
    case 'V':
      return { type: 'toggleVoice' };
    case 'r':
    case 'R':
      return { type: 'triggerRecord' };
    default:
      return null;
  }
}

export const STUDIO_SHORTCUTS_HELP = [
  { keys: 'Espacio', label: 'Reproducir / Pausar' },
  { keys: '← / →', label: 'Retroceder / Avanzar 1 cuadro' },
  { keys: '1 / 2 / 3', label: 'Velocidad 0.5× / 1.0× / 1.5×' },
  { keys: 'C', label: 'Cambiar preset de cámara' },
  { keys: 'E', label: 'Alternar error común' },
  { keys: 'A', label: 'Mostrar / ocultar ángulos' },
  { keys: 'V', label: 'Indicaciones de voz' },
  { keys: 'R', label: 'Grabar clip de video' },
] as const;
