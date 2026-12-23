import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Object3D } from 'three';
import {
  TempoClock,
  applyFrameToRig,
  bindNormalizedRig,
  getTempoDurationSec,
  solveExerciseFrame,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type NormalizedRigBinding,
  type SkeletonDefinition,
} from '../core';
import { getSkeletonDefinition, loadAvatarInstance, preloadAvatarModel } from './avatarLoader';
import { applyMuscleMaterialToAvatar, type AvatarMuscleMaterialController } from './MuscleMaterial';

export interface AvatarModelProps {
  /** Identificador del avatar activo ('hombre' | 'mujer'). */
  avatarId: AvatarId;
  /** Definición biomecánica completa del ejercicio. */
  definition: ExerciseDefinition;
  /** Variante activa opcional. */
  variantId?: string;
  /** Error técnico activo opcional (`faults[].id`). */
  faultId?: string;
  /** Intensidad opcional [0, 1] del error técnico. */
  faultAmount?: number;
  /** Override opcional de `ExerciseDefinition` en vivo (usado por `/dev/pose-lab`). */
  definitionOverride?: ExerciseDefinition;
  /** Instancia imperativa del reloj `TempoClock` compartida con los controles del estudio. */
  clockRef: RefObject<TempoClock>;
  /** Ref mutable donde se publica el último `FrameResult` resuelto (leído por `EquipmentModel` y puente dev). */
  frameRef: RefObject<FrameResult | null>;
  /** Ref donde `AvatarModel` registra una función para forzar evaluación inmediata en pausa (`scrub`, `±1 cuadro`). */
  forceSyncRef?: RefObject<(() => FrameResult | null) | null>;
  /** Callback liviano invocado en cada evaluación para actualizar HUD/barra/contador sin re-render global. */
  onFrameEvaluated?: (frame: FrameResult, durationSec: number, deltaRealSec?: number) => void;
  /** Notifica cuando el modelo `.glb` terminó de cargarse y enlazarse. */
  onReadyChange?: (ready: boolean, errorMessage?: string) => void;
}

interface BoundAvatarState {
  avatarId: AvatarId;
  root: Object3D;
  skeleton: SkeletonDefinition;
  rigBinding: NormalizedRigBinding;
  muscleController: AvatarMuscleMaterialController;
}

/**
 * Carga el avatar estilizado CC0 (`hombre` / `mujer`), enlaza su esqueleto VRM 1.0 con `rig.ts`
 * y `MuscleMaterial.ts`, y aplica el pipeline `solveExerciseFrame` cuadro a cuadro en `useFrame`.
 */
export function AvatarModel({
  avatarId,
  definition,
  variantId,
  faultId,
  faultAmount,
  definitionOverride,
  clockRef,
  frameRef,
  forceSyncRef,
  onFrameEvaluated,
  onReadyChange,
}: AvatarModelProps) {
  const [bound, setBound] = useState<BoundAvatarState | null>(null);
  const boundRef = useRef<BoundAvatarState | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  const activeDef = definitionOverride ?? definition;

  const evaluateAndApplyCurrentClock = useCallback((): FrameResult | null => {
    const clock = clockRef.current;
    const currentBound = boundRef.current;
    const skeleton = currentBound?.skeleton ?? getSkeletonDefinition(avatarId);
    if (!clock) return null;

    const snap = clock.getSnapshot();
    const frame = solveExerciseFrame(activeDef, skeleton, {
      clockSnapshot: snap,
      ...(variantId ? { variantId } : {}),
      ...(faultId ? { faultId } : {}),
      ...(faultAmount !== undefined ? { faultAmount } : {}),
    });

    frameRef.current = frame;

    if (currentBound) {
      applyFrameToRig(currentBound.rigBinding, frame);
      currentBound.muscleController.updateFromFrame(frame);
    }

    const durationSec = getTempoDurationSec(activeDef.tempo);
    onFrameEvaluated?.(frame, durationSec);
    invalidate();
    return frame;
  }, [
    activeDef,
    avatarId,
    clockRef,
    faultAmount,
    faultId,
    frameRef,
    invalidate,
    onFrameEvaluated,
    variantId,
  ]);

  useEffect(() => {
    if (!forceSyncRef) return;
    forceSyncRef.current = evaluateAndApplyCurrentClock;
    return () => {
      forceSyncRef.current = null;
    };
  }, [evaluateAndApplyCurrentClock, forceSyncRef]);

  useEffect(() => {
    let cancelled = false;
    onReadyChange?.(false);

    // Precargar el avatar alterno en segundo plano para cambio instantáneo Hombre <-> Mujer
    preloadAvatarModel(avatarId === 'hombre' ? 'mujer' : 'hombre');

    void loadAvatarInstance(avatarId)
      .then((loaded) => {
        if (cancelled) return;
        const muscleController = applyMuscleMaterialToAvatar(loaded.root, {
          avatarId: loaded.avatarId,
        });
        const rigBinding = bindNormalizedRig(loaded.root);
        const nextBound: BoundAvatarState = {
          avatarId: loaded.avatarId,
          root: loaded.root,
          skeleton: loaded.skeleton,
          rigBinding,
          muscleController,
        };
        boundRef.current = nextBound;
        setBound(nextBound);
        onReadyChange?.(true);
        invalidate();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err instanceof Error ? err.message : 'No se pudo cargar el modelo 3D del avatar.';
        onReadyChange?.(false, msg);
      });

    return () => {
      cancelled = true;
      if (boundRef.current) {
        boundRef.current.muscleController.dispose();
        boundRef.current = null;
      }
    };
  }, [avatarId, invalidate, onReadyChange]);

  // Re-evaluar inmediatamente cuando cambian definición, variante, error o cuando termina de cargar el rig
  useEffect(() => {
    evaluateAndApplyCurrentClock();
  }, [bound, evaluateAndApplyCurrentClock]);

  useFrame((_state, delta) => {
    const clock = clockRef.current;
    if (!clock) return;

    const currentBound = boundRef.current;
    const skeleton = currentBound?.skeleton ?? getSkeletonDefinition(avatarId);

    const clampedDelta = Math.min(0.05, delta);
    const snap = clock.isPaused() ? clock.getSnapshot() : clock.tick(clampedDelta);
    const frame = solveExerciseFrame(activeDef, skeleton, {
      clockSnapshot: snap,
      ...(variantId ? { variantId } : {}),
      ...(faultId ? { faultId } : {}),
      ...(faultAmount !== undefined ? { faultAmount } : {}),
    });

    frameRef.current = frame;

    if (currentBound) {
      applyFrameToRig(currentBound.rigBinding, frame);
      currentBound.muscleController.updateFromFrame(frame);
    }

    onFrameEvaluated?.(frame, snap.durationSec, clock.isPaused() ? 0 : clampedDelta);
  });

  if (!bound) {
    return null;
  }

  return <primitive object={bound.root} />;
}
