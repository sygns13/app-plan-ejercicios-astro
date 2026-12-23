import type { AvatarId, FrameResult, MeasuredAngle } from '../core';
import type { CameraPresetId } from '../render/cameraPresets';
import type { FpsStats } from '../render/Quality';

export interface Motor3DTestBridge {
  /** Posiciona el tiempo normalizado u ∈ [0, 1) en pausa y evalúa el cuadro inmediatamente. */
  setTime: (u: number) => FrameResult | null;
  /** Posiciona el reloj exactamente en una pose clave por nombre (`inicio`, `abajo`, etc.). */
  setPose: (poseName: string) => FrameResult | null;
  /** Devuelve los ángulos articulares medidos en el cuadro actual. */
  getAngles: () => MeasuredAngle[];
  /** Devuelve el `FrameResult` completo actual. */
  getFrame: () => FrameResult | null;
  /** Devuelve las métricas de FPS medidos durante reproducción real. */
  getFps: () => FpsStats;
  /** Cambia el avatar activo ('hombre' | 'mujer'). */
  setAvatar: (avatar: AvatarId) => void;
  /** Cambia la variante activa si el ejercicio declara variantes. */
  setVariant?: (variantId: string) => void;
  /** Cambia el preset de cámara activo ('iso' | 'lateral' | 'frontal' | 'superior' | 'auto'). */
  setCameraPreset: (preset: CameraPresetId) => void;
  /** Activa o desactiva un error técnico por id (`T9.1`). */
  setFault?: (faultId: string | null) => void;
  /** Indica si la silueta fantasma de técnica correcta está activa y lista (`T9.1`). */
  hasGhostActive?: () => boolean;
  /** Devuelve el `FrameResult` de la silueta fantasma correcta cuando el modo error está activo. */
  getGhostFrame?: () => FrameResult | null;
  /** Graba un clip determinista programáticamente para pruebas E2E / Puerta F9 (`T9.5`). */
  recordClip?: (opts: {
    format: 'webm' | 'mp4';
    durationMode?: 'reps' | 'seconds';
    reps?: number;
    seconds?: number;
    includeAngles?: boolean;
  }) => Promise<{
    filename: string;
    mimeType: string;
    bytes: number;
    engine: string;
    codec: string;
    totalFrames: number;
    base64: string;
  }>;
}

declare global {
  interface Window {
    __motor3d?: Motor3DTestBridge;
  }
}

export function attachMotor3DTestBridge(enabled: boolean, bridge: Motor3DTestBridge): () => void {
  if (typeof window === 'undefined' || !enabled) {
    return () => {};
  }
  window.__motor3d = bridge;
  return () => {
    if (window.__motor3d === bridge) {
      delete window.__motor3d;
    }
  };
}
