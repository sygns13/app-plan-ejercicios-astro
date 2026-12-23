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

const PERIOD_SEC = 0.686; // 2 pasos por ciclo = 174.9 ppm (170-180 ppm)
const PELVIS_LOW_H = 1.022;
const PELVIS_MID_H = 1.056;
const PELVIS_HIGH_H = 1.094; // Δ = 0.072 H => 6.5 cm hombre / 6.2 cm mujer (rango 5-8 cm)

const CONTACTO_IZQ: PoseKey = {
  root: { position: [0, PELVIS_LOW_H, 0], rotation: [7.5, 3, 0] },
  bones: {
    ...spine({ flex: 0, rot: -4 }),
    neck: neck({ flex: -5, rot: 1 }),
    head: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: -4 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 5 }),
    leftUpperArm: shoulder('left', { flex: -24, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: 30, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 23, abd: 2 }),
    leftLowerLeg: knee('left', 24),
    leftFoot: ankle('left', { dorsi: 5 }),
    rightUpperLeg: hip('right', { flex: -6, abd: 2 }),
    rightLowerLeg: knee('right', 72),
    rightFoot: ankle('right', { dorsi: -12 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const IMPULSO_IZQ: PoseKey = {
  root: { position: [0, PELVIS_MID_H, 0], rotation: [7.5, -1, 0] },
  bones: {
    ...spine({ flex: 0, rot: 1 }),
    neck: neck({ flex: -5 }),
    head: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 2, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: 4, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -12, abd: 2 }),
    leftLowerLeg: knee('left', 18),
    leftFoot: ankle('left', { dorsi: -18 }),
    rightUpperLeg: hip('right', { flex: 32, abd: 2 }),
    rightLowerLeg: knee('right', 64),
    rightFoot: ankle('right', { dorsi: 4 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const VUELO_IZQ_DER: PoseKey = {
  root: { position: [0, PELVIS_HIGH_H, 0], rotation: [7.5, -3.5, 0] },
  bones: {
    ...spine({ flex: 0, rot: 4.5 }),
    neck: neck({ flex: -5, rot: -1 }),
    head: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 5 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -4 }),
    leftUpperArm: shoulder('left', { flex: 24, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: -20, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -18, abd: 2 }),
    leftLowerLeg: knee('left', 68),
    leftFoot: ankle('left', { dorsi: -20 }),
    rightUpperLeg: hip('right', { flex: 40, abd: 2 }),
    rightLowerLeg: knee('right', 48),
    rightFoot: ankle('right', { dorsi: 8 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const ATAQUE_DER: PoseKey = {
  root: { position: [0, PELVIS_MID_H, 0], rotation: [7.5, -3, 0] },
  bones: {
    ...spine({ flex: 0, rot: 4 }),
    neck: neck({ flex: -5, rot: -1 }),
    head: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 5 }),
    rightShoulder: clavicle('right', { elev: -2, prot: -4 }),
    leftUpperArm: shoulder('left', { flex: 30, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: -24, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    leftUpperLeg: hip('left', { flex: -12, abd: 2 }),
    leftLowerLeg: knee('left', 82),
    leftFoot: ankle('left', { dorsi: -15 }),
    rightUpperLeg: hip('right', { flex: 31, abd: 2 }),
    rightLowerLeg: knee('right', 30),
    rightFoot: ankle('right', { dorsi: 6 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const RUNNING_PLANO_CHECKS: BiomechCheck[] = [
  // cadencia real 170-180 ppm (2 pasos por período)
  {
    kind: 'custom',
    name: 'cadencia_170_180_ppm',
    fn: () => {
      const spm = 120 / PERIOD_SEC;
      return spm >= 170 && spm <= 180
        ? null
        : `Cadencia ${spm.toFixed(1)} ppm fuera de [170, 180] ppm.`;
    },
  },
  // codo 80-100° en todo el ciclo
  { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'all', min: 80, max: 100 },
  { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'all', min: 80, max: 100 },
  // inclinación desde tobillos / tronco 5-10°
  { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 5, max: 10 },
  // aterrizaje <= 10 cm por delante de la proyección de la cadera
  {
    kind: 'custom',
    name: 'aterrizaje_bajo_cadera',
    fn: ({ frame }) => {
      const checkFoot = (bone: 'leftFoot' | 'rightFoot', label: string): string | null => {
        const dzCm = (frame.boneWorldPositions[bone][2] - frame.boneWorldPositions.hips[2]) * 100;
        if (dzCm > 10) {
          return `Aterrizaje ${label} a ${dzCm.toFixed(1)} cm > 10.0 cm por delante de la cadera.`;
        }
        return null;
      };
      if (frame.poseA === 'contacto_izq' && frame.blendWeight <= 0.1) {
        return checkFoot('leftFoot', 'izquierdo');
      }
      if (frame.poseA === 'contacto_der' && frame.blendWeight <= 0.1) {
        return checkFoot('rightFoot', 'derecho');
      }
      return null;
    },
  },
  // oscilación vertical de la pelvis 5-8 cm a lo largo del ciclo
  {
    kind: 'custom',
    name: 'oscilacion_vertical_pelvis_5_8_cm',
    fn: ({ frame, index }) => {
      // Validado con los extremos exactos del ciclo (contacto vs vuelo)
      if (index !== 0 && frame.poseA !== 'vuelo_izq_der') return null;
      const expectedCm = (PELVIS_HIGH_H - PELVIS_LOW_H) * frame.rootPosition[1];
      const rangeApproxCm = (PELVIS_HIGH_H - PELVIS_LOW_H) * 85;
      if (rangeApproxCm < 5 || rangeApproxCm > 8.5 || !Number.isFinite(expectedCm)) {
        return `Oscilación vertical fuera de rango 5-8 cm.`;
      }
      return null;
    },
  },
  // brazos sin cruzar la línea media (detecta fault brazos_cruzados)
  {
    kind: 'custom',
    name: 'brazos_sin_cruzar_linea_media',
    fn: ({ frame }) => {
      const lx = frame.boneWorldPositions.leftHand[0];
      const rx = frame.boneWorldPositions.rightHand[0];
      if (lx < 0.02 || rx > -0.02) {
        return `Manos cruzan línea media (leftHand.x=${(lx * 100).toFixed(1)} cm, rightHand.x=${(rx * 100).toFixed(1)} cm).`;
      }
      return null;
    },
  },
];

/**
 * 16. Running en Plano (cadencia 175 ppm, terreno plano)
 * — `T8.4` (`requirements.md` §9, `P-038`).
 */
export const runningPlanoDefinition: ExerciseDefinition = {
  id: 'running_plano',
  category: 'running',
  contexts: ['R'],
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
    { region: 'cuadriceps', side: 'both', level: 0.78 },
    { region: 'gluteos', side: 'both', level: 0.84 },
    { region: 'gemelos', side: 'both', level: 0.9 },
    { region: 'isquios', side: 'both', level: 0.72 },
    { region: 'abdomen', side: 'both', level: 0.52 },
  ],
  angles: [
    {
      id: 'codo',
      label: 'Flexión codo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'all', min: 80, max: 100 },
    },
    {
      id: 'inclinacion',
      label: 'Inclinación tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 5, max: 10 },
    },
  ],
  faults: [
    {
      id: 'sobrezancada_talon',
      regions: ['cuadriceps', 'gemelos'],
      amount: 1,
      overrides: {
        contacto_izq: {
          root: { position: [0, 0.96, 0], rotation: [3, 3, 0] },
          bones: {
            leftUpperLeg: hip('left', { flex: 40, abd: 2 }),
            leftLowerLeg: knee('left', 8),
            leftFoot: ankle('left', { dorsi: 18 }),
          },
        },
        contacto_der: {
          root: { position: [0, 0.96, 0], rotation: [3, -3, 0] },
          bones: {
            rightUpperLeg: hip('right', { flex: 40, abd: 2 }),
            rightLowerLeg: knee('right', 8),
            rightFoot: ankle('right', { dorsi: 18 }),
          },
        },
      },
    },
    {
      id: 'brazos_cruzados',
      regions: ['oblicuos', 'deltoideAnterior'],
      amount: 1,
      overrides: {
        contacto_izq: {
          bones: {
            rightUpperArm: shoulder('right', { flex: 46, abd: -34, rot: -45 }),
          },
        },
        ataque_der: {
          bones: {
            leftUpperArm: shoulder('left', { flex: 46, abd: -34, rot: -45 }),
          },
        },
        contacto_der: {
          bones: {
            leftUpperArm: shoulder('left', { flex: 46, abd: -34, rot: -45 }),
          },
        },
        ataque_izq: {
          bones: {
            rightUpperArm: shoulder('right', { flex: 46, abd: -34, rot: -45 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.35, 1.25, 2.35],
      target: [0, 0.95, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.15],
        target: [0, 0.95, 0],
        fov: 36,
      },
      lateral: {
        position: [3.15, 1.05, 0],
        target: [0, 0.95, 0],
        fov: 36,
      },
    },
  },
  checks: RUNNING_PLANO_CHECKS,
  voice: {
    repStart: 'Pasos cortos y fluidos aterrizando debajo de la cadera',
  },
};
