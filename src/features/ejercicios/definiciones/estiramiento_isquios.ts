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
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const STEP_HEIGHT = 0.25; // escalón de 20-30 cm (§9)
const STEP_Z = 0.52;

function resolveStanceFoot(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth * 1.05, m.restAnkleY + 0.004, -0.04 * m.hipHeight];
}

const ISQUIOS_CHECKS: BiomechCheck[] = [
  // pie de apoyo fijo
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.5 },
  // rodilla delantera extendida 0-10° (FK pura)
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'sostenido', min: 0, max: 10 },
  // espalda neutra (sin redondear lumbar)
  { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -6, max: 14 },
  // inclinación desde cadera (tronco 20-45° en mantenimiento)
  { kind: 'angle', measure: 'trunkFromVertical', at: 'sostenido', min: 20, max: 45 },
  // talón delantero apoyado sobre la plataforma del escalón (20-30 cm)
  {
    kind: 'custom',
    name: 'talon_sobre_escalon',
    fn: ({ frame }) => {
      if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
      const foot = frame.boneWorldPositions.leftFoot;
      const heightErrCm = Math.abs(foot[1] - (STEP_HEIGHT + 0.07)) * 100;
      const zErrCm = Math.abs(foot[2] - STEP_Z) * 100;
      if (heightErrCm > 10 || zErrCm > 18) {
        return `Talón delantero fuera del escalón (y=${(foot[1] * 100).toFixed(1)} cm, z=${(foot[2] * 100).toFixed(1)} cm).`;
      }
      return null;
    },
  },
];

/**
 * 30. Estiramiento de Isquiotibiales (talón en escalón de 25 cm, rodilla 0-10°, espalda neutra)
 * — `T8.6` (`requirements.md` §9).
 */
export const estiramientoIsquiosDefinition: ExerciseDefinition = {
  id: 'estiramiento_isquios',
  category: 'estiramiento',
  contexts: ['VC'],
  environment: 'casa',
  equipment: [],
  props: [
    {
      id: 'escalon',
      type: 'step',
      params: { width: 0.62, height: STEP_HEIGHT, depth: 0.36 },
      position: [0, 0, STEP_Z],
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
      root: { position: [0, 0.96, -0.02], rotation: [6, 0, 0] },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 12, abd: 14 }),
        rightUpperArm: shoulder('right', { flex: 12, abd: 14 }),
        leftLowerArm: elbow('left', 32),
        rightLowerArm: elbow('right', 32),
        // Pierna izquierda extendida apoyando el talón sobre el escalón de 25 cm
        leftUpperLeg: hip('left', { flex: 52, abd: 2 }),
        leftLowerLeg: knee('left', 4),
        leftFoot: ankle('left', { dorsi: 14 }),
      },
      hands: { left: 'relajada', right: 'relajada' },
    },
    sostenido: {
      // Bisagra limpia desde la cadera (30°) con columna neutra y rodilla izquierda en 4°
      root: { position: [0, 0.945, -0.06], rotation: [30, 0, 0] },
      bones: {
        ...spine({ flex: 4 }),
        neck: neck({ flex: -6 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 4 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
        // Manos apoyadas suaves sobre la parte alta del muslo de apoyo / cadera
        leftUpperArm: shoulder('left', { flex: 24, abd: 12 }),
        rightUpperArm: shoulder('right', { flex: 24, abd: 12 }),
        leftLowerArm: elbow('left', 42),
        rightLowerArm: elbow('right', 42),
        // Flexión de cadera relativa al tronco inclinado 30°: 30° + 48° = 78° (talón apoyado sobre el escalón en ambos avatares)
        leftUpperLeg: hip('left', { flex: 78, abd: 2 }),
        leftLowerLeg: knee('left', 4),
        leftFoot: ankle('left', { dorsi: 16 }),
      },
      hands: { left: 'relajada', right: 'relajada' },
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
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveStanceFoot(s) }),
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        return [-m.hipHalfWidth * 1.05, 0.5 * m.hipHeight, 0.65];
      },
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: 0,
    },
  ],
  muscles: [
    {
      region: 'isquios',
      side: 'left',
      level: { enter: 0.55, hold: 1.0, exit: 0.45 },
    },
    { region: 'gemelos', side: 'left', level: 0.68 },
    { region: 'gluteos', side: 'left', level: 0.55 },
  ],
  angles: [
    {
      id: 'rodilla_estirada',
      label: 'Rodilla extendida',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'sostenido', min: 0, max: 10 },
    },
    {
      id: 'columna',
      label: 'Espalda neutra',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -6, max: 14 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.45, 1.25, 2.45],
      target: [0, 0.88, 0.18],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.02, 3.25],
        target: [0, 0.88, 0.18],
        fov: 36,
      },
      lateral: {
        position: [3.25, 1.0, 0.18],
        target: [0, 0.88, 0.18],
        fov: 36,
      },
    },
  },
  checks: ISQUIOS_CHECKS,
  voice: {
    repStart: 'Inclina el pecho desde la cadera con espalda recta y rodilla extendida',
  },
};
