import {
  ankle,
  clavicle,
  hip,
  knee,
  lowerArm,
  mirrorPoseKey,
  neck,
  normalizeVec3,
  shoulder,
  spine,
  subVec3,
  WORLD_UP,
  type BiomechCheck,
  type ExerciseDefinition,
  type FrameResult,
  type PoseKey,
} from '@/features/motor3d/core';

const SLOPE_DEG = -10;
const PERIOD_SEC = 0.65; // 2 pasos por ciclo = 184.6 ppm (>= 180 ppm)

function signedForwardTrunkLeanDeg(frame: FrameResult): number {
  const dir = normalizeVec3(
    subVec3(frame.boneWorldPositions.neck, frame.boneWorldPositions.hips),
    WORLD_UP,
  );
  return (Math.atan2(dir[2], dir[1]) * 180) / Math.PI;
}

const CONTACTO_IZQ: PoseKey = {
  root: { position: [0, 1.034, 0], rotation: [12, 3, 0] },
  bones: {
    ...spine({ flex: 0, rot: -4 }),
    neck: neck({ flex: 4, rot: 1 }),
    head: neck({ flex: 2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: -3 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
    // Brazos algo abiertos para equilibrio en bajada (abducción ~28°)
    leftUpperArm: shoulder('left', { flex: -18, abd: 28 }),
    rightUpperArm: shoulder('right', { flex: 22, abd: 28 }),
    leftLowerArm: lowerArm('left', { flex: 88, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 88, pron: 0 }),
    // Rodilla amortiguadora en contacto (20-35°)
    leftUpperLeg: hip('left', { flex: 30, abd: 2 }),
    leftLowerLeg: knee('left', 28),
    leftFoot: ankle('left', { dorsi: 2 }),
    rightUpperLeg: hip('right', { flex: -2, abd: 2 }),
    rightLowerLeg: knee('right', 66),
    rightFoot: ankle('right', { dorsi: -12 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const IMPULSO_IZQ: PoseKey = {
  root: { position: [0, 1.058, 0], rotation: [12, -1, 0] },
  bones: {
    ...spine({ flex: 0, rot: 1 }),
    neck: neck({ flex: 4 }),
    head: neck({ flex: 2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 2, abd: 28 }),
    rightUpperArm: shoulder('right', { flex: 4, abd: 28 }),
    leftLowerArm: lowerArm('left', { flex: 88, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 88, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -4, abd: 2 }),
    leftLowerLeg: knee('left', 22),
    leftFoot: ankle('left', { dorsi: -14 }),
    rightUpperLeg: hip('right', { flex: 34, abd: 2 }),
    rightLowerLeg: knee('right', 60),
    rightFoot: ankle('right', { dorsi: 0 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const VUELO_IZQ_DER: PoseKey = {
  root: { position: [0, 1.08, 0], rotation: [12, -3, 0] },
  bones: {
    ...spine({ flex: 0, rot: 4 }),
    neck: neck({ flex: 4, rot: -1 }),
    head: neck({ flex: 2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 4 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -3 }),
    leftUpperArm: shoulder('left', { flex: 18, abd: 28 }),
    rightUpperArm: shoulder('right', { flex: -16, abd: 28 }),
    leftLowerArm: lowerArm('left', { flex: 88, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 88, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -10, abd: 2 }),
    leftLowerLeg: knee('left', 62),
    leftFoot: ankle('left', { dorsi: -16 }),
    rightUpperLeg: hip('right', { flex: 40, abd: 2 }),
    rightLowerLeg: knee('right', 44),
    rightFoot: ankle('right', { dorsi: 4 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const ATAQUE_DER: PoseKey = {
  root: { position: [0, 1.052, 0], rotation: [12, -3, 0] },
  bones: {
    ...spine({ flex: 0, rot: 4 }),
    neck: neck({ flex: 4, rot: -1 }),
    head: neck({ flex: 2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 4 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -3 }),
    leftUpperArm: shoulder('left', { flex: 22, abd: 28 }),
    rightUpperArm: shoulder('right', { flex: -18, abd: 28 }),
    leftLowerArm: lowerArm('left', { flex: 88, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 88, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -6, abd: 2 }),
    leftLowerLeg: knee('left', 70),
    leftFoot: ankle('left', { dorsi: -14 }),
    rightUpperLeg: hip('right', { flex: 34, abd: 2 }),
    rightLowerLeg: knee('right', 32),
    rightFoot: ankle('right', { dorsi: 3 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const RUNNING_BAJADA_CHECKS: BiomechCheck[] = [
  // cadencia >= 180 ppm
  {
    kind: 'custom',
    name: 'cadencia_alta_bajada',
    fn: () => {
      const spm = 120 / PERIOD_SEC;
      return spm >= 180 ? null : `Cadencia ${spm.toFixed(1)} ppm < 180 ppm en bajada.`;
    },
  },
  // rodilla amortiguadora en contacto 20-35°
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'contacto_izq', min: 20, max: 35 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'contacto_der', min: 20, max: 35 },
  // tronco perpendicular a la pendiente (-10° => +10° mundo) o ligeramente adelante (+8° a +18°)
  {
    kind: 'custom',
    name: 'tronco_perpendicular_a_pendiente',
    fn: ({ frame }) => {
      const leanDeg = signedForwardTrunkLeanDeg(frame);
      if (leanDeg < 8 || leanDeg > 18) {
        return `Tronco en bajada a ${leanDeg.toFixed(1)}° (esperado 8°-18°, perpendicular o ligeramente adelante de pendiente ${SLOPE_DEG}°).`;
      }
      return null;
    },
  },
  // brazos algo abiertos para equilibrio
  { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'all', min: 18, max: 42 },
  { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'all', min: 18, max: 42 },
];

/**
 * 18. Bajada Controlada en Montaña (-10°, cadencia >= 180 ppm)
 * — `T8.4` (`requirements.md` §9, `P-040`).
 */
export const runningBajadaDefinition: ExerciseDefinition = {
  id: 'running_bajada',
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
    periodSec: PERIOD_SEC,
  },
  poses: {
    contacto_izq: CONTACTO_IZQ,
    impulso_izq: IMPULSO_IZQ,
    vuelo_izq_der: VUELO_IZQ_DER,
    ataque_der: ATAQUE_DER,
    contacto_der: mirrorPoseKey(CONTACTO_IZQ),
    impulso_der: mirrorPoseKey(IMPULSO_IZQ),
    vuelo_der_izq: mirrorPoseKey(VUELO_IZQ_DER),
    ataque_izq: mirrorPoseKey(ATAQUE_DER),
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
    { region: 'cuadriceps', side: 'both', level: 0.96 },
    { region: 'gluteos', side: 'both', level: 0.78 },
    { region: 'gemelos', side: 'both', level: 0.82 },
    { region: 'abdomen', side: 'both', level: 0.68 },
    { region: 'isquios', side: 'both', level: 0.62 },
  ],
  angles: [
    {
      id: 'rodilla_contacto',
      label: 'Rodilla amortiguadora',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'contacto_izq', min: 20, max: 35 },
    },
    {
      id: 'tronco_pendiente',
      label: 'Tronco vs pendiente',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [
    {
      id: 'tronco_atras_frenando',
      regions: ['cuadriceps', 'lumbar'],
      amount: 1,
      overrides: {
        contacto_izq: {
          root: { position: [0, 0.94, 0], rotation: [-8, 3, 0] },
          bones: {
            leftUpperLeg: hip('left', { flex: 32, abd: 2 }),
            leftLowerLeg: knee('left', 7),
            leftFoot: ankle('left', { dorsi: 18 }),
          },
        },
        contacto_der: {
          root: { position: [0, 0.94, 0], rotation: [-8, -3, 0] },
          bones: {
            rightUpperLeg: hip('right', { flex: 32, abd: 2 }),
            rightLowerLeg: knee('right', 7),
            rightFoot: ankle('right', { dorsi: 18 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.4, 1.25, 2.35],
      target: [0, 0.93, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.2],
        target: [0, 0.93, 0],
        fov: 36,
      },
      lateral: {
        position: [3.2, 1.02, 0],
        target: [0, 0.93, 0],
        fov: 36,
      },
    },
  },
  checks: RUNNING_BAJADA_CHECKS,
  voice: {
    repStart: 'Pasos cortos y rápidos, rodillas suaves y tronco con la pendiente',
  },
};
