import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import type {
  IKConstraint,
  PoseKey,
  SkeletonDefinition,
  TempoSpec,
  TimelineKey,
} from '@/features/motor3d/core/types';
import { computeForwardKinematics } from '@/features/motor3d/core/skeleton/canonical';
import { eulerDegToQuat, scaleVec3 } from '@/features/motor3d/core/skeleton/conventions';
import { elbow, hip, knee, shoulder, spine } from '@/features/motor3d/core/skeleton/anatomy';
import {
  mirrorIKConstraint,
  mirrorIdentifier,
  mirrorPoseKey,
} from '@/features/motor3d/core/skeleton/mirror';
import { applyPoseOverride, blendPoses } from '@/features/motor3d/core/pose/blend';
import { evaluateTimeline } from '@/features/motor3d/core/pose/timeline';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

describe('T5.3 — PoseBlend, Timeline y espejado sagital', () => {
  it('blendPoses interpola raíz en unidades H y rotaciones óseas por slerp (camino corto)', () => {
    const poseTop: PoseKey = {
      root: { position: [0, 1.0, 0], rotation: [0, 0, 0] },
      bones: {
        leftUpperLeg: hip('left', { flex: 0 }),
        leftLowerLeg: knee('left', 0),
      },
      hands: { left: 'copa', right: 'copa' },
      gaze: [0, 1.5, 2],
    };

    const poseBottom: PoseKey = {
      root: { position: [0, 0.56, -0.16], rotation: [12, 0, 0] },
      bones: {
        leftUpperLeg: hip('left', { flex: 100 }),
        leftLowerLeg: knee('left', 110),
      },
      hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
      gaze: [0, 1.1, 2],
    };

    const mid = blendPoses(poseTop, poseBottom, 0.5);
    expect(mid.rootPositionH[1]).toBeCloseTo(0.78, 5);
    expect(mid.rootPositionH[2]).toBeCloseTo(-0.08, 5);
    expect(mid.rootRotation[0]).toBeCloseTo(6, 4);
    expect(mid.pose.bones?.leftLowerLeg?.[0]).toBeCloseTo(55, 4);
    expect(mid.pose.hands?.left).toBe('agarre_cilindro');
    expect(mid.pose.gaze).toEqual([0, 1.3, 2]);

    // applyPoseOverride mezcla parcialmente un error (fault) con amount = 0.5 y root/hands/gaze con amount = 0.8
    const faultOverride: PoseKey = {
      root: { position: [0, 0.48, -0.1], rotation: [24, 0, 0] },
      bones: {
        leftLowerLeg: knee('left', 30),
      },
      hands: { left: 'plana' },
      gaze: [0, 0.5, 2],
    };
    const withFault = applyPoseOverride(poseBottom, faultOverride, 0.5);
    expect(withFault.bones?.leftLowerLeg?.[0]).toBeCloseTo(70, 4);
    expect(withFault.root?.position[1]).toBeCloseTo(0.52, 4);
    expect(withFault.root?.rotation?.[0]).toBeCloseTo(18, 3);
    expect(withFault.hands?.left).toBe('plana');
    expect(withFault.gaze).toEqual([0, 0.8, 2]);
    // Los huesos no tocados en override permanecen intactos
    expect(withFault.bones?.leftUpperLeg).toEqual(poseBottom.bones?.leftUpperLeg);
    expect(applyPoseOverride(poseBottom, undefined, 1)).toBe(poseBottom);
  });

  it('evaluateTimeline cubre 1 sola clave, primera clave desplazada (at > 0) y validación de vacío', () => {
    const cycle: TempoSpec = { kind: 'cycle', periodSec: 2 };
    expect(() => evaluateTimeline([], cycle, 0.5)).toThrow();

    const single = evaluateTimeline([{ at: 0, pose: 'unica' }], cycle, 0.4);
    expect(single).toEqual({ poseA: 'unica', poseB: 'unica', rawWeight: 0, weight: 0 });

    const shifted = evaluateTimeline(
      [
        { at: 0.2, pose: 'a', ease: 'linear' },
        { at: 0.7, pose: 'b', ease: 'linear' },
      ],
      cycle,
      0.05,
    );
    expect(shifted.poseA).toBe('b');
    expect(shifted.poseB).toBe('a');
    expect(shifted.weight).toBeGreaterThan(0);
    expect(shifted.weight).toBeLessThan(1);
  });

  it('evaluateTimeline resuelve TempoMark y números, aplica easing y envuelve ciclos sin NaN', () => {
    const tempo: TempoSpec = {
      kind: 'reps',
      eccentric: 3,
      bottomHold: 0, // pausa 0 s para verificar resistencia ante claves coincidentes
      concentric: 1,
      topHold: 1,
      startAt: 'top',
    };

    const timeline: TimelineKey[] = [
      { at: 'start', pose: 'arriba', ease: 'smooth' },
      { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
      { at: 'bottomHoldEnd', pose: 'abajo', ease: 'easeOut' },
      { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    ];

    // En mitad de la excéntrica (t = 1.5 s de 5 s -> u = 0.3, mitad de [0, 0.6])
    const midEcc = evaluateTimeline(timeline, tempo, 0.3);
    expect(midEcc.poseA).toBe('arriba');
    expect(midEcc.poseB).toBe('abajo');
    expect(midEcc.rawWeight).toBeCloseTo(0.5, 5);
    expect(midEcc.weight).toBeCloseTo(0.5, 5);

    // En mitad de la concéntrica (entre 0.6 y 0.8 -> u = 0.7 -> rawWeight = 0.5, easeOut = 0.75)
    const midConc = evaluateTimeline(timeline, tempo, 0.7);
    expect(midConc.poseA).toBe('abajo');
    expect(midConc.poseB).toBe('arriba');
    expect(midConc.rawWeight).toBeCloseTo(0.5, 5);
    expect(midConc.weight).toBeCloseTo(0.75, 5);

    // En la cola final u = 0.9 (después de concentricEnd = 0.8 -> envuelve hacia 'arriba' en 1.0)
    const tail = evaluateTimeline(timeline, tempo, 0.9);
    expect(tail.poseA).toBe('arriba');
    expect(tail.poseB).toBe('arriba');
    expect(Number.isNaN(tail.weight)).toBe(false);
  });

  it('mirrorPoseKey es involutiva y produce simetría mundial exacta (x_der = -x_izq) en FK', () => {
    const lungeLeft: PoseKey = {
      root: { position: [0.04, 0.76, -0.05], rotation: [8, 12, -5] },
      bones: {
        ...spine({ flex: 15, lat: 10, rot: 22 }),
        leftUpperLeg: hip('left', { flex: 85, abd: 8, rot: 10 }),
        leftLowerLeg: knee('left', 90),
        rightUpperLeg: hip('right', { flex: -18, abd: 4, rot: -5 }),
        rightLowerLeg: knee('right', 85),
        leftUpperArm: shoulder('left', { flex: 35, abd: 20, rot: 15 }),
        leftLowerArm: elbow('left', 75),
        rightUpperArm: shoulder('right', { flex: -15, abd: 10, rot: -10 }),
        rightLowerArm: elbow('right', 30),
      },
      hands: { left: 'agarre_cilindro', right: 'plana' },
      gaze: { follow: 'leftHand' },
    };

    const lungeRight = mirrorPoseKey(lungeLeft);
    const roundTrip = mirrorPoseKey(lungeRight);

    expect(roundTrip.hands).toEqual(lungeLeft.hands);
    expect(roundTrip.gaze).toEqual(lungeLeft.gaze);
    expect(lungeRight.gaze).toEqual({ follow: 'rightHand' });

    const fkLeft = computeForwardKinematics(
      SKELETON,
      scaleVec3(lungeLeft.root!.position, SKELETON.hipHeight),
      eulerDegToQuat(lungeLeft.root!.rotation!),
      undefined,
      lungeLeft.bones,
    );
    const fkRight = computeForwardKinematics(
      SKELETON,
      scaleVec3(lungeRight.root!.position, SKELETON.hipHeight),
      eulerDegToQuat(lungeRight.root!.rotation!),
      undefined,
      lungeRight.bones,
    );

    // La mano derecha en la pose espejada debe caer exactamente en [-x, y, z] de la mano izquierda original
    expect(fkRight.worldPositions.rightHand[0]).toBeCloseTo(-fkLeft.worldPositions.leftHand[0], 5);
    expect(fkRight.worldPositions.rightHand[1]).toBeCloseTo(fkLeft.worldPositions.leftHand[1], 5);
    expect(fkRight.worldPositions.rightHand[2]).toBeCloseTo(fkLeft.worldPositions.leftHand[2], 5);

    // El pie derecho en la pose espejada debe caer exactamente en [-x, y, z] del pie izquierdo original
    expect(fkRight.worldPositions.rightFoot[0]).toBeCloseTo(-fkLeft.worldPositions.leftFoot[0], 5);
    expect(fkRight.worldPositions.rightFoot[1]).toBeCloseTo(fkLeft.worldPositions.leftFoot[1], 5);
    expect(fkRight.worldPositions.rightFoot[2]).toBeCloseTo(fkLeft.worldPositions.leftFoot[2], 5);

    // Y la cabeza (hueso central) debe reflejar X y conservar Y, Z
    expect(fkRight.worldPositions.head[0]).toBeCloseTo(-fkLeft.worldPositions.head[0], 5);
    expect(fkRight.worldPositions.head[1]).toBeCloseTo(fkLeft.worldPositions.head[1], 5);
    expect(fkRight.worldPositions.head[2]).toBeCloseTo(fkLeft.worldPositions.head[2], 5);
  });

  it('mirrorIKConstraint e mirrorIdentifier reflejan cadenas, objetivos y vectores polares', () => {
    expect(mirrorIdentifier('left')).toBe('right');
    expect(mirrorIdentifier('right')).toBe('left');
    expect(mirrorIdentifier('izq')).toBe('der');
    expect(mirrorIdentifier('der')).toBe('izq');
    expect(mirrorIdentifier('leftDumbbell')).toBe('rightDumbbell');
    expect(mirrorIdentifier('rightDumbbell')).toBe('leftDumbbell');
    expect(mirrorIdentifier('mancuerna_izq')).toBe('mancuerna_der');
    expect(mirrorIdentifier('mancuerna_der')).toBe('mancuerna_izq');
    expect(mirrorIdentifier('grip_left')).toBe('grip_right');
    expect(mirrorIdentifier('grip_right')).toBe('grip_left');
    expect(mirrorIdentifier('barra')).toBe('barra');

    expect(mirrorPoseKey({ gaze: 'forward' }).gaze).toBe('forward');
    expect(mirrorPoseKey({ gaze: [0.4, 1.2, 2] }).gaze).toEqual([-0.4, 1.2, 2]);
    expect(mirrorPoseKey({ gaze: { follow: 'mancuerna_izq' } }).gaze).toEqual({
      follow: 'mancuerna_der',
    });

    const ik: IKConstraint = {
      chain: 'leftLeg',
      target: { kind: 'world', position: [0.18, 0.07, 0.12] },
      pole: { relativeTo: 'leftUpperLeg', offset: [0.05, 0.1, 0.6] },
      alignEnd: 'ground',
    };
    const mirrored = mirrorIKConstraint(ik);
    expect(mirrored.chain).toBe('rightLeg');
    expect(mirrored.target).toEqual({ kind: 'world', position: [-0.18, 0.07, 0.12] });
    expect(mirrored.pole).toEqual({ relativeTo: 'rightUpperLeg', offset: [-0.05, 0.1, 0.6] });

    const fnConstraint: IKConstraint = {
      chain: 'leftArm',
      target: () => ({ kind: 'bone', bone: 'leftUpperLeg', offset: [0.04, 0.1, 0.05] }),
      pole: [0.3, 0.8, -0.4],
    };
    const mirroredFn = mirrorIKConstraint(fnConstraint);
    expect(mirroredFn.chain).toBe('rightArm');
    expect(mirroredFn.pole).toEqual([-0.3, 0.8, -0.4]);
    if (typeof mirroredFn.target === 'function') {
      expect(
        mirroredFn.target({
          u: 0,
          rep: 1,
          side: 'right',
          phase: 'cycle',
          hipHeight: 0.91,
          boneWorldPositions: {},
          equipmentTransforms: {},
        }),
      ).toEqual({ kind: 'bone', bone: 'rightUpperLeg', offset: [-0.04, 0.1, 0.05] });
    }
  });
});
