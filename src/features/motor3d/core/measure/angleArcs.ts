import type { AngleMeasure, FrameResult, HumanBone, Side, Vec3 } from '../types';
import {
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
  addVec3,
  clampScalar,
  crossVec3,
  dotVec3,
  lengthVec3,
  normalizeVec3,
  rotateVec3ByQuat,
  scaleVec3,
  sideSign,
  subVec3,
} from '../skeleton/conventions';

export const ANGLE_COLOR_TARGET = '#10B981';
export const ANGLE_COLOR_OUT_OF_RANGE = '#DC2626';
export const ANGLE_COLOR_NEUTRAL = '#0EA5E9';

export interface AngleArcGeometry {
  id: string;
  label: string;
  measure: AngleMeasure;
  side: Side;
  degrees: number;
  inTarget: boolean | null;
  colorHex: string;
  vertex: Vec3;
  rayAEnd: Vec3;
  rayBEnd: Vec3;
  arcPoints: Vec3[];
  labelAnchorWorld: Vec3;
}

export function getAngleColorHex(inTarget: boolean | null): string {
  if (inTarget === true) return ANGLE_COLOR_TARGET;
  if (inTarget === false) return ANGLE_COLOR_OUT_OF_RANGE;
  return ANGLE_COLOR_NEUTRAL;
}

interface RawAngleVectors {
  vertex: Vec3;
  dirA: Vec3;
  dirB: Vec3;
  radius: number;
  rayLength: number;
}

function safeUnit(v: Vec3, fallback: Vec3): Vec3 {
  return lengthVec3(v) > 1e-5 ? normalizeVec3(v, fallback) : fallback;
}

function resolveRawAngleVectors(
  frame: FrameResult,
  measure: AngleMeasure,
  side: Side,
  referenceUp: Vec3,
): RawAngleVectors {
  const pos = frame.boneWorldPositions;
  const rot = frame.boneWorldQuaternions;
  const s = sideSign(side);

  const hipBone: HumanBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
  const kneeBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
  const footBone: HumanBone = side === 'left' ? 'leftFoot' : 'rightFoot';
  const toesBone: HumanBone = side === 'left' ? 'leftToes' : 'rightToes';
  const clavBone: HumanBone = side === 'left' ? 'leftShoulder' : 'rightShoulder';
  const shBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
  const elbBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
  const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';

  switch (measure) {
    case 'kneeFlexion': {
      const vertex = pos[kneeBone];
      const dirA = safeUnit(subVec3(pos[hipBone], vertex), WORLD_UP);
      const dirB = safeUnit(subVec3(pos[footBone], vertex), [0, -1, 0]);
      return { vertex, dirA, dirB, radius: 0.15, rayLength: 0.22 };
    }

    case 'hipFlexion':
    case 'hipExtension':
    case 'hipAbduction': {
      const vertex = pos[hipBone];
      const pelvisDown = safeUnit(rotateVec3ByQuat([0, -1, 0], rot.hips), [0, -1, 0]);
      const thigh = safeUnit(subVec3(pos[kneeBone], vertex), [0, -1, 0]);
      return { vertex, dirA: pelvisDown, dirB: thigh, radius: 0.17, rayLength: 0.25 };
    }

    case 'trunkFromVertical': {
      const vertex = pos.hips;
      const dirA = safeUnit(referenceUp, WORLD_UP);
      const dirB = safeUnit(subVec3(pos.neck, pos.hips), WORLD_UP);
      return { vertex, dirA, dirB, radius: 0.24, rayLength: 0.36 };
    }

    case 'elbowFlexion':
    case 'elbowExtensionAngle': {
      const vertex = pos[elbBone];
      const dirA = safeUnit(subVec3(pos[shBone], vertex), WORLD_UP);
      const dirB = safeUnit(subVec3(pos[handBone], vertex), WORLD_FORWARD);
      return { vertex, dirA, dirB, radius: 0.13, rayLength: 0.2 };
    }

    case 'shoulderAbduction':
    case 'shoulderFlexion': {
      const vertex = pos[shBone];
      const torsoDown = safeUnit(rotateVec3ByQuat([0, -1, 0], rot.upperChest), [0, -1, 0]);
      const armDir = safeUnit(subVec3(pos[elbBone], vertex), [0, -1, 0]);
      return { vertex, dirA: torsoDown, dirB: armDir, radius: 0.16, rayLength: 0.23 };
    }

    case 'shoulderHorizontalAbduction': {
      const vertex = pos[shBone];
      const torsoFwd = safeUnit(rotateVec3ByQuat(WORLD_FORWARD, rot.upperChest), WORLD_FORWARD);
      const armDir = safeUnit(subVec3(pos[elbBone], vertex), [s, 0, 0]);
      return { vertex, dirA: torsoFwd, dirB: armDir, radius: 0.16, rayLength: 0.23 };
    }

    case 'ankleDorsiflexion':
    case 'anklePlantarFlexion': {
      const vertex = pos[footBone];
      const tibia = safeUnit(subVec3(pos[kneeBone], vertex), WORLD_UP);
      const footFwd = safeUnit(subVec3(pos[toesBone], vertex), WORLD_FORWARD);
      return { vertex, dirA: tibia, dirB: footFwd, radius: 0.11, rayLength: 0.16 };
    }

    case 'spineFlexionSum': {
      const vertex = pos.chest;
      const pelvisUp = safeUnit(rotateVec3ByQuat(WORLD_UP, rot.hips), WORLD_UP);
      const upperSpine = safeUnit(subVec3(pos.neck, pos.chest), WORLD_UP);
      return { vertex, dirA: pelvisUp, dirB: upperSpine, radius: 0.19, rayLength: 0.28 };
    }

    case 'pelvisTilt': {
      const vertex = pos.hips;
      const pelvisUp = safeUnit(rotateVec3ByQuat(WORLD_UP, rot.hips), WORLD_UP);
      return {
        vertex,
        dirA: safeUnit(referenceUp, WORLD_UP),
        dirB: pelvisUp,
        radius: 0.18,
        rayLength: 0.26,
      };
    }

    case 'pelvisRotation': {
      const vertex = pos.hips;
      const pelvisFwd = safeUnit(rotateVec3ByQuat(WORLD_FORWARD, rot.hips), WORLD_FORWARD);
      return { vertex, dirA: WORLD_FORWARD, dirB: pelvisFwd, radius: 0.18, rayLength: 0.26 };
    }

    case 'trunkRotation': {
      const vertex = pos.chest;
      const pelvisFwd = safeUnit(rotateVec3ByQuat(WORLD_FORWARD, rot.hips), WORLD_FORWARD);
      const chestFwd = safeUnit(rotateVec3ByQuat(WORLD_FORWARD, rot.upperChest), WORLD_FORWARD);
      return { vertex, dirA: pelvisFwd, dirB: chestFwd, radius: 0.21, rayLength: 0.3 };
    }

    case 'scapularElevation': {
      const vertex = pos[clavBone];
      const lateralRef = safeUnit(rotateVec3ByQuat([s, 0, 0], rot.upperChest), [s, 0, 0]);
      const clavDir = safeUnit(subVec3(pos[shBone], vertex), [s, 0, 0]);
      return { vertex, dirA: lateralRef, dirB: clavDir, radius: 0.13, rayLength: 0.19 };
    }
  }
}

function buildArcSamplePoints(
  vertex: Vec3,
  dirA: Vec3,
  dirB: Vec3,
  radius: number,
  segments = 16,
): { arcPoints: Vec3[]; midDir: Vec3 } {
  const a = safeUnit(dirA, WORLD_UP);
  const b = safeUnit(dirB, WORLD_FORWARD);
  const dot = clampScalar(dotVec3(a, b), -1, 1);
  const theta = Math.acos(dot);

  // Construir base ortonormal (u = a, v = componente ortogonal hacia b)
  let ortho = subVec3(b, scaleVec3(a, dot));
  if (lengthVec3(ortho) < 1e-4) {
    // Vectores casi paralelos o antiparalelos: elegir un plano determinista
    const ref = Math.abs(dotVec3(a, WORLD_LEFT)) < 0.9 ? WORLD_LEFT : WORLD_FORWARD;
    ortho = crossVec3(a, ref);
  }
  const v = safeUnit(ortho, WORLD_FORWARD);
  const span = Math.max(theta, 0.08); // arco mínimo visible (~4.5°) incluso cerca de 0°

  const arcPoints: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * span;
    const dir = addVec3(scaleVec3(a, Math.cos(t)), scaleVec3(v, Math.sin(t)));
    arcPoints.push(addVec3(vertex, scaleVec3(dir, radius)));
  }

  const half = span * 0.5;
  const midDir = safeUnit(addVec3(scaleVec3(a, Math.cos(half)), scaleVec3(v, Math.sin(half))), a);
  return { arcPoints, midDir };
}

/**
 * Construye la geometría 3D de los arcos y anclas de etiqueta para todos los ángulos
 * medidos en un `FrameResult` (`RF-AVZ-02`, `design.md` §5.11).
 */
export function buildAngleArcGeometries(
  frame: FrameResult,
  referenceUp: Vec3 = WORLD_UP,
): AngleArcGeometry[] {
  return frame.angles.map((ang) => {
    const side: Side = ang.side ?? 'left';
    const raw = resolveRawAngleVectors(frame, ang.measure, side, referenceUp);
    const { arcPoints, midDir } = buildArcSamplePoints(raw.vertex, raw.dirA, raw.dirB, raw.radius);
    const colorHex = getAngleColorHex(ang.inTarget);
    return {
      id: ang.id,
      label: ang.label,
      measure: ang.measure,
      side,
      degrees: ang.degrees,
      inTarget: ang.inTarget,
      colorHex,
      vertex: raw.vertex,
      rayAEnd: addVec3(raw.vertex, scaleVec3(raw.dirA, raw.rayLength)),
      rayBEnd: addVec3(raw.vertex, scaleVec3(raw.dirB, raw.rayLength)),
      arcPoints,
      labelAnchorWorld: addVec3(raw.vertex, scaleVec3(midDir, raw.radius + 0.085)),
    };
  });
}
