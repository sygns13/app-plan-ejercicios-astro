import type { EulerDeg, HumanBone, PoseKey, Quat, Side, Vec3 } from '../types';
import {
  DEFAULT_ROOT_POS_H,
  IDENTITY_EULER,
  IDENTITY_QUAT,
  clampScalar,
  eulerDegToQuat,
  lerpVec3,
  quatToEulerDeg,
  slerpQuat,
} from '../skeleton/conventions';

export interface BlendedPose {
  pose: PoseKey;
  rootPositionH: Vec3;
  rootRotation: EulerDeg;
  rootQuat: Quat;
  boneQuats: Partial<Record<HumanBone, Quat>>;
}

function blendGaze(
  gazeA: PoseKey['gaze'],
  gazeB: PoseKey['gaze'],
  w: number,
): PoseKey['gaze'] | undefined {
  if (gazeA === undefined && gazeB === undefined) return undefined;
  if (Array.isArray(gazeA) && Array.isArray(gazeB)) {
    return lerpVec3(gazeA, gazeB, w);
  }
  return w < 0.5 ? (gazeA ?? gazeB) : (gazeB ?? gazeA);
}

function blendHands(
  handsA: PoseKey['hands'],
  handsB: PoseKey['hands'],
  w: number,
): PoseKey['hands'] | undefined {
  if (!handsA && !handsB) return undefined;
  const result: Partial<Record<Side, NonNullable<PoseKey['hands']>[Side]>> = {};
  for (const side of ['left', 'right'] as const) {
    const chosen =
      w < 0.5 ? (handsA?.[side] ?? handsB?.[side]) : (handsB?.[side] ?? handsA?.[side]);
    if (chosen !== undefined) {
      result[side] = chosen;
    }
  }
  return Object.keys(result).length > 0 ? (result as PoseKey['hands']) : undefined;
}

/**
 * Mezcla dos `PoseKey` mediante interpolación lineal de raíz (en unidades H)
 * e interpolación esférica (`slerp`) de cuaterniones por hueso.
 */
export function blendPoses(poseA: PoseKey, poseB: PoseKey, weight: number): BlendedPose {
  const w = clampScalar(weight, 0, 1);

  const posA = poseA.root?.position ?? DEFAULT_ROOT_POS_H;
  const posB = poseB.root?.position ?? DEFAULT_ROOT_POS_H;
  const rootPositionH = lerpVec3(posA, posB, w);

  const rootQuatA = poseA.root?.rotation ? eulerDegToQuat(poseA.root.rotation) : IDENTITY_QUAT;
  const rootQuatB = poseB.root?.rotation ? eulerDegToQuat(poseB.root.rotation) : IDENTITY_QUAT;
  const rootQuat = slerpQuat(rootQuatA, rootQuatB, w);
  const rootRotation: EulerDeg =
    !poseA.root?.rotation && !poseB.root?.rotation
      ? [IDENTITY_EULER[0], IDENTITY_EULER[1], IDENTITY_EULER[2]]
      : quatToEulerDeg(rootQuat);

  const boneSet = new Set<HumanBone>();
  if (poseA.bones) {
    for (const key of Object.keys(poseA.bones) as HumanBone[]) boneSet.add(key);
  }
  if (poseB.bones) {
    for (const key of Object.keys(poseB.bones) as HumanBone[]) boneSet.add(key);
  }

  const boneQuats: Partial<Record<HumanBone, Quat>> = {};
  const boneEulers: Partial<Record<HumanBone, EulerDeg>> = {};

  for (const bone of boneSet) {
    const eA = poseA.bones?.[bone];
    const eB = poseB.bones?.[bone];
    const qA = eA ? eulerDegToQuat(eA) : IDENTITY_QUAT;
    const qB = eB ? eulerDegToQuat(eB) : IDENTITY_QUAT;
    const q = slerpQuat(qA, qB, w);
    boneQuats[bone] = q;
    boneEulers[bone] = quatToEulerDeg(q);
  }

  const hands = blendHands(poseA.hands, poseB.hands, w);
  const gaze = blendGaze(poseA.gaze, poseB.gaze, w);

  const pose: PoseKey = {
    root: {
      position: rootPositionH,
      rotation: rootRotation,
    },
    bones: boneEulers,
    ...(hands ? { hands } : {}),
    ...(gaze !== undefined ? { gaze } : {}),
  };

  return {
    pose,
    rootPositionH,
    rootRotation,
    rootQuat,
    boneQuats,
  };
}

/**
 * Aplica sobrescrituras parciales (`faults` o `variants`) sobre una pose base,
 * mezclando únicamente los huesos/atributos declarados en `override` con factor `amount ∈ [0, 1]`.
 */
export function applyPoseOverride(
  base: PoseKey,
  override: PoseKey | undefined,
  amount = 1,
): PoseKey {
  if (!override || amount <= 0) return base;
  const a = clampScalar(amount, 0, 1);

  let nextRoot = base.root;
  if (override.root) {
    const basePos = base.root?.position ?? DEFAULT_ROOT_POS_H;
    const nextPos = lerpVec3(basePos, override.root.position, a);

    let nextRot: EulerDeg | undefined = base.root?.rotation;
    if (override.root.rotation) {
      const qBase = base.root?.rotation ? eulerDegToQuat(base.root.rotation) : IDENTITY_QUAT;
      const qOver = eulerDegToQuat(override.root.rotation);
      nextRot = quatToEulerDeg(slerpQuat(qBase, qOver, a));
    }

    nextRoot = {
      position: nextPos,
      ...(nextRot ? { rotation: nextRot } : {}),
    };
  }

  const nextBones: Partial<Record<HumanBone, EulerDeg>> = { ...base.bones };
  if (override.bones) {
    for (const [bone, overEuler] of Object.entries(override.bones) as Array<
      [HumanBone, EulerDeg | undefined]
    >) {
      if (!overEuler) continue;
      const baseEuler = base.bones?.[bone];
      const qBase = baseEuler ? eulerDegToQuat(baseEuler) : IDENTITY_QUAT;
      const qOver = eulerDegToQuat(overEuler);
      nextBones[bone] = quatToEulerDeg(slerpQuat(qBase, qOver, a));
    }
  }

  let nextHands = base.hands;
  if (override.hands && a >= 0.5) {
    nextHands = { ...base.hands, ...override.hands };
  }

  let nextGaze = base.gaze;
  if (override.gaze !== undefined) {
    if (Array.isArray(base.gaze) && Array.isArray(override.gaze)) {
      nextGaze = lerpVec3(base.gaze, override.gaze, a);
    } else if (a >= 0.5) {
      nextGaze = override.gaze;
    }
  }

  return {
    ...(nextRoot ? { root: nextRoot } : {}),
    ...(Object.keys(nextBones).length > 0 ? { bones: nextBones } : {}),
    ...(nextHands ? { hands: nextHands } : {}),
    ...(nextGaze !== undefined ? { gaze: nextGaze } : {}),
  };
}
