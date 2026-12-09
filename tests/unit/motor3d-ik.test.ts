import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import type { SkeletonDefinition, Vec3 } from '@/features/motor3d/core/types';
import { computeForwardKinematics } from '@/features/motor3d/core/skeleton/canonical';
import {
  IDENTITY_QUAT,
  dotVec3,
  normalizeVec3,
  quatAngleDeg,
  rotateVec3ByQuat,
  subVec3,
} from '@/features/motor3d/core/skeleton/conventions';
import { shoulder, spine } from '@/features/motor3d/core/skeleton/anatomy';
import { computeSoftReachDistance, solveTwoBoneIK } from '@/features/motor3d/core/ik/twoBone';
import { applyFootPlant } from '@/features/motor3d/core/ik/footPlant';
import { applyHandGripAlign, applyHandSurfaceAlign } from '@/features/motor3d/core/ik/handAlign';
import { applyLookAt, getHeadGazeDirection } from '@/features/motor3d/core/ik/lookAt';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

describe('T5.4 — Cinemática inversa (twoBone + soft IK, footPlant, handAlign, lookAt)', () => {
  it('alcanza objetivos de piernas y brazos con error <= 1 mm (0.001 m) y orienta hacia el polo', () => {
    // Sentadilla profunda: cadera baja a Y = 0.52 m, Z = -0.14 m, pies plantados en Y = 0.07 m
    const squatFk = computeForwardKinematics(
      SKELETON,
      [0, 0.52, -0.14],
      IDENTITY_QUAT,
      undefined,
      spine({ flex: 20 }),
    );

    const footLeftTarget: Vec3 = [0.17, 0.07, 0.04];
    const footRightTarget: Vec3 = [-0.17, 0.07, 0.04];

    const resLeftLeg = solveTwoBoneIK(
      SKELETON,
      'leftLeg',
      squatFk,
      footLeftTarget,
      [0.32, 0.45, 0.8],
    );
    const resBothLegs = solveTwoBoneIK(
      SKELETON,
      'rightLeg',
      resLeftLeg.fk,
      footRightTarget,
      [-0.32, 0.45, 0.8],
    );

    expect(resLeftLeg.diagnostic.unreachable).toBe(false);
    expect(resLeftLeg.diagnostic.errorMeters).toBeLessThanOrEqual(0.001);
    expect(resBothLegs.diagnostic.unreachable).toBe(false);
    expect(resBothLegs.diagnostic.errorMeters).toBeLessThanOrEqual(0.001);

    // Las rodillas deben apuntar hacia adelante (+Z) y ligeramente afuera (±X) siguiendo el polo
    expect(resBothLegs.fk.worldPositions.leftLowerLeg[2]).toBeGreaterThan(0.15);
    expect(resBothLegs.fk.worldPositions.leftLowerLeg[0]).toBeGreaterThan(0.12);
    expect(resBothLegs.fk.worldPositions.rightLowerLeg[0]).toBeLessThan(-0.12);

    // Brazos sujetando mancuerna en copa frente al pecho
    const armBaseFk = computeForwardKinematics(
      SKELETON,
      [0, SKELETON.hipHeight, 0],
      IDENTITY_QUAT,
      undefined,
      {
        leftUpperArm: shoulder('left', { abd: 20, flex: 35 }),
        rightUpperArm: shoulder('right', { abd: 20, flex: 35 }),
      },
    );

    const handLeftTarget: Vec3 = [0.06, 1.18, 0.24];
    const handRightTarget: Vec3 = [-0.06, 1.18, 0.24];

    const armL = solveTwoBoneIK(
      SKELETON,
      'leftArm',
      armBaseFk,
      handLeftTarget,
      [0.2, 0.6, 0.25], // polo codo abajo
    );
    const armR = solveTwoBoneIK(SKELETON, 'rightArm', armL.fk, handRightTarget, [-0.2, 0.6, 0.25]);

    expect(armL.diagnostic.errorMeters).toBeLessThanOrEqual(0.001);
    expect(armR.diagnostic.errorMeters).toBeLessThanOrEqual(0.001);
    // Los codos quedan debajo de las manos
    expect(armR.fk.worldPositions.leftLowerArm[1]).toBeLessThan(handLeftTarget[1]);
    expect(armR.fk.worldPositions.rightLowerArm[1]).toBeLessThan(handRightTarget[1]);
  });

  it('mantiene error <= 1 mm en barrido hasta 99.5%, suaviza sin saltos y detecta objetivos inalcanzables', () => {
    const baseFk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight, 0]);
    const hipPos = baseFk.worldPositions.leftUpperLeg;
    const legLen = 0.43 + 0.41; // 0.84 m

    let prevKneeQuat = baseFk.localQuaternions.leftLowerLeg;
    for (let ratio = 0.5; ratio <= 0.995; ratio += 0.015) {
      const target: Vec3 = [hipPos[0], hipPos[1] - legLen * ratio, hipPos[2]];
      const solved = solveTwoBoneIK(SKELETON, 'leftLeg', baseFk, target, [hipPos[0], hipPos[1], 1]);
      expect(solved.diagnostic.unreachable).toBe(false);
      expect(solved.diagnostic.errorMeters).toBeLessThanOrEqual(0.001);

      if (ratio > 0.51) {
        const stepDeg = quatAngleDeg(prevKneeQuat, solved.fk.localQuaternions.leftLowerLeg);
        expect(stepDeg).toBeLessThan(15);
      }
      prevKneeQuat = solved.fk.localQuaternions.leftLowerLeg;
    }

    // Más allá de 99.5% se reporta como inalcanzable y no estira los huesos
    const overTarget: Vec3 = [hipPos[0], hipPos[1] - legLen * 1.05, hipPos[2]];
    const overSolved = solveTwoBoneIK(SKELETON, 'leftLeg', baseFk, overTarget, [0.1, 0.5, 1]);
    expect(overSolved.diagnostic.unreachable).toBe(true);
    const actualReach = Math.hypot(
      overSolved.fk.worldPositions.leftFoot[0] - hipPos[0],
      overSolved.fk.worldPositions.leftFoot[1] - hipPos[1],
      overSolved.fk.worldPositions.leftFoot[2] - hipPos[2],
    );
    expect(actualReach).toBeLessThanOrEqual(legLen + 1e-6);

    // Curva soft reach es continua y estrictamente acotada por maxDist
    expect(computeSoftReachDistance(0.95, 0.05, 1.0, 0.98)).toBeCloseTo(0.95, 6);
    expect(computeSoftReachDistance(1.2, 0.05, 1.0, 0.98)).toBeLessThan(1.0);
  });

  it('footPlant alinea la planta a terreno con pendiente (+12°) y extiende dedos al elevar talón', () => {
    const baseFk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight, 0]);
    const slopeRad = (12 * Math.PI) / 180;
    // Pendiente de subida (+Z sube): normal inclinada hacia -Z
    const slopeNormal: Vec3 = [0, Math.cos(slopeRad), -Math.sin(slopeRad)];

    const planted = applyFootPlant(SKELETON, 'left', baseFk, { surfaceNormal: slopeNormal });
    const footUpWorld = rotateVec3ByQuat([0, 1, 0], planted.worldQuaternions.leftFoot);
    expect(dotVec3(footUpWorld, slopeNormal)).toBeGreaterThan(0.999);

    // Al despegar el talón 35°, los dedos del pie se extienden para mantenerse apoyados
    const calfRaise = applyFootPlant(SKELETON, 'left', baseFk, { heelLiftDeg: 35 });
    expect(calfRaise.localRotations.leftToes[0]).toBeCloseTo(-35, 3);
  });

  it('handAlign orienta la palma y el eje del mango en barra y en apoyo plano en suelo', () => {
    const baseFk = computeForwardKinematics(
      SKELETON,
      [0, SKELETON.hipHeight, 0],
      IDENTITY_QUAT,
      undefined,
      {
        leftUpperArm: shoulder('left', { abd: 10, flex: 25 }),
        rightUpperArm: shoulder('right', { abd: 10, flex: 25 }),
      },
    );

    // Agarre prono en barra horizontal (eje X, palma mira hacia atrás -Z)
    const alignedL = applyHandGripAlign(SKELETON, 'left', baseFk, {
      axis: [1, 0, 0],
      palmDirection: [0, 0, -1],
    });
    const alignedBoth = applyHandGripAlign(SKELETON, 'right', alignedL, {
      axis: [1, 0, 0],
      palmDirection: [0, 0, -1],
    });

    const palmWorldL = rotateVec3ByQuat([0, -1, 0], alignedBoth.worldQuaternions.leftHand);
    const palmWorldR = rotateVec3ByQuat([0, -1, 0], alignedBoth.worldQuaternions.rightHand);
    const axisWorldL = rotateVec3ByQuat([0, 0, 1], alignedBoth.worldQuaternions.leftHand);
    const axisWorldR = rotateVec3ByQuat([0, 0, 1], alignedBoth.worldQuaternions.rightHand);

    expect(dotVec3(palmWorldL, [0, 0, -1])).toBeGreaterThan(0.999);
    expect(dotVec3(palmWorldR, [0, 0, -1])).toBeGreaterThan(0.999);
    expect(Math.abs(dotVec3(axisWorldL, [1, 0, 0]))).toBeGreaterThan(0.999);
    expect(Math.abs(dotVec3(axisWorldR, [1, 0, 0]))).toBeGreaterThan(0.999);

    // Mano plana sobre el suelo (normal +Y => palma mira a -Y)
    const flatHand = applyHandSurfaceAlign(SKELETON, 'left', baseFk, [0, 1, 0], [0, 0, 1]);
    const flatPalm = rotateVec3ByQuat([0, -1, 0], flatHand.worldQuaternions.leftHand);
    expect(dotVec3(flatPalm, [0, -1, 0])).toBeGreaterThan(0.999);
  });

  it('lookAt dirige la mirada hacia el objetivo repartiendo entre cuello y cabeza con límites', () => {
    const tiltedTorsoFk = computeForwardKinematics(
      SKELETON,
      [0, SKELETON.hipHeight, 0],
      IDENTITY_QUAT,
      undefined,
      spine({ flex: 25 }),
    );

    const target: Vec3 = [0.8, 1.6, 2.0];
    const looked = applyLookAt(SKELETON, tiltedTorsoFk, target);
    const expectedDir = normalizeVec3(subVec3(target, looked.worldPositions.head));
    const actualGaze = getHeadGazeDirection(looked);

    expect(dotVec3(actualGaze, expectedDir)).toBeGreaterThan(0.98);

    // Ambos huesos (neck y head) participan en la rotación
    expect(quatAngleDeg(looked.localQuaternions.neck, IDENTITY_QUAT)).toBeGreaterThan(3);
    expect(quatAngleDeg(looked.localQuaternions.head, IDENTITY_QUAT)).toBeGreaterThan(3);

    // Objetivo detrás del avatar (180°) es acotado por maxRotDeg (60°) sin girar la cabeza como búho
    const behind = applyLookAt(SKELETON, tiltedTorsoFk, [0.1, 1.5, -3.0]);
    const totalCervicalTurn =
      quatAngleDeg(behind.localQuaternions.neck, IDENTITY_QUAT) +
      quatAngleDeg(behind.localQuaternions.head, IDENTITY_QUAT);
    expect(totalCervicalTurn).toBeLessThanOrEqual(76);
  });
});
