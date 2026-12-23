import {
  ankle,
  clavicle,
  degToRad,
  hip,
  knee,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type IKConstraint,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const WALL_Z = 0.45;
const FRONT_FOOT_Z_H = 0.06;
const REAR_ANKLE_Z_H = -0.26;
const REAR_ANKLE_Y_H = 0.114;

/**
 * Posición de cadera pivoteando en arco exacto alrededor del tobillo trasero apoyado en el suelo,
 * garantizando talón trasero 100 % fijo (`slide < 0.6 cm`) y rodilla exactamente extendida (5°) o flexionada (20°).
 */
function rearAnkleArcRoot(leanDeg: number, legRadiusH: number): Vec3 {
  const rad = degToRad(leanDeg);
  return [
    0,
    REAR_ANKLE_Y_H + legRadiusH * Math.cos(rad),
    REAR_ANKLE_Z_H + legRadiusH * Math.sin(rad),
  ];
}

function resolveFrontFoot(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [m.hipHalfWidth * 1.1, m.restAnkleY + 0.003, FRONT_FOOT_Z_H * m.hipHeight];
}

function resolveWallHand(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.shoulderHalfWidth * 1.05, 1.6 * m.hipHeight, WALL_Z - 0.044];
}

function resolveWallElbowPole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.shoulderHalfWidth * 1.15, 0.85 * m.hipHeight, 0.04];
}

const WALL_STRETCH_IK: IKConstraint[] = [
  {
    chain: 'leftLeg',
    target: (s) => ({ kind: 'world', position: resolveFrontFoot(s) }),
    pole: (s) => {
      const m = getSkeletonMetrics(s);
      return [m.hipHalfWidth * 1.15, 0.5 * m.hipHeight, (FRONT_FOOT_Z_H + 0.6) * m.hipHeight];
    },
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
  },
  {
    chain: 'leftArm',
    target: (s) => ({ kind: 'world', position: resolveWallHand('left', s) }),
    pole: (s) => resolveWallElbowPole('left', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 0, -1],
    fingerDirectionHint: [0, 1, 0],
  },
  {
    chain: 'rightArm',
    target: (s) => ({ kind: 'world', position: resolveWallHand('right', s) }),
    pole: (s) => resolveWallElbowPole('right', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 0, -1],
    fingerDirectionHint: [0, 1, 0],
  },
];

const HOLD_TIMELINE = [
  { at: 'start' as const, pose: 'entrada', ease: 'smooth' as const },
  { at: 'eccentricEnd' as const, pose: 'sostenido', ease: 'linear' as const },
  { at: 'bottomHoldEnd' as const, pose: 'sostenido', ease: 'smooth' as const },
  { at: 'end' as const, pose: 'entrada', ease: 'linear' as const },
];

const GEMELOS_EXTENDIDA_CHECKS: BiomechCheck[] = [
  // manos en pared y talón trasero apoyado fijos
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.2 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.2 },
  // dorsiflexión del tobillo trasero >= 10° en mantenimiento
  { kind: 'angle', measure: 'ankleDorsiflexion', side: 'right', at: 'sostenido', min: 10, max: 25 },
  // rodilla trasera extendida (0-14°) en variante gemelo
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'sostenido', min: 0, max: 14 },
];

const GEMELOS_FLEXIONADA_CHECKS: BiomechCheck[] = [
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.2 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.2 },
  // dorsiflexión >= 10° y rodilla trasera flexionada 15-25° (sóleo)
  { kind: 'angle', measure: 'ankleDorsiflexion', side: 'right', at: 'sostenido', min: 10, max: 25 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'sostenido', min: 15, max: 25 },
];

/**
 * 28. Estiramiento de Gemelos y Sóleo en Pared (`rodilla_extendida` y `rodilla_flexionada`)
 * — `T8.6` (`requirements.md` §9).
 */
export const estiramientoGemelosDefinition: ExerciseDefinition = {
  id: 'estiramiento_gemelos',
  category: 'estiramiento',
  contexts: ['VC'],
  environment: 'casa',
  equipment: [],
  props: [
    {
      id: 'pared_apoyo',
      type: 'wall',
      params: { width: 1.6, height: 2.1, thickness: 0.08 },
      position: [0, 0, WALL_Z],
    },
  ],
  tempo: {
    kind: 'hold',
    enterSec: 1.5,
    holdSec: 6.0,
    exitSec: 1.5,
    breathPeriodSec: 3.0,
  },
  poses: {
    entrada: {
      root: { position: rearAnkleArcRoot(12, 0.885), rotation: [8, 0, 0] },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: -4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 6 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 6 }),
        leftUpperArm: shoulder('left', { flex: 76, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 76, abd: 6 }),
        leftUpperLeg: hip('left', { flex: 22 }),
        leftLowerLeg: knee('left', 24),
        rightUpperLeg: hip('right', { flex: -6.5 }),
        rightLowerLeg: knee('right', 5),
        rightFoot: ankle('right', { dorsi: 14.5 }),
      },
      hands: { left: 'plana', right: 'plana' },
    },
    sostenido: {
      // Cadera avanza hacia la pared estirando el gemelo trasero (talón apoyado, rodilla 5°, dorsiflexión ~19°)
      root: { position: rearAnkleArcRoot(18, 0.885), rotation: [14, 0, 0] },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: -10 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 8 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 8 }),
        leftUpperArm: shoulder('left', { flex: 72, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 72, abd: 8 }),
        leftUpperLeg: hip('left', { flex: 38 }),
        leftLowerLeg: knee('left', 40),
        rightUpperLeg: hip('right', { flex: -6.5 }),
        rightLowerLeg: knee('right', 5),
        rightFoot: ankle('right', { dorsi: 20.5 }),
      },
      hands: { left: 'plana', right: 'plana' },
    },
  },
  timeline: HOLD_TIMELINE,
  ik: WALL_STRETCH_IK,
  muscles: [
    {
      region: 'gemelos',
      side: 'right',
      level: { enter: 0.55, hold: 1.0, exit: 0.45 },
    },
    { region: 'cuadriceps', side: 'left', level: 0.35 },
  ],
  angles: [
    {
      id: 'dorsiflexion',
      label: 'Dorsiflexión tobillo trasero',
      measure: 'ankleDorsiflexion',
      side: 'right',
      target: { pose: 'sostenido', min: 10, max: 25 },
    },
    {
      id: 'rodilla_trasera',
      label: 'Rodilla trasera',
      measure: 'kneeFlexion',
      side: 'right',
      target: { pose: 'sostenido', min: 0, max: 14 },
    },
  ],
  faults: [],
  variants: {
    rodilla_extendida: {},
    rodilla_flexionada: {
      poses: {
        entrada: {
          root: { position: rearAnkleArcRoot(11, 0.886), rotation: [8, 0, 0] },
          bones: {
            ...spine({ flex: 2 }),
            neck: neck({ flex: -4 }),
            leftShoulder: clavicle('left', { elev: 0, prot: 6 }),
            rightShoulder: clavicle('right', { elev: 0, prot: 6 }),
            leftUpperArm: shoulder('left', { flex: 76, abd: 6 }),
            rightUpperArm: shoulder('right', { flex: 76, abd: 6 }),
            leftUpperLeg: hip('left', { flex: 24 }),
            leftLowerLeg: knee('left', 26),
            rightUpperLeg: hip('right', { flex: 4 }),
            rightLowerLeg: knee('right', 14),
            rightFoot: ankle('right', { dorsi: 16 }),
          },
          hands: { left: 'plana', right: 'plana' },
        },
        sostenido: {
          // Desciende ligeramente la cadera para doblar la rodilla trasera 20° (enfoque en sóleo, talón fijo)
          root: { position: rearAnkleArcRoot(13, 0.876), rotation: [12, 0, 0] },
          bones: {
            ...spine({ flex: 2 }),
            neck: neck({ flex: -8 }),
            leftShoulder: clavicle('left', { elev: 0, prot: 8 }),
            rightShoulder: clavicle('right', { elev: 0, prot: 8 }),
            leftUpperArm: shoulder('left', { flex: 72, abd: 8 }),
            rightUpperArm: shoulder('right', { flex: 72, abd: 8 }),
            leftUpperLeg: hip('left', { flex: 42 }),
            leftLowerLeg: knee('left', 44),
            rightUpperLeg: hip('right', { flex: 9 }),
            rightLowerLeg: knee('right', 20),
            rightFoot: ankle('right', { dorsi: 21 }),
          },
          hands: { left: 'plana', right: 'plana' },
        },
      },
      checks: GEMELOS_FLEXIONADA_CHECKS,
      angles: [
        {
          id: 'dorsiflexion',
          label: 'Dorsiflexión tobillo trasero',
          measure: 'ankleDorsiflexion',
          side: 'right',
          target: { pose: 'sostenido', min: 10, max: 25 },
        },
        {
          id: 'rodilla_trasera',
          label: 'Rodilla trasera (sóleo)',
          measure: 'kneeFlexion',
          side: 'right',
          target: { pose: 'sostenido', min: 15, max: 25 },
        },
      ],
    },
  },
  camera: {
    default: {
      position: [2.45, 1.25, 2.35],
      target: [0, 0.92, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.25],
        target: [0, 0.92, 0.05],
        fov: 36,
      },
      lateral: {
        position: [3.25, 1.0, 0.05],
        target: [0, 0.92, 0.05],
        fov: 36,
      },
    },
  },
  checks: GEMELOS_EXTENDIDA_CHECKS,
  voice: {
    repStart: 'Mantén el talón trasero pegado al suelo y respira lento',
  },
};
