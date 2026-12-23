import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import {
  TempoClock,
  applyFrameToRig,
  bindNormalizedRig,
  solveExerciseFrame,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type NormalizedRigBinding,
  type SkeletonDefinition,
} from '../core';
import { getSkeletonDefinition, loadAvatarInstance } from './avatarLoader';
import { createGhostSilhouetteMaterial } from './MuscleMaterial';

export interface GhostAvatarProps {
  /** Identificador del avatar ('hombre' | 'mujer'). */
  avatarId: AvatarId;
  /** Definición biomecánica del ejercicio (se resuelve SIN fault para mostrar la técnica correcta). */
  definition: ExerciseDefinition;
  /** Variante activa opcional. */
  variantId?: string;
  /** Reloj compartido con `AvatarModel` (solo lectura: `AvatarModel` es quien avanza el reloj). */
  clockRef: RefObject<TempoClock>;
  /** Ref opcional para publicar el último `FrameResult` de la técnica correcta. */
  ghostFrameRef?: RefObject<FrameResult | null>;
  /** Ref opcional donde se registra la función de sincronización inmediata (pausa, scrub, grabación). */
  forceSyncRef?: RefObject<(() => FrameResult | null) | null>;
  /** Opacidad de la silueta fantasma (por defecto `0.25`, según `design.md` §5.8). */
  opacity?: number;
  /** Color de la silueta fantasma (por defecto turquesa claro `#5EEAD4`). */
  colorHex?: string;
  /** Notifica cuando el modelo fantasma está listo en escena. */
  onReadyChange?: (ready: boolean) => void;
}

interface BoundGhostState {
  avatarId: AvatarId;
  root: Object3D;
  skeleton: SkeletonDefinition;
  rigBinding: NormalizedRigBinding;
  material: MeshStandardMaterial;
}

/**
 * Silueta fantasma translúcida de la técnica correcta (`RF-AVZ-01`, `design.md` §5.8):
 * renderiza una segunda instancia clonada del avatar (`SkeletonUtils.clone`) con material
 * translúcido (`opacity: 0.25`, `depthWrite: false`) animada por el solver sin `faultId`
 * en sincronía exacta con `AvatarModel`.
 */
export function GhostAvatar({
  avatarId,
  definition,
  variantId,
  clockRef,
  ghostFrameRef,
  forceSyncRef,
  opacity = 0.25,
  colorHex = '#5EEAD4',
  onReadyChange,
}: GhostAvatarProps) {
  const [bound, setBound] = useState<BoundGhostState | null>(null);
  const boundRef = useRef<BoundGhostState | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  const evaluateGhost = useCallback((): FrameResult | null => {
    const clock = clockRef.current;
    const currentBound = boundRef.current;
    const skeleton = currentBound?.skeleton ?? getSkeletonDefinition(avatarId);
    if (!clock) return null;

    const snap = clock.getSnapshot();
    const frame = solveExerciseFrame(definition, skeleton, {
      clockSnapshot: snap,
      ...(variantId ? { variantId } : {}),
    });

    if (ghostFrameRef) {
      ghostFrameRef.current = frame;
    }

    if (currentBound) {
      applyFrameToRig(currentBound.rigBinding, frame);
    }

    invalidate();
    return frame;
  }, [avatarId, clockRef, definition, ghostFrameRef, invalidate, variantId]);

  useEffect(() => {
    if (!forceSyncRef) return;
    forceSyncRef.current = evaluateGhost;
    return () => {
      forceSyncRef.current = null;
    };
  }, [evaluateGhost, forceSyncRef]);

  useEffect(() => {
    let cancelled = false;
    onReadyChange?.(false);

    void loadAvatarInstance(avatarId)
      .then((loaded) => {
        if (cancelled) return;
        const ghostMat = createGhostSilhouetteMaterial(colorHex, opacity);
        loaded.root.traverse((obj) => {
          if (obj instanceof Mesh) {
            obj.material = ghostMat;
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.renderOrder = 2;
            obj.frustumCulled = false;
          }
        });

        const rigBinding = bindNormalizedRig(loaded.root);
        const nextBound: BoundGhostState = {
          avatarId: loaded.avatarId,
          root: loaded.root,
          skeleton: loaded.skeleton,
          rigBinding,
          material: ghostMat,
        };
        boundRef.current = nextBound;
        setBound(nextBound);
        onReadyChange?.(true);
        invalidate();
      })
      .catch(() => {
        if (!cancelled) {
          onReadyChange?.(false);
        }
      });

    return () => {
      cancelled = true;
      if (boundRef.current) {
        boundRef.current.material.dispose();
        boundRef.current = null;
      }
      if (ghostFrameRef) {
        ghostFrameRef.current = null;
      }
    };
  }, [avatarId, colorHex, ghostFrameRef, invalidate, onReadyChange, opacity]);

  useEffect(() => {
    evaluateGhost();
  }, [bound, evaluateGhost]);

  useFrame(() => {
    const clock = clockRef.current;
    const currentBound = boundRef.current;
    if (!clock || !currentBound) return;

    const snap = clock.getSnapshot();
    const frame = solveExerciseFrame(definition, currentBound.skeleton, {
      clockSnapshot: snap,
      ...(variantId ? { variantId } : {}),
    });

    if (ghostFrameRef) {
      ghostFrameRef.current = frame;
    }
    applyFrameToRig(currentBound.rigBinding, frame);
  });

  if (!bound) {
    return null;
  }

  return <primitive object={bound.root} />;
}
