import {
  clavicle,
  composeBoneEuler,
  lowerArm,
  shoulder,
  spine,
  wrist,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

function resolveFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.22, m.restAnkleY, 0.02 * m.hipHeight];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, 0.52 * m.hipHeight, 0.75 * m.hipHeight];
}

/**
 * 09. Elevaciones Laterales con 2 Mancuernas Ligeras — `T8.2` (`requirements.md` §9, `P-031`).
 */
export const elevacionesLateralesDefinition: ExerciseDefinition = {
  id: 'elevaciones_laterales',
  category: 'torso',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'mancuerna_izq',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.03,
        handleLength: 0.125,
        plateRadius: 0.046,
        plateThickness: 0.028,
      },
      driver: {
        kind: 'attach',
        to: 'leftHand',
        offset: [0, 0, 0],
        rotation: [90, 0, 0],
      },
    },
    {
      id: 'mancuerna_der',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.03,
        handleLength: 0.125,
        plateRadius: 0.046,
        plateThickness: 0.028,
      },
      driver: {
        kind: 'attach',
        to: 'rightHand',
        offset: [0, 0, 0],
        rotation: [90, 0, 0],
      },
    },
  ],
  tempo: {
    kind: 'reps',
    concentric: 1.2,
    topHold: 0.5,
    eccentric: 2.5,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: {
    abajo: {
      root: {
        position: [0, 0.992, 0],
        rotation: [0, 0, 0],
      },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 2 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 2 }),
        leftUpperArm: shoulder('left', { flex: 8, abd: 12, rot: -6 }),
        rightUpperArm: shoulder('right', { flex: 8, abd: 12, rot: -6 }),
        // Codo constante en 18° (rango 10–25°) durante todo el ciclo
        leftLowerArm: lowerArm('left', { flex: 18, pron: 60 }),
        rightLowerArm: lowerArm('right', { flex: 18, pron: 60 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
    arriba: {
      root: {
        position: [0, 0.992, 0],
        rotation: [0, 0, 0],
      },
      bones: {
        ...spine({ flex: 1 }),
        // Elevación escapular controlada (<= 10°) sin encoger trapecios
        leftShoulder: clavicle('left', { elev: 5, prot: 2 }),
        rightShoulder: clavicle('right', { elev: 5, prot: 2 }),
        // Elevación en plano escapular (~18° adelante) con abducción de hombro ~88° (rango 80–95°)
        leftUpperArm: composeBoneEuler(
          [0, -18, 0],
          shoulder('left', { flex: 0, abd: 88, rot: -12 }),
        ),
        rightUpperArm: composeBoneEuler(
          [0, 18, 0],
          shoulder('right', { flex: 0, abd: 88, rot: -12 }),
        ),
        leftLowerArm: lowerArm('left', { flex: 18, pron: 68 }),
        rightLowerArm: lowerArm('right', { flex: 18, pron: 68 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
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
      target: (s) => ({ kind: 'world', position: resolveFootTarget('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
  ],
  muscles: [
    {
      region: 'deltoideLateral',
      side: 'both',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.85, bottomHold: 0.16 },
    },
    {
      region: 'deltoideAnterior',
      side: 'both',
      level: { concentric: 0.45, topHold: 0.5, eccentric: 0.4, bottomHold: 0.1 },
    },
    {
      region: 'trapecioRomboides',
      side: 'both',
      level: { concentric: 0.35, topHold: 0.4, eccentric: 0.3, bottomHold: 0.1 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.35,
    },
  ],
  angles: [
    {
      id: 'abduccion_hombro',
      label: 'Abducción hombro',
      measure: 'shoulderAbduction',
      side: 'left',
      target: { pose: 'arriba', min: 80, max: 95 },
    },
    {
      id: 'codo',
      label: 'Flexión codo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'all', min: 10, max: 25 },
    },
    {
      id: 'tronco',
      label: 'Estabilidad tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 5 },
    },
  ],
  faults: [
    {
      id: 'impulso_tronco',
      regions: ['lumbar', 'trapecioRomboides'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.975, -0.04],
            rotation: [12, 0, 0],
          },
          bones: {
            ...spine({ flex: 8 }),
          },
        },
        arriba: {
          root: {
            position: [0, 0.985, 0.03],
            rotation: [-11, 0, 0],
          },
          bones: {
            ...spine({ flex: -10 }),
            leftShoulder: clavicle('left', { elev: 22, prot: 4 }),
            rightShoulder: clavicle('right', { elev: 22, prot: 4 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.05, 1.15, 2.55],
      target: [0, 0.95, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.35],
        target: [0, 0.95, 0],
        fov: 36,
      },
      lateral: {
        position: [3.35, 1.05, 0],
        target: [0, 0.95, 0],
        fov: 36,
      },
    },
  },
  checks: [
    // arriba: abducción hombro 80–95°
    { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'arriba', min: 80, max: 95 },
    { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'arriba', min: 80, max: 95 },
    // codo 10–25° constante
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'all', min: 10, max: 25 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'all', min: 10, max: 25 },
    // elevación escapular <= 10°
    { kind: 'angle', measure: 'scapularElevation', side: 'left', at: 'all', min: -10, max: 10 },
    { kind: 'angle', measure: 'scapularElevation', side: 'right', at: 'all', min: -10, max: 10 },
    // tronco quieto (±5°)
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 5 },
    // pies fijos
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // agarre adherido
    { kind: 'gripAttached', side: 'left', equipment: 'mancuerna_izq', grip: 'center', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'mancuerna_der', grip: 'center', maxCm: 2.5 },
  ],
  voice: {
    repStart: 'Eleva a los lados sin encoger hombros',
    concentricEnd: 'Sostén un instante a la altura de los hombros',
    eccentricEnd: 'Baja lento en dos segundos sin balancear',
  },
};
