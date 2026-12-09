import { Euler, Quaternion, Vector3 } from 'three';
import type { EulerDeg, Quat, Side, Vec3 } from '../types';

/**
 * Convenciones espaciales del motor 3D (design.md §5.1):
 * - Sistema dextrógiro (mano derecha), unidades en metros:
 *   +X = izquierda anatómica del avatar
 *   +Y = arriba (suelo en Y = 0)
 *   +Z = frente hacia donde mira el avatar (+X × +Y = +Z)
 * - Marco normalizado T-pose:
 *   En reposo T-pose, todo hueso tiene rotación mundial identidad [0, 0, 0] ([0, 0, 0, 1]).
 *   Las rotaciones locales Euler usan orden intrínseco 'XYZ' en grados.
 * - Ley de simetría sagital (reflexión respecto al plano X = 0, matriz M = diag(-1, 1, 1)):
 *   - Vector: [x, y, z] -> [-x, y, z]
 *   - Rotación Euler 'XYZ': M·(Rx·Ry·Rz)·M = Rx(rx)·Ry(-ry)·Rz(-rz) -> [rx, -ry, -rz]
 *   - Cuaternión: [qx, qy, qz, qw] -> [qx, -qy, -qz, qw]
 */

export const WORLD_LEFT: Vec3 = [1, 0, 0];
export const WORLD_RIGHT: Vec3 = [-1, 0, 0];
export const WORLD_UP: Vec3 = [0, 1, 0];
export const WORLD_DOWN: Vec3 = [0, -1, 0];
export const WORLD_FORWARD: Vec3 = [0, 0, 1];
export const WORLD_BACK: Vec3 = [0, 0, -1];

export const IDENTITY_EULER: EulerDeg = [0, 0, 0];
export const IDENTITY_QUAT: Quat = [0, 0, 0, 1];
export const DEFAULT_ROOT_POS_H: Vec3 = [0, 1, 0];

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function normalizeZero(n: number): number {
  return Object.is(n, -0) || Math.abs(n) < 1e-12 ? 0 : n;
}

export function degToRad(deg: number): number {
  return deg * DEG2RAD;
}

export function radToDeg(rad: number): number {
  return rad * RAD2DEG;
}

export function sideSign(side: Side): 1 | -1 {
  return side === 'left' ? 1 : -1;
}

export function oppositeSide(side: Side): Side {
  return side === 'left' ? 'right' : 'left';
}

export function clampScalar(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return [normalizeZero(v[0] * s), normalizeZero(v[1] * s), normalizeZero(v[2] * s)];
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function lengthVec3(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function distanceVec3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function normalizeVec3(v: Vec3, fallback: Vec3 = WORLD_UP): Vec3 {
  const len = lengthVec3(v);
  if (len < 1e-9) return [...fallback];
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function eulerDegToQuat(eulerDeg: EulerDeg): Quat {
  const e = new Euler(degToRad(eulerDeg[0]), degToRad(eulerDeg[1]), degToRad(eulerDeg[2]), 'XYZ');
  const q = new Quaternion().setFromEuler(e);
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

export function quatToEulerDeg(quat: Quat): EulerDeg {
  const q = new Quaternion(quat[0], quat[1], quat[2], quat[3]).normalize();
  const e = new Euler().setFromQuaternion(q, 'XYZ');
  return [normalizeZero(radToDeg(e.x)), normalizeZero(radToDeg(e.y)), normalizeZero(radToDeg(e.z))];
}

export function normalizeQuat(quat: Quat): Quat {
  const q = new Quaternion(quat[0], quat[1], quat[2], quat[3]);
  if (q.lengthSq() < 1e-12) return [...IDENTITY_QUAT];
  q.normalize();
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

export function multiplyQuats(a: Quat, b: Quat): Quat {
  const qa = new Quaternion(a[0], a[1], a[2], a[3]);
  const qb = new Quaternion(b[0], b[1], b[2], b[3]);
  qa.multiply(qb);
  qa.normalize();
  return [normalizeZero(qa.x), normalizeZero(qa.y), normalizeZero(qa.z), normalizeZero(qa.w)];
}

export function invertQuat(q: Quat): Quat {
  const qq = new Quaternion(q[0], q[1], q[2], q[3]).normalize().invert();
  return [normalizeZero(qq.x), normalizeZero(qq.y), normalizeZero(qq.z), normalizeZero(qq.w)];
}

export function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  const qa = new Quaternion(a[0], a[1], a[2], a[3]).normalize();
  const qb = new Quaternion(b[0], b[1], b[2], b[3]).normalize();
  qa.slerp(qb, clampScalar(t, 0, 1));
  qa.normalize();
  return [normalizeZero(qa.x), normalizeZero(qa.y), normalizeZero(qa.z), normalizeZero(qa.w)];
}

export function quatAngleDeg(a: Quat, b: Quat): number {
  const qa = normalizeQuat(a);
  const qb = normalizeQuat(b);
  const sign = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0 ? -1 : 1;
  const dx = qa[0] - sign * qb[0];
  const dy = qa[1] - sign * qb[1];
  const dz = qa[2] - sign * qb[2];
  const dw = qa[3] - sign * qb[3];
  const sx = qa[0] + sign * qb[0];
  const sy = qa[1] + sign * qb[1];
  const sz = qa[2] + sign * qb[2];
  const sw = qa[3] + sign * qb[3];
  return radToDeg(2 * Math.atan2(Math.hypot(dx, dy, dz, dw), Math.hypot(sx, sy, sz, sw)));
}

export function rotateVec3ByQuat(v: Vec3, q: Quat): Vec3 {
  const vec = new Vector3(v[0], v[1], v[2]);
  vec.applyQuaternion(new Quaternion(q[0], q[1], q[2], q[3]));
  return [normalizeZero(vec.x), normalizeZero(vec.y), normalizeZero(vec.z)];
}

export function quatFromAxisAngleDeg(axis: Vec3, angleDeg: number): Quat {
  const n = normalizeVec3(axis);
  const q = new Quaternion().setFromAxisAngle(new Vector3(n[0], n[1], n[2]), degToRad(angleDeg));
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

export function quatFromUnitVectors(from: Vec3, to: Vec3): Quat {
  const f = normalizeVec3(from);
  const t = normalizeVec3(to);
  const q = new Quaternion().setFromUnitVectors(
    new Vector3(f[0], f[1], f[2]),
    new Vector3(t[0], t[1], t[2]),
  );
  return [normalizeZero(q.x), normalizeZero(q.y), normalizeZero(q.z), normalizeZero(q.w)];
}

export function mirrorVec3Sagittal(v: Vec3): Vec3 {
  return [normalizeZero(-v[0]), normalizeZero(v[1]), normalizeZero(v[2])];
}

export function mirrorEulerDegSagittal(euler: EulerDeg): EulerDeg {
  return [normalizeZero(euler[0]), normalizeZero(-euler[1]), normalizeZero(-euler[2])];
}

export function mirrorQuatSagittal(q: Quat): Quat {
  return [normalizeZero(q[0]), normalizeZero(-q[1]), normalizeZero(-q[2]), normalizeZero(q[3])];
}
