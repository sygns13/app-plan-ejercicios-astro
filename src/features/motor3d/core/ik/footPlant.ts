import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HumanBone, Quat, Side, SkeletonDefinition, Vec3 } from '../types';
import { computeForwardKinematics, type ForwardKinematicsResult } from '../skeleton/canonical';
import {
  WORLD_FORWARD,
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
  rotateVec3ByQuat,
  scaleVec3,
  slerpQuat,
  subVec3,
  WORLD_LEFT,
} from '../skeleton/conventions';

export interface FootPlantOptions {
  /** Normal unitaria de la superficie de apoyo en espacio mundo (por defecto [0, 1, 0]). */
  surfaceNormal?: Vec3;
  /** Dirección frontal deseada opcional en mundo; si se omite, proyecta la dirección actual del pie. */
  headingHint?: Vec3;
  /** Elevación del talón (flexión plantar sobre el antepié en grados, 0 = pie plano). */
  heelLiftDeg?: number;
  /** Peso de mezcla [0, 1] (por defecto 1). */
  weight?: number;
  /** Altura de la superficie bajo el antepié para activar extensión automática de dedos si el talón sube. */
  groundYAtToes?: number;
}

function quatFromBasis(xAxis: Vec3, yAxis: Vec3, zAxis: Vec3): Quat {
  const m = new Matrix4().makeBasis(
    new Vector3(xAxis[0], xAxis[1], xAxis[2]),
    new Vector3(yAxis[0], yAxis[1], yAxis[2]),
    new Vector3(zAxis[0], zAxis[1], zAxis[2]),
  );
  const q = new Quaternion().setFromRotationMatrix(m).normalize();
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

/**
 * Alinea el pie (`leftFoot` / `rightFoot`) a la normal del suelo o pendiente
 * conservando su orientación horizontal (heading), y flexiona/extiende los dedos
 * del pie (`leftToes` / `rightToes`, 0–60°) cuando el talón se eleva al despegar.
 */
export function applyFootPlant(
  skeleton: SkeletonDefinition,
  side: Side,
  fk: ForwardKinematicsResult,
  options: FootPlantOptions = {},
): ForwardKinematicsResult {
  const weight = clampScalar(options.weight ?? 1, 0, 1);
  if (weight <= 0) return fk;

  const lowerLegBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
  const footBone: HumanBone = side === 'left' ? 'leftFoot' : 'rightFoot';
  const toesBone: HumanBone = side === 'left' ? 'leftToes' : 'rightToes';

  const up = normalizeVec3(options.surfaceNormal ?? WORLD_UP, WORLD_UP);
  const currentFootForward =
    options.headingHint ?? rotateVec3ByQuat(WORLD_FORWARD, fk.worldQuaternions[footBone]);

  // Proyectar dirección frontal sobre el plano tangente a la superficie
  let fwdOnPlane = subVec3(currentFootForward, scaleVec3(up, dotVec3(currentFootForward, up)));
  if (lengthVec3(fwdOnPlane) < 1e-6) {
    fwdOnPlane = subVec3(WORLD_FORWARD, scaleVec3(up, dotVec3(WORLD_FORWARD, up)));
  }
  const fwd = normalizeVec3(fwdOnPlane, WORLD_FORWARD);
  const left = normalizeVec3(crossVec3(up, fwd), WORLD_LEFT);
  const orthoFwd = normalizeVec3(crossVec3(left, up), WORLD_FORWARD);

  let qFootWorldTarget = quatFromBasis(left, up, orthoFwd);

  // Si hay despegue de talón (elevación de talones, zancadas, planchas o running), inclinar el pie respecto al suelo
  let heelLiftDeg = options.heelLiftDeg !== undefined ? clampScalar(options.heelLiftDeg, 0, 85) : 0;
  if (options.heelLiftDeg === undefined && options.groundYAtToes !== undefined) {
    const ankleY = fk.worldPositions[footBone][1];
    const restAnkleY =
      -(skeleton.bones[toesBone]?.localOffset[1] ?? -0.055) +
      (skeleton.bones[toesBone]?.radius ?? 0.015);
    const extraLift = ankleY - (options.groundYAtToes + restAnkleY);
    const footLen = Math.max(0.08, skeleton.bones[toesBone]?.localOffset[2] ?? 0.13);
    if (extraLift > 0.005) {
      heelLiftDeg = clampScalar(
        (Math.asin(clampScalar(extraLift / footLen, 0, 0.85)) * 180) / Math.PI,
        0,
        50,
      );
    }
  }

  if (heelLiftDeg > 0) {
    // Flexión plantar: Rx(+heelLiftDeg) en el marco local del pie plantado
    const qPlantar = quatFromAxisAngleDeg(WORLD_LEFT, heelLiftDeg);
    qFootWorldTarget = multiplyQuats(qFootWorldTarget, qPlantar);
  }

  const qLowerLegWorld = fk.worldQuaternions[lowerLegBone];
  const qFootLocalTarget = multiplyQuats(invertQuat(qLowerLegWorld), qFootWorldTarget);
  const qFootLocalBlended =
    weight < 1
      ? slerpQuat(fk.localQuaternions[footBone], qFootLocalTarget, weight)
      : qFootLocalTarget;

  // Extensión compensatoria de los dedos del pie (0–60°, tabla §5.6) para mantenerlos apoyados al despegar
  const toeExtensionDeg = clampScalar(heelLiftDeg, 0, 60);
  const qToesLocalTarget = quatFromAxisAngleDeg(WORLD_LEFT, -toeExtensionDeg);
  const qToesLocalBlended =
    weight < 1
      ? slerpQuat(fk.localQuaternions[toesBone], qToesLocalTarget, weight)
      : qToesLocalTarget;

  return computeForwardKinematics(skeleton, fk.worldPositions.hips, fk.localQuaternions.hips, {
    ...fk.localQuaternions,
    [footBone]: qFootLocalBlended,
    [toesBone]: qToesLocalBlended,
  });
}
