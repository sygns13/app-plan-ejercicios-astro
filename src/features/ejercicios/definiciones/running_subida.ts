import {
  ankle,
  clavicle,
  degToRad,
  dotVec3,
  hip,
  knee,
  lowerArm,
  mirrorPoseKey,
  neck,
  normalizeVec3,
  rotateVec3ByQuat,
  shoulder,
  spine,
  subVec3,
  WORLD_FORWARD,
  WORLD_UP,
  type BiomechCheck,
  type ExerciseDefinition,
  type FrameResult,
  type IKConstraint,
  type PoseKey,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { distancePointToSegmentCm, getSkeletonMetrics } from './_helpers';

const SLOPE_DEG = 12;
const SLOPE_RAD = degToRad(SLOPE_DEG);
const SLOPE_NORMAL: Vec3 = [0, Math.cos(SLOPE_RAD), -Math.sin(SLOPE_RAD)];
const TROTE_PERIOD_SEC = 0.69; // ~174 ppm (paso corto y compacto en cuesta)
const HIKING_PERIOD_SEC = 1.05; // ~114 ppm (caminata firme power-hiking sin fase de vuelo)

function signedForwardTrunkLeanDeg(frame: FrameResult): number {
  const dir = normalizeVec3(
    subVec3(frame.boneWorldPositions.neck, frame.boneWorldPositions.hips),
    WORLD_UP,
  );
  return (Math.atan2(dir[2], dir[1]) * 180) / Math.PI;
}

// --- Variante 1: Trote en subida (+12°) ---
const TROTE_CONTACTO_IZQ: PoseKey = {
  root: { position: [0, 0.996, 0], rotation: [15, 3, 0] },
  bones: {
    ...spine({ flex: 1, rot: -4 }),
    neck: neck({ flex: -11, rot: 1 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: -4 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 6 }),
    leftUpperArm: shoulder('left', { flex: -24, abd: 14 }),
    rightUpperArm: shoulder('right', { flex: 38, abd: 14 }),
    leftLowerArm: lowerArm('left', { flex: 92, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 92, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 32, abd: 2 }),
    leftLowerLeg: knee('left', 32),
    leftFoot: ankle('left', { dorsi: 23 }),
    rightUpperLeg: hip('right', { flex: 4, abd: 2 }),
    rightLowerLeg: knee('right', 60),
    rightFoot: ankle('right', { dorsi: -6 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const TROTE_IMPULSO_IZQ: PoseKey = {
  root: { position: [0, 1.022, 0], rotation: [15, -1, 0] },
  bones: {
    ...spine({ flex: 1, rot: 1 }),
    neck: neck({ flex: -11 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 4, abd: 14 }),
    rightUpperArm: shoulder('right', { flex: 6, abd: 14 }),
    leftLowerArm: lowerArm('left', { flex: 92, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 92, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 4, abd: 2 }),
    leftLowerLeg: knee('left', 16),
    leftFoot: ankle('left', { dorsi: -16 }),
    rightUpperLeg: hip('right', { flex: 42, abd: 2 }),
    rightLowerLeg: knee('right', 64),
    rightFoot: ankle('right', { dorsi: 10 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const TROTE_VUELO_IZQ_DER: PoseKey = {
  root: { position: [0, 1.046, 0], rotation: [15, -3, 0] },
  bones: {
    ...spine({ flex: 1, rot: 4 }),
    neck: neck({ flex: -11, rot: -1 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 6 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -4 }),
    leftUpperArm: shoulder('left', { flex: 32, abd: 14 }),
    rightUpperArm: shoulder('right', { flex: -20, abd: 14 }),
    leftLowerArm: lowerArm('left', { flex: 92, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 92, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -2, abd: 2 }),
    leftLowerLeg: knee('left', 60),
    leftFoot: ankle('left', { dorsi: -12 }),
    rightUpperLeg: hip('right', { flex: 40, abd: 2 }),
    rightLowerLeg: knee('right', 56),
    rightFoot: ankle('right', { dorsi: 14 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const TROTE_ATAQUE_DER: PoseKey = {
  root: { position: [0, 1.018, 0], rotation: [15, -3, 0] },
  bones: {
    ...spine({ flex: 1, rot: 4 }),
    neck: neck({ flex: -11, rot: -1 }),
    head: neck({ flex: -4 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 6 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -4 }),
    leftUpperArm: shoulder('left', { flex: 38, abd: 14 }),
    rightUpperArm: shoulder('right', { flex: -24, abd: 14 }),
    leftLowerArm: lowerArm('left', { flex: 92, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 92, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -2, abd: 2 }),
    leftLowerLeg: knee('left', 66),
    leftFoot: ankle('left', { dorsi: -10 }),
    rightUpperLeg: hip('right', { flex: 36, abd: 2 }),
    rightLowerLeg: knee('right', 36),
    rightFoot: ankle('right', { dorsi: 18 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

// --- Variante 2: Power-hiking (manos sobre muslos, sin fase de vuelo) ---
const HIKE_APOYO_IZQ: PoseKey = {
  root: { position: [0, 1.018, 0], rotation: [45, 2, 0] },
  bones: {
    ...spine({ flex: 10, rot: -2 }),
    neck: neck({ flex: -28 }),
    head: neck({ flex: -10 }),
    leftShoulder: clavicle('left', { elev: -4, prot: 12 }),
    rightShoulder: clavicle('right', { elev: -4, prot: 12 }),
    leftUpperArm: shoulder('left', { flex: 28, abd: 16 }),
    rightUpperArm: shoulder('right', { flex: 22, abd: 16 }),
    leftUpperLeg: hip('left', { flex: 75, abd: 3 }),
    leftLowerLeg: knee('left', 40),
    leftFoot: ankle('left', { dorsi: 20 }),
    rightUpperLeg: hip('right', { flex: 39, abd: 3 }),
    rightLowerLeg: knee('right', 16),
    rightFoot: ankle('right', { dorsi: -4 }),
  },
  hands: { left: 'plana', right: 'plana' },
};

const HIKE_PASO_IZQ: PoseKey = {
  root: { position: [0, 1.022, 0], rotation: [45, 0, 0] },
  bones: {
    ...spine({ flex: 10 }),
    neck: neck({ flex: -28 }),
    head: neck({ flex: -10 }),
    leftShoulder: clavicle('left', { elev: -4, prot: 12 }),
    rightShoulder: clavicle('right', { elev: -4, prot: 12 }),
    leftUpperArm: shoulder('left', { flex: 24, abd: 16 }),
    rightUpperArm: shoulder('right', { flex: 24, abd: 16 }),
    leftUpperLeg: hip('left', { flex: 57, abd: 3 }),
    leftLowerLeg: knee('left', 26),
    leftFoot: ankle('left', { dorsi: 18 }),
    rightUpperLeg: hip('right', { flex: 59, abd: 3 }),
    rightLowerLeg: knee('right', 54),
    rightFoot: ankle('right', { dorsi: 14 }),
  },
  hands: { left: 'plana', right: 'plana' },
};

function resolvePowerHikeHandTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  const hipBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
  const kneeBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
  const hipPos = s.boneWorldPositions[hipBone] ?? [sign * m.hipHalfWidth, m.hipHeight, 0];
  const kneePos = s.boneWorldPositions[kneeBone] ?? [
    sign * m.hipHalfWidth,
    0.55 * m.hipHeight,
    0.1,
  ];
  // Palma sobre la cara anterior-lateral del cuádriceps, bien separadas entre izquierda y derecha
  const forwardNorm = Math.max(0, Math.min(1, (kneePos[2] - hipPos[2] + 0.05) / 0.28));
  const t = 0.22 + forwardNorm * 0.22;
  return [
    hipPos[0] + (kneePos[0] - hipPos[0]) * t + sign * 0.036,
    hipPos[1] + (kneePos[1] - hipPos[1]) * t + 0.085,
    hipPos[2] + (kneePos[2] - hipPos[2]) * t + 0.105,
  ];
}

function resolvePowerHikeElbowPole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  const sh = s.boneWorldPositions[side === 'left' ? 'leftUpperArm' : 'rightUpperArm'] ?? [
    sign * m.shoulderHalfWidth,
    1.25 * m.hipHeight,
    0.3,
  ];
  return [sh[0] + sign * (m.shoulderHalfWidth * 1.15), sh[1] - 0.08, sh[2] - 0.32];
}

const POWER_HIKING_IK: IKConstraint[] = [
  {
    chain: 'leftArm',
    target: (s) => ({ kind: 'world', position: resolvePowerHikeHandTarget('left', s) }),
    pole: (s) => resolvePowerHikeElbowPole('left', s),
    alignEnd: 'surface',
    surfaceNormal: [0.15, 0.45, 0.88],
    fingerDirectionHint: [-0.38, -0.82, 0.42],
  },
  {
    chain: 'rightArm',
    target: (s) => ({ kind: 'world', position: resolvePowerHikeHandTarget('right', s) }),
    pole: (s) => resolvePowerHikeElbowPole('right', s),
    alignEnd: 'surface',
    surfaceNormal: [-0.15, 0.45, 0.88],
    fingerDirectionHint: [0.38, -0.82, 0.42],
  },
];

const TROTE_CHECKS: BiomechCheck[] = [
  // tronco inclinado 10-20° hacia la pendiente respecto a la vertical
  {
    kind: 'custom',
    name: 'tronco_inclinado_hacia_pendiente',
    fn: ({ frame }) => {
      const leanDeg = signedForwardTrunkLeanDeg(frame);
      if (leanDeg < 10 || leanDeg > 20) {
        return `Inclinación de tronco ${leanDeg.toFixed(1)}° fuera de [10°, 20°] hacia la pendiente.`;
      }
      return null;
    },
  },
  // zancada corta (separación sagital entre pies <= 58 cm)
  {
    kind: 'custom',
    name: 'zancada_corta_subida',
    fn: ({ frame }) => {
      const strideCm =
        Math.abs(frame.boneWorldPositions.leftFoot[2] - frame.boneWorldPositions.rightFoot[2]) *
        100;
      return strideCm <= 58
        ? null
        : `Zancada demasiado larga en subida: ${strideCm.toFixed(1)} cm > 58.0 cm.`;
    },
  },
  // contacto mediopié alineado a pendiente +12°
  {
    kind: 'custom',
    name: 'contacto_mediopie_alineado_pendiente',
    fn: ({ frame }) => {
      const checkStance = (bone: 'leftFoot' | 'rightFoot', label: string): string | null => {
        const fwd = rotateVec3ByQuat(WORLD_FORWARD, frame.boneWorldQuaternions[bone]);
        const devFromParallelDeg = Math.abs(
          (Math.asin(Math.max(-1, Math.min(1, dotVec3(fwd, SLOPE_NORMAL)))) * 180) / Math.PI,
        );
        if (devFromParallelDeg > 14) {
          return `Pie ${label} desviado ${devFromParallelDeg.toFixed(1)}° respecto a la pendiente (+${SLOPE_DEG}°).`;
        }
        return null;
      };
      if (frame.poseA === 'contacto_izq' && frame.blendWeight <= 0.1) {
        return checkStance('leftFoot', 'izquierdo');
      }
      if (frame.poseA === 'contacto_der' && frame.blendWeight <= 0.1) {
        return checkStance('rightFoot', 'derecho');
      }
      return null;
    },
  },
  { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'all', min: 75, max: 110 },
  { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'all', min: 75, max: 110 },
];

const POWER_HIKING_CHECKS: BiomechCheck[] = [
  // manos sobre muslos durante todo el ciclo
  {
    kind: 'custom',
    name: 'manos_sobre_muslos',
    fn: ({ frame }) => {
      const dl = distancePointToSegmentCm(
        frame.boneWorldPositions.leftHand,
        frame.boneWorldPositions.leftUpperLeg,
        frame.boneWorldPositions.leftLowerLeg,
      );
      const dr = distancePointToSegmentCm(
        frame.boneWorldPositions.rightHand,
        frame.boneWorldPositions.rightUpperLeg,
        frame.boneWorldPositions.rightLowerLeg,
      );
      if (dl > 16 || dr > 16) {
        return `Manos separadas de los muslos (izq=${dl.toFixed(1)} cm, der=${dr.toFixed(1)} cm > 16 cm).`;
      }
      return null;
    },
  },
  // sin fase de vuelo: siempre al menos un pie cerca del terreno (<= 5.5 cm)
  {
    kind: 'custom',
    name: 'sin_fase_de_vuelo',
    fn: ({ frame }) => {
      const cL = Math.min(
        frame.contacts.leftToes.groundClearanceMeters,
        frame.contacts.leftFoot.groundClearanceMeters,
      );
      const cR = Math.min(
        frame.contacts.rightToes.groundClearanceMeters,
        frame.contacts.rightFoot.groundClearanceMeters,
      );
      const minClearanceCm = Math.min(cL, cR) * 100;
      return minClearanceCm <= 5.5
        ? null
        : `Fase de vuelo detectada en power-hiking (pie más bajo a ${minClearanceCm.toFixed(1)} cm > 5.5 cm).`;
    },
  },
  // zancada compacta en power-hiking
  {
    kind: 'custom',
    name: 'zancada_corta_subida',
    fn: ({ frame }) => {
      const strideCm =
        Math.abs(frame.boneWorldPositions.leftFoot[2] - frame.boneWorldPositions.rightFoot[2]) *
        100;
      return strideCm <= 58
        ? null
        : `Zancada demasiado larga en power-hiking: ${strideCm.toFixed(1)} cm > 58.0 cm.`;
    },
  },
];

/**
 * 17. Subida en Montaña (+12°, variantes `trote` y `power_hiking`)
 * — `T8.4` (`requirements.md` §9, `P-039`).
 */
export const runningSubidaDefinition: ExerciseDefinition = {
  id: 'running_subida',
  category: 'running',
  contexts: ['R'],
  environment: 'exterior',
  equipment: [],
  props: [
    {
      id: 'terreno',
      type: 'terrain',
      params: { width: 2.2, length: 7.5, slopeDeg: SLOPE_DEG },
      position: [0, 0, 0],
    },
  ],
  tempo: {
    kind: 'cycle',
    periodSec: TROTE_PERIOD_SEC,
  },
  poses: {
    contacto_izq: TROTE_CONTACTO_IZQ,
    impulso_izq: TROTE_IMPULSO_IZQ,
    vuelo_izq_der: TROTE_VUELO_IZQ_DER,
    ataque_der: TROTE_ATAQUE_DER,
    contacto_der: mirrorPoseKey(TROTE_CONTACTO_IZQ),
    impulso_der: mirrorPoseKey(TROTE_IMPULSO_IZQ),
    vuelo_der_izq: mirrorPoseKey(TROTE_VUELO_IZQ_DER),
    ataque_izq: mirrorPoseKey(TROTE_ATAQUE_DER),
  },
  timeline: [
    { at: 0, pose: 'contacto_izq', ease: 'linear' },
    { at: 0.125, pose: 'impulso_izq', ease: 'smooth' },
    { at: 0.25, pose: 'vuelo_izq_der', ease: 'smooth' },
    { at: 0.375, pose: 'ataque_der', ease: 'linear' },
    { at: 0.5, pose: 'contacto_der', ease: 'linear' },
    { at: 0.625, pose: 'impulso_der', ease: 'smooth' },
    { at: 0.75, pose: 'vuelo_der_izq', ease: 'smooth' },
    { at: 0.875, pose: 'ataque_izq', ease: 'linear' },
    { at: 1, pose: 'contacto_izq', ease: 'linear' },
  ],
  ik: [],
  muscles: [
    { region: 'gluteos', side: 'both', level: 0.96 },
    { region: 'gemelos', side: 'both', level: 0.94 },
    { region: 'cuadriceps', side: 'both', level: 0.86 },
    { region: 'isquios', side: 'both', level: 0.78 },
    { region: 'abdomen', side: 'both', level: 0.55 },
  ],
  angles: [
    {
      id: 'codo',
      label: 'Braceo activo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'all', min: 75, max: 110 },
    },
  ],
  faults: [
    {
      id: 'zancada_larga',
      regions: ['cuadriceps', 'gluteos'],
      amount: 1,
      overrides: {
        contacto_izq: {
          root: { position: [0, 0.95, 0], rotation: [15, 3, 0] },
          bones: {
            leftUpperLeg: hip('left', { flex: 58, abd: 2 }),
            leftLowerLeg: knee('left', 16),
            rightUpperLeg: hip('right', { flex: -24, abd: 2 }),
            rightLowerLeg: knee('right', 20),
          },
        },
        contacto_der: {
          root: { position: [0, 0.95, 0], rotation: [15, -3, 0] },
          bones: {
            rightUpperLeg: hip('right', { flex: 58, abd: 2 }),
            rightLowerLeg: knee('right', 16),
            leftUpperLeg: hip('left', { flex: -24, abd: 2 }),
            leftLowerLeg: knee('left', 20),
          },
        },
      },
    },
  ],
  variants: {
    trote: {},
    power_hiking: {
      tempo: {
        kind: 'cycle',
        periodSec: HIKING_PERIOD_SEC,
      },
      poses: {
        apoyo_izq: HIKE_APOYO_IZQ,
        paso_izq: HIKE_PASO_IZQ,
        apoyo_der: mirrorPoseKey(HIKE_APOYO_IZQ),
        paso_der: mirrorPoseKey(HIKE_PASO_IZQ),
      },
      timeline: [
        { at: 0, pose: 'apoyo_izq', ease: 'smooth' },
        { at: 0.25, pose: 'paso_izq', ease: 'smooth' },
        { at: 0.5, pose: 'apoyo_der', ease: 'smooth' },
        { at: 0.75, pose: 'paso_der', ease: 'smooth' },
        { at: 1, pose: 'apoyo_izq', ease: 'smooth' },
      ],
      ik: POWER_HIKING_IK,
      checks: POWER_HIKING_CHECKS,
      faults: [
        {
          id: 'zancada_larga',
          regions: ['cuadriceps', 'gluteos'],
          amount: 1,
          overrides: {
            apoyo_izq: {
              bones: {
                leftUpperLeg: hip('left', { flex: 84, abd: 3 }),
                leftLowerLeg: knee('left', 22),
                rightUpperLeg: hip('right', { flex: 8, abd: 3 }),
                rightLowerLeg: knee('right', 10),
              },
            },
            apoyo_der: {
              bones: {
                rightUpperLeg: hip('right', { flex: 84, abd: 3 }),
                rightLowerLeg: knee('right', 22),
                leftUpperLeg: hip('left', { flex: 8, abd: 3 }),
                leftLowerLeg: knee('left', 10),
              },
            },
          },
        },
      ],
    },
  },
  camera: {
    default: {
      position: [2.4, 1.25, 2.35],
      target: [0, 0.95, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.1, 3.2],
        target: [0, 0.95, 0],
        fov: 36,
      },
      lateral: {
        position: [3.2, 1.05, 0],
        target: [0, 0.95, 0],
        fov: 36,
      },
    },
  },
  checks: TROTE_CHECKS,
  voice: {
    repStart: 'Acorta la zancada e inclina el torso hacia la pendiente',
  },
};
