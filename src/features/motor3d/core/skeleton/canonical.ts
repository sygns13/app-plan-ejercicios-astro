import type {
  EulerDeg,
  HumanBone,
  IKChainName,
  Quat,
  Side,
  SkeletonDefinition,
  Vec3,
} from '../types';
import {
  IDENTITY_QUAT,
  addVec3,
  eulerDegToQuat,
  multiplyQuats,
  quatToEulerDeg,
  rotateVec3ByQuat,
} from './conventions';

/**
 * Lista canónica de 55 huesos VRM 1.0 Humanoid en orden topológico estricto
 * (todo hueso padre precede siempre a sus huesos hijos).
 */
export const HUMAN_BONES: readonly HumanBone[] = [
  // Tronco y cabeza
  'hips',
  'spine',
  'chest',
  'upperChest',
  'neck',
  'head',
  'jaw',
  'leftEye',
  'rightEye',
  // Brazo izquierdo
  'leftShoulder',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'leftThumbMetacarpal',
  'leftThumbProximal',
  'leftThumbDistal',
  'leftIndexProximal',
  'leftIndexIntermediate',
  'leftIndexDistal',
  'leftMiddleProximal',
  'leftMiddleIntermediate',
  'leftMiddleDistal',
  'leftRingProximal',
  'leftRingIntermediate',
  'leftRingDistal',
  'leftLittleProximal',
  'leftLittleIntermediate',
  'leftLittleDistal',
  // Brazo derecho
  'rightShoulder',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'rightThumbMetacarpal',
  'rightThumbProximal',
  'rightThumbDistal',
  'rightIndexProximal',
  'rightIndexIntermediate',
  'rightIndexDistal',
  'rightMiddleProximal',
  'rightMiddleIntermediate',
  'rightMiddleDistal',
  'rightRingProximal',
  'rightRingIntermediate',
  'rightRingDistal',
  'rightLittleProximal',
  'rightLittleIntermediate',
  'rightLittleDistal',
  // Pierna izquierda
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'leftToes',
  // Pierna derecha
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot',
  'rightToes',
] as const;

export const OPTIONAL_CRANIAL_BONES: ReadonlySet<HumanBone> = new Set<HumanBone>([
  'jaw',
  'leftEye',
  'rightEye',
]);

/** Los 52 huesos articulares requeridos por RF-ANI-01 (con upperChest opcional si hay 3 segmentos de columna). */
export const ARTICULATED_BONES: readonly HumanBone[] = HUMAN_BONES.filter(
  (b) => !OPTIONAL_CRANIAL_BONES.has(b),
);

export const SPINE_BONES = ['spine', 'chest', 'upperChest'] as const;

export const BONE_PARENT: Record<HumanBone, HumanBone | null> = {
  hips: null,
  spine: 'hips',
  chest: 'spine',
  upperChest: 'chest',
  neck: 'upperChest',
  head: 'neck',
  jaw: 'head',
  leftEye: 'head',
  rightEye: 'head',

  leftShoulder: 'upperChest',
  leftUpperArm: 'leftShoulder',
  leftLowerArm: 'leftUpperArm',
  leftHand: 'leftLowerArm',
  leftThumbMetacarpal: 'leftHand',
  leftThumbProximal: 'leftThumbMetacarpal',
  leftThumbDistal: 'leftThumbProximal',
  leftIndexProximal: 'leftHand',
  leftIndexIntermediate: 'leftIndexProximal',
  leftIndexDistal: 'leftIndexIntermediate',
  leftMiddleProximal: 'leftHand',
  leftMiddleIntermediate: 'leftMiddleProximal',
  leftMiddleDistal: 'leftMiddleIntermediate',
  leftRingProximal: 'leftHand',
  leftRingIntermediate: 'leftRingProximal',
  leftRingDistal: 'leftRingIntermediate',
  leftLittleProximal: 'leftHand',
  leftLittleIntermediate: 'leftLittleProximal',
  leftLittleDistal: 'leftLittleIntermediate',

  rightShoulder: 'upperChest',
  rightUpperArm: 'rightShoulder',
  rightLowerArm: 'rightUpperArm',
  rightHand: 'rightLowerArm',
  rightThumbMetacarpal: 'rightHand',
  rightThumbProximal: 'rightThumbMetacarpal',
  rightThumbDistal: 'rightThumbProximal',
  rightIndexProximal: 'rightHand',
  rightIndexIntermediate: 'rightIndexProximal',
  rightIndexDistal: 'rightIndexIntermediate',
  rightMiddleProximal: 'rightHand',
  rightMiddleIntermediate: 'rightMiddleProximal',
  rightMiddleDistal: 'rightMiddleIntermediate',
  rightRingProximal: 'rightHand',
  rightRingIntermediate: 'rightRingProximal',
  rightRingDistal: 'rightRingIntermediate',
  rightLittleProximal: 'rightHand',
  rightLittleIntermediate: 'rightLittleProximal',
  rightLittleDistal: 'rightLittleIntermediate',

  leftUpperLeg: 'hips',
  leftLowerLeg: 'leftUpperLeg',
  leftFoot: 'leftLowerLeg',
  leftToes: 'leftFoot',

  rightUpperLeg: 'hips',
  rightLowerLeg: 'rightUpperLeg',
  rightFoot: 'rightLowerLeg',
  rightToes: 'rightFoot',
};

export const MIRROR_BONE_MAP: Record<HumanBone, HumanBone> = {
  hips: 'hips',
  spine: 'spine',
  chest: 'chest',
  upperChest: 'upperChest',
  neck: 'neck',
  head: 'head',
  jaw: 'jaw',
  leftEye: 'rightEye',
  rightEye: 'leftEye',

  leftShoulder: 'rightShoulder',
  rightShoulder: 'leftShoulder',
  leftUpperArm: 'rightUpperArm',
  rightUpperArm: 'leftUpperArm',
  leftLowerArm: 'rightLowerArm',
  rightLowerArm: 'leftLowerArm',
  leftHand: 'rightHand',
  rightHand: 'leftHand',

  leftThumbMetacarpal: 'rightThumbMetacarpal',
  rightThumbMetacarpal: 'leftThumbMetacarpal',
  leftThumbProximal: 'rightThumbProximal',
  rightThumbProximal: 'leftThumbProximal',
  leftThumbDistal: 'rightThumbDistal',
  rightThumbDistal: 'leftThumbDistal',

  leftIndexProximal: 'rightIndexProximal',
  rightIndexProximal: 'leftIndexProximal',
  leftIndexIntermediate: 'rightIndexIntermediate',
  rightIndexIntermediate: 'leftIndexIntermediate',
  leftIndexDistal: 'rightIndexDistal',
  rightIndexDistal: 'leftIndexDistal',

  leftMiddleProximal: 'rightMiddleProximal',
  rightMiddleProximal: 'leftMiddleProximal',
  leftMiddleIntermediate: 'rightMiddleIntermediate',
  rightMiddleIntermediate: 'leftMiddleIntermediate',
  leftMiddleDistal: 'rightMiddleDistal',
  rightMiddleDistal: 'leftMiddleDistal',

  leftRingProximal: 'rightRingProximal',
  rightRingProximal: 'leftRingProximal',
  leftRingIntermediate: 'rightRingIntermediate',
  rightRingIntermediate: 'leftRingIntermediate',
  leftRingDistal: 'rightRingDistal',
  rightRingDistal: 'leftRingDistal',

  leftLittleProximal: 'rightLittleProximal',
  rightLittleProximal: 'leftLittleProximal',
  leftLittleIntermediate: 'rightLittleIntermediate',
  rightLittleIntermediate: 'leftLittleIntermediate',
  leftLittleDistal: 'rightLittleDistal',
  rightLittleDistal: 'leftLittleDistal',

  leftUpperLeg: 'rightUpperLeg',
  rightUpperLeg: 'leftUpperLeg',
  leftLowerLeg: 'rightLowerLeg',
  rightLowerLeg: 'leftLowerLeg',
  leftFoot: 'rightFoot',
  rightFoot: 'leftFoot',
  leftToes: 'rightToes',
  rightToes: 'leftToes',
};

export interface IKChainBones {
  side: Side;
  kind: 'leg' | 'arm';
  root: HumanBone;
  mid: HumanBone;
  end: HumanBone;
  tip?: HumanBone;
}

export const IK_CHAIN_BONES: Record<IKChainName, IKChainBones> = {
  leftLeg: {
    side: 'left',
    kind: 'leg',
    root: 'leftUpperLeg',
    mid: 'leftLowerLeg',
    end: 'leftFoot',
    tip: 'leftToes',
  },
  rightLeg: {
    side: 'right',
    kind: 'leg',
    root: 'rightUpperLeg',
    mid: 'rightLowerLeg',
    end: 'rightFoot',
    tip: 'rightToes',
  },
  leftArm: {
    side: 'left',
    kind: 'arm',
    root: 'leftUpperArm',
    mid: 'leftLowerArm',
    end: 'leftHand',
  },
  rightArm: {
    side: 'right',
    kind: 'arm',
    root: 'rightUpperArm',
    mid: 'rightLowerArm',
    end: 'rightHand',
  },
};

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'little';

export const FINGER_NAMES: readonly FingerName[] = [
  'thumb',
  'index',
  'middle',
  'ring',
  'little',
] as const;

export function getFingerBones(side: Side, finger: FingerName): [HumanBone, HumanBone, HumanBone] {
  if (side === 'left') {
    switch (finger) {
      case 'thumb':
        return ['leftThumbMetacarpal', 'leftThumbProximal', 'leftThumbDistal'];
      case 'index':
        return ['leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal'];
      case 'middle':
        return ['leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal'];
      case 'ring':
        return ['leftRingProximal', 'leftRingIntermediate', 'leftRingDistal'];
      case 'little':
        return ['leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal'];
    }
  }
  switch (finger) {
    case 'thumb':
      return ['rightThumbMetacarpal', 'rightThumbProximal', 'rightThumbDistal'];
    case 'index':
      return ['rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal'];
    case 'middle':
      return ['rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal'];
    case 'ring':
      return ['rightRingProximal', 'rightRingIntermediate', 'rightRingDistal'];
    case 'little':
      return ['rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal'];
  }
}

export function getAllHandBones(side: Side): HumanBone[] {
  const result: HumanBone[] = [];
  for (const finger of FINGER_NAMES) {
    result.push(...getFingerBones(side, finger));
  }
  return result;
}

export function getEffectiveParent(
  skeleton: SkeletonDefinition,
  bone: HumanBone,
): HumanBone | null {
  const def = skeleton.bones[bone];
  let parent = def ? def.parent : BONE_PARENT[bone];
  while (parent !== null && !skeleton.bones[parent]) {
    parent = BONE_PARENT[parent];
  }
  return parent;
}

export interface ForwardKinematicsResult {
  localRotations: Record<HumanBone, EulerDeg>;
  localQuaternions: Record<HumanBone, Quat>;
  worldPositions: Record<HumanBone, Vec3>;
  worldQuaternions: Record<HumanBone, Quat>;
}

/**
 * Calcula la cinemática directa (FK) completa sobre el marco normalizado T-pose.
 * @param skeleton Definición del esqueleto en metros.
 * @param rootPositionMeters Posición mundial de `hips` en metros.
 * @param rootQuat Rotación mundial/raíz de `hips`.
 * @param localQuatsMapa Mapa opcional de cuaterniones locales por hueso (si se omite, usa `localEulers`).
 * @param localEulers Mapa opcional de rotaciones Euler locales en grados.
 */
export function computeForwardKinematics(
  skeleton: SkeletonDefinition,
  rootPositionMeters: Vec3,
  rootQuat: Quat = IDENTITY_QUAT,
  localQuatsMapa?: Partial<Record<HumanBone, Quat>>,
  localEulers?: Partial<Record<HumanBone, EulerDeg>>,
): ForwardKinematicsResult {
  const localRotations = {} as Record<HumanBone, EulerDeg>;
  const localQuaternions = {} as Record<HumanBone, Quat>;
  const worldPositions = {} as Record<HumanBone, Vec3>;
  const worldQuaternions = {} as Record<HumanBone, Quat>;

  for (const bone of HUMAN_BONES) {
    if (bone === 'hips') {
      localQuaternions.hips = rootQuat;
      localRotations.hips = localEulers?.hips ?? quatToEulerDeg(rootQuat);
      worldPositions.hips = [...rootPositionMeters];
      worldQuaternions.hips = rootQuat;
      continue;
    }

    const qLocal =
      localQuatsMapa?.[bone] ??
      (localEulers?.[bone] ? eulerDegToQuat(localEulers[bone]) : IDENTITY_QUAT);
    localQuaternions[bone] = qLocal;
    localRotations[bone] = localEulers?.[bone] ?? quatToEulerDeg(qLocal);

    const parent = getEffectiveParent(skeleton, bone) ?? 'hips';
    const parentPos = worldPositions[parent] ?? rootPositionMeters;
    const parentQuat = worldQuaternions[parent] ?? rootQuat;
    const offset = skeleton.bones[bone]?.localOffset ?? [0, 0, 0];

    const rotatedOffset = rotateVec3ByQuat(offset, parentQuat);
    worldPositions[bone] = addVec3(parentPos, rotatedOffset);
    worldQuaternions[bone] = multiplyQuats(parentQuat, qLocal);
  }

  return {
    localRotations,
    localQuaternions,
    worldPositions,
    worldQuaternions,
  };
}
