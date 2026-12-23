import { Canvas } from '@react-three/fiber';
import { useState, type ReactNode, type RefObject } from 'react';
import { AgXToneMapping } from 'three';
import type { ExerciseDefinition } from '../core/types';
import { CameraRig } from './CameraRig';
import { clampCameraPoseToLimits, type CameraPresetId } from './cameraPresets';
import { StageCaptureBridge, type SceneCaptureHandle } from './FrameRenderer';
import { Quality, type FpsStats } from './Quality';
import { SceneEnvironment } from './SceneEnvironment';

export interface StageProps {
  /** Entorno visual del ejercicio ('casa' | 'exterior'). */
  environment: ExerciseDefinition['environment'];
  /** Configuración de cámara del ejercicio. */
  cameraSpec: ExerciseDefinition['camera'];
  /** Preset de cámara activo. */
  cameraPreset: CameraPresetId;
  /** Contador incremental para re-centrar en el preset actual. */
  cameraPresetTrigger?: number;
  /** Si el ejercicio tiene su propio prop `terrain` con pendiente. */
  hasCustomTerrain?: boolean;
  /** Si el reloj del estudio está reproduciendo activamente. */
  isPlaying: boolean;
  /** Preferencia de movimiento reducido del sistema operativo. */
  reducedMotion?: boolean;
  /** Activa `preserveDrawingBuffer` cuando se necesitan capturas deterministas o grabación. */
  preserveDrawingBuffer?: boolean;
  /** Ref opcional de telemetría FPS en vivo. */
  fpsStatsRef?: RefObject<FpsStats>;
  /** Callback opcional a baja frecuencia con estadísticas de FPS. */
  onFpsUpdate?: (stats: FpsStats) => void;
  /** Ref opcional para renderizado determinista y grabación cuadro a cuadro (`T9.5`). */
  captureHandleRef?: RefObject<SceneCaptureHandle | null>;
  /** DPR fijo opcional (usado por `/dev/render` para evitar sobresampling innecesario). */
  fixedDpr?: number;
  /** Clase CSS opcional del contenedor del canvas. */
  className?: string;
  children: ReactNode;
}

/**
 * Escenario WebGL2 único por página (`design.md` §5.16):
 * - En pausa sin auto-rotación ni transición usa `frameloop="demand"` (0 consumo ocioso).
 * - Integra `Quality`, `SceneEnvironment` (luz local sin red) y `CameraRig` (órbita 360° + 5 presets).
 */
export function Stage({
  environment,
  cameraSpec,
  cameraPreset,
  cameraPresetTrigger = 0,
  hasCustomTerrain = false,
  isPlaying,
  reducedMotion = false,
  preserveDrawingBuffer = false,
  fpsStatsRef,
  onFpsUpdate,
  captureHandleRef,
  fixedDpr,
  className = 'h-full w-full',
  children,
}: StageProps) {
  const [dpr, setDpr] = useState<number>(fixedDpr ?? 1.5);
  const effectiveDpr = fixedDpr ?? dpr;
  const [isCameraTransitioning, setIsCameraTransitioning] = useState(false);

  const initialPose = clampCameraPoseToLimits(cameraSpec.default);
  const isAutoRotating = cameraPreset === 'auto' && !reducedMotion;
  const shouldAnimateContinuously = isPlaying || isAutoRotating || isCameraTransitioning;

  return (
    <div className={className} data-testid="studio-stage-container">
      <Canvas
        shadows="soft"
        dpr={effectiveDpr}
        frameloop={shouldAnimateContinuously ? 'always' : 'demand'}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer,
          toneMapping: AgXToneMapping,
          toneMappingExposure: 1.04,
        }}
        camera={{
          fov: initialPose.fov ?? 36,
          near: 0.04,
          far: 30,
          position: initialPose.position,
        }}
      >
        <Quality
          isPlaying={shouldAnimateContinuously}
          onDprChange={setDpr}
          {...(fpsStatsRef ? { fpsStatsRef } : {})}
          {...(onFpsUpdate ? { onFpsUpdate } : {})}
        >
          <SceneEnvironment
            environment={environment}
            hasCustomTerrain={hasCustomTerrain}
            isAnimating={shouldAnimateContinuously}
          />
          <CameraRig
            cameraSpec={cameraSpec}
            preset={cameraPreset}
            presetTrigger={cameraPresetTrigger}
            reducedMotion={reducedMotion}
            onTransitionStateChange={setIsCameraTransitioning}
          />
          <StageCaptureBridge {...(captureHandleRef ? { captureHandleRef } : {})} />
          {children}
        </Quality>
      </Canvas>
    </div>
  );
}
