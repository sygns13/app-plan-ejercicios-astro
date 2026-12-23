import {
  WORLD_UP,
  ankle,
  clavicle,
  distanceVec3,
  hip,
  knee,
  multiplyQuats,
  neck,
  normalizeVec3,
  quatFromAxisAngleDeg,
  quatToEulerDeg,
  shoulder,
  spine,
  type BiomechCheck,
  type EulerDeg,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { distancePointToSegmentCm, getSkeletonMetrics } from './_helpers';

const MAT_THICKNESS = 0.012;

/**
 * Construye una rotación swing-twist canónica para la cadera izquierda en flexión profunda + abducción
 * + rotación externa (posición Figura 4), manteniendo cada componente dentro de `ANATOMICAL_LIMITS.hip`.
 */
function leftHipFigure4(flex: number, abd: number, rot: number): EulerDeg {
  const angle = Math.hypot(flex, abd);
  const qSwing = quatFromAxisAngleDeg(normalizeVec3([-flex, 0, abd]), angle);
  const qTwist = quatFromAxisAngleDeg(WORLD_UP, rot);
  return quatToEulerDeg(multiplyQuats(qSwing, qTwist));
}

function resolveThighPullTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const hipR = s.boneWorldPositions.rightUpperLeg ?? [-m.hipHalfWidth, 0.12 * m.hipHeight, 0];
  const kneeR = s.boneWorldPositions.rightLowerLeg ?? [-m.hipHalfWidth, 0.45 * m.hipHeight, 0.15];
  // Ambas manos rodean la cara posterior del muslo derecho (tercio proximal-medio) para acercarlo al pecho
  const t = 0.24;
  const latOff = side === 'left' ? 0.11 : -0.05;
  return [
    hipR[0] + (kneeR[0] - hipR[0]) * t + latOff,
    hipR[1] + (kneeR[1] - hipR[1]) * t - 0.02,
    hipR[2] + (kneeR[2] - hipR[2]) * t - 0.08,
  ];
}

function resolvePullElbowPole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  // Codos bajos y ligeramente abiertos junto a la colchoneta (rotación humeral neutra dentro de límites)
  return [sign * m.shoulderHalfWidth * 1.4, 0.12 * m.hipHeight, -0.18 * m.hipHeight];
}

const FIGURA4_CHECKS: BiomechCheck[] = [
  // cabeza apoyada en la colchoneta
  {
    kind: 'custom',
    name: 'cabeza_apoyada',
    fn: ({ frame }) => {
      const headYCm = frame.boneWorldPositions.head[1] * 100;
      return headYCm <= 18
        ? null
        : `Cabeza despegada de la colchoneta (${headYCm.toFixed(1)} cm > 18 cm).`;
    },
  },
  // tobillo izquierdo cruzado sobre la rodilla derecha (formando un "4")
  {
    kind: 'custom',
    name: 'tobillo_sobre_rodilla_contraria',
    fn: ({ frame }) => {
      if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
      const dCm =
        distanceVec3(frame.boneWorldPositions.leftFoot, frame.boneWorldPositions.rightLowerLeg) *
        100;
      return dCm <= 20
        ? null
        : `Tobillo izquierdo separado ${dCm.toFixed(1)} cm > 20 cm de la rodilla contraria.`;
    },
  },
  // ambas manos tiran del muslo derecho hacia el pecho
  {
    kind: 'custom',
    name: 'manos_tiran_del_muslo',
    fn: ({ frame }) => {
      if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
      const dl = distancePointToSegmentCm(
        frame.boneWorldPositions.leftHand,
        frame.boneWorldPositions.rightUpperLeg,
        frame.boneWorldPositions.rightLowerLeg,
      );
      const dr = distancePointToSegmentCm(
        frame.boneWorldPositions.rightHand,
        frame.boneWorldPositions.rightUpperLeg,
        frame.boneWorldPositions.rightLowerLeg,
      );
      if (dl > 16 || dr > 16) {
        return `Manos alejadas del muslo derecho (izq=${dl.toFixed(1)} cm, der=${dr.toFixed(1)} cm > 16 cm).`;
      }
      return null;
    },
  },
];

/**
 * 31. Estiramiento Glúteo / Piramidal "Figura 4" (supino en colchoneta)
 * — `T8.6` (`requirements.md` §9).
 */
export const estiramientoFigura4Definition: ExerciseDefinition = {
  id: 'estiramiento_figura4',
  category: 'estiramiento',
  contexts: ['VC'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.9, length: 1.9, thickness: MAT_THICKNESS },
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
    entrada: {
      root: { position: [0, 0.12, 0.05], rotation: [-90, 0, 0] },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: 4 }),
        head: neck({ flex: 2 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 12 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 12 }),
        leftUpperArm: shoulder('left', { flex: 42, abd: 14 }),
        rightUpperArm: shoulder('right', { flex: 42, abd: 14 }),
        // Pierna izquierda ya cruzada sobre rodilla derecha en posición inicial suave
        rightUpperLeg: hip('right', { flex: 84, abd: -5 }),
        rightLowerLeg: knee('right', 92),
        rightFoot: ankle('right', { dorsi: 4 }),
        leftUpperLeg: leftHipFigure4(114, 22, 43),
        leftLowerLeg: knee('left', 105),
        leftFoot: ankle('left', { dorsi: 8 }),
      },
      hands: { left: 'relajada', right: 'relajada' },
    },
    sostenido: {
      // Muslo derecho traccionado hacia el pecho abriendo el glúteo/piramidal izquierdo
      root: { position: [0, 0.12, 0.05], rotation: [-90, 0, 0] },
      bones: {
        ...spine({ flex: 3 }),
        neck: neck({ flex: 4 }),
        head: neck({ flex: 2 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 12 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 12 }),
        leftUpperArm: shoulder('left', { flex: 56, abd: 10 }),
        rightUpperArm: shoulder('right', { flex: 56, abd: 10 }),
        rightUpperLeg: hip('right', { flex: 88, abd: -6 }),
        rightLowerLeg: knee('right', 94),
        rightFoot: ankle('right', { dorsi: 4 }),
        leftUpperLeg: leftHipFigure4(120, 22, 44),
        leftLowerLeg: knee('left', 108),
        leftFoot: ankle('left', { dorsi: 10 }),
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
      chain: 'leftArm',
      target: (s) => ({ kind: 'world', position: resolveThighPullTarget('left', s) }),
      pole: (s) => resolvePullElbowPole('left', s),
    },
    {
      chain: 'rightArm',
      target: (s) => ({ kind: 'world', position: resolveThighPullTarget('right', s) }),
      pole: (s) => resolvePullElbowPole('right', s),
    },
  ],
  muscles: [
    {
      region: 'gluteos',
      side: 'left',
      level: { enter: 0.55, hold: 1.0, exit: 0.4 },
    },
    { region: 'flexoresCadera', side: 'both', level: 0.45 },
    { region: 'isquios', side: 'left', level: 0.5 },
  ],
  angles: [
    {
      id: 'flexion_cadera',
      label: 'Tracción de muslo',
      measure: 'hipFlexion',
      side: 'right',
      target: { pose: 'sostenido', min: 80, max: 120 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [1.95, 1.05, 1.85],
      target: [0, 0.34, -0.05],
      fov: 38,
    },
    presets: {
      frontal: {
        position: [0, 0.95, 2.55],
        target: [0, 0.34, -0.05],
        fov: 38,
      },
      lateral: {
        position: [2.55, 0.72, -0.05],
        target: [0, 0.34, -0.05],
        fov: 38,
      },
    },
  },
  checks: FIGURA4_CHECKS,
  voice: {
    repStart: 'Acerca suave el muslo hacia el pecho manteniendo cabeza y hombros relajados',
  },
};
