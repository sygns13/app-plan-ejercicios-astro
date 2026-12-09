import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import type { HandPoseId, Side, SkeletonDefinition, Vec3 } from '@/features/motor3d/core/types';
import { computeForwardKinematics } from '@/features/motor3d/core/skeleton/canonical';
import {
  addVec3,
  normalizeVec3,
  rotateVec3ByQuat,
} from '@/features/motor3d/core/skeleton/conventions';
import { clampSkeletonPose } from '@/features/motor3d/core/limits/clamp';
import {
  HANDLE_DIAMETERS_METERS,
  HAND_POSE_LIBRARY,
  getHandPoseEulers,
  getHandPoseQuaternions,
} from '@/features/motor3d/core/hands/library';
import {
  applyWorldCylinderHandWrap,
  computePalmGripLocalOffset,
  measureHandWorldCylinderMetrics,
  wrapHandToLocalCylinder,
} from '@/features/motor3d/core/hands/wrap';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

describe('T5.6 — Biblioteca de manos y ajuste a mangos cilíndricos (wrap)', () => {
  it('define las 7 poses de mano dentro de los límites anatómicos en ambos lados', () => {
    const poseIds = Object.keys(HAND_POSE_LIBRARY) as HandPoseId[];
    expect(poseIds).toEqual([
      'relajada',
      'puno_relajado',
      'plana',
      'agarre_cilindro',
      'copa',
      'apoyo_muslo',
      'antebrazo',
    ]);

    for (const poseId of poseIds) {
      for (const side of ['left', 'right'] as Side[]) {
        const quats = getHandPoseQuaternions(side, poseId);
        const eulers = getHandPoseEulers(side, poseId);
        expect(Object.keys(quats)).toHaveLength(15);
        expect(Object.keys(eulers)).toHaveLength(15);

        const fk = computeForwardKinematics(
          SKELETON,
          [0, SKELETON.hipHeight, 0],
          [0, 0, 0, 1],
          quats,
        );
        const clamped = clampSkeletonPose(SKELETON, fk);
        expect(
          clamped.violations,
          `Violación de límites en pose de mano ${poseId} (${side})`,
        ).toHaveLength(0);
      }
    }
  });

  it('wrap ajusta dedos a mangos de 28 mm, 30 mm, 32 mm y barra Z angulada con penetración <= 3 mm y separación <= 5 mm', () => {
    const cases: Array<{ name: string; diameter: number; axisLocal: Vec3 }> = [
      {
        name: 'barra plana 28 mm',
        diameter: HANDLE_DIAMETERS_METERS.barbell,
        axisLocal: [0, 0, 1],
      },
      { name: 'rodillo 30 mm', diameter: HANDLE_DIAMETERS_METERS.abwheel, axisLocal: [0, 0, 1] },
      { name: 'mancuerna 32 mm', diameter: HANDLE_DIAMETERS_METERS.dumbbell, axisLocal: [0, 0, 1] },
      {
        name: 'barra Z 28 mm angulada 22°',
        diameter: HANDLE_DIAMETERS_METERS.ezbar,
        axisLocal: normalizeVec3([
          Math.sin((22 * Math.PI) / 180),
          0,
          Math.cos((22 * Math.PI) / 180),
        ]),
      },
    ];

    for (const c of cases) {
      const radius = c.diameter / 2;
      for (const side of ['left', 'right'] as Side[]) {
        const centerLocal = computePalmGripLocalOffset(SKELETON, side, radius);
        const wrapped = wrapHandToLocalCylinder(SKELETON, side, {
          centerLocal,
          axisLocal: c.axisLocal,
          radius,
        });

        // RF-ANI-04 y design.md §5.7: penetración <= 3 mm (0.003 m) y separación <= 5 mm (0.005 m)
        expect(
          wrapped.maxPenetrationMeters,
          `Penetración excesiva en ${c.name} (${side})`,
        ).toBeLessThanOrEqual(0.003);
        expect(
          wrapped.maxContactGapMeters,
          `Separación excesiva en ${c.name} (${side})`,
        ).toBeLessThanOrEqual(0.005);

        const contactingCount = wrapped.fingers.filter((f) => f.inContact).length;
        expect(
          contactingCount,
          `Dedos en contacto insuficientes en ${c.name}`,
        ).toBeGreaterThanOrEqual(4);

        // Respeta límites articulares de dedos y pulgar
        const fk = computeForwardKinematics(
          SKELETON,
          [0, SKELETON.hipHeight, 0],
          [0, 0, 0, 1],
          wrapped.boneQuats,
        );
        expect(clampSkeletonPose(SKELETON, fk).violations).toHaveLength(0);
      }
    }
  });

  it('applyWorldCylinderHandWrap y measureHandWorldCylinderMetrics coinciden en espacio mundo', () => {
    const baseFk = computeForwardKinematics(SKELETON, [0, SKELETON.hipHeight, 0]);
    const radius = HANDLE_DIAMETERS_METERS.dumbbell / 2;
    const localCenter = computePalmGripLocalOffset(SKELETON, 'left', radius);
    const worldCenter = addVec3(
      baseFk.worldPositions.leftHand,
      rotateVec3ByQuat(localCenter, baseFk.worldQuaternions.leftHand),
    );
    const worldAxis: Vec3 = [0, 0, 1];

    const { fk: wrappedFk } = applyWorldCylinderHandWrap(
      SKELETON,
      'left',
      baseFk,
      worldCenter,
      worldAxis,
      radius,
    );

    const metrics = measureHandWorldCylinderMetrics(
      SKELETON,
      'left',
      wrappedFk,
      worldCenter,
      worldAxis,
      radius,
    );

    expect(metrics.maxPenetrationMeters).toBeLessThanOrEqual(0.003);
    expect(metrics.maxContactGapMeters).toBeLessThanOrEqual(0.005);
    expect(metrics.contactingFingers).toBeGreaterThanOrEqual(4);
  });
});
