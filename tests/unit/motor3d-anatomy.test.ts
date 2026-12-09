import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import type { EulerDeg, HumanBone, Side, SkeletonDefinition } from '@/features/motor3d/core/types';
import {
  ARTICULATED_BONES,
  BONE_PARENT,
  FINGER_NAMES,
  HUMAN_BONES,
  IK_CHAIN_BONES,
  MIRROR_BONE_MAP,
  computeForwardKinematics,
  getAllHandBones,
  getFingerBones,
} from '@/features/motor3d/core/skeleton/canonical';
import {
  IDENTITY_QUAT,
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
  crossVec3,
  distanceVec3,
  eulerDegToQuat,
  invertQuat,
  mirrorEulerDegSagittal,
  mirrorQuatSagittal,
  mirrorVec3Sagittal,
  multiplyQuats,
  quatAngleDeg,
  quatToEulerDeg,
  rotateVec3ByQuat,
  slerpQuat,
} from '@/features/motor3d/core/skeleton/conventions';
import {
  ankle,
  clavicle,
  elbow,
  forearm,
  hip,
  knee,
  lowerArm,
  neck,
  shoulder,
  spine,
  wrist,
} from '@/features/motor3d/core/skeleton/anatomy';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;
const ROOT_POS: [number, number, number] = [0, SKELETON.hipHeight, 0];

function fkWith(bones: Partial<Record<HumanBone, EulerDeg>>) {
  return computeForwardKinematics(SKELETON, ROOT_POS, IDENTITY_QUAT, undefined, bones);
}

describe('T5.1 — Esqueleto canónico VRM 1.0, convenciones y signos anatómicos', () => {
  it('define los 55 huesos VRM 1.0 en orden topológico estricto y espejado involutivo', () => {
    expect(HUMAN_BONES).toHaveLength(55);
    expect(ARTICULATED_BONES).toHaveLength(52);

    const seen = new Set<HumanBone>();
    for (const bone of HUMAN_BONES) {
      const parent = BONE_PARENT[bone];
      if (parent !== null) {
        expect(seen.has(parent), `El padre ${parent} debe preceder a ${bone}`).toBe(true);
      }
      seen.add(bone);

      const mirrored = MIRROR_BONE_MAP[bone];
      expect(MIRROR_BONE_MAP[mirrored]).toBe(bone);
    }

    for (const side of ['left', 'right'] as const) {
      expect(getAllHandBones(side)).toHaveLength(15);
      for (const finger of FINGER_NAMES) {
        expect(getFingerBones(side, finger)).toHaveLength(3);
      }
    }

    expect(IK_CHAIN_BONES.leftLeg.root).toBe('leftUpperLeg');
    expect(IK_CHAIN_BONES.rightArm.end).toBe('rightHand');
  });

  it('cumple sistema dextrógiro (+X × +Y = +Z) y ley de reflexión sagital M·R·M', () => {
    expect(crossVec3(WORLD_LEFT, WORLD_UP)).toEqual(WORLD_FORWARD);

    const sampleEuler: EulerDeg = [25, -40, 30];
    const q = eulerDegToQuat(sampleEuler);
    const roundTrip = quatToEulerDeg(q);
    const q2 = eulerDegToQuat(roundTrip);
    expect(quatAngleDeg(q, q2)).toBeLessThan(1e-4);

    const qInv = invertQuat(q);
    expect(quatAngleDeg(multiplyQuats(q, qInv), IDENTITY_QUAT)).toBeLessThan(1e-4);

    const mid = slerpQuat(IDENTITY_QUAT, q, 0.5);
    expect(Math.abs(quatAngleDeg(IDENTITY_QUAT, mid) - quatAngleDeg(mid, q))).toBeLessThan(1e-3);

    // Si aplicamos R a un vector v y luego reflejamos el resultado en X=0,
    // debe coincidir con aplicar mirror(R) al vector reflejado mirror(v)
    const v: [number, number, number] = [0.3, -0.5, 0.4];
    const reflectedAfter = mirrorVec3Sagittal(rotateVec3ByQuat(v, q));
    const qMirrorFromEuler = eulerDegToQuat(mirrorEulerDegSagittal(sampleEuler));
    const qMirrorDirect = mirrorQuatSagittal(q);
    expect(quatAngleDeg(qMirrorFromEuler, qMirrorDirect)).toBeLessThan(1e-4);

    const rotatedReflected = rotateVec3ByQuat(mirrorVec3Sagittal(v), qMirrorDirect);
    expect(distanceVec3(reflectedAfter, rotatedReflected)).toBeLessThan(1e-6);
  });

  it('pose identidad reproduce T-pose exacta (brazos en ±X, piernas en -Y, mirada en +Z)', () => {
    const base = fkWith({});
    expect(base.worldPositions.hips).toEqual(ROOT_POS);
    expect(base.worldPositions.head[1]).toBeGreaterThan(base.worldPositions.hips[1]);
    expect(base.worldPositions.leftHand[0]).toBeGreaterThan(0.7);
    expect(base.worldPositions.rightHand[0]).toBeLessThan(-0.7);
    expect(base.worldPositions.leftHand[1]).toBeCloseTo(base.worldPositions.leftUpperArm[1], 5);
    expect(base.worldPositions.leftToes[2]).toBeGreaterThan(base.worldPositions.leftFoot[2]);
  });

  it('hip: flexión (+Z), extensión (-Z), abducción (±X) y rotación externa (±X en punta del pie)', () => {
    const base = fkWith({});

    for (const side of ['left', 'right'] as Side[]) {
      const hipBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
      const kneeBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
      const toesBone = side === 'left' ? 'leftToes' : 'rightToes';
      const footBone = side === 'left' ? 'leftFoot' : 'rightFoot';
      const outwardSign = side === 'left' ? 1 : -1;

      const flexed = fkWith({ [hipBone]: hip(side, { flex: 45 }) });
      expect(flexed.worldPositions[kneeBone][2]).toBeGreaterThan(
        base.worldPositions[kneeBone][2] + 0.25,
      );

      const extended = fkWith({ [hipBone]: hip(side, { flex: -20 }) });
      expect(extended.worldPositions[kneeBone][2]).toBeLessThan(
        base.worldPositions[kneeBone][2] - 0.1,
      );

      const abducted = fkWith({ [hipBone]: hip(side, { abd: 30 }) });
      expect(
        outwardSign * (abducted.worldPositions[kneeBone][0] - base.worldPositions[kneeBone][0]),
      ).toBeGreaterThan(0.18);

      const extRotated = fkWith({ [hipBone]: hip(side, { rot: 30 }) });
      const toeOffsetX =
        extRotated.worldPositions[toesBone][0] - extRotated.worldPositions[footBone][0];
      expect(outwardSign * toeOffsetX).toBeGreaterThan(0.05);
    }

    expect(
      quatAngleDeg(
        eulerDegToQuat(mirrorEulerDegSagittal(hip('left', { flex: 65, abd: 18, rot: 15 }))),
        eulerDegToQuat(hip('right', { flex: 65, abd: 18, rot: 15 })),
      ),
    ).toBeLessThan(1e-4);
  });

  it('knee y ankle: flexión de rodilla (-Z), dorsiflexión (+Y), flexión plantar (-Y) e inversión', () => {
    const base = fkWith({});

    for (const side of ['left', 'right'] as Side[]) {
      const kneeBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
      const footBone = side === 'left' ? 'leftFoot' : 'rightFoot';
      const toesBone = side === 'left' ? 'leftToes' : 'rightToes';
      const inwardSign = side === 'left' ? -1 : 1;

      const kneeFlex = fkWith({ [kneeBone]: knee(side, 90) });
      expect(kneeFlex.worldPositions[footBone][2]).toBeLessThan(
        base.worldPositions[footBone][2] - 0.35,
      );

      const dorsi = fkWith({ [footBone]: ankle(side, { dorsi: 20 }) });
      expect(dorsi.worldPositions[toesBone][1]).toBeGreaterThan(
        base.worldPositions[toesBone][1] + 0.03,
      );

      const plantar = fkWith({ [footBone]: ankle(side, { dorsi: -30 }) });
      expect(plantar.worldPositions[toesBone][1]).toBeLessThan(
        base.worldPositions[toesBone][1] - 0.05,
      );

      const inverted = fkWith({ [footBone]: ankle(side, { inv: 20 }) });
      const soleNormal = rotateVec3ByQuat([0, -1, 0], inverted.worldQuaternions[footBone]);
      expect(inwardSign * soleNormal[0]).toBeGreaterThan(0.25);
    }
  });

  it('spine y neck: flexión hacia +Z, inclinación lateral hacia +X y rotación hacia +X', () => {
    const base = fkWith({});

    const spineFlex = fkWith(spine({ flex: 45 }));
    expect(spineFlex.worldPositions.neck[2]).toBeGreaterThan(base.worldPositions.neck[2] + 0.15);

    const spineLatLeft = fkWith(spine({ lat: 24 }));
    expect(spineLatLeft.worldPositions.neck[0]).toBeGreaterThan(0.08);

    const spineRotLeft = fkWith(spine({ rot: 35 }));
    // Al rotar el pecho hacia la izquierda (+X), el hombro derecho se adelanta (+Z) y el izquierdo retrocede (-Z)
    expect(spineRotLeft.worldPositions.rightUpperArm[2]).toBeGreaterThan(
      spineRotLeft.worldPositions.leftUpperArm[2] + 0.12,
    );

    const neckFlex = fkWith({ neck: neck({ flex: 30 }) });
    expect(neckFlex.worldPositions.leftEye[2]).toBeGreaterThan(
      base.worldPositions.leftEye[2] + 0.02,
    );

    const neckRotLeft = fkWith({ neck: neck({ rot: 40 }) });
    const headForward = rotateVec3ByQuat([0, 0, 1], neckRotLeft.worldQuaternions.head);
    expect(headForward[0]).toBeGreaterThan(0.5);
  });

  it('clavicle, shoulder, elbow, forearm/lowerArm y wrist cumplen todos los signos clínicos', () => {
    const base = fkWith({});

    for (const side of ['left', 'right'] as Side[]) {
      const clavBone = side === 'left' ? 'leftShoulder' : 'rightShoulder';
      const uArmBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
      const lArmBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const handBone = side === 'left' ? 'leftHand' : 'rightHand';
      const midTipBone = side === 'left' ? 'leftMiddleDistal' : 'rightMiddleDistal';
      const thumbTipBone = side === 'left' ? 'leftThumbDistal' : 'rightThumbDistal';
      const outwardSign = side === 'left' ? 1 : -1;

      // Clavícula: elevación (+Y), protracción (+Z), retracción (-Z)
      const elevated = fkWith({ [clavBone]: clavicle(side, { elev: 20 }) });
      expect(elevated.worldPositions[uArmBone][1]).toBeGreaterThan(
        base.worldPositions[uArmBone][1] + 0.03,
      );

      const protracted = fkWith({ [clavBone]: clavicle(side, { prot: 15 }) });
      expect(protracted.worldPositions[uArmBone][2]).toBeGreaterThan(
        base.worldPositions[uArmBone][2] + 0.025,
      );

      const retracted = fkWith({ [clavBone]: clavicle(side, { prot: -15 }) });
      expect(retracted.worldPositions[uArmBone][2]).toBeLessThan(
        base.worldPositions[uArmBone][2] - 0.025,
      );

      // Hombro abd = 90 reproduce T-pose
      expect(quatAngleDeg(eulerDegToQuat(shoulder(side, { abd: 90 })), IDENTITY_QUAT)).toBeLessThan(
        1e-4,
      );

      // Hombro abd = 0 baja el brazo al costado (-Y)
      const armDown = fkWith({ [uArmBone]: shoulder(side, { abd: 0, flex: 0 }) });
      expect(armDown.worldPositions[handBone][1]).toBeLessThan(
        armDown.worldPositions[uArmBone][1] - 0.5,
      );
      expect(
        Math.abs(armDown.worldPositions[handBone][0] - armDown.worldPositions[uArmBone][0]),
      ).toBeLessThan(1e-4);

      // Hombro flex = 90 lleva el brazo al frente (+Z)
      const armFront = fkWith({ [uArmBone]: shoulder(side, { abd: 0, flex: 90 }) });
      expect(armFront.worldPositions[handBone][2]).toBeGreaterThan(
        armFront.worldPositions[uArmBone][2] + 0.5,
      );

      // Hombro abd = 180 lleva el brazo arriba (+Y)
      const armOverhead = fkWith({ [uArmBone]: shoulder(side, { abd: 180, flex: 0 }) });
      expect(armOverhead.worldPositions[handBone][1]).toBeGreaterThan(
        armOverhead.worldPositions[uArmBone][1] + 0.5,
      );

      // Codo flex = 90 desde brazo al costado lleva la mano hacia adelante (+Z)
      const elbow90 = fkWith({
        [uArmBone]: shoulder(side, { abd: 0, flex: 0 }),
        [lArmBone]: elbow(side, 90),
      });
      expect(elbow90.worldPositions[handBone][2]).toBeGreaterThan(
        elbow90.worldPositions[lArmBone][2] + 0.22,
      );

      // Rotación externa de hombro con codo a 90° mueve la mano hacia afuera (±X)
      const shoulderExtRot = fkWith({
        [uArmBone]: shoulder(side, { abd: 0, flex: 0, rot: 35 }),
        [lArmBone]: elbow(side, 90),
      });
      expect(
        outwardSign *
          (shoulderExtRot.worldPositions[handBone][0] - shoulderExtRot.worldPositions[lArmBone][0]),
      ).toBeGreaterThan(0.12);

      // Antebrazo: con brazo abajo y codo a 90°, pronación (+75°) orienta la palma (-Y local en T-pose) hacia abajo (-Y mundo)
      const pronated = fkWith({
        [uArmBone]: shoulder(side, { abd: 0, flex: 0 }),
        [lArmBone]: lowerArm(side, { flex: 90, pron: 75 }),
      });
      const palmNormalPron = rotateVec3ByQuat([0, -1, 0], pronated.worldQuaternions[handBone]);
      expect(palmNormalPron[1]).toBeLessThan(-0.9);

      // Supinación (-75°) orienta la palma hacia arriba (+Y mundo)
      const supinated = fkWith({
        [uArmBone]: shoulder(side, { abd: 0, flex: 0 }),
        [lArmBone]: lowerArm(side, { flex: 90, pron: -75 }),
      });
      const palmNormalSup = rotateVec3ByQuat([0, -1, 0], supinated.worldQuaternions[handBone]);
      expect(palmNormalSup[1]).toBeGreaterThan(0.9);

      // forearm directo en T-pose gira el pulgar (+Z) hacia abajo (-Y)
      const forearmTPose = fkWith({ [lArmBone]: forearm(side, 60) });
      expect(forearmTPose.worldPositions[thumbTipBone][1]).toBeLessThan(
        base.worldPositions[thumbTipBone][1] - 0.015,
      );

      // Muñeca en T-pose: flexión palmar baja los dedos hacia -Y; desviación radial los lleva hacia +Z
      const wristFlex = fkWith({ [handBone]: wrist(side, { flex: 45 }) });
      expect(wristFlex.worldPositions[midTipBone][1]).toBeLessThan(
        base.worldPositions[midTipBone][1] - 0.07,
      );

      const wristRadDev = fkWith({ [handBone]: wrist(side, { dev: 20 }) });
      expect(wristRadDev.worldPositions[midTipBone][2]).toBeGreaterThan(
        base.worldPositions[midTipBone][2] + 0.03,
      );
    }
  });
});
