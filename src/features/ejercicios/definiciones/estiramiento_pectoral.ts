import {
  clavicle,
  elbow,
  lowerArm,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const DOOR_OPENING_W = 0.8;
const DOOR_Z = 0.12;

function resolveFoot(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.15 + 0.04, m.restAnkleY + 0.004, sign * 0.06];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.15 + 0.04, 0.5 * m.hipHeight, 0.7];
}

const PECTORAL_CHECKS: BiomechCheck[] = [
  // pies fijos durante todo el estiramiento
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.2 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.2 },
  // brazo apoyado en posición 90/90 (abducción hombro 75-105°, flexión codo 75-105°)
  { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'sostenido', min: 75, max: 105 },
  { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'sostenido', min: 75, max: 105 },
  // rotación de tronco opuesta 15-30°
  { kind: 'angle', measure: 'trunkRotation', at: 'sostenido', min: 15, max: 30 },
];

/**
 * 32. Estiramiento de Pectoral en Marco de Puerta (brazo 90/90, rotación opuesta 15-30°)
 * — `T8.6` (`requirements.md` §9).
 */
export const estiramientoPectoralDefinition: ExerciseDefinition = {
  id: 'estiramiento_pectoral',
  category: 'estiramiento',
  contexts: ['VC'],
  environment: 'casa',
  equipment: [],
  props: [
    {
      id: 'marco_puerta',
      type: 'doorframe',
      params: { openingWidth: DOOR_OPENING_W, height: 2.08, depth: 0.12, jambWidth: 0.075 },
      position: [0, 0, DOOR_Z],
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
      root: { position: [0.04, 0.985, -0.02], rotation: [0, 0, 0] },
      bones: {
        ...spine({ flex: 0, rot: 0 }),
        neck: neck({ flex: 0, rot: 0 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        // Brazo izquierdo levantado en 90/90 contra la jamba izquierda del marco
        leftUpperArm: shoulder('left', { flex: 4, abd: 90, rot: 82 }),
        leftLowerArm: lowerArm('left', { flex: 90, pron: 10 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 10 }),
        rightLowerArm: elbow('right', 14),
      },
      hands: { left: 'plana', right: 'relajada' },
    },
    sostenido: {
      // Ligero paso/empuje frontal y rotación torácica opuesta hacia la derecha (-24° => 24° en [15°, 30°])
      root: { position: [0.04, 0.98, 0.04], rotation: [2, 0, 0] },
      bones: {
        ...spine({ flex: 0, rot: -24 }, [0.3, 0.35, 0.35]),
        neck: neck({ flex: 0, rot: -12 }),
        leftShoulder: clavicle('left', { elev: -2, prot: -10 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
        // Húmero mantenido en 90/90 apoyado en la jamba mientras el pecho gira al lado opuesto
        leftUpperArm: shoulder('left', { flex: -4, abd: 90, rot: 84 }),
        leftLowerArm: lowerArm('left', { flex: 90, pron: 10 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 12 }),
        rightLowerArm: elbow('right', 16),
      },
      hands: { left: 'plana', right: 'relajada' },
    },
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
      target: (s) => ({ kind: 'world', position: resolveFoot('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFoot('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: 0,
    },
  ],
  muscles: [
    {
      region: 'pectoral',
      side: 'left',
      level: { enter: 0.55, hold: 1.0, exit: 0.4 },
    },
    { region: 'deltoideAnterior', side: 'left', level: 0.78 },
    { region: 'biceps', side: 'left', level: 0.35 },
  ],
  angles: [
    {
      id: 'rotacion_tronco',
      label: 'Rotación opuesta',
      measure: 'trunkRotation',
      target: { pose: 'sostenido', min: 15, max: 30 },
    },
    {
      id: 'codo_90',
      label: 'Brazo 90/90',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'sostenido', min: 75, max: 105 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.25, 1.38, 2.55],
      target: [0, 1.05, 0.05],
      fov: 38,
    },
    presets: {
      frontal: {
        position: [0, 1.15, 3.35],
        target: [0, 1.05, 0.05],
        fov: 38,
      },
      lateral: {
        position: [3.35, 1.15, 0.05],
        target: [0, 1.05, 0.05],
        fov: 38,
      },
    },
  },
  checks: PECTORAL_CHECKS,
  voice: {
    repStart: 'Apoya el antebrazo a noventa grados en el marco y gira suave el pecho',
  },
};
