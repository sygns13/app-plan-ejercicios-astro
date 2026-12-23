import {
  ankle,
  clavicle,
  composeBoneEuler,
  elbow,
  hip,
  knee,
  neck,
  quatFromAxisAngleDeg,
  quatToEulerDeg,
  shoulder,
  sideSign,
  spine,
  WORLD_UP,
  type BiomechCheck,
  type ExerciseDefinition,
  type IKConstraint,
  type PoseKey,
  type Side,
  type SolveState,
  type TimelineKey,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

function standingFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.15, m.restAnkleY + 0.004, 0];
}

function standingKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.15, 0.5 * m.hipHeight, 0.7];
}

function buildShoulderCirclePose(
  clavElev: number,
  clavProt: number,
  shFlex: number,
  shAbd: number,
  shRot = 0,
): PoseKey {
  return {
    root: { position: [0, 0.985, 0], rotation: [0, 0, 0] },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 0 }),
      leftShoulder: clavicle('left', { elev: clavElev, prot: clavProt }),
      rightShoulder: clavicle('right', { elev: clavElev, prot: clavProt }),
      leftUpperArm: shoulder('left', { flex: shFlex, abd: shAbd, rot: shRot }),
      rightUpperArm: shoulder('right', { flex: shFlex, abd: shAbd, rot: shRot }),
      leftLowerArm: elbow('left', 12),
      rightLowerArm: elbow('right', 12),
    },
    hands: { left: 'relajada', right: 'relajada' },
  };
}

function handsOnHipsArmBones(): PoseKey['bones'] {
  const buildSide = (side: Side) => {
    const s = sideSign(side);
    const base = shoulder(side, { flex: -4, abd: 34, rot: -26 });
    const nudge = quatToEulerDeg(quatFromAxisAngleDeg(WORLD_UP, -s * 8));
    return {
      upper: composeBoneEuler(base, nudge),
      lower: elbow(side, 76),
    };
  };
  const l = buildSide('left');
  const r = buildSide('right');
  return {
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: l.upper,
    rightUpperArm: r.upper,
    leftLowerArm: l.lower,
    rightLowerArm: r.lower,
  };
}

function buildHipCirclePose(
  dxH: number,
  dzH: number,
  latSpine: number,
  flexSpine: number,
): PoseKey {
  return {
    root: { position: [dxH, 0.976, dzH], rotation: [flexSpine * -0.4, 0, latSpine * 0.4] },
    bones: {
      ...spine({ flex: flexSpine, lat: -latSpine }),
      neck: neck({ flex: -flexSpine * 0.3 }),
      ...handsOnHipsArmBones(),
    },
    hands: { left: 'relajada', right: 'relajada' },
  };
}

function buildAnkleCirclePose(dorsi: number, inv: number): PoseKey {
  return {
    root: { position: [0, 0.99, 0], rotation: [0, 0, 0] },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 0 }),
      ...handsOnHipsArmBones(),
      // Pierna izquierda elevada al frente para trazar círculos de tobillo sin rozar el suelo; derecha fija
      leftUpperLeg: hip('left', { flex: 34, abd: 3 }),
      leftLowerLeg: knee('left', 44),
      leftFoot: ankle('left', { dorsi, inv }),
    },
    hands: { left: 'relajada', right: 'relajada' },
  };
}

const NEUTRAL_POSE: PoseKey = {
  root: { position: [0, 0.985, 0], rotation: [0, 0, 0] },
  bones: {
    ...spine({ flex: 0 }),
    neck: neck({ flex: 0 }),
    leftShoulder: clavicle('left', { elev: 0, prot: 0 }),
    rightShoulder: clavicle('right', { elev: 0, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 6, abd: 10 }),
    rightUpperArm: shoulder('right', { flex: 6, abd: 10 }),
    leftLowerArm: elbow('left', 10),
    rightLowerArm: elbow('right', 10),
    leftUpperLeg: hip('left', { flex: 12, abd: 2 }),
    leftLowerLeg: knee('left', 22),
    leftFoot: ankle('left', { dorsi: 14 }),
  },
  hands: { left: 'relajada', right: 'relajada' },
};

const ALL_POSES: Record<string, PoseKey> = {
  neutro: NEUTRAL_POSE,
  // Segmento 1: Hombros (círculos completos adelante y atrás)
  hombros_adelante: buildShoulderCirclePose(4, 14, 78, 16),
  hombros_arriba: buildShoulderCirclePose(14, 0, 148, 22, 12),
  hombros_atras: buildShoulderCirclePose(0, -14, -28, 28, 16),
  hombros_abajo: buildShoulderCirclePose(-6, 0, 4, 14),
  // Segmento 2: Cadera (círculos completos en ambos sentidos con pies fijos)
  cadera_adelante: buildHipCirclePose(0, 0.055, 0, -6),
  cadera_izq: buildHipCirclePose(0.068, 0, 12, 0),
  cadera_atras: buildHipCirclePose(0, -0.055, 0, 8),
  cadera_der: buildHipCirclePose(-0.068, 0, -12, 0),
  // Segmento 3: Tobillo izquierdo trazando círculos en ambos sentidos (pie derecho fijo)
  tobillo_arriba: buildAnkleCirclePose(18, 0),
  tobillo_adentro: buildAnkleCirclePose(-4, 14),
  tobillo_abajo: buildAnkleCirclePose(-24, 0),
  tobillo_afuera: buildAnkleCirclePose(-4, -14),
};

const HOMBROS_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'hombros_abajo', ease: 'smooth' },
  { at: 0.125, pose: 'hombros_adelante', ease: 'smooth' },
  { at: 0.25, pose: 'hombros_arriba', ease: 'smooth' },
  { at: 0.375, pose: 'hombros_atras', ease: 'smooth' },
  { at: 0.5, pose: 'hombros_abajo', ease: 'smooth' },
  // Sentido inverso
  { at: 0.625, pose: 'hombros_atras', ease: 'smooth' },
  { at: 0.75, pose: 'hombros_arriba', ease: 'smooth' },
  { at: 0.875, pose: 'hombros_adelante', ease: 'smooth' },
  { at: 1, pose: 'hombros_abajo', ease: 'smooth' },
];

const CADERA_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'cadera_adelante', ease: 'smooth' },
  { at: 0.125, pose: 'cadera_izq', ease: 'smooth' },
  { at: 0.25, pose: 'cadera_atras', ease: 'smooth' },
  { at: 0.375, pose: 'cadera_der', ease: 'smooth' },
  { at: 0.5, pose: 'cadera_adelante', ease: 'smooth' },
  // Sentido inverso
  { at: 0.625, pose: 'cadera_der', ease: 'smooth' },
  { at: 0.75, pose: 'cadera_atras', ease: 'smooth' },
  { at: 0.875, pose: 'cadera_izq', ease: 'smooth' },
  { at: 1, pose: 'cadera_adelante', ease: 'smooth' },
];

const TOBILLOS_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'tobillo_arriba', ease: 'smooth' },
  { at: 0.125, pose: 'tobillo_adentro', ease: 'smooth' },
  { at: 0.25, pose: 'tobillo_abajo', ease: 'smooth' },
  { at: 0.375, pose: 'tobillo_afuera', ease: 'smooth' },
  { at: 0.5, pose: 'tobillo_arriba', ease: 'smooth' },
  // Sentido inverso
  { at: 0.625, pose: 'tobillo_afuera', ease: 'smooth' },
  { at: 0.75, pose: 'tobillo_abajo', ease: 'smooth' },
  { at: 0.875, pose: 'tobillo_adentro', ease: 'smooth' },
  { at: 1, pose: 'tobillo_arriba', ease: 'smooth' },
];

// En secuencia completa, cada segmento empieza y termina en neutro para transición suave sin saltos
const SEQ_HOMBROS_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'neutro', ease: 'smooth' },
  { at: 0.12, pose: 'hombros_adelante', ease: 'smooth' },
  { at: 0.25, pose: 'hombros_arriba', ease: 'smooth' },
  { at: 0.38, pose: 'hombros_atras', ease: 'smooth' },
  { at: 0.5, pose: 'hombros_abajo', ease: 'smooth' },
  { at: 0.63, pose: 'hombros_atras', ease: 'smooth' },
  { at: 0.75, pose: 'hombros_arriba', ease: 'smooth' },
  { at: 0.88, pose: 'hombros_adelante', ease: 'smooth' },
  { at: 1, pose: 'neutro', ease: 'smooth' },
];

const SEQ_CADERA_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'neutro', ease: 'smooth' },
  { at: 0.12, pose: 'cadera_adelante', ease: 'smooth' },
  { at: 0.25, pose: 'cadera_izq', ease: 'smooth' },
  { at: 0.38, pose: 'cadera_atras', ease: 'smooth' },
  { at: 0.5, pose: 'cadera_der', ease: 'smooth' },
  { at: 0.63, pose: 'cadera_atras', ease: 'smooth' },
  { at: 0.75, pose: 'cadera_izq', ease: 'smooth' },
  { at: 0.88, pose: 'cadera_adelante', ease: 'smooth' },
  { at: 1, pose: 'neutro', ease: 'smooth' },
];

const SEQ_TOBILLOS_TIMELINE: TimelineKey[] = [
  { at: 0, pose: 'neutro', ease: 'smooth' },
  { at: 0.14, pose: 'tobillo_arriba', ease: 'smooth' },
  { at: 0.28, pose: 'tobillo_adentro', ease: 'smooth' },
  { at: 0.42, pose: 'tobillo_abajo', ease: 'smooth' },
  { at: 0.56, pose: 'tobillo_afuera', ease: 'smooth' },
  { at: 0.7, pose: 'tobillo_abajo', ease: 'smooth' },
  { at: 0.85, pose: 'tobillo_adentro', ease: 'smooth' },
  { at: 1, pose: 'neutro', ease: 'smooth' },
];

const BOTH_FEET_IK: IKConstraint[] = [
  {
    chain: 'leftLeg',
    target: (s) => ({ kind: 'world', position: standingFootTarget('left', s) }),
    pole: (s) => standingKneePole('left', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
  },
  {
    chain: 'rightLeg',
    target: (s) => ({ kind: 'world', position: standingFootTarget('right', s) }),
    pole: (s) => standingKneePole('right', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
  },
];

const RIGHT_FOOT_ONLY_IK: IKConstraint[] = [BOTH_FEET_IK[1]!];

const SEQUENCE_IK: IKConstraint[] = [
  {
    ...BOTH_FEET_IK[0]!,
    // Pie izquierdo fijo durante hombros y cadera (u < 0.667), libre al iniciar tobillos (u >= 0.667)
    weight: (u) => {
      if (u < 0.667) return 1;
      if (u < 0.695) return 1 - (u - 0.667) / 0.028;
      if (u > 0.972) return (u - 0.972) / 0.028;
      return 0;
    },
  },
  BOTH_FEET_IK[1]!,
];

const BOTH_FEET_CHECKS: BiomechCheck[] = [
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
];

const TOBILLO_CHECKS: BiomechCheck[] = [
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
];

const SEQUENCE_CHECKS: BiomechCheck[] = [
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'leftFoot', during: [0, 0.64], maxSlideCm: 1.5 },
];

/**
 * 19. Movilidad Articular (secuencia completa 3 segmentos + variantes individuales `hombros`, `cadera`, `tobillos`)
 * — `T8.5` (`requirements.md` §9).
 */
export const movilidadArticularDefinition: ExerciseDefinition = {
  id: 'movilidad_articular',
  category: 'movilidad',
  contexts: ['CF'],
  environment: 'casa',
  equipment: [],
  tempo: {
    kind: 'sequence',
    segments: [
      {
        label: 'Hombros (ambos sentidos)',
        tempo: { kind: 'cycle', periodSec: 4.0 },
        timeline: SEQ_HOMBROS_TIMELINE,
      },
      {
        label: 'Cadera (ambos sentidos)',
        tempo: { kind: 'cycle', periodSec: 4.0 },
        timeline: SEQ_CADERA_TIMELINE,
      },
      {
        label: 'Tobillos (ambos sentidos)',
        tempo: { kind: 'cycle', periodSec: 4.0 },
        timeline: SEQ_TOBILLOS_TIMELINE,
      },
    ],
  },
  poses: ALL_POSES,
  timeline: SEQ_HOMBROS_TIMELINE,
  ik: SEQUENCE_IK,
  muscles: [
    { region: 'deltoideAnterior', side: 'both', level: 0.72 },
    { region: 'deltoideLateral', side: 'both', level: 0.68 },
    { region: 'flexoresCadera', side: 'both', level: 0.7 },
    { region: 'gluteos', side: 'both', level: 0.6 },
    { region: 'gemelos', side: 'both', level: 0.66 },
  ],
  angles: [
    {
      id: 'hombro',
      label: 'Movilidad hombro',
      measure: 'shoulderFlexion',
      side: 'left',
    },
    {
      id: 'tobillo',
      label: 'Movilidad tobillo',
      measure: 'ankleDorsiflexion',
      side: 'left',
    },
  ],
  faults: [],
  variants: {
    secuencia_completa: {},
    hombros: {
      tempo: { kind: 'cycle', periodSec: 4.4 },
      timeline: HOMBROS_TIMELINE,
      ik: BOTH_FEET_IK,
      checks: BOTH_FEET_CHECKS,
    },
    cadera: {
      tempo: { kind: 'cycle', periodSec: 4.4 },
      timeline: CADERA_TIMELINE,
      ik: BOTH_FEET_IK,
      checks: BOTH_FEET_CHECKS,
    },
    tobillos: {
      tempo: { kind: 'cycle', periodSec: 4.2 },
      timeline: TOBILLOS_TIMELINE,
      ik: RIGHT_FOOT_ONLY_IK,
      checks: TOBILLO_CHECKS,
    },
  },
  camera: {
    default: {
      position: [2.55, 1.42, 2.65],
      target: [0, 1.04, 0],
      fov: 38,
    },
    presets: {
      frontal: {
        position: [0, 1.12, 3.55],
        target: [0, 1.04, 0],
        fov: 38,
      },
      lateral: {
        position: [3.55, 1.12, 0],
        target: [0, 1.04, 0],
        fov: 38,
      },
    },
  },
  checks: SEQUENCE_CHECKS,
  voice: {
    repStart: 'Círculos amplios y fluidos en hombros, cadera y tobillos',
  },
};
