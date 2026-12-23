import {
  ankle,
  clavicle,
  hip,
  knee,
  lowerArm,
  mirrorPoseKey,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type PoseKey,
} from '@/features/motor3d/core';

const PERIOD_SEC = 1.0; // 2 pasos por ciclo = 120 pasos/min exactos

const APOYO_IZQ: PoseKey = {
  root: { position: [0, 1.018, 0], rotation: [3, 3, 0] },
  bones: {
    ...spine({ flex: 0, rot: -4 }),
    neck: neck({ flex: -2, rot: 1 }),
    leftShoulder: clavicle('left', { elev: -2, prot: -3 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
    // Braceo opuesto natural: pierna izquierda adelante -> brazo derecho adelante
    leftUpperArm: shoulder('left', { flex: -20, abd: 10 }),
    rightUpperArm: shoulder('right', { flex: 28, abd: 10 }),
    leftLowerArm: lowerArm('left', { flex: 76, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 76, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 20, abd: 2 }),
    leftLowerLeg: knee('left', 10),
    leftFoot: ankle('left', { dorsi: 8 }),
    rightUpperLeg: hip('right', { flex: -12, abd: 2 }),
    rightLowerLeg: knee('right', 18),
    rightFoot: ankle('right', { dorsi: -16 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const PASO_IZQ: PoseKey = {
  root: { position: [0, 1.03, 0], rotation: [3, 0, 0] },
  bones: {
    ...spine({ flex: 0, rot: 0 }),
    neck: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 4, abd: 10 }),
    rightUpperArm: shoulder('right', { flex: 4, abd: 10 }),
    leftLowerArm: lowerArm('left', { flex: 76, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 76, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 2, abd: 2 }),
    leftLowerLeg: knee('left', 10),
    leftFoot: ankle('left', { dorsi: 2 }),
    rightUpperLeg: hip('right', { flex: 16, abd: 2 }),
    rightLowerLeg: knee('right', 46),
    rightFoot: ankle('right', { dorsi: 0 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const CAMINATA_CHECKS: BiomechCheck[] = [
  // ≈ 120 pasos/min
  {
    kind: 'custom',
    name: 'cadencia_120_ppm',
    fn: () => {
      const spm = 120 / PERIOD_SEC;
      return spm >= 114 && spm <= 126
        ? null
        : `Cadencia de caminata ${spm.toFixed(1)} ppm fuera de [114, 126] ppm.`;
    },
  },
  // siempre al menos un pie en contacto con el suelo (sin fase de vuelo)
  {
    kind: 'custom',
    name: 'siempre_un_pie_en_contacto',
    fn: ({ frame }) => {
      const cL = Math.min(
        frame.contacts.leftToes.groundClearanceMeters,
        frame.contacts.leftFoot.groundClearanceMeters,
      );
      const cR = Math.min(
        frame.contacts.rightToes.groundClearanceMeters,
        frame.contacts.rightFoot.groundClearanceMeters,
      );
      const minCm = Math.min(cL, cR) * 100;
      return minCm <= 5.5
        ? null
        : `Ambos pies despegaron del suelo en caminata (mín=${minCm.toFixed(1)} cm > 5.5 cm).`;
    },
  },
  // braceo opuesto a la pierna adelantada
  {
    kind: 'custom',
    name: 'braceo_opuesto',
    fn: ({ frame }) => {
      if (frame.poseA === 'apoyo_izq' && frame.blendWeight <= 0.1) {
        const dz = frame.boneWorldPositions.rightHand[2] - frame.boneWorldPositions.leftHand[2];
        if (dz < 0.12) {
          return `En apoyo izquierdo la mano derecha debe ir adelantada (Δz=${(dz * 100).toFixed(1)} cm < 12 cm).`;
        }
      }
      if (frame.poseA === 'apoyo_der' && frame.blendWeight <= 0.1) {
        const dz = frame.boneWorldPositions.leftHand[2] - frame.boneWorldPositions.rightHand[2];
        if (dz < 0.12) {
          return `En apoyo derecho la mano izquierda debe ir adelantada (Δz=${(dz * 100).toFixed(1)} cm < 12 cm).`;
        }
      }
      return null;
    },
  },
];

/**
 * 24. Caminata Enérgica (~120 pasos/min, siempre un pie en contacto, braceo opuesto)
 * — `T8.5` (`requirements.md` §9).
 */
export const caminataEnergicaDefinition: ExerciseDefinition = {
  id: 'caminata_energica',
  category: 'movilidad',
  contexts: ['CR'],
  environment: 'exterior',
  equipment: [],
  props: [
    {
      id: 'terreno',
      type: 'terrain',
      params: { width: 2.2, length: 7.5, slopeDeg: 0 },
      position: [0, 0, 0],
    },
  ],
  tempo: {
    kind: 'cycle',
    periodSec: PERIOD_SEC,
  },
  poses: {
    apoyo_izq: APOYO_IZQ,
    paso_izq: PASO_IZQ,
    apoyo_der: mirrorPoseKey(APOYO_IZQ),
    paso_der: mirrorPoseKey(PASO_IZQ),
  },
  timeline: [
    { at: 0, pose: 'apoyo_izq', ease: 'smooth' },
    { at: 0.25, pose: 'paso_izq', ease: 'smooth' },
    { at: 0.5, pose: 'apoyo_der', ease: 'smooth' },
    { at: 0.75, pose: 'paso_der', ease: 'smooth' },
    { at: 1, pose: 'apoyo_izq', ease: 'smooth' },
  ],
  ik: [],
  muscles: [
    { region: 'gluteos', side: 'both', level: 0.65 },
    { region: 'gemelos', side: 'both', level: 0.72 },
    { region: 'cuadriceps', side: 'both', level: 0.58 },
    { region: 'isquios', side: 'both', level: 0.55 },
    { region: 'abdomen', side: 'both', level: 0.35 },
  ],
  angles: [
    {
      id: 'tronco',
      label: 'Postura erguida',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.35, 1.25, 2.35],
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
  checks: CAMINATA_CHECKS,
  voice: {
    repStart: 'Paso ágil a ciento veinte pasos por minuto con braceo natural',
  },
};
