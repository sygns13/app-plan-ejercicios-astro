import {
  clavicle,
  shoulder,
  spine,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

function resolveRowFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  const footZ = (0.04 + (m.restAnkleY / m.hipHeight - 0.092) * 2.5) * m.hipHeight;
  return [sign * m.hipHalfWidth * 1.18, m.restAnkleY, footZ];
}

function resolveRowKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.2, 0.52 * m.hipHeight, 0.75 * m.hipHeight];
}

/**
 * 37. Remo Inclinado con Barra Plana Agarre Supino — `T8.2` (Viernes Full Body, `P-077`).
 */
export const remoBarraSupinoDefinition: ExerciseDefinition = {
  id: 'remo_barra_supino',
  category: 'torso',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'barra',
      type: 'barbell',
      params: {
        handleDiameter: 0.028,
        gripHalfWidth: 0.228,
        plateRadius: 0.145,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          abajo: {
            position: [0, 0.765, 0.145],
            rotation: [14, 0, 0],
          },
          arriba: {
            position: [0, 0.92, -0.025],
            rotation: [-10, 0, 0],
          },
        },
        faultKeys: {
          tiron_lumbar: {
            arriba: {
              position: [0, 1.07, 0.015],
              rotation: [-16, 0, 0],
            },
          },
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    concentric: 1.1,
    topHold: 1.0,
    eccentric: 2.2,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: {
    abajo: {
      root: {
        position: [0, 0.945, -0.215],
        rotation: [42, 0, 0],
      },
      bones: {
        ...spine({ flex: 8 }),
        leftShoulder: clavicle('left', { elev: -4, prot: 8 }),
        rightShoulder: clavicle('right', { elev: -4, prot: 8 }),
        leftUpperArm: shoulder('left', { flex: 50, abd: 8, rot: 12 }),
        rightUpperArm: shoulder('right', { flex: 50, abd: 8, rot: 12 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.35, 1.4],
    },
    arriba: {
      root: {
        position: [0, 0.945, -0.215],
        rotation: [42, 0, 0],
      },
      bones: {
        ...spine({ flex: 8 }),
        leftShoulder: clavicle('left', { elev: -4, prot: -12 }),
        rightShoulder: clavicle('right', { elev: -4, prot: -12 }),
        leftUpperArm: shoulder('left', { flex: -24, abd: 22, rot: 14 }),
        rightUpperArm: shoulder('right', { flex: -24, abd: 22, rot: 14 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.35, 1.4],
    },
  },
  timeline: [
    { at: 'start', pose: 'abajo', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    { at: 'topHoldEnd', pose: 'arriba', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'end', pose: 'abajo', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveRowFootTarget('left', s) }),
      pole: (s) => resolveRowKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveRowFootTarget('right', s) }),
      pole: (s) => resolveRowKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'barra', grip: 'supineLeft' },
      pole: (s) => {
        const uc = s.boneWorldPositions.upperChest ?? [0, 1.2 * s.hipHeight, 0.1 * s.hipHeight];
        const pull =
          s.poseB === 'arriba'
            ? (s.blendWeight ?? 1)
            : s.poseA === 'arriba'
              ? 1 - (s.blendWeight ?? 0)
              : 0;
        return [uc[0] + (0.18 + 0.155 * pull), uc[1] - 0.19, uc[2] - 0.52];
      },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'barra', grip: 'supineRight' },
      pole: (s) => {
        const uc = s.boneWorldPositions.upperChest ?? [0, 1.2 * s.hipHeight, 0.1 * s.hipHeight];
        const pull =
          s.poseB === 'arriba'
            ? (s.blendWeight ?? 1)
            : s.poseA === 'arriba'
              ? 1 - (s.blendWeight ?? 0)
              : 0;
        return [uc[0] - (0.18 + 0.155 * pull), uc[1] - 0.19, uc[2] - 0.52];
      },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'dorsales',
      side: 'both',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.8, bottomHold: 0.2 },
    },
    {
      region: 'trapecioRomboides',
      side: 'both',
      level: { concentric: 0.84, topHold: 0.92, eccentric: 0.68, bottomHold: 0.16 },
    },
    {
      region: 'biceps',
      side: 'both',
      level: { concentric: 0.85, topHold: 0.9, eccentric: 0.68, bottomHold: 0.18 },
    },
    {
      region: 'lumbar',
      side: 'both',
      level: 0.56,
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: 0.5,
    },
  ],
  angles: [
    {
      id: 'tronco',
      label: 'Inclinación tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 40, max: 60 },
    },
    {
      id: 'rodilla',
      label: 'Flexión rodilla',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'all', min: 15, max: 30 },
    },
    {
      id: 'abduccion_codo',
      label: 'Codos pegados',
      measure: 'shoulderAbduction',
      side: 'left',
      target: { pose: 'arriba', min: 15, max: 45 },
    },
  ],
  faults: [
    {
      id: 'tiron_lumbar',
      regions: ['lumbar', 'dorsales'],
      amount: 1,
      overrides: {
        arriba: {
          root: {
            position: [0, 0.972, -0.09],
            rotation: [18, 0, 0],
          },
          bones: {
            ...spine({ flex: 2 }),
          },
        },
      },
    },
    {
      id: 'espalda_redondeada',
      regions: ['lumbar', 'dorsales'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            ...spine({ flex: 38 }),
          },
        },
        arriba: {
          bones: {
            ...spine({ flex: 36 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.05, 1.08, 2.35],
      target: [0, 0.84, -0.04],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.95, 3.15],
        target: [0, 0.84, -0.04],
        fov: 36,
      },
      lateral: {
        position: [3.15, 0.95, -0.04],
        target: [0, 0.84, -0.04],
        fov: 36,
      },
    },
  },
  checks: [
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 40, max: 60 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'all', min: 15, max: 30 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 15, max: 30 },
    // agarre supino: codos más pegados al torso (15–45°)
    { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'arriba', min: 15, max: 45 },
    { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'arriba', min: 15, max: 45 },
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 15 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    { kind: 'level', equipment: 'barra', maxDeltaCm: 1 },
    { kind: 'gripAttached', side: 'left', equipment: 'barra', grip: 'supineLeft', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'barra', grip: 'supineRight', maxCm: 2.5 },
    {
      kind: 'distance',
      a: { kind: 'equipment', equipment: 'barra' },
      b: { kind: 'bone', bone: 'spine', offset: [0, 0, 0.11] },
      at: 'arriba',
      maxCm: 12,
    },
  ],
  voice: {
    repStart: 'Palmas arriba y jala la barra con codos pegados',
    concentricEnd: 'Aprieta dorsales un segundo arriba',
    eccentricEnd: 'Baja lento manteniendo la espalda recta',
  },
};
