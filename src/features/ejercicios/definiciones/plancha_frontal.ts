import {
  clavicle,
  degToRad,
  lowerArm,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type PoseKey,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureThreePointDeviationDeg, midpointBones } from './_helpers';

const MAT_THICKNESS = 0.012;
const ANKLE_Y_H = 0.19;
const ANKLE_Z_H = -0.84;
const LEG_RADIUS_H = 0.895;
const HEEL_LIFT_DEG = 84;
const PLANK_INCLINE_DEG = 7.2;

function plankRootPos(inclineDeg: number): Vec3 {
  const rad = degToRad(inclineDeg);
  return [0, ANKLE_Y_H + LEG_RADIUS_H * Math.sin(rad), ANKLE_Z_H + LEG_RADIUS_H * Math.cos(rad)];
}

function computeAnkleYForHeelLift(s: SolveState): number {
  const toesDef = s.skeleton?.bones.leftToes;
  const offY = toesDef?.localOffset[1] ?? -0.06;
  const offZ = toesDef?.localOffset[2] ?? 0.13;
  const radius = toesDef?.radius ?? 0.022;
  const rad = degToRad(HEEL_LIFT_DEG);
  return -offY * Math.cos(rad) + offZ * Math.sin(rad) + radius + MAT_THICKNESS;
}

function resolvePlankToes(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 0.92, computeAnkleYForHeelLift(s), ANKLE_Z_H * m.hipHeight];
}

function resolveProneKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 0.92, 0.05 * m.hipHeight, -0.45 * m.hipHeight];
}

const ENTRADA_POSE: PoseKey = {
  // Entrada controlada desde plancha alta de antebrazos hacia alineación neutra
  root: {
    position: [0, 0.34, 0.01],
    rotation: [79, 0, 0],
  },
  bones: {
    ...spine({ flex: 2 }),
    neck: neck({ flex: -12 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 6 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 6 }),
    leftUpperArm: shoulder('left', { flex: 79, abd: 4 }),
    rightUpperArm: shoulder('right', { flex: 79, abd: 4 }),
    leftLowerArm: lowerArm('left', { flex: 88, pron: 72 }),
    rightLowerArm: lowerArm('right', { flex: 88, pron: 72 }),
  },
  hands: { left: 'antebrazo', right: 'antebrazo' },
};

const PLANCHA_POSE: PoseKey = {
  // Línea recta hombro-cadera-tobillo (±5°), codos directamente debajo de hombros (±5 cm)
  root: {
    position: plankRootPos(PLANK_INCLINE_DEG),
    rotation: [90 - PLANK_INCLINE_DEG, 0, 0],
  },
  bones: {
    ...spine({ flex: 0 }),
    neck: neck({ flex: -8 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 6 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 6 }),
    // Húmero vertical bajo el hombro + antebrazo horizontal apoyado en la colchoneta
    leftUpperArm: shoulder('left', { flex: 83, abd: 4 }),
    rightUpperArm: shoulder('right', { flex: 83, abd: 4 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 72 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 72 }),
  },
  hands: { left: 'antebrazo', right: 'antebrazo' },
};

const PLANCHA_FRONTAL_CHECKS: BiomechCheck[] = [
  // antepiés fijos durante el mantenimiento
  { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1.5 },
  // codos directamente debajo de los hombros (±5 cm horizontal) en mantenimiento
  {
    kind: 'custom',
    name: 'codos_bajo_hombros',
    fn: ({ frame }) => {
      if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
      const shL = frame.boneWorldPositions.leftUpperArm;
      const elL = frame.boneWorldPositions.leftLowerArm;
      const shR = frame.boneWorldPositions.rightUpperArm;
      const elR = frame.boneWorldPositions.rightLowerArm;
      const errL = Math.hypot(elL[0] - shL[0], elL[2] - shL[2]) * 100;
      const errR = Math.hypot(elR[0] - shR[0], elR[2] - shR[2]) * 100;
      if (errL > 5 || errR > 5) {
        return `Codos fuera de vertical de hombros (izq=${errL.toFixed(1)} cm, der=${errR.toFixed(1)} cm > 5 cm).`;
      }
      return null;
    },
  },
  // hombro-cadera-tobillo en línea recta (±5°) en mantenimiento
  {
    kind: 'custom',
    name: 'hombro_cadera_tobillo_en_linea',
    fn: ({ frame }) => {
      if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
      const shMid = midpointBones(frame, 'leftUpperArm', 'rightUpperArm');
      const hipPos = frame.boneWorldPositions.hips;
      const ankMid = midpointBones(frame, 'leftFoot', 'rightFoot');
      const devDeg = measureThreePointDeviationDeg(
        [0, shMid[1], shMid[2]],
        [0, hipPos[1], hipPos[2]],
        [0, ankMid[1], ankMid[2]],
      );
      return devDeg <= 5 ? null : `Alineación de plancha desviada ${devDeg.toFixed(1)}° > 5.0°.`;
    },
  },
];

/**
 * 33. Plancha Frontal sobre Antebrazos (`tempo.kind: 'hold'`, respiración visible, error `cadera_hundida`)
 * — `T8.6` (`requirements.md` §9).
 */
export const planchaFrontalDefinition: ExerciseDefinition = {
  id: 'plancha_frontal',
  category: 'core',
  contexts: ['F', 'H'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.95, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.1] },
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
    entrada: ENTRADA_POSE,
    sostenido: PLANCHA_POSE,
  },
  timeline: [
    { at: 'start', pose: 'entrada', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'sostenido', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'sostenido', ease: 'smooth' },
    { at: 'end', pose: 'entrada', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolvePlankToes('left', s) }),
      pole: (s) => resolveProneKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: HEEL_LIFT_DEG,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolvePlankToes('right', s) }),
      pole: (s) => resolveProneKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: HEEL_LIFT_DEG,
    },
  ],
  muscles: [
    {
      region: 'abdomen',
      side: 'both',
      level: { enter: 0.65, hold: 1.0, exit: 0.45 },
    },
    {
      region: 'oblicuos',
      side: 'both',
      level: { enter: 0.55, hold: 0.86, exit: 0.4 },
    },
    { region: 'gluteos', side: 'both', level: 0.72 },
    { region: 'deltoideAnterior', side: 'both', level: 0.65 },
    { region: 'cuadriceps', side: 'both', level: 0.55 },
  ],
  angles: [
    {
      id: 'columna',
      label: 'Control lumbar',
      measure: 'spineFlexionSum',
      target: { pose: 'sostenido', min: -8, max: 12 },
    },
  ],
  faults: [
    {
      id: 'cadera_hundida',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        sostenido: {
          root: {
            position: [0, 0.145, 0.06],
            rotation: [98, 0, 0],
          },
          bones: {
            ...spine({ flex: -24 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.15, 0.88, 1.9],
      target: [0, 0.3, -0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.68, 2.75],
        target: [0, 0.3, -0.05],
        fov: 36,
      },
      lateral: {
        position: [2.95, 0.58, -0.05],
        target: [0, 0.3, -0.05],
        fov: 36,
      },
    },
  },
  checks: PLANCHA_FRONTAL_CHECKS,
  voice: {
    repStart: 'Alinea hombros, cadera y tobillos apretando abdomen y respirando constante',
  },
};
