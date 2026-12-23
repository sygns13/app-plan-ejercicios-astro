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

const PERIOD_SEC = 0.62; // ~193 pasos/min (skipping bajo ligero y reactivo en el sitio)

const SKIP_IZQ: PoseKey = {
  root: { position: [0, 1.068, 0], rotation: [4, 2, 0] },
  bones: {
    ...spine({ flex: 0, rot: -3 }),
    neck: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: -3 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
    leftUpperArm: shoulder('left', { flex: -20, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: 28, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    // Rodilla izquierda elevada (flexión de cadera 42° en rango 30-50°)
    leftUpperLeg: hip('left', { flex: 42, abd: 2 }),
    leftLowerLeg: knee('left', 62),
    leftFoot: ankle('left', { dorsi: 8 }),
    // Pie derecho en contacto elástico de antepié (talón elevado)
    rightUpperLeg: hip('right', { flex: 4, abd: 2 }),
    rightLowerLeg: knee('right', 14),
    rightFoot: ankle('right', { dorsi: -24 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const TRANSICION_IZQ_DER: PoseKey = {
  root: { position: [0, 1.088, 0], rotation: [4, 0, 0] },
  bones: {
    ...spine({ flex: 0 }),
    neck: neck({ flex: -2 }),
    leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 4, abd: 12 }),
    rightUpperArm: shoulder('right', { flex: 4, abd: 12 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 0 }),
    rightLowerArm: lowerArm('right', { flex: 90, pron: 0 }),
    leftUpperLeg: hip('left', { flex: 20, abd: 2 }),
    leftLowerLeg: knee('left', 34),
    leftFoot: ankle('left', { dorsi: -16 }),
    rightUpperLeg: hip('right', { flex: 22, abd: 2 }),
    rightLowerLeg: knee('right', 36),
    rightFoot: ankle('right', { dorsi: -16 }),
  },
  hands: { left: 'puno_relajado', right: 'puno_relajado' },
};

const SKIPPING_CHECKS: BiomechCheck[] = [
  // flexión de cadera 30-50° en la pierna elevada
  { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'skip_izq', min: 30, max: 50 },
  { kind: 'angle', measure: 'hipFlexion', side: 'right', at: 'skip_der', min: 30, max: 50 },
  // codos ≈ 90° (80-100°)
  { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'all', min: 80, max: 100 },
  { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'all', min: 80, max: 100 },
  // contacto con antepié (flexión plantar >= 12° y talón más alto que dedos en el pie de apoyo)
  {
    kind: 'angle',
    measure: 'anklePlantarFlexion',
    side: 'right',
    at: 'skip_izq',
    min: 12,
    max: 45,
  },
  { kind: 'angle', measure: 'anklePlantarFlexion', side: 'left', at: 'skip_der', min: 12, max: 45 },
  {
    kind: 'custom',
    name: 'contacto_con_antepie',
    fn: ({ frame }) => {
      if (frame.poseA === 'skip_izq' && frame.blendWeight <= 0.1) {
        const cToesCm = frame.contacts.rightToes.groundClearanceMeters * 100;
        const ankleY = frame.boneWorldPositions.rightFoot[1];
        const toesY = frame.boneWorldPositions.rightToes[1];
        if (cToesCm > 5 || ankleY <= toesY + 0.05) {
          return `Apoyo derecho no está en antepié elástico (dedos=${cToesCm.toFixed(1)} cm).`;
        }
      }
      if (frame.poseA === 'skip_der' && frame.blendWeight <= 0.1) {
        const cToesCm = frame.contacts.leftToes.groundClearanceMeters * 100;
        const ankleY = frame.boneWorldPositions.leftFoot[1];
        const toesY = frame.boneWorldPositions.leftToes[1];
        if (cToesCm > 5 || ankleY <= toesY + 0.05) {
          return `Apoyo izquierdo no está en antepié elástico (dedos=${cToesCm.toFixed(1)} cm).`;
        }
      }
      return null;
    },
  },
];

/**
 * 27. Skipping Bajo (trote elástico en el sitio, cadera 30-50°, contacto antepié, codos ~90°)
 * — `T8.5` (`requirements.md` §9).
 */
export const skippingBajoDefinition: ExerciseDefinition = {
  id: 'skipping_bajo',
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
    skip_izq: SKIP_IZQ,
    transicion_izq_der: TRANSICION_IZQ_DER,
    skip_der: mirrorPoseKey(SKIP_IZQ),
    transicion_der_izq: mirrorPoseKey(TRANSICION_IZQ_DER),
  },
  timeline: [
    { at: 0, pose: 'skip_izq', ease: 'smooth' },
    { at: 0.25, pose: 'transicion_izq_der', ease: 'smooth' },
    { at: 0.5, pose: 'skip_der', ease: 'smooth' },
    { at: 0.75, pose: 'transicion_der_izq', ease: 'smooth' },
    { at: 1, pose: 'skip_izq', ease: 'smooth' },
  ],
  ik: [],
  muscles: [
    { region: 'gemelos', side: 'both', level: 0.94 },
    { region: 'flexoresCadera', side: 'both', level: 0.82 },
    { region: 'cuadriceps', side: 'both', level: 0.68 },
    { region: 'abdomen', side: 'both', level: 0.48 },
  ],
  angles: [
    {
      id: 'cadera_elevada',
      label: 'Elevación cadera',
      measure: 'hipFlexion',
      side: 'left',
      target: { pose: 'skip_izq', min: 30, max: 50 },
    },
    {
      id: 'codo',
      label: 'Flexión codo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'all', min: 80, max: 100 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.35, 1.28, 2.35],
      target: [0, 0.96, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.15],
        target: [0, 0.96, 0],
        fov: 36,
      },
      lateral: {
        position: [3.15, 1.05, 0],
        target: [0, 0.96, 0],
        fov: 36,
      },
    },
  },
  checks: SKIPPING_CHECKS,
  voice: {
    repStart: 'Pasos rápidos y elásticos sobre el antepié con codos a noventa grados',
  },
};
