import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GripFrame, HumanBone, Quat, Side, SkeletonDefinition, Vec3 } from '../types';
import { computeForwardKinematics, type ForwardKinematicsResult } from '../skeleton/canonical';
import { decomposeSwingTwist } from '../limits/clamp';
import { ANATOMICAL_LIMITS } from '../limits/table';
import {
  WORLD_DOWN,
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
  clampScalar,
  crossVec3,
  dotVec3,
  invertQuat,
  lengthVec3,
  multiplyQuats,
  normalizeVec3,
  normalizeZero,
  quatFromAxisAngleDeg,
  scaleVec3,
  slerpQuat,
  subVec3,
} from '../skeleton/conventions';

function quatFromBasis(xAxis: Vec3, yAxis: Vec3, zAxis: Vec3): Quat {
  const m = new Matrix4().makeBasis(
    new Vector3(xAxis[0], xAxis[1], xAxis[2]),
    new Vector3(yAxis[0], yAxis[1], yAxis[2]),
    new Vector3(zAxis[0], zAxis[1], zAxis[2]),
  );
  const q = new Quaternion().setFromRotationMatrix(m).normalize();
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

export interface HandAlignOptions {
  /** Peso de mezcla [0, 1] (por defecto 1). */
  weight?: number;
}

/**
 * Alinea `leftHand` o `rightHand` al marco de un agarre (`GripFrame`):
 * - En el marco normalizado T-pose de ambas manos:
 *   - `local -Y` es la dirección hacia donde mira la palma (`palmDirection`).
 *   - `local +Z` es el eje del mango hacia el lado radial (pulgar).
 *   - `local +X` es `localY × localZ` (apunta hacia los dedos en mano izq y hacia la muñeca en mano der).
 * Se elige automáticamente el signo de `±grip.axis` que mantiene la muñeca sin torsión invertida (> 90°)
 * respecto al eje longitudinal actual del antebrazo.
 */
export function applyHandGripAlign(
  skeleton: SkeletonDefinition,
  side: Side,
  fk: ForwardKinematicsResult,
  grip: Pick<GripFrame, 'axis' | 'palmDirection'>,
  options: HandAlignOptions = {},
): ForwardKinematicsResult {
  const weight = clampScalar(options.weight ?? 1, 0, 1);
  if (weight <= 0) return fk;

  const lowerArmBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
  const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';

  const palmDir = normalizeVec3(grip.palmDirection, WORLD_DOWN);
  const localY = scaleVec3(palmDir, -1); // dorso de la mano = -palmDirection

  // Ortogonalizar eje del mango respecto a la normal palmar
  const rawAxis = normalizeVec3(grip.axis, WORLD_LEFT);
  let orthoAxis = subVec3(rawAxis, scaleVec3(localY, dotVec3(rawAxis, localY)));
  if (lengthVec3(orthoAxis) < 1e-6) {
    orthoAxis = crossVec3(WORLD_FORWARD, localY);
  }
  const axisUnit = normalizeVec3(orthoAxis, WORLD_FORWARD);

  // Evaluar ambos sentidos (+axisUnit vs -axisUnit) para elegir el que alinea los dedos
  // con la prolongación natural del antebrazo (evitando hiperflexión de muñeca de 180°)
  const forearmDir = normalizeVec3(
    subVec3(fk.worldPositions[handBone], fk.worldPositions[lowerArmBone]),
    side === 'left' ? WORLD_LEFT : [-1, 0, 0],
  );
  // En mano izq los dedos son +localX; en mano der los dedos son -localX
  const fingerLocalSign = side === 'left' ? 1 : -1;

  const candXPos = normalizeVec3(crossVec3(localY, axisUnit));
  const fingersWithPosAxis = scaleVec3(candXPos, fingerLocalSign);
  const usePositiveAxis = dotVec3(fingersWithPosAxis, forearmDir) >= 0;

  const localZ = usePositiveAxis ? axisUnit : scaleVec3(axisUnit, -1);
  const localX = normalizeVec3(crossVec3(localY, localZ));
  const cleanZ = normalizeVec3(crossVec3(localX, localY));

  const qHandWorldTarget = quatFromBasis(localX, localY, cleanZ);
  const qUpperArmWorld = fk.worldQuaternions[side === 'left' ? 'leftUpperArm' : 'rightUpperArm'];
  const qLowerArmWorld = fk.worldQuaternions[lowerArmBone];
  const qRelToForearm = multiplyQuats(invertQuat(qLowerArmWorld), qHandWorldTarget);

  // Anatómicamente la pronosupinación ocurre en el antebrazo (`lowerArm`, eje X) y no en la muñeca (`hand`).
  // Como `hand.localOffset` yace sobre el eje X de `lowerArm`, transferir `twist` al antebrazo no altera
  // la posición mundial de la muñeca y mantiene `hand.twist` cerca de 0°.
  const st = decomposeSwingTwist(qRelToForearm, WORLD_LEFT);
  const currentForearmSt = decomposeSwingTwist(fk.localQuaternions[lowerArmBone], WORLD_LEFT);
  const desiredPronDeg = currentForearmSt.twistDeg + st.twistDeg;
  const clampedPronDeg = clampScalar(
    desiredPronDeg,
    ANATOMICAL_LIMITS.elbow.pronation.min,
    ANATOMICAL_LIMITS.elbow.pronation.max,
  );

  const qLowerArmTarget = multiplyQuats(
    currentForearmSt.swing,
    quatFromAxisAngleDeg(WORLD_LEFT, clampedPronDeg),
  );
  const qLowerArmBlended =
    weight < 1
      ? slerpQuat(fk.localQuaternions[lowerArmBone], qLowerArmTarget, weight)
      : qLowerArmTarget;

  const qLowerArmWorldUpdated = multiplyQuats(qUpperArmWorld, qLowerArmBlended);
  const qHandLocalTarget = multiplyQuats(invertQuat(qLowerArmWorldUpdated), qHandWorldTarget);
  const qHandLocalBlended =
    weight < 1
      ? slerpQuat(fk.localQuaternions[handBone], qHandLocalTarget, weight)
      : qHandLocalTarget;

  return computeForwardKinematics(skeleton, fk.worldPositions.hips, fk.localQuaternions.hips, {
    ...fk.localQuaternions,
    [lowerArmBone]: qLowerArmBlended,
    [handBone]: qHandLocalBlended,
  });
}

/**
 * Alinea la palma de la mano plana contra una superficie (suelo en flexiones o pared en estiramientos),
 * orientando la normal palmar hacia `-surfaceNormal` y manteniendo la dirección actual de los dedos
 * proyectada sobre la superficie.
 */
export function applyHandSurfaceAlign(
  skeleton: SkeletonDefinition,
  side: Side,
  fk: ForwardKinematicsResult,
  surfaceNormal: Vec3 = WORLD_UP,
  fingerDirectionHint?: Vec3,
  options: HandAlignOptions = {},
): ForwardKinematicsResult {
  const lowerArmBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
  const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';
  const n = normalizeVec3(surfaceNormal, WORLD_UP);
  const palmDirection = scaleVec3(n, -1); // la palma mira contra la superficie

  // Por defecto alinear la dirección longitudinal de los dedos con la proyección del antebrazo
  // (o hacia arriba en paredes verticales / adelante en suelo horizontal) para evitar desviación cubital/radial.
  const forearmDir = normalizeVec3(
    subVec3(fk.worldPositions[handBone], fk.worldPositions[lowerArmBone]),
    Math.abs(n[1]) > 0.7 ? WORLD_FORWARD : WORLD_UP,
  );
  const defaultHint =
    Math.abs(dotVec3(forearmDir, n)) < 0.92
      ? forearmDir
      : Math.abs(n[1]) > 0.7
        ? WORLD_FORWARD
        : WORLD_UP;
  const currentFingerDir = fingerDirectionHint ?? defaultHint;

  let fingerOnPlane = subVec3(currentFingerDir, scaleVec3(n, dotVec3(currentFingerDir, n)));
  if (lengthVec3(fingerOnPlane) < 1e-6) {
    fingerOnPlane = subVec3(WORLD_FORWARD, scaleVec3(n, dotVec3(WORLD_FORWARD, n)));
  }
  const fDir = normalizeVec3(fingerOnPlane, WORLD_FORWARD);

  // Para mano izq: localX = fDir, localY = n => localZ = fDir × n
  // Para mano der: localX = -fDir, localY = n => localZ = (-fDir) × n
  const localX = side === 'left' ? fDir : scaleVec3(fDir, -1);
  const thumbAxis = normalizeVec3(crossVec3(localX, n), WORLD_LEFT);

  return applyHandGripAlign(skeleton, side, fk, { axis: thumbAxis, palmDirection }, options);
}
