import {
  ankle,
  clavicle,
  degToRad,
  elbow,
  hip,
  knee,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type PoseKey,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const MAT_THICKNESS = 0.012;
const KNEE_ANCHOR_Y = 0.088;
const KNEE_ANCHOR_Z = -0.18;
const THIGH_RADIUS_H = 0.442;
const HIP_JOINT_OFFSET_Y_H = 0.018;
const FRONT_FOOT_Z_H = 0.42;

function knightHipsPos(rearThighBehindVertDeg: number, pelvisTiltDeg: number): Vec3 {
  const rad = degToRad(rearThighBehindVertDeg);
  const pRad = degToRad(pelvisTiltDeg);
  return [
    0,
    KNEE_ANCHOR_Y + THIGH_RADIUS_H * Math.cos(rad) - HIP_JOINT_OFFSET_Y_H * Math.cos(pRad),
    KNEE_ANCHOR_Z + THIGH_RADIUS_H * Math.sin(rad) - HIP_JOINT_OFFSET_Y_H * Math.sin(pRad),
  ];
}

function buildKnightPose(rearHipExtDeg: number, pelvisRetroDeg: number): PoseKey {
  // Pelvis en retroversión ligera (rotation[0] = -pelvisRetroDeg) y muslo trasero extendido atrás
  const rearThighBehindVert = rearHipExtDeg - pelvisRetroDeg;
  const kneeFlex = 98 - rearThighBehindVert;
  return {
    root: {
      position: knightHipsPos(rearThighBehindVert, -pelvisRetroDeg),
      rotation: [-pelvisRetroDeg, 0, 0],
    },
    bones: {
      // Compensa ligeramente en columna torácica para tronco vertical (±10°) sin arquear lumbar
      ...spine({ flex: pelvisRetroDeg + 3 }),
      neck: neck({ flex: 0 }),
      leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
      rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
      // Manos relajadas descansando cerca de la cintura / rodilla delantera
      leftUpperArm: shoulder('left', { flex: 12, abd: 16 }),
      rightUpperArm: shoulder('right', { flex: 12, abd: 16 }),
      leftLowerArm: elbow('left', 34),
      rightLowerArm: elbow('right', 34),
      // Cadera trasera extendida (hipFlex = -rearHipExtDeg) con rodilla fija en colchoneta
      rightUpperLeg: hip('right', { flex: -rearHipExtDeg, abd: 0 }),
      rightLowerLeg: knee('right', kneeFlex),
      rightFoot: ankle('right', { dorsi: -26 }),
    },
    hands: { left: 'relajada', right: 'relajada' },
  };
}

function resolveFrontFoot(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [m.hipHalfWidth * 1.15, m.restAnkleY + MAT_THICKNESS, FRONT_FOOT_Z_H * m.hipHeight];
}

const PSOAS_CHECKS: BiomechCheck[] = [
  // rodilla trasera en colchoneta y pie delantero fijos
  { kind: 'contactFixed', bone: 'rightLowerLeg', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.5 },
  // extensión de cadera trasera 10-20° en mantenimiento
  { kind: 'angle', measure: 'hipExtension', side: 'right', at: 'sostenido', min: 10, max: 20 },
  // tronco vertical ±10°
  { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 10 },
  // pelvis en retroversión (pelvisTilt <= 0° y sin hiperextensión lumbar)
  { kind: 'angle', measure: 'pelvisTilt', at: 'sostenido', min: -14, max: 0 },
  { kind: 'angle', measure: 'spineFlexionSum', at: 'sostenido', min: 0, max: 16 },
];

/**
 * 29. Estiramiento de Flexores de Cadera (Psoas — posición de caballero en colchoneta)
 * — `T8.6` (`requirements.md` §9).
 */
export const estiramientoPsoasDefinition: ExerciseDefinition = {
  id: 'estiramiento_psoas',
  category: 'estiramiento',
  contexts: ['VC'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.85, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.05] },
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
    entrada: buildKnightPose(3, 2),
    sostenido: buildKnightPose(16, 6),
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
      target: (s) => ({ kind: 'world', position: resolveFrontFoot(s) }),
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        return [m.hipHalfWidth * 1.15, 0.52 * m.hipHeight, (FRONT_FOOT_Z_H + 0.5) * m.hipHeight];
      },
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
    },
  ],
  muscles: [
    {
      region: 'flexoresCadera',
      side: 'right',
      level: { enter: 0.5, hold: 1.0, exit: 0.4 },
    },
    { region: 'gluteos', side: 'right', level: 0.65 },
    { region: 'cuadriceps', side: 'right', level: 0.55 },
    { region: 'abdomen', side: 'both', level: 0.4 },
  ],
  angles: [
    {
      id: 'extension_cadera',
      label: 'Extensión cadera trasera',
      measure: 'hipExtension',
      side: 'right',
      target: { pose: 'sostenido', min: 10, max: 20 },
    },
    {
      id: 'tronco',
      label: 'Tronco vertical',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.1, 1.05, 2.05],
      target: [0, 0.65, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.88, 2.85],
        target: [0, 0.65, 0.05],
        fov: 36,
      },
      lateral: {
        position: [2.85, 0.82, 0.05],
        target: [0, 0.65, 0.05],
        fov: 36,
      },
    },
  },
  checks: PSOAS_CHECKS,
  voice: {
    repStart: 'Mete la pelvis apretando glúteo trasero y avanza suave con torso vertical',
  },
};
