import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type {
  EulerDeg,
  FrameResult,
  HumanBone,
  PoseKey,
  Quat,
  SkeletonBoneDef,
  SkeletonDefinition,
  Vec3,
} from '../types';
import {
  ARTICULATED_BONES,
  BONE_PARENT,
  HUMAN_BONES,
  computeForwardKinematics,
  getEffectiveParent,
  type ForwardKinematicsResult,
} from './canonical';
import {
  DEFAULT_ROOT_POS_H,
  IDENTITY_QUAT,
  eulerDegToQuat,
  invertQuat,
  multiplyQuats,
  normalizeQuat,
  normalizeZero,
  scaleVec3,
  subVec3,
} from './conventions';
import { getHandPoseQuaternions } from '../hands/library';

export interface NormalizedBoneBinding {
  boneName: HumanBone;
  node: Object3D;
  mappedParent: HumanBone | null;
  restLocalPosition: Vec3;
  restLocalQuaternion: Quat;
  restWorldPosition: Vec3;
  restWorldQuaternion: Quat;
  /** Cuaternión mundial en espacio-avatar del padre inmediato `node.parent` en T-pose. */
  parentNodeRestWorldQuaternion: Quat;
}

export interface NormalizedRigBinding {
  rootObject: Object3D;
  /** Matriz inversa en espacio-avatar del padre inmediato de `hips` en T-pose. */
  hipsParentInverseRestWorld: Matrix4;
  hipHeight: number;
  bones: Partial<Record<HumanBone, NormalizedBoneBinding>>;
  mappedBones: HumanBone[];
}

function toVec3(v: Vector3): Vec3 {
  return [normalizeZero(v.x), normalizeZero(v.y), normalizeZero(v.z)];
}

function toQuat(q: Quaternion): Quat {
  const n = q.clone().normalize();
  return [normalizeZero(n.x), normalizeZero(n.y), normalizeZero(n.z), normalizeZero(n.w)];
}

/**
 * Enlaza una jerarquía `THREE.Object3D` (cargada desde `avatar-hombre.glb` o `avatar-mujer.glb`
 * en T-pose) al marco canónico normalizado (`design.md` §5.1).
 *
 * Todas las transformaciones de reposo se miden en el espacio local de `rootObject`, de modo que
 * trasladar o rotar el contenedor del avatar en la escena nunca altera el retargeting.
 */
export function bindNormalizedRig(
  rootObject: Object3D,
  boneNameMap?: Readonly<Record<string, HumanBone>>,
): NormalizedRigBinding {
  rootObject.updateMatrixWorld(true);
  const invRootMatrix = rootObject.matrixWorld.clone().invert();

  const humanBoneSet = new Set<string>(HUMAN_BONES);
  const foundNodes = new Map<HumanBone, Object3D>();

  rootObject.traverse((obj) => {
    if (obj === rootObject) return;
    const mapped =
      boneNameMap?.[obj.name] ?? (humanBoneSet.has(obj.name) ? (obj.name as HumanBone) : undefined);
    if (mapped && !foundNodes.has(mapped)) {
      foundNodes.set(mapped, obj);
    }
  });

  const decomposeAvatarSpace = (node: Object3D): { pos: Vec3; quat: Quat; mat: Matrix4 } => {
    const mat = invRootMatrix.clone().multiply(node.matrixWorld);
    const p = new Vector3();
    const q = new Quaternion();
    const s = new Vector3();
    mat.decompose(p, q, s);
    return { pos: toVec3(p), quat: toQuat(q), mat };
  };

  const bones: Partial<Record<HumanBone, NormalizedBoneBinding>> = {};
  const mappedBones: HumanBone[] = [];

  for (const boneName of HUMAN_BONES) {
    const node = foundNodes.get(boneName);
    if (!node) continue;

    let mappedParent = BONE_PARENT[boneName];
    while (mappedParent !== null && !foundNodes.has(mappedParent)) {
      mappedParent = BONE_PARENT[mappedParent];
    }

    const avatarTr = decomposeAvatarSpace(node);
    const parentNode = node.parent && node.parent !== rootObject ? node.parent : null;
    const parentAvatarQuat = parentNode ? decomposeAvatarSpace(parentNode).quat : IDENTITY_QUAT;

    bones[boneName] = {
      boneName,
      node,
      mappedParent,
      restLocalPosition: [
        normalizeZero(node.position.x),
        normalizeZero(node.position.y),
        normalizeZero(node.position.z),
      ],
      restLocalQuaternion: toQuat(node.quaternion),
      restWorldPosition: avatarTr.pos,
      restWorldQuaternion: avatarTr.quat,
      parentNodeRestWorldQuaternion: parentAvatarQuat,
    };
    mappedBones.push(boneName);
  }

  const hipsBinding = bones.hips;
  let hipsParentInverseRestWorld = new Matrix4().identity();
  let hipHeight = 0.91;

  if (hipsBinding) {
    hipHeight = hipsBinding.restWorldPosition[1];
    const hipsParent = hipsBinding.node.parent;
    if (hipsParent && hipsParent !== rootObject) {
      const parentAvatarMat = invRootMatrix.clone().multiply(hipsParent.matrixWorld);
      hipsParentInverseRestWorld = parentAvatarMat.invert();
    }
  }

  return {
    rootObject,
    hipsParentInverseRestWorld,
    hipHeight,
    bones,
    mappedBones,
  };
}

/**
 * Calcula el cuaternión local del modelo `THREE.Bone` correspondiente a una rotación canónica
 * expresada respecto a su padre mapeado:
 * `Q_model_local[b] = restWorld[nodeParent]⁻¹ · Q_can_rel_parent[b] · restWorld[b]`.
 *
 * Propiedad fundamental (`T6.3`): cuando `Q_can_rel_parent[b] = I` (pose identidad),
 * produce exactamente `restLocalQuaternion[b]` (la T-pose de reposo del `.glb`).
 */
export function retargetCanonicalQuatToModelLocal(
  boneBinding: NormalizedBoneBinding,
  canonicalRelativeQuat: Quat,
): Quat {
  const invParentRest = invertQuat(boneBinding.parentNodeRestWorldQuaternion);
  return normalizeQuat(
    multiplyQuats(
      multiplyQuats(invParentRest, canonicalRelativeQuat),
      boneBinding.restWorldQuaternion,
    ),
  );
}

/**
 * Aplica las rotaciones por hueso y posición raíz de un `FrameResult` (o resultado FK equivalente)
 * sobre los `THREE.Bone` enlazados del modelo.
 */
export function applyCanonicalKinematicsToRig(
  binding: NormalizedRigBinding,
  rootPositionMeters: Vec3,
  boneWorldQuaternions: Readonly<Record<HumanBone, Quat>>,
): void {
  const hipsBinding = binding.bones.hips;
  if (hipsBinding) {
    const localHipsPos = new Vector3(
      rootPositionMeters[0],
      rootPositionMeters[1],
      rootPositionMeters[2],
    ).applyMatrix4(binding.hipsParentInverseRestWorld);
    hipsBinding.node.position.set(localHipsPos.x, localHipsPos.y, localHipsPos.z);
  }

  for (const boneName of binding.mappedBones) {
    const b = binding.bones[boneName];
    if (!b) continue;

    const qCanWorld = boneWorldQuaternions[boneName] ?? IDENTITY_QUAT;
    const qParentCanWorld =
      b.mappedParent !== null
        ? (boneWorldQuaternions[b.mappedParent] ?? IDENTITY_QUAT)
        : IDENTITY_QUAT;

    const qCanRel = multiplyQuats(invertQuat(qParentCanWorld), qCanWorld);
    const qModelLocal = retargetCanonicalQuatToModelLocal(b, qCanRel);
    b.node.quaternion.set(qModelLocal[0], qModelLocal[1], qModelLocal[2], qModelLocal[3]);
  }

  binding.rootObject.updateMatrixWorld(true);
}

/**
 * Aplica directamente un `FrameResult` completo del solver sobre el rig `THREE.Object3D`.
 */
export function applyFrameToRig(
  binding: NormalizedRigBinding,
  frame: Pick<FrameResult, 'rootPosition' | 'boneWorldQuaternions'>,
): void {
  applyCanonicalKinematicsToRig(binding, frame.rootPosition, frame.boneWorldQuaternions);
}

/**
 * Evalúa una `PoseKey` estática sobre `skeleton` y la aplica al rig `THREE.Object3D`.
 * Útil para pruebas de T-pose (`pose = {}`), laboratorio de poses y capturas estáticas.
 */
export function applyPoseKeyToRig(
  binding: NormalizedRigBinding,
  skeleton: SkeletonDefinition,
  pose: PoseKey = {},
): ForwardKinematicsResult {
  const rootPosH = pose.root?.position ?? DEFAULT_ROOT_POS_H;
  const rootPositionMeters = scaleVec3(rootPosH, skeleton.hipHeight);
  const rootQuat = pose.root?.rotation ? eulerDegToQuat(pose.root.rotation) : IDENTITY_QUAT;

  const localQuats: Partial<Record<HumanBone, Quat>> = {};
  if (pose.bones) {
    for (const [bone, euler] of Object.entries(pose.bones) as Array<
      [HumanBone, EulerDeg | undefined]
    >) {
      if (euler && bone !== 'hips') {
        localQuats[bone] = eulerDegToQuat(euler);
      }
    }
  }

  for (const side of ['left', 'right'] as const) {
    const handPose = pose.hands?.[side];
    if (handPose) {
      const hQuats = getHandPoseQuaternions(side, handPose);
      for (const [hBone, q] of Object.entries(hQuats) as Array<[HumanBone, Quat | undefined]>) {
        if (q && !localQuats[hBone]) {
          localQuats[hBone] = q;
        }
      }
    }
  }

  const fk = computeForwardKinematics(skeleton, rootPositionMeters, rootQuat, localQuats);
  applyCanonicalKinematicsToRig(binding, fk.worldPositions.hips, fk.worldQuaternions);
  return fk;
}

/**
 * Restaura todos los huesos enlazados a su pose exacta de reposo original (T-pose).
 */
export function resetRigToRestPose(binding: NormalizedRigBinding): void {
  for (const boneName of binding.mappedBones) {
    const b = binding.bones[boneName];
    if (!b) continue;
    b.node.position.set(b.restLocalPosition[0], b.restLocalPosition[1], b.restLocalPosition[2]);
    b.node.quaternion.set(
      b.restLocalQuaternion[0],
      b.restLocalQuaternion[1],
      b.restLocalQuaternion[2],
      b.restLocalQuaternion[3],
    );
  }
  binding.rootObject.updateMatrixWorld(true);
}

/**
 * Extrae una `SkeletonDefinition` en memoria directamente desde un `NormalizedRigBinding`
 * (por ejemplo, cuando se inspecciona un `.glb` recién cargado).
 */
export function extractSkeletonFromBinding(
  id: string,
  binding: NormalizedRigBinding,
  heightMeters: number,
): SkeletonDefinition {
  const bones: Partial<Record<HumanBone, SkeletonBoneDef>> = {};

  for (const boneName of ARTICULATED_BONES) {
    const b = binding.bones[boneName];
    if (!b) continue;
    const parent = getEffectiveParent(
      { id, heightMeters, hipHeight: binding.hipHeight, bones },
      boneName,
    );
    const parentPos =
      parent && binding.bones[parent] ? binding.bones[parent]!.restWorldPosition : null;
    const localOffset = parentPos ? subVec3(b.restWorldPosition, parentPos) : b.restWorldPosition;

    bones[boneName] = {
      name: boneName,
      parent,
      localOffset,
      restRotation: b.restLocalQuaternion,
      restWorldRotation: b.restWorldQuaternion,
      ...(boneName === 'leftToes' || boneName === 'rightToes'
        ? { radius: b.restWorldPosition[1] }
        : {}),
    };
  }

  return {
    id,
    heightMeters,
    hipHeight: binding.hipHeight,
    bones,
  };
}
