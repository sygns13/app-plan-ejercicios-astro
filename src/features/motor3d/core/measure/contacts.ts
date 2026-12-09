import type { ContactState, FrameResult, HumanBone, SkeletonDefinition, Vec3 } from '../types';
import {
  ARTICULATED_BONES,
  HUMAN_BONES,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import { WORLD_UP, distanceVec3, dotVec3, normalizeVec3, subVec3 } from '../skeleton/conventions';

export interface GroundPlaneSpec {
  /** Punto de origen en la superficie del suelo/colchoneta/pendiente (por defecto [0, 0, 0]). */
  origin?: Vec3;
  /** Normal unitaria que apunta hacia arriba de la superficie (por defecto [0, 1, 0]). */
  normal?: Vec3;
}

/**
 * Calcula la holgura de cada hueso respecto al plano del suelo (o terreno con pendiente),
 * descontando el radio superficial de las extremidades de contacto distal (pies, dedos, manos, rodillas, codos)
 * cuando se solicita `useContactRadius`, o midiendo desde el centro articular.
 */
export function computeSkeletonContacts(
  skeleton: SkeletonDefinition,
  fk: ForwardKinematicsResult,
  ground: GroundPlaneSpec = {},
): { contacts: Record<HumanBone, ContactState>; minGroundClearanceMeters: number } {
  const origin = ground.origin ?? [0, 0, 0];
  const normal = normalizeVec3(ground.normal ?? WORLD_UP, WORLD_UP);

  const contacts = {} as Record<HumanBone, ContactState>;
  let minClearance = Number.POSITIVE_INFINITY;

  const articulatedSet = new Set<HumanBone>(ARTICULATED_BONES);

  for (const bone of HUMAN_BONES) {
    const pos = fk.worldPositions[bone];
    const signedHeight = dotVec3(subVec3(pos, origin), normal);
    // Para los dedos del pie (`leftToes`/`rightToes`), su radio plantar marca la suela exacta (Y = 0 en reposo)
    const plantarRadius =
      bone === 'leftToes' || bone === 'rightToes' ? (skeleton.bones[bone]?.radius ?? 0) : 0;
    const clearance = signedHeight - plantarRadius;

    contacts[bone] = {
      bone,
      worldPosition: pos,
      groundClearanceMeters: clearance,
    };

    if (articulatedSet.has(bone) && clearance < minClearance) {
      minClearance = clearance;
    }
  }

  return {
    contacts,
    minGroundClearanceMeters: Number.isFinite(minClearance) ? minClearance : 0,
  };
}

/**
 * Mide el deslizamiento máximo (en centímetros) de un hueso de apoyo durante una secuencia de cuadros,
 * opcionalmente acotado a la ventana temporal `during = [uStart, uEnd]`.
 * Devuelve la máxima desviación respecto a la posición inicial de la ventana (o 0 si hay < 2 muestras).
 */
export function measureMaxContactSlideCm(
  frames: readonly Pick<FrameResult, 'u' | 'boneWorldPositions' | 'mirrored'>[],
  bone: HumanBone,
  during?: [number, number],
): number {
  const windowFrames = frames.filter((f) => {
    if (f.mirrored) return false;
    if (!during) return true;
    return f.u >= during[0] && f.u <= during[1];
  });

  if (windowFrames.length < 2) return 0;

  const anchor = windowFrames[0]!.boneWorldPositions[bone];
  let maxSlideMeters = 0;
  for (let i = 1; i < windowFrames.length; i++) {
    const d = distanceVec3(anchor, windowFrames[i]!.boneWorldPositions[bone]);
    if (d > maxSlideMeters) {
      maxSlideMeters = d;
    }
  }
  return maxSlideMeters * 100;
}
