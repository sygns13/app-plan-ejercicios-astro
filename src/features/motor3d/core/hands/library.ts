import type { EulerDeg, HandPoseId, HumanBone, Quat, Side } from '../types';
import { getFingerBones, type FingerName } from '../skeleton/canonical';
import {
  WORLD_FORWARD,
  WORLD_UP,
  multiplyQuats,
  quatFromAxisAngleDeg,
  quatToEulerDeg,
  sideSign,
} from '../skeleton/conventions';

/** Diámetros estándar de mangos en metros (design.md §5.7). */
export const HANDLE_DIAMETERS_METERS = {
  dumbbell: 0.032, // 32 mm
  barbell: 0.028, // 28 mm
  ezbar: 0.028, // 28 mm (con ángulo en el tramo de agarre)
  abwheel: 0.03, // 30 mm
} as const;

export interface LongFingerSpec {
  mcp: number;
  pip: number;
  dip: number;
  /** Separación radial (+) / cubital (-) en grados. */
  spread: number;
}

export interface ThumbPoseSpec {
  /** Oposición palmar en CMC (0–50°). */
  cmcOpposition: number;
  /** Flexión/aducción hacia los dedos en CMC (-15–50°). */
  cmcFlex: number;
  /** Flexión MCP (0–55°). */
  mcp: number;
  /** Flexión IP (0–80°). */
  ip: number;
}

export interface HandPoseSpec {
  thumb: ThumbPoseSpec;
  index: LongFingerSpec;
  middle: LongFingerSpec;
  ring: LongFingerSpec;
  little: LongFingerSpec;
}

export const HAND_POSE_LIBRARY: Record<HandPoseId, HandPoseSpec> = {
  relajada: {
    thumb: { cmcOpposition: 12, cmcFlex: 6, mcp: 12, ip: 10 },
    index: { mcp: 16, pip: 22, dip: 12, spread: 4 },
    middle: { mcp: 20, pip: 26, dip: 14, spread: 1 },
    ring: { mcp: 24, pip: 30, dip: 16, spread: -2 },
    little: { mcp: 28, pip: 34, dip: 18, spread: -5 },
  },
  puno_relajado: {
    thumb: { cmcOpposition: 34, cmcFlex: 24, mcp: 38, ip: 42 },
    index: { mcp: 68, pip: 82, dip: 55, spread: 2 },
    middle: { mcp: 72, pip: 86, dip: 58, spread: 0 },
    ring: { mcp: 75, pip: 88, dip: 60, spread: -2 },
    little: { mcp: 78, pip: 90, dip: 62, spread: -4 },
  },
  plana: {
    thumb: { cmcOpposition: -16, cmcFlex: -14, mcp: -8, ip: -8 },
    index: { mcp: -3, pip: 0, dip: 0, spread: 8 },
    middle: { mcp: -3, pip: 0, dip: 0, spread: 2 },
    ring: { mcp: -3, pip: 0, dip: 0, spread: -3 },
    little: { mcp: -3, pip: 0, dip: 0, spread: -8 },
  },
  agarre_cilindro: {
    thumb: { cmcOpposition: 38, cmcFlex: 26, mcp: 36, ip: 44 },
    index: { mcp: 62, pip: 76, dip: 52, spread: 2 },
    middle: { mcp: 64, pip: 78, dip: 54, spread: 0 },
    ring: { mcp: 66, pip: 80, dip: 56, spread: -2 },
    little: { mcp: 68, pip: 82, dip: 56, spread: -4 },
  },
  copa: {
    thumb: { cmcOpposition: 26, cmcFlex: 14, mcp: 22, ip: 24 },
    index: { mcp: 34, pip: 42, dip: 26, spread: 6 },
    middle: { mcp: 38, pip: 46, dip: 28, spread: 2 },
    ring: { mcp: 40, pip: 48, dip: 30, spread: -2 },
    little: { mcp: 42, pip: 48, dip: 30, spread: -6 },
  },
  apoyo_muslo: {
    thumb: { cmcOpposition: 16, cmcFlex: 8, mcp: 14, ip: 12 },
    index: { mcp: 22, pip: 26, dip: 16, spread: 5 },
    middle: { mcp: 24, pip: 28, dip: 18, spread: 1 },
    ring: { mcp: 26, pip: 30, dip: 18, spread: -2 },
    little: { mcp: 28, pip: 32, dip: 20, spread: -5 },
  },
  antebrazo: {
    thumb: { cmcOpposition: 24, cmcFlex: 18, mcp: 28, ip: 30 },
    index: { mcp: 48, pip: 58, dip: 38, spread: 2 },
    middle: { mcp: 52, pip: 62, dip: 40, spread: 0 },
    ring: { mcp: 55, pip: 65, dip: 42, spread: -2 },
    little: { mcp: 58, pip: 68, dip: 44, spread: -4 },
  },
};

export function buildLongFingerQuats(side: Side, spec: LongFingerSpec): [Quat, Quat, Quat] {
  const s = sideSign(side);
  const qMcpSpread = quatFromAxisAngleDeg(WORLD_UP, -s * spec.spread);
  const qMcpFlex = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.mcp);
  const qMcp = multiplyQuats(qMcpSpread, qMcpFlex);
  const qPip = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.pip);
  const qDip = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.dip);
  return [qMcp, qPip, qDip];
}

export function buildThumbQuats(side: Side, spec: ThumbPoseSpec): [Quat, Quat, Quat] {
  const s = sideSign(side);
  // CMC: oposición baja hacia la palma (-Y => Rz(-s * opp)) y flexión/aducción gira hacia los dedos (-Z => Ry(-s * -flex) = Ry(s * flex))
  // Nota sobre límite CMC en clamp.ts: flexVal = -s * swingY, oppVal = -s * swingZ => usamos Ry(-s * flex) para consistencia con clamp.ts
  const qCmcOpp = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.cmcOpposition);
  const qCmcFlex = quatFromAxisAngleDeg(WORLD_UP, -s * spec.cmcFlex);
  const qCmc = multiplyQuats(qCmcFlex, qCmcOpp);
  const qMcp = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.mcp);
  const qIp = quatFromAxisAngleDeg(WORLD_FORWARD, -s * spec.ip);
  return [qCmc, qMcp, qIp];
}

export function getHandPoseQuaternions(
  side: Side,
  poseId: HandPoseId,
): Partial<Record<HumanBone, Quat>> {
  const spec = HAND_POSE_LIBRARY[poseId];
  const result: Partial<Record<HumanBone, Quat>> = {};

  const thumbBones = getFingerBones(side, 'thumb');
  const [qt0, qt1, qt2] = buildThumbQuats(side, spec.thumb);
  result[thumbBones[0]] = qt0;
  result[thumbBones[1]] = qt1;
  result[thumbBones[2]] = qt2;

  const longFingers: Exclude<FingerName, 'thumb'>[] = ['index', 'middle', 'ring', 'little'];
  for (const finger of longFingers) {
    const bones = getFingerBones(side, finger);
    const [q0, q1, q2] = buildLongFingerQuats(side, spec[finger]);
    result[bones[0]] = q0;
    result[bones[1]] = q1;
    result[bones[2]] = q2;
  }

  return result;
}

export function getHandPoseEulers(
  side: Side,
  poseId: HandPoseId,
): Partial<Record<HumanBone, EulerDeg>> {
  const quats = getHandPoseQuaternions(side, poseId);
  const out: Partial<Record<HumanBone, EulerDeg>> = {};
  for (const [bone, q] of Object.entries(quats) as Array<[HumanBone, Quat | undefined]>) {
    if (q) out[bone] = quatToEulerDeg(q);
  }
  return out;
}
