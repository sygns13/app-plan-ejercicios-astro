import {
  ankle,
  clavicle,
  elbow,
  hip,
  knee,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type IKConstraint,
  type PoseKey,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const SIDE_WALL_X = -0.45;
const FRONT_WALL_Z = 0.44;

function resolveRightStanceFoot(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth, m.restAnkleY + 0.008, 0];
}

function resolveRightStanceKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth, 0.5 * m.hipHeight, 0.7];
}

function buildFrontalSwingPose(
  hipFlexDeg: number,
  kneeFlexDeg: number,
  trunkLeanDeg: number,
): PoseKey {
  return {
    root: { position: [0, 0.99, 0], rotation: [trunkLeanDeg, 0, 0] },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -trunkLeanDeg * 0.5 }),
      leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
      rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
      // Brazo libre en equilibrio suave, brazo derecho apoyado en pared lateral
      leftUpperArm: shoulder('left', { flex: -hipFlexDeg * 0.25, abd: 16 }),
      leftLowerArm: elbow('left', 32),
      rightUpperArm: shoulder('right', { flex: 12, abd: 58 }),
      leftUpperLeg: hip('left', { flex: hipFlexDeg, abd: 3 }),
      leftLowerLeg: knee('left', kneeFlexDeg),
      leftFoot: ankle('left', { dorsi: 4 }),
    },
    hands: { left: 'relajada', right: 'plana' },
  };
}

function buildLateralSwingPose(
  hipAbdDeg: number,
  hipFlexDeg: number,
  kneeFlexDeg: number,
): PoseKey {
  return {
    root: { position: [0, 0.992, 0], rotation: [2, 0, 0] },
    bones: {
      ...spine({ flex: 0, lat: -hipAbdDeg * 0.08 }),
      neck: neck({ flex: 0 }),
      leftShoulder: clavicle('left', { elev: 0, prot: 6 }),
      rightShoulder: clavicle('right', { elev: 0, prot: 6 }),
      leftUpperArm: shoulder('left', { flex: 76, abd: 6 }),
      rightUpperArm: shoulder('right', { flex: 76, abd: 6 }),
      leftUpperLeg: hip('left', { flex: hipFlexDeg, abd: hipAbdDeg }),
      leftLowerLeg: knee('left', kneeFlexDeg),
      leftFoot: ankle('left', { dorsi: 14 }),
    },
    hands: { left: 'plana', right: 'plana' },
  };
}

const FRONTAL_IK: IKConstraint[] = [
  {
    chain: 'rightLeg',
    target: (s) => ({ kind: 'world', position: resolveRightStanceFoot(s) }),
    pole: (s) => resolveRightStanceKneePole(s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
  },
  {
    chain: 'rightArm',
    target: (s) => ({
      kind: 'world',
      position: [SIDE_WALL_X + 0.044, 1.44 * s.hipHeight, 0.04],
    }),
    pole: (s) => [-0.3, 1.12 * s.hipHeight, -0.05],
    alignEnd: 'surface',
    surfaceNormal: [1, 0, 0],
    fingerDirectionHint: [0, 1, 0],
  },
];

const LATERAL_IK: IKConstraint[] = [
  {
    chain: 'rightLeg',
    target: (s) => ({ kind: 'world', position: resolveRightStanceFoot(s) }),
    pole: (s) => resolveRightStanceKneePole(s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
  },
  {
    chain: 'leftArm',
    target: (s) => {
      const m = getSkeletonMetrics(s);
      return {
        kind: 'world',
        position: [m.shoulderHalfWidth * 1.05, 1.5 * m.hipHeight, FRONT_WALL_Z - 0.044],
      };
    },
    pole: (s) => {
      const m = getSkeletonMetrics(s);
      return [m.shoulderHalfWidth * 1.25, 1.05 * m.hipHeight, 0.14];
    },
    alignEnd: 'surface',
    surfaceNormal: [0, 0, -1],
    fingerDirectionHint: [0, 1, 0],
  },
  {
    chain: 'rightArm',
    target: (s) => {
      const m = getSkeletonMetrics(s);
      return {
        kind: 'world',
        position: [-m.shoulderHalfWidth * 1.05, 1.5 * m.hipHeight, FRONT_WALL_Z - 0.044],
      };
    },
    pole: (s) => {
      const m = getSkeletonMetrics(s);
      return [-m.shoulderHalfWidth * 1.25, 1.05 * m.hipHeight, 0.14];
    },
    alignEnd: 'surface',
    surfaceNormal: [0, 0, -1],
    fingerDirectionHint: [0, 1, 0],
  },
];

const FRONTAL_CHECKS: BiomechCheck[] = [
  // pie de apoyo y mano en pared fijos
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.5 },
  // cadera de -20° (atrás) a +70° (adelante)
  { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'atras', min: -25, max: -16 },
  { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'adelante', min: 64, max: 76 },
  // tronco estable ±10°
  { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 10 },
];

const LATERAL_CHECKS: BiomechCheck[] = [
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.5 },
  // abducción 0-40° y aducción cruzada <= 20°
  { kind: 'angle', measure: 'hipAbduction', side: 'left', at: 'abierto', min: 30, max: 42 },
  { kind: 'angle', measure: 'hipAbduction', side: 'left', at: 'cruzado', min: -20, max: -10 },
  // tronco estable ±10°
  { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 10 },
];

/**
 * 25. Balanceo de Pierna con Apoyo en Pared (variantes `frontal` y `lateral`)
 * — `T8.5` (`requirements.md` §9).
 */
export const balanceoPiernaDefinition: ExerciseDefinition = {
  id: 'balanceo_pierna',
  category: 'movilidad',
  contexts: ['CR'],
  environment: 'exterior',
  equipment: [],
  props: [
    {
      id: 'pared_apoyo',
      type: 'wall',
      params: { width: 1.6, height: 2.0, thickness: 0.08 },
      position: [SIDE_WALL_X, 0, 0],
      rotation: [0, -90, 0],
    },
  ],
  tempo: {
    kind: 'cycle',
    periodSec: 1.8,
  },
  poses: {
    atras: buildFrontalSwingPose(-20, 30, 4),
    centro: buildFrontalSwingPose(8, 38, 2),
    adelante: buildFrontalSwingPose(70, 14, 0),
    centro_vuelta: buildFrontalSwingPose(8, 38, 2),
  },
  timeline: [
    { at: 0, pose: 'atras', ease: 'smooth' },
    { at: 0.25, pose: 'centro', ease: 'smooth' },
    { at: 0.5, pose: 'adelante', ease: 'smooth' },
    { at: 0.75, pose: 'centro_vuelta', ease: 'smooth' },
    { at: 1, pose: 'atras', ease: 'smooth' },
  ],
  ik: FRONTAL_IK,
  muscles: [
    { region: 'flexoresCadera', side: 'left', level: 0.85 },
    { region: 'isquios', side: 'left', level: 0.8 },
    { region: 'gluteos', side: 'both', level: 0.72 },
    { region: 'aductores', side: 'left', level: 0.65 },
  ],
  angles: [
    {
      id: 'cadera_frontal',
      label: 'Balanceo cadera',
      measure: 'hipFlexion',
      side: 'left',
      target: { pose: 'adelante', min: 64, max: 76 },
    },
    {
      id: 'tronco',
      label: 'Estabilidad tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [],
  variants: {
    frontal: {},
    lateral: {
      props: [
        {
          id: 'pared_apoyo',
          type: 'wall',
          params: { width: 1.6, height: 2.0, thickness: 0.08 },
          position: [0, 0, FRONT_WALL_Z],
        },
      ],
      poses: {
        cruzado: buildLateralSwingPose(-16, 18, 28),
        centro: buildLateralSwingPose(6, 16, 36),
        abierto: buildLateralSwingPose(36, 8, 14),
        centro_vuelta: buildLateralSwingPose(6, 16, 36),
      },
      timeline: [
        { at: 0, pose: 'cruzado', ease: 'smooth' },
        { at: 0.25, pose: 'centro', ease: 'smooth' },
        { at: 0.5, pose: 'abierto', ease: 'smooth' },
        { at: 0.75, pose: 'centro_vuelta', ease: 'smooth' },
        { at: 1, pose: 'cruzado', ease: 'smooth' },
      ],
      ik: LATERAL_IK,
      checks: LATERAL_CHECKS,
      angles: [
        {
          id: 'cadera_lateral',
          label: 'Abducción cadera',
          measure: 'hipAbduction',
          side: 'left',
          target: { pose: 'abierto', min: 30, max: 42 },
        },
        {
          id: 'tronco',
          label: 'Estabilidad tronco',
          measure: 'trunkFromVertical',
          target: { pose: 'all', min: 0, max: 10 },
        },
      ],
    },
  },
  camera: {
    default: {
      position: [2.35, 1.32, 2.35],
      target: [0, 0.94, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.15],
        target: [0, 0.94, 0],
        fov: 36,
      },
      lateral: {
        position: [3.15, 1.05, 0],
        target: [0, 0.94, 0],
        fov: 36,
      },
    },
  },
  checks: FRONTAL_CHECKS,
  voice: {
    repStart: 'Balancea la pierna libre con control manteniendo el tronco quieto',
  },
};
