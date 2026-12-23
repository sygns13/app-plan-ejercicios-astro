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
 * 10. Remo Inclinado con Barra Plana (agarre prono) — `T8.2` (`requirements.md` §9, `P-032`).
 */
export const remoBarraDefinition: ExerciseDefinition = {
  id: 'remo_barra',
  category: 'torso',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'barra',
      type: 'barbell',
      params: {
        handleDiameter: 0.028,
        gripHalfWidth: 0.27,
        plateRadius: 0.145,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          abajo: {
            position: [0, 0.77, 0.145],
            rotation: [34, 0, 0],
          },
          arriba: {
            position: [0, 0.96, -0.025],
            rotation: [44, 0, 0],
          },
        },
        faultKeys: {
          tiron_lumbar: {
            arriba: {
              position: [0, 1.08, 0.02],
              rotation: [18, 0, 0],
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
        leftUpperArm: shoulder('left', { flex: 50, abd: 14 }),
        rightUpperArm: shoulder('right', { flex: 50, abd: 14 }),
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
        leftUpperArm: shoulder('left', { flex: -22, abd: 42 }),
        rightUpperArm: shoulder('right', { flex: -22, abd: 42 }),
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
      target: { kind: 'grip', equipment: 'barra', grip: 'left' },
      pole: { relativeTo: 'upperChest', offset: [0.62, -0.08, -0.45] },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'barra', grip: 'right' },
      pole: { relativeTo: 'upperChest', offset: [-0.62, -0.08, -0.45] },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'dorsales',
      side: 'both',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.78, bottomHold: 0.2 },
    },
    {
      region: 'trapecioRomboides',
      side: 'both',
      level: { concentric: 0.9, topHold: 1.0, eccentric: 0.72, bottomHold: 0.16 },
    },
    {
      region: 'deltoidePosterior',
      side: 'both',
      level: { concentric: 0.72, topHold: 0.85, eccentric: 0.58, bottomHold: 0.15 },
    },
    {
      region: 'biceps',
      side: 'both',
      level: { concentric: 0.65, topHold: 0.72, eccentric: 0.52, bottomHold: 0.14 },
    },
    {
      region: 'lumbar',
      side: 'both',
      level: 0.58,
    },
    {
      region: 'isquios',
      side: 'both',
      level: 0.45,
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
      label: 'Abducción codo',
      measure: 'shoulderAbduction',
      side: 'left',
      target: { pose: 'arriba', min: 30, max: 60 },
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
    // tronco 40–60° respecto a la vertical, constante
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 40, max: 60 },
    // rodilla 15–30°
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'all', min: 15, max: 30 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 15, max: 30 },
    // arriba: abducción codo 30–60°
    { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'arriba', min: 30, max: 60 },
    { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'arriba', min: 30, max: 60 },
    // columna neutra (<= 15°)
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 15 },
    // pies fijos y barra nivelada
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    { kind: 'level', equipment: 'barra', maxDeltaCm: 1 },
    { kind: 'gripAttached', side: 'left', equipment: 'barra', grip: 'left', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'barra', grip: 'right', maxCm: 2.5 },
    // arriba: barra toca abdomen bajo (<= 12 cm del eje spine anterior)
    {
      kind: 'distance',
      a: { kind: 'equipment', equipment: 'barra' },
      b: { kind: 'bone', bone: 'spine', offset: [0, 0, 0.11] },
      at: 'arriba',
      maxCm: 12,
    },
  ],
  voice: {
    repStart: 'Jala la barra hacia el ombligo juntando omóplatos',
    concentricEnd: 'Sostén un segundo arriba con espalda firme',
    eccentricEnd: 'Baja controlado sin subir el tronco',
  },
};
