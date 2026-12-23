import type { EulerDeg, HumanBone, IKChainName, IKConstraint, IKTarget, PoseKey } from '../types';
import { MIRROR_BONE_MAP } from './canonical';
import { mirrorEulerDegSagittal, mirrorVec3Sagittal } from './conventions';

const MIRROR_CHAIN_MAP: Record<IKChainName, IKChainName> = {
  leftLeg: 'rightLeg',
  rightLeg: 'leftLeg',
  leftArm: 'rightArm',
  rightArm: 'leftArm',
};

/**
 * Intercambia identificadores laterales comunes (`left <-> right`, `leftX <-> rightX`,
 * `*_izq <-> *_der`, `*_left <-> *_right`) dejando intactos los identificadores neutros.
 */
export function mirrorIdentifier(id: string): string {
  if (id === 'left') return 'right';
  if (id === 'right') return 'left';
  if (id === 'izq') return 'der';
  if (id === 'der') return 'izq';

  if (/^left[A-Z_]/.test(id)) {
    return `right${id.slice(4)}`;
  }
  if (/^right[A-Z_]/.test(id)) {
    return `left${id.slice(5)}`;
  }
  if (id.endsWith('_izq')) {
    return `${id.slice(0, -4)}_der`;
  }
  if (id.endsWith('_der')) {
    return `${id.slice(0, -4)}_izq`;
  }
  if (id.endsWith('_left')) {
    return `${id.slice(0, -5)}_right`;
  }
  if (id.endsWith('_right')) {
    return `${id.slice(0, -6)}_left`;
  }
  if (id.length > 4 && id.endsWith('Left')) {
    return `${id.slice(0, -4)}Right`;
  }
  if (id.length > 5 && id.endsWith('Right')) {
    return `${id.slice(0, -5)}Left`;
  }
  return id;
}

export function mirrorPoseKey(pose: PoseKey): PoseKey {
  const result: PoseKey = {};

  if (pose.root) {
    result.root = {
      position: mirrorVec3Sagittal(pose.root.position),
      ...(pose.root.rotation ? { rotation: mirrorEulerDegSagittal(pose.root.rotation) } : {}),
    };
  }

  if (pose.bones) {
    const mirroredBones: Partial<Record<HumanBone, EulerDeg>> = {};
    for (const [boneKey, euler] of Object.entries(pose.bones) as Array<[HumanBone, EulerDeg]>) {
      if (!euler) continue;
      const targetBone = MIRROR_BONE_MAP[boneKey];
      mirroredBones[targetBone] = mirrorEulerDegSagittal(euler);
    }
    result.bones = mirroredBones;
  }

  if (pose.hands) {
    const mirroredHands: PoseKey['hands'] = {};
    if (pose.hands.left !== undefined) {
      mirroredHands.right = pose.hands.left;
    }
    if (pose.hands.right !== undefined) {
      mirroredHands.left = pose.hands.right;
    }
    result.hands = mirroredHands;
  }

  if (pose.gaze !== undefined) {
    if (pose.gaze === 'forward') {
      result.gaze = 'forward';
    } else if (Array.isArray(pose.gaze)) {
      result.gaze = mirrorVec3Sagittal(pose.gaze);
    } else if (pose.gaze.follow === 'leftHand') {
      result.gaze = { follow: 'rightHand' };
    } else if (pose.gaze.follow === 'rightHand') {
      result.gaze = { follow: 'leftHand' };
    } else {
      result.gaze = { follow: mirrorIdentifier(pose.gaze.follow) };
    }
  }

  return result;
}

export function mirrorIKTarget(target: IKTarget): IKTarget {
  switch (target.kind) {
    case 'world':
      return { kind: 'world', position: mirrorVec3Sagittal(target.position) };
    case 'grip':
      return {
        kind: 'grip',
        equipment: mirrorIdentifier(target.equipment),
        grip: mirrorIdentifier(target.grip),
      };
    case 'surface':
      return {
        kind: 'surface',
        prop: mirrorIdentifier(target.prop),
        point: mirrorVec3Sagittal(target.point),
      };
    case 'bone':
      return {
        kind: 'bone',
        bone: MIRROR_BONE_MAP[target.bone],
        offset: mirrorVec3Sagittal(target.offset),
      };
  }
}

export function mirrorIKConstraint(constraint: IKConstraint): IKConstraint {
  const mirroredTarget: IKConstraint['target'] =
    typeof constraint.target === 'function'
      ? (state) => mirrorIKTarget((constraint.target as (s: typeof state) => IKTarget)(state))
      : mirrorIKTarget(constraint.target);

  const mirroredPole: IKConstraint['pole'] =
    typeof constraint.pole === 'function'
      ? (state) =>
          mirrorVec3Sagittal(
            (constraint.pole as (s: typeof state) => [number, number, number])(state),
          )
      : Array.isArray(constraint.pole)
        ? mirrorVec3Sagittal(constraint.pole)
        : {
            relativeTo: MIRROR_BONE_MAP[constraint.pole.relativeTo],
            offset: mirrorVec3Sagittal(constraint.pole.offset),
          };

  const mirroredHeading: IKConstraint['headingHint'] =
    constraint.headingHint === undefined
      ? undefined
      : typeof constraint.headingHint === 'function'
        ? (state) =>
            mirrorVec3Sagittal(
              (constraint.headingHint as (s: typeof state) => [number, number, number])(state),
            )
        : mirrorVec3Sagittal(constraint.headingHint);

  const mirroredSurfaceNormal: IKConstraint['surfaceNormal'] =
    constraint.surfaceNormal === undefined
      ? undefined
      : typeof constraint.surfaceNormal === 'function'
        ? (state) =>
            mirrorVec3Sagittal(
              (constraint.surfaceNormal as (s: typeof state) => [number, number, number])(state),
            )
        : mirrorVec3Sagittal(constraint.surfaceNormal);

  const mirroredFingerDir: IKConstraint['fingerDirectionHint'] =
    constraint.fingerDirectionHint === undefined
      ? undefined
      : typeof constraint.fingerDirectionHint === 'function'
        ? (state) =>
            mirrorVec3Sagittal(
              (constraint.fingerDirectionHint as (s: typeof state) => [number, number, number])(
                state,
              ),
            )
        : mirrorVec3Sagittal(constraint.fingerDirectionHint);

  return {
    ...constraint,
    chain: MIRROR_CHAIN_MAP[constraint.chain],
    target: mirroredTarget,
    pole: mirroredPole,
    ...(mirroredHeading !== undefined ? { headingHint: mirroredHeading } : {}),
    ...(mirroredSurfaceNormal !== undefined ? { surfaceNormal: mirroredSurfaceNormal } : {}),
    ...(mirroredFingerDir !== undefined ? { fingerDirectionHint: mirroredFingerDir } : {}),
  };
}
