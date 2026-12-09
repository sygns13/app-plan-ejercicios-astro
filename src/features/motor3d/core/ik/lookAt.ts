import type { SkeletonDefinition, Vec3 } from '../types';
import {
  computeForwardKinematics,
  getEffectiveParent,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import { neck as buildNeckEuler } from '../skeleton/anatomy';
import {
  WORLD_FORWARD,
  addVec3,
  clampScalar,
  eulerDegToQuat,
  invertQuat,
  lengthVec3,
  radToDeg,
  rotateVec3ByQuat,
  slerpQuat,
  subVec3,
} from '../skeleton/conventions';

export interface LookAtOptions {
  /** Fracción del giro asumida por `neck` (el resto `1 - neckShare` va a `head`, por defecto 0.45). */
  neckShare?: number;
  /** Límite total cervical+cefálico de flexión/extensión en grados (por defecto 45°, tabla §5.6). */
  maxFlexExtDeg?: number;
  /** Límite total cervical+cefálico de rotación lateral en grados (por defecto 60°, tabla §5.6). */
  maxRotDeg?: number;
  /** Peso de mezcla [0, 1] con las rotaciones FK existentes (por defecto 1). */
  weight?: number;
}

/**
 * Orienta `neck` y `head` hacia un punto mundial (`targetWorld`) o hacia el frente mundial (`'forward'`),
 * respetando los límites anatómicos cervicales y repartiendo el giro entre cuello y cabeza.
 */
export function applyLookAt(
  skeleton: SkeletonDefinition,
  fk: ForwardKinematicsResult,
  target: 'forward' | Vec3,
  options: LookAtOptions = {},
): ForwardKinematicsResult {
  const weight = clampScalar(options.weight ?? 1, 0, 1);
  if (weight <= 0) return fk;

  const neckShare = clampScalar(options.neckShare ?? 0.45, 0, 1);
  const headShare = 1 - neckShare;
  const maxFlex = options.maxFlexExtDeg ?? 45;
  const maxRot = options.maxRotDeg ?? 60;

  const headOrigin = fk.worldPositions.head;
  const targetPoint: Vec3 = target === 'forward' ? addVec3(headOrigin, [0, 0, 3]) : target;

  const deltaWorld = subVec3(targetPoint, headOrigin);
  if (lengthVec3(deltaWorld) < 1e-4) return fk;

  const neckParent = getEffectiveParent(skeleton, 'neck') ?? 'upperChest';
  const qChestWorld = fk.worldQuaternions[neckParent];
  const dirInChest = rotateVec3ByQuat(deltaWorld, invertQuat(qChestWorld));

  const horizLen = Math.hypot(dirInChest[0], dirInChest[2]);
  if (horizLen < 1e-6 && Math.abs(dirInChest[1]) < 1e-6) {
    return fk;
  }

  // En el marco de upperChest: +Z es adelante, +X es izquierda (rot > 0), -Y es abajo (flex > 0)
  const rawRotDeg = radToDeg(Math.atan2(dirInChest[0], dirInChest[2]));
  const rawFlexDeg = radToDeg(Math.atan2(-dirInChest[1], Math.max(1e-6, horizLen)));

  const totalRotDeg = clampScalar(rawRotDeg, -maxRot, maxRot);
  const totalFlexDeg = clampScalar(rawFlexDeg, -maxFlex, maxFlex);

  const qNeckTarget = eulerDegToQuat(
    buildNeckEuler({ flex: totalFlexDeg * neckShare, rot: totalRotDeg * neckShare }),
  );
  const qHeadTarget = eulerDegToQuat(
    buildNeckEuler({ flex: totalFlexDeg * headShare, rot: totalRotDeg * headShare }),
  );

  const qNeckFinal =
    weight < 1 ? slerpQuat(fk.localQuaternions.neck, qNeckTarget, weight) : qNeckTarget;
  const qHeadFinal =
    weight < 1 ? slerpQuat(fk.localQuaternions.head, qHeadTarget, weight) : qHeadTarget;

  return computeForwardKinematics(skeleton, fk.worldPositions.hips, fk.localQuaternions.hips, {
    ...fk.localQuaternions,
    neck: qNeckFinal,
    head: qHeadFinal,
  });
}

export function getHeadGazeDirection(fk: ForwardKinematicsResult): Vec3 {
  return rotateVec3ByQuat(WORLD_FORWARD, fk.worldQuaternions.head);
}
