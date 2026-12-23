import {
  ankle,
  clavicle,
  dotVec3,
  elbow,
  getHeadGazeDirection,
  hip,
  knee,
  neck,
  normalizeVec3,
  shoulder,
  spine,
  subVec3,
  type BiomechCheck,
  type ExerciseDefinition,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const MAT_THICKNESS = 0.012;
const FRONT_FOOT_Z_H = 0.72;

function resolveFrontFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [m.hipHalfWidth * 1.0, m.restAnkleY + MAT_THICKNESS, FRONT_FOOT_Z_H * m.hipHeight];
}

function resolveInnerHandTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  // Mano interna (derecha cuando pierna izquierda va delante) bajo el hombro junto al borde interno del pie
  return [-m.shoulderHalfWidth * 0.65, MAT_THICKNESS + 0.044, 0.5 * m.hipHeight];
}

const ESTIRAMIENTO_MUNDO_CHECKS: BiomechCheck[] = [
  // rotación torácica >= 45° en apertura
  { kind: 'angle', measure: 'trunkRotation', at: 'rotacion', min: 45, max: 85 },
  // pie delantero y mano interna fijos en su posición de apoyo
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.5 },
  // mano interna en suelo junto al pie delantero (<= 32 cm horizontal y <= 8 cm del suelo)
  {
    kind: 'custom',
    name: 'mano_interna_junto_a_pie_delantero',
    fn: ({ frame }) => {
      const frontFoot = frame.mirrored
        ? frame.boneWorldPositions.rightFoot
        : frame.boneWorldPositions.leftFoot;
      const innerHand = frame.mirrored
        ? frame.boneWorldPositions.leftHand
        : frame.boneWorldPositions.rightHand;
      const horizCm = Math.hypot(innerHand[0] - frontFoot[0], innerHand[2] - frontFoot[2]) * 100;
      const heightCm = innerHand[1] * 100;
      if (horizCm > 32) {
        return `Mano interna a ${horizCm.toFixed(1)} cm > 32 cm del pie delantero.`;
      }
      if (heightCm > 9) {
        return `Mano interna despegada del suelo (${heightCm.toFixed(1)} cm > 9 cm).`;
      }
      return null;
    },
  },
  // brazo libre arriba al cielo y mirada siguiendo la mano superior en rotación
  {
    kind: 'custom',
    name: 'brazo_al_cielo_y_mirada',
    fn: ({ frame }) => {
      if (frame.poseA !== 'rotacion' || frame.poseB !== 'rotacion') return null;
      const freeHand = frame.mirrored
        ? frame.boneWorldPositions.rightHand
        : frame.boneWorldPositions.leftHand;
      const headPos = frame.boneWorldPositions.head;
      if (freeHand[1] < headPos[1] + 0.25) {
        return `Brazo libre no alcanza el cielo (mano y=${freeHand[1].toFixed(2)} m vs cabeza ${headPos[1].toFixed(2)} m).`;
      }
      const toHand = normalizeVec3(subVec3(freeHand, headPos));
      const gaze = getHeadGazeDirection({
        localRotations: frame.boneRotations,
        localQuaternions: frame.boneQuaternions,
        worldPositions: frame.boneWorldPositions,
        worldQuaternions: frame.boneWorldQuaternions,
      });
      const align = dotVec3(gaze, toHand);
      if (align < 0.4) {
        return `Mirada no sigue la mano superior (dot=${align.toFixed(2)} < 0.40).`;
      }
      return null;
    },
  },
];

/**
 * 21. Estiramiento del Mundo (World's Greatest Stretch, alterna lados)
 * — `T8.5` (`requirements.md` §9).
 */
export const estiramientoMundoDefinition: ExerciseDefinition = {
  id: 'estiramiento_mundo',
  category: 'movilidad',
  contexts: ['CF', 'H'],
  environment: 'casa',
  alternateSides: true,
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.92, length: 1.95, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.05] },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 1.8,
    bottomHold: 1.2,
    concentric: 1.6,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    zancada: {
      root: { position: [0.02, 0.355, 0.06], rotation: [15, 0, 0] },
      bones: {
        // Pelvis a 15° + flexión espinal 57° + lat -32° => cadera <= 122° y mano firme en colchoneta
        ...spine({ flex: 57, lat: -32, rot: 22 }, [1 / 3, 1 / 3, 1 / 3]),
        neck: neck({ flex: -22 }),
        head: neck({ flex: -8 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 8 }),
        rightShoulder: clavicle('right', { elev: -9, prot: 14 }),
        leftUpperArm: shoulder('left', { flex: 74, abd: 14 }),
        leftLowerArm: elbow('left', 75),
        rightUpperArm: shoulder('right', { flex: 84, abd: 8 }),
        leftUpperLeg: hip('left', { flex: 92, abd: 6 }),
        leftLowerLeg: knee('left', 92),
        rightUpperLeg: hip('right', { flex: -23, abd: 4 }),
        rightLowerLeg: knee('right', 74),
        rightFoot: ankle('right', { dorsi: -24 }),
      },
      hands: { left: 'relajada', right: 'plana' },
    },
    rotacion: {
      root: { position: [0.02, 0.355, 0.06], rotation: [15, 0, 0] },
      bones: {
        // Rotación torácica >= 45° dentro de ±15° por segmento al combinar flexión + lateral + rotación
        ...spine({ flex: 57, lat: -30, rot: 39 }, [1 / 3, 1 / 3, 1 / 3]),
        leftShoulder: clavicle('left', { elev: 8, prot: -10 }),
        rightShoulder: clavicle('right', { elev: -9, prot: 14 }),
        // Brazo libre extendido hacia el cielo
        leftUpperArm: shoulder('left', { flex: 12, abd: 112, rot: 14 }),
        leftLowerArm: elbow('left', 6),
        rightUpperArm: shoulder('right', { flex: 80, abd: 12 }),
        leftUpperLeg: hip('left', { flex: 92, abd: 6 }),
        leftLowerLeg: knee('left', 92),
        rightUpperLeg: hip('right', { flex: -23, abd: 4 }),
        rightLowerLeg: knee('right', 74),
        rightFoot: ankle('right', { dorsi: -24 }),
      },
      hands: { left: 'plana', right: 'plana' },
      gaze: { follow: 'leftHand' },
    },
  },
  timeline: [
    { at: 'start', pose: 'zancada', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'rotacion', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'rotacion', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'zancada', ease: 'linear' },
    { at: 'end', pose: 'zancada', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveFrontFootTarget(s) }),
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        return [m.hipHalfWidth * 1.25, 0.55 * m.hipHeight, (FRONT_FOOT_Z_H + 0.45) * m.hipHeight];
      },
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
    },
    {
      chain: 'rightArm',
      target: (s) => ({ kind: 'world', position: resolveInnerHandTarget(s) }),
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        return [-m.shoulderHalfWidth * 1.35, 0.28 * m.hipHeight, 0.08 * m.hipHeight];
      },
      alignEnd: 'surface',
      surfaceNormal: [0, 1, 0],
      fingerDirectionHint: [0.1, 0, 0.995],
    },
  ],
  muscles: [
    { region: 'flexoresCadera', side: 'both', level: 0.85 },
    { region: 'isquios', side: 'left', level: 0.72 },
    {
      region: 'oblicuos',
      side: 'both',
      level: { eccentric: 0.78, bottomHold: 0.92, concentric: 0.6, topHold: 0.25 },
    },
    { region: 'gluteos', side: 'left', level: 0.68 },
    { region: 'deltoidePosterior', side: 'left', level: 0.55 },
  ],
  angles: [
    {
      id: 'rotacion_toracica',
      label: 'Rotación torácica',
      measure: 'trunkRotation',
      target: { pose: 'rotacion', min: 45, max: 85 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.2, 1.15, 2.05],
      target: [0, 0.62, 0.0],
      fov: 38,
    },
    presets: {
      frontal: {
        position: [0, 0.92, 2.95],
        target: [0, 0.62, 0.0],
        fov: 38,
      },
      lateral: {
        position: [2.95, 0.88, 0.0],
        target: [0, 0.62, 0.0],
        fov: 38,
      },
    },
  },
  checks: ESTIRAMIENTO_MUNDO_CHECKS,
  voice: {
    repStart: 'Apoya la mano interna firme y abre el pecho al cielo',
    eccentricEnd: 'Sigue la mano superior con la mirada y respira profundo',
  },
};
