import {
  clampScalar,
  distanceVec3,
  dotVec3,
  normalizeVec3,
  rotateVec3ByQuat,
  subVec3,
  type FrameResult,
  type HumanBone,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';

/**
 * Métricas geométricas de reposo extraídas del esqueleto activo (`hombre` o `mujer`)
 * para garantizar proporciones realistas y contactos exactos en ambos avatares.
 */
export interface SkeletonMetrics {
  hipHeight: number;
  hipHalfWidth: number;
  shoulderHalfWidth: number;
  restAnkleY: number;
  footLength: number;
  toesRadius: number;
  thighLength: number;
  shinLength: number;
  upperArmLength: number;
  forearmLength: number;
}

export function getSkeletonMetrics(s: SolveState): SkeletonMetrics {
  const sk = s.skeleton;
  const H = s.hipHeight;
  const hipHalfWidth = sk?.bones.leftUpperLeg
    ? Math.abs(sk.bones.leftUpperLeg.localOffset[0])
    : 0.115 * H;
  const shoulderHalfWidth =
    sk?.bones.leftShoulder && sk?.bones.leftUpperArm
      ? Math.abs(sk.bones.leftShoulder.localOffset[0] + sk.bones.leftUpperArm.localOffset[0])
      : 0.2 * H;
  const toesDef = sk?.bones.leftToes;
  const toesRadius = toesDef?.radius ?? 0.022;
  const restAnkleY = toesDef ? -toesDef.localOffset[1] + toesRadius : 0.095 * H;
  const footLength = toesDef ? Math.abs(toesDef.localOffset[2]) : 0.13;
  const thighLength = sk?.bones.leftLowerLeg
    ? Math.abs(sk.bones.leftLowerLeg.localOffset[1])
    : 0.44 * H;
  const shinLength = sk?.bones.leftFoot ? Math.abs(sk.bones.leftFoot.localOffset[1]) : 0.47 * H;
  const upperArmLength = sk?.bones.leftLowerArm
    ? Math.abs(sk.bones.leftLowerArm.localOffset[0])
    : 0.26 * H;
  const forearmLength = sk?.bones.leftHand ? Math.abs(sk.bones.leftHand.localOffset[0]) : 0.26 * H;

  return {
    hipHeight: H,
    hipHalfWidth,
    shoulderHalfWidth,
    restAnkleY,
    footLength,
    toesRadius,
    thighLength,
    shinLength,
    upperArmLength,
    forearmLength,
  };
}

/**
 * Desvío lateral (en cm) de la rodilla respecto al plano vertical definido por cadera y 2.º–3.º dedo.
 */
export function measureKneeLateralDeviationFromToeAxisCm(
  hipPos: Vec3,
  kneePos: Vec3,
  toePos: Vec3,
): number {
  const dx = toePos[0] - hipPos[0];
  const dz = toePos[2] - hipPos[2];
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return 0;
  const nx = -dz / len;
  const nz = dx / len;
  return Math.abs((kneePos[0] - hipPos[0]) * nx + (kneePos[2] - hipPos[2]) * nz) * 100;
}

/**
 * Ángulo de desviación respecto a la línea recta (0° = perfectamente colineales A–B–C).
 * Mide el ángulo entre los vectores (B - A) y (C - B).
 */
export function measureThreePointDeviationDeg(a: Vec3, b: Vec3, c: Vec3): number {
  const v1 = normalizeVec3(subVec3(b, a));
  const v2 = normalizeVec3(subVec3(c, b));
  const cos = clampScalar(dotVec3(v1, v2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Ángulo (grados) entre un segmento 3D (end - start) y un eje unitario de referencia.
 */
export function measureSegmentAngleToAxisDeg(start: Vec3, end: Vec3, axis: Vec3): number {
  const dir = normalizeVec3(subVec3(end, start));
  const ref = normalizeVec3(axis);
  const cos = clampScalar(dotVec3(dir, ref), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Distancia mínima horizontal/3D desde un punto a un segmento finito [a, b] en centímetros.
 */
export function distancePointToSegmentCm(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = subVec3(b, a);
  const lenSq = dotVec3(ab, ab);
  if (lenSq < 1e-9) return distanceVec3(p, a) * 100;
  const t = clampScalar(dotVec3(subVec3(p, a), ab) / lenSq, 0, 1);
  const proj: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
  return distanceVec3(p, proj) * 100;
}

/**
 * Calcula la inclinación en grados del eje local especificado del equipo respecto a la vertical (+Y).
 */
export function measureEquipmentTiltFromVerticalDeg(
  frame: FrameResult,
  equipmentId: string,
  localAxis: Vec3 = [0, 1, 0],
): number {
  const eq = frame.equipment[equipmentId];
  if (!eq) return 999;
  const axisWorld = rotateVec3ByQuat(localAxis, eq.quaternion);
  const cos = clampScalar(Math.abs(axisWorld[1]), 0, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Devuelve el punto medio entre dos huesos de un cuadro.
 */
export function midpointBones(frame: FrameResult, a: HumanBone, b: HumanBone): Vec3 {
  const pa = frame.boneWorldPositions[a];
  const pb = frame.boneWorldPositions[b];
  return [(pa[0] + pb[0]) * 0.5, (pa[1] + pb[1]) * 0.5, (pa[2] + pb[2]) * 0.5];
}

/**
 * Devuelve el hueso de un lado para parejas frecuentes.
 */
export function sideBone(
  side: Side,
  part: 'UpperLeg' | 'LowerLeg' | 'Foot' | 'Toes' | 'Shoulder' | 'UpperArm' | 'LowerArm' | 'Hand',
): HumanBone {
  return `${side}${part}` as HumanBone;
}
