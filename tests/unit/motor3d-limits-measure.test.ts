import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import type { FrameResult, SkeletonDefinition } from '@/features/motor3d/core/types';
import { computeForwardKinematics } from '@/features/motor3d/core/skeleton/canonical';
import {
  IDENTITY_QUAT,
  eulerDegToQuat,
  quatAngleDeg,
} from '@/features/motor3d/core/skeleton/conventions';
import {
  ankle,
  clavicle,
  hip,
  knee,
  lowerArm,
  neck,
  shoulder,
  spine,
  wrist,
} from '@/features/motor3d/core/skeleton/anatomy';
import {
  clampBoneQuaternion,
  clampSkeletonPose,
  decomposeSwingTwist,
} from '@/features/motor3d/core/limits/clamp';
import { evaluateExerciseAngles, measureAngle } from '@/features/motor3d/core/measure/angles';
import {
  computeSkeletonContacts,
  measureMaxContactSlideCm,
} from '@/features/motor3d/core/measure/contacts';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

describe('T5.5 — Límites anatómicos (swing-twist) y mediciones (ángulos y contactos)', () => {
  it('decomposeSwingTwist y clampBoneQuaternion preservan poses válidas y recortan excesos', () => {
    // Pose válida dentro de rango no se altera
    const validHip = eulerDegToQuat(hip('left', { flex: 95, abd: 20, rot: 15 }));
    const resValidHip = clampBoneQuaternion('leftUpperLeg', validHip);
    expect(resValidHip.violations).toHaveLength(0);
    expect(quatAngleDeg(resValidHip.quat, validHip)).toBeLessThan(1e-4);

    // Pose de cadera fuera de rango (flexión 160° > 125°, abducción 70° > 45°) se recorta
    const badHip = eulerDegToQuat(hip('left', { flex: 160, abd: 70, rot: 10 }));
    const resBadHip = clampBoneQuaternion('leftUpperLeg', badHip);
    expect(resBadHip.violations.length).toBeGreaterThanOrEqual(2);
    const recheckHip = clampBoneQuaternion('leftUpperLeg', resBadHip.quat);
    expect(recheckHip.violations).toHaveLength(0);

    // Rodilla hiperextendida (-25° < -5°) se recorta a -5°
    const hyperKnee = eulerDegToQuat(knee('right', -25));
    const resKnee = clampBoneQuaternion('rightLowerLeg', hyperKnee);
    expect(resKnee.violations).toHaveLength(1);
    expect(resKnee.violations[0]?.component).toBe('flexion');
    const stKnee = decomposeSwingTwist(resKnee.quat, [1, 0, 0]);
    expect(stKnee.twistDeg).toBeCloseTo(-5, 2);

    // Codo + pronación fuera de rango (flexión 170° > 150°, pronación 110° > 80°)
    const badElbow = eulerDegToQuat(lowerArm('left', { flex: 170, pron: 110 }));
    const resElbow = clampBoneQuaternion('leftLowerArm', badElbow);
    expect(resElbow.violations).toHaveLength(2);
    expect(clampBoneQuaternion('leftLowerArm', resElbow.quat).violations).toHaveLength(0);

    // Hombro válido en Sentadilla Copa (flex 35°, aducción horizontal -20° para juntar manos) pasa limpio
    const gobletShoulder = eulerDegToQuat(shoulder('left', { flex: 35, abd: -20, rot: -10 }));
    expect(clampBoneQuaternion('leftUpperArm', gobletShoulder).violations).toHaveLength(0);

    // Hombro en hiperextensión trasera (-80° < -50°) se recorta
    const badShoulder = eulerDegToQuat(shoulder('right', { flex: -80, abd: 10 }));
    expect(clampBoneQuaternion('rightUpperArm', badShoulder).violations.length).toBeGreaterThan(0);

    // Columna, cuello, clavícula, muñeca, tobillo y dedos fuera de rango son detectados por clampSkeletonPose
    const overloadedFk = computeForwardKinematics(
      SKELETON,
      [0, SKELETON.hipHeight, 0],
      IDENTITY_QUAT,
      undefined,
      {
        spine: [35, 0, 0], // > 20°
        neck: neck({ rot: 85 }), // > 60°
        leftShoulder: clavicle('left', { elev: 45 }), // > 30°
        leftHand: wrist('left', { flex: 95 }), // > 70°
        leftFoot: ankle('left', { dorsi: 40 }), // > 25°
        leftIndexProximal: [0, 0, -120], // > 90°
      },
    );

    const clampedPose = clampSkeletonPose(SKELETON, overloadedFk);
    expect(clampedPose.violations.length).toBeGreaterThanOrEqual(6);
    const secondPass = clampSkeletonPose(SKELETON, clampedPose.fk);
    expect(secondPass.violations).toHaveLength(0);
  });

  it('measureAngle mide con precisión (±0.5°) rodilla, cadera, tronco, codo, hombro, tobillo y columna', () => {
    const poseFk = computeForwardKinematics(
      SKELETON,
      [0, SKELETON.hipHeight, 0],
      IDENTITY_QUAT,
      undefined,
      {
        ...spine({ flex: 18, rot: 30 }),
        leftUpperLeg: hip('left', { flex: 100 }),
        leftLowerLeg: knee('left', 110),
        leftFoot: ankle('left', { dorsi: 15 }),
        rightUpperLeg: hip('right', { flex: -15, abd: 25 }),
        rightFoot: ankle('right', { dorsi: -35 }),
        leftShoulder: clavicle('left', { elev: 12 }),
        leftUpperArm: shoulder('left', { abd: 85, flex: 0 }),
        leftLowerArm: lowerArm('left', { flex: 20, pron: 10 }),
        rightUpperArm: shoulder('right', { abd: 0, flex: 90 }),
        rightLowerArm: lowerArm('right', { flex: 120 }),
      },
    );

    expect(measureAngle(poseFk, 'kneeFlexion', 'left')).toBeCloseTo(110, 1);
    expect(measureAngle(poseFk, 'hipFlexion', 'left')).toBeCloseTo(100, 1);
    expect(measureAngle(poseFk, 'hipExtension', 'right')).toBeCloseTo(15, 1);
    expect(measureAngle(poseFk, 'hipAbduction', 'right')).toBeCloseTo(25, 1);
    expect(measureAngle(poseFk, 'ankleDorsiflexion', 'left')).toBeCloseTo(15, 1);
    expect(measureAngle(poseFk, 'anklePlantarFlexion', 'right')).toBeCloseTo(35, 1);
    expect(measureAngle(poseFk, 'spineFlexionSum')).toBeCloseTo(18, 1);
    expect(Math.abs(measureAngle(poseFk, 'trunkRotation') - 30)).toBeLessThanOrEqual(0.5);
    expect(measureAngle(poseFk, 'trunkFromVertical')).toBeGreaterThan(8);
    expect(measureAngle(poseFk, 'scapularElevation', 'left')).toBeCloseTo(12, 1);
    // Abducción toracohumeral = 85° (glenohumeral) + 12° (elevación clavicular) = 97°
    expect(measureAngle(poseFk, 'shoulderAbduction', 'left')).toBeCloseTo(97, 1);
    expect(measureAngle(poseFk, 'elbowFlexion', 'left')).toBeCloseTo(20, 1);
    expect(measureAngle(poseFk, 'elbowExtensionAngle', 'left')).toBeCloseTo(160, 1);
    expect(measureAngle(poseFk, 'shoulderFlexion', 'right')).toBeCloseTo(90, 1);
    expect(measureAngle(poseFk, 'elbowFlexion', 'right')).toBeCloseTo(120, 1);

    const evaluated = evaluateExerciseAngles(
      poseFk,
      [
        {
          id: 'rodilla',
          label: 'Rodilla izq',
          measure: 'kneeFlexion',
          side: 'left',
          target: { pose: 'abajo', min: 95, max: 125 },
        },
      ],
      'abajo',
    );
    expect(evaluated[0]?.inTarget).toBe(true);
  });

  it('computeSkeletonContacts y measureMaxContactSlideCm verifican holgura de suelo y deslizamiento', () => {
    // En T-pose de pie, ningún hueso penetra Y = 0 y las puntas de los pies rozan Y = 0
    const standingFk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight, 0]);
    const standingContacts = computeSkeletonContacts(SKELETON, standingFk);
    expect(standingContacts.minGroundClearanceMeters).toBeGreaterThanOrEqual(-0.0001);
    expect(standingContacts.contacts.leftToes.groundClearanceMeters).toBeCloseTo(0, 4);

    // Hundir la raíz 3 cm bajo suelo detecta penetración (-0.03 m < -0.005 m)
    const sunkFk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight - 0.03, 0]);
    const sunkContacts = computeSkeletonContacts(SKELETON, sunkFk);
    expect(sunkContacts.minGroundClearanceMeters).toBeCloseTo(-0.03, 4);

    // Deslizamiento de 2.5 cm en leftFoot durante [0, 0.5]
    const fakeFrames: Array<Pick<FrameResult, 'u' | 'boneWorldPositions' | 'mirrored'>> = [
      {
        u: 0.1,
        mirrored: false,
        boneWorldPositions: { ...standingFk.worldPositions, leftFoot: [0.1, 0.07, 0.0] },
      },
      {
        u: 0.4,
        mirrored: false,
        boneWorldPositions: { ...standingFk.worldPositions, leftFoot: [0.1, 0.07, 0.025] },
      },
      {
        u: 0.8,
        mirrored: false,
        boneWorldPositions: { ...standingFk.worldPositions, leftFoot: [0.1, 0.07, 0.2] },
      },
    ];

    expect(measureMaxContactSlideCm(fakeFrames, 'leftFoot', [0, 0.5])).toBeCloseTo(2.5, 4);
  });
});
