import { CameraControls, type CameraControls as CameraControlsImpl } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import type { ExerciseDefinition, Vec3 } from '../core/types';
import {
  CAMERA_DISTANCE_MAX,
  CAMERA_DISTANCE_MIN,
  CAMERA_MAX_POLAR_ANGLE,
  CAMERA_MIN_POLAR_ANGLE,
  resolveCameraPresetPose,
  type CameraPresetId,
} from './cameraPresets';

export interface CameraRigSyncHandle {
  setLookAtImmediate: (position: Vec3, target: Vec3) => void;
}

export interface CameraRigProps {
  /** Configuración de cámara del ejercicio activo. */
  cameraSpec: ExerciseDefinition['camera'];
  /** Preset de cámara seleccionado (`iso`, `lateral`, `frontal`, `superior`, `auto`). */
  preset: CameraPresetId;
  /** Contador incremental para re-aplicar el mismo preset tras arrastrar manualmente la órbita. */
  presetTrigger?: number;
  /** Preferencia del sistema de movimiento reducido (`prefers-reduced-motion`). */
  reducedMotion?: boolean;
  /** Notifica cuando inicia o termina una transición suave (para mantener vivo el `frameloop`). */
  onTransitionStateChange?: (transitioning: boolean) => void;
  /** Elemento DOM alternativo para eventos de puntero/rueda (usado en `<View>` de `/comparar`). */
  domElement?: HTMLElement | null;
  /** Ref opcional para aplicar sincronización inmediata desde una cámara hermana (`/comparar`). */
  syncHandleRef?: RefObject<CameraRigSyncHandle | null>;
  /** Callback emitido al mover la cámara manualmente para sincronizar vistas hermanas (`/comparar`). */
  onCameraMove?: (position: Vec3, target: Vec3) => void;
}

const TMP_POS = new Vector3();
const TMP_TARGET = new Vector3();

/**
 * Controlador de cámara orbital 360° con zoom acotado (1.2–6.0 m), bloqueo sobre el suelo
 * y transiciones suaves entre los 5 presets (`RF-EST-02`, `design.md` §5.10).
 */
export function CameraRig({
  cameraSpec,
  preset,
  presetTrigger = 0,
  reducedMotion = false,
  onTransitionStateChange,
  domElement,
  syncHandleRef,
  onCameraMove,
}: CameraRigProps) {
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  const hasAppliedInitialRef = useRef(false);
  const userDraggingRef = useRef(false);
  const isApplyingExternalRef = useRef(false);
  const invalidate = useThree((state) => state.invalidate);
  const activeThreeCamera = useThree((state) => state.camera);

  useEffect(() => {
    if (!syncHandleRef) return;
    syncHandleRef.current = {
      setLookAtImmediate(pos: Vec3, target: Vec3) {
        const controls = controlsRef.current;
        if (!controls) return;
        isApplyingExternalRef.current = true;
        void controls
          .setLookAt(pos[0], pos[1], pos[2], target[0], target[1], target[2], false)
          .finally(() => {
            isApplyingExternalRef.current = false;
            invalidate();
          });
      },
    };
    return () => {
      syncHandleRef.current = null;
    };
  }, [invalidate, syncHandleRef]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (preset === 'auto') {
      // Si es el montaje inicial en modo auto, posicionar primero en la vista 3/4 base
      if (!hasAppliedInitialRef.current) {
        const base = resolveCameraPresetPose(cameraSpec, 'iso');
        void controls.setLookAt(
          base.position[0],
          base.position[1],
          base.position[2],
          base.target[0],
          base.target[1],
          base.target[2],
          false,
        );
        hasAppliedInitialRef.current = true;
      }
      onTransitionStateChange?.(false);
      invalidate();
      return;
    }

    const pose = resolveCameraPresetPose(cameraSpec, preset);
    const activeCam = controls.camera;
    if (
      pose.fov !== undefined &&
      activeCam instanceof PerspectiveCamera &&
      activeCam.fov !== pose.fov
    ) {
      activeCam.fov = pose.fov;
      activeCam.updateProjectionMatrix();
    }

    const smooth = hasAppliedInitialRef.current && !reducedMotion;
    hasAppliedInitialRef.current = true;

    if (smooth) {
      onTransitionStateChange?.(true);
    }

    let cancelled = false;
    void controls
      .setLookAt(
        pose.position[0],
        pose.position[1],
        pose.position[2],
        pose.target[0],
        pose.target[1],
        pose.target[2],
        smooth,
      )
      .finally(() => {
        if (!cancelled) {
          onTransitionStateChange?.(false);
          invalidate();
        }
      });

    invalidate();
    return () => {
      cancelled = true;
    };
  }, [
    activeThreeCamera,
    cameraSpec,
    invalidate,
    onTransitionStateChange,
    preset,
    presetTrigger,
    reducedMotion,
  ]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (preset === 'auto' && !reducedMotion && !userDraggingRef.current) {
      controls.azimuthAngle += Math.min(0.05, delta) * 0.55;
      invalidate();
    }
  });

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      {...(domElement ? { domElement } : {})}
      minDistance={CAMERA_DISTANCE_MIN}
      maxDistance={CAMERA_DISTANCE_MAX}
      minPolarAngle={CAMERA_MIN_POLAR_ANGLE}
      maxPolarAngle={CAMERA_MAX_POLAR_ANGLE}
      smoothTime={0.28}
      draggingSmoothTime={0.1}
      onStart={() => {
        userDraggingRef.current = true;
        invalidate();
      }}
      onEnd={() => {
        userDraggingRef.current = false;
        invalidate();
      }}
      onControl={() => {
        invalidate();
        if (onCameraMove && !isApplyingExternalRef.current && controlsRef.current) {
          controlsRef.current.getPosition(TMP_POS);
          controlsRef.current.getTarget(TMP_TARGET);
          onCameraMove(
            [TMP_POS.x, TMP_POS.y, TMP_POS.z],
            [TMP_TARGET.x, TMP_TARGET.y, TMP_TARGET.z],
          );
        }
      }}
      onChange={() => {
        invalidate();
      }}
    />
  );
}
