import {
  clavicle,
  degToRad,
  elbow,
  hip,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureKneeLateralDeviationFromToeAxisCm } from './_helpers';

const TOE_OUT_RAD = degToRad(16);

function resolveFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.62, m.restAnkleY, 0.095 * m.hipHeight];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const sign = side === 'left' ? 1 : -1;
  const baseFoot = resolveFootTarget(side, s);
  const forwardDist = 0.78;

  if (s.faultId === 'rodillas_valgo' && (s.faultAmount ?? 0) > 0) {
    const currentHipsY = s.boneWorldPositions.hips?.[1] ?? s.hipHeight;
    const squatProgress = Math.max(0, Math.min(1, (0.95 - currentHipsY / s.hipHeight) / 0.34));
    const valgusMix = squatProgress * (s.faultAmount ?? 1);
    const idealX = baseFoot[0] + sign * forwardDist * Math.sin(TOE_OUT_RAD);
    const collapsedX = sign * 0.008;
    const x = idealX + (collapsedX - idealX) * valgusMix;
    return [x, 0.48 * s.hipHeight, baseFoot[2] + forwardDist * Math.cos(TOE_OUT_RAD)];
  }

  return [
    baseFoot[0] + sign * forwardDist * Math.sin(TOE_OUT_RAD),
    0.48 * s.hipHeight,
    baseFoot[2] + forwardDist * Math.cos(TOE_OUT_RAD),
  ];
}

const AIR_SQUAT_CHECKS: BiomechCheck[] = [
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'abajo', min: 95, max: 125 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'abajo', min: 95, max: 125 },
  { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'abajo', min: 90, max: 120 },
  { kind: 'angle', measure: 'hipFlexion', side: 'right', at: 'abajo', min: 90, max: 120 },
  { kind: 'angle', measure: 'trunkFromVertical', at: 'abajo', min: 0, max: 45 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
  {
    kind: 'custom',
    name: 'rodilla_sobre_2o_3er_dedo',
    fn: ({ frame }) => {
      if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
      const devL = measureKneeLateralDeviationFromToeAxisCm(
        frame.boneWorldPositions.leftUpperLeg,
        frame.boneWorldPositions.leftLowerLeg,
        frame.boneWorldPositions.leftToes,
      );
      const devR = measureKneeLateralDeviationFromToeAxisCm(
        frame.boneWorldPositions.rightUpperLeg,
        frame.boneWorldPositions.rightLowerLeg,
        frame.boneWorldPositions.rightToes,
      );
      if (devL > 3 || devR > 3) {
        return `Rodilla desviada lateralmente (izq=${devL.toFixed(2)} cm, der=${devR.toFixed(2)} cm > 3.0 cm).`;
      }
      return null;
    },
  },
  // brazos extendidos al frente abajo para contrapeso
  { kind: 'angle', measure: 'shoulderFlexion', side: 'left', at: 'abajo', min: 65, max: 105 },
  { kind: 'angle', measure: 'shoulderFlexion', side: 'right', at: 'abajo', min: 65, max: 105 },
];

/**
 * 22. Sentadilla al Aire (Air Squats — variantes `normal` y `tempo_3_1_1`)
 * — `T8.5` (`requirements.md` §9).
 */
export const sentadillaAireDefinition: ExerciseDefinition = {
  id: 'sentadilla_aire',
  category: 'pierna',
  contexts: ['CF', 'H'],
  environment: 'casa',
  equipment: [],
  tempo: {
    kind: 'reps',
    eccentric: 1.8,
    bottomHold: 0.3,
    concentric: 1.1,
    topHold: 0.4,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: { position: [0, 0.968, 0.015], rotation: [2, 0, 0] },
      bones: {
        ...spine({ flex: 2 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 8, abd: 10 }),
        rightUpperArm: shoulder('right', { flex: 8, abd: 10 }),
        leftLowerArm: elbow('left', 10),
        rightLowerArm: elbow('right', 10),
        leftUpperLeg: hip('left', { rot: 16 }),
        rightUpperLeg: hip('right', { rot: 16 }),
      },
      hands: { left: 'relajada', right: 'relajada' },
    },
    abajo: {
      root: { position: [0, 0.59, -0.18], rotation: [19, 0, 0] },
      bones: {
        ...spine({ flex: 12 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 8 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 8 }),
        leftUpperArm: shoulder('left', { flex: 86, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 86, abd: 6 }),
        leftLowerArm: elbow('left', 8),
        rightLowerArm: elbow('right', 8),
        leftUpperLeg: hip('left', { rot: 16 }),
        rightUpperLeg: hip('right', { rot: 16 }),
      },
      hands: { left: 'relajada', right: 'relajada' },
    },
  },
  timeline: [
    { at: 'start', pose: 'inicio', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    { at: 'end', pose: 'inicio', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [Math.sin(TOE_OUT_RAD), 0, Math.cos(TOE_OUT_RAD)],
      groundYAtToes: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [-Math.sin(TOE_OUT_RAD), 0, Math.cos(TOE_OUT_RAD)],
      groundYAtToes: 0,
    },
  ],
  muscles: [
    {
      region: 'cuadriceps',
      side: 'both',
      level: { eccentric: 0.72, bottomHold: 0.88, concentric: 0.96, topHold: 0.15 },
    },
    {
      region: 'gluteos',
      side: 'both',
      level: { eccentric: 0.58, bottomHold: 0.8, concentric: 0.92, topHold: 0.18 },
    },
    { region: 'abdomen', side: 'both', level: 0.42 },
  ],
  angles: [
    {
      id: 'rodilla',
      label: 'Flexión rodilla',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 95, max: 125 },
    },
    {
      id: 'cadera',
      label: 'Flexión cadera',
      measure: 'hipFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 90, max: 120 },
    },
    {
      id: 'tronco',
      label: 'Inclinación tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'abajo', min: 0, max: 45 },
    },
  ],
  faults: [
    {
      id: 'rodillas_valgo',
      regions: ['aductores', 'gluteos'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            leftUpperLeg: hip('left', { rot: -10 }),
            rightUpperLeg: hip('right', { rot: -10 }),
          },
        },
      },
    },
  ],
  variants: {
    normal: {},
    tempo_3_1_1: {
      tempo: {
        kind: 'reps',
        eccentric: 3.0,
        bottomHold: 1.0,
        concentric: 1.0,
        topHold: 0.5,
        startAt: 'top',
      },
    },
  },
  camera: {
    default: {
      position: [2.2, 1.35, 2.25],
      target: [0, 0.88, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.02, 3.0],
        target: [0, 0.88, 0.05],
        fov: 36,
      },
      lateral: {
        position: [3.0, 1.0, 0.05],
        target: [0, 0.88, 0.05],
        fov: 36,
      },
    },
  },
  checks: AIR_SQUAT_CHECKS,
  voice: {
    repStart: 'Brazos al frente, baja controlado con rodillas alineadas',
    concentricStart: 'Empuja el suelo y sube firme',
  },
};
