import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import {
  ARTICULATED_BONES,
  BONE_PARENT,
  FINGER_NAMES,
  HUMAN_BONES,
  MIRROR_BONE_MAP,
  SPINE_BONES,
  computeForwardKinematics,
  computeSkeletonContacts,
  distanceVec3,
  getFingerBones,
  mirrorVec3Sagittal,
  type HumanBone,
  type SkeletonDefinition,
} from '@/features/motor3d/core';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

describe('T5.8 — Esqueleto de prueba provisional (skeletons/prueba.json)', () => {
  it('cumple RF-ANI-01: 55 huesos VRM 1.0, dedos con 3 falanges + pulgar, clavículas, >= 3 columna y pies con dedos', () => {
    expect(SKELETON.id).toBe('prueba');
    expect(SKELETON.heightMeters).toBeCloseTo(1.72, 2);
    expect(SKELETON.hipHeight).toBeCloseTo(0.91, 2);

    for (const bone of HUMAN_BONES) {
      const def = SKELETON.bones[bone];
      expect(def, `Falta el hueso ${bone} en prueba.json`).toBeDefined();
      expect(def?.name).toBe(bone);
      expect(def?.parent).toBe(BONE_PARENT[bone]);
    }

    // Columna >= 3 segmentos + cuello + cabeza
    expect(SPINE_BONES.every((b) => Boolean(SKELETON.bones[b]))).toBe(true);
    expect(SKELETON.bones.neck).toBeDefined();
    expect(SKELETON.bones.head).toBeDefined();

    // Clavículas y dedos del pie
    expect(SKELETON.bones.leftShoulder).toBeDefined();
    expect(SKELETON.bones.rightShoulder).toBeDefined();
    expect(SKELETON.bones.leftToes).toBeDefined();
    expect(SKELETON.bones.rightToes).toBeDefined();

    // 5 dedos × 3 falanges por mano (incluido pulgar)
    for (const side of ['left', 'right'] as const) {
      for (const finger of FINGER_NAMES) {
        const phalanges = getFingerBones(side, finger);
        expect(phalanges).toHaveLength(3);
        for (const pBone of phalanges) {
          const offset = SKELETON.bones[pBone]!.localOffset;
          const len = Math.hypot(offset[0], offset[1], offset[2]);
          expect(len).toBeGreaterThan(0.015);
          expect(len).toBeLessThan(0.11);
        }
      }
    }
  });

  it('tiene simetría bilateral exacta (left <-> right), proporciones humanas reales y apoyo en Y = 0', () => {
    for (const bone of ARTICULATED_BONES as readonly HumanBone[]) {
      const mirrorBone = MIRROR_BONE_MAP[bone];
      const defA = SKELETON.bones[bone]!;
      const defB = SKELETON.bones[mirrorBone]!;

      expect(defB.localOffset).toEqual(mirrorVec3Sagittal(defA.localOffset));
      expect(defB.radius).toBeCloseTo(defA.radius ?? 0, 6);
    }

    const fk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight, 0]);
    const contacts = computeSkeletonContacts(SKELETON, fk);

    // En reposo de pie las plantas rozan Y = 0 sin atravesar el suelo
    expect(contacts.minGroundClearanceMeters).toBeCloseTo(0, 4);
    expect(contacts.contacts.leftToes.groundClearanceMeters).toBeCloseTo(0, 4);
    expect(contacts.contacts.rightToes.groundClearanceMeters).toBeCloseTo(0, 4);

    // Longitudes antropométricas estándar (en metros)
    const femurLen = distanceVec3(fk.worldPositions.leftUpperLeg, fk.worldPositions.leftLowerLeg);
    const tibiaLen = distanceVec3(fk.worldPositions.leftLowerLeg, fk.worldPositions.leftFoot);
    const humerusLen = distanceVec3(fk.worldPositions.leftUpperArm, fk.worldPositions.leftLowerArm);
    const forearmLen = distanceVec3(fk.worldPositions.leftLowerArm, fk.worldPositions.leftHand);
    const shoulderWidth = distanceVec3(
      fk.worldPositions.leftUpperArm,
      fk.worldPositions.rightUpperArm,
    );

    expect(femurLen).toBeGreaterThan(0.38);
    expect(femurLen).toBeLessThan(0.48);
    expect(tibiaLen).toBeGreaterThan(0.36);
    expect(tibiaLen).toBeLessThan(0.46);
    expect(humerusLen).toBeGreaterThan(0.24);
    expect(humerusLen).toBeLessThan(0.34);
    expect(forearmLen).toBeGreaterThan(0.22);
    expect(forearmLen).toBeLessThan(0.3);
    expect(shoulderWidth).toBeCloseTo(0.36, 2);
  });
});
