import {
  ankle,
  clavicle,
  hip,
  knee,
  lowerArm,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
} from '@/features/motor3d/core';

const ZANCADA_DINAMICA_CHECKS: BiomechCheck[] = [
  // rodilla delantera en rango 70-90° abajo
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'zancada', min: 70, max: 90 },
  // vuelta completa a bipedestación (rodillas extendidas <= 12° al inicio)
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'bipedestacion', min: 0, max: 12 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'bipedestacion', min: 0, max: 12 },
  // torso erguido
  { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 18 },
];

/**
 * 26. Zancada Dinámica Corta (en el sitio, alternando adelante con vuelta a bipedestación)
 * — `T8.5` (`requirements.md` §9).
 */
export const zancadaDinamicaDefinition: ExerciseDefinition = {
  id: 'zancada_dinamica',
  category: 'movilidad',
  contexts: ['CR'],
  environment: 'exterior',
  alternateSides: true,
  equipment: [],
  tempo: {
    kind: 'reps',
    eccentric: 1.3,
    bottomHold: 0.4,
    concentric: 1.1,
    topHold: 0.4,
    startAt: 'top',
  },
  poses: {
    bipedestacion: {
      root: { position: [0, 1.016, 0], rotation: [2, 0, 0] },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 0 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 6, abd: 10 }),
        rightUpperArm: shoulder('right', { flex: 6, abd: 10 }),
        leftLowerArm: lowerArm('left', { flex: 14, pron: 0 }),
        rightLowerArm: lowerArm('right', { flex: 14, pron: 0 }),
        leftUpperLeg: hip('left', { flex: 2, abd: 2 }),
        leftLowerLeg: knee('left', 4),
        leftFoot: ankle('left', { dorsi: 2 }),
        rightUpperLeg: hip('right', { flex: 2, abd: 2 }),
        rightLowerLeg: knee('right', 4),
        rightFoot: ankle('right', { dorsi: 2 }),
      },
      hands: { left: 'puno_relajado', right: 'puno_relajado' },
    },
    paso_adelante: {
      root: { position: [0, 1.022, 0.14], rotation: [6, 0, 0] },
      bones: {
        ...spine({ flex: 1 }),
        neck: neck({ flex: -4 }),
        leftShoulder: clavicle('left', { elev: -2, prot: -2 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: -10, abd: 12 }),
        rightUpperArm: shoulder('right', { flex: 24, abd: 12 }),
        leftLowerArm: lowerArm('left', { flex: 65, pron: 0 }),
        rightLowerArm: lowerArm('right', { flex: 65, pron: 0 }),
        leftUpperLeg: hip('left', { flex: 52, abd: 2 }),
        leftLowerLeg: knee('left', 58),
        leftFoot: ankle('left', { dorsi: 4 }),
        rightUpperLeg: hip('right', { flex: -4, abd: 2 }),
        rightLowerLeg: knee('right', 20),
        rightFoot: ankle('right', { dorsi: 4 }),
      },
      hands: { left: 'puno_relajado', right: 'puno_relajado' },
    },
    zancada: {
      root: { position: [0, 0.815, 0.2], rotation: [8, 0, 0] },
      bones: {
        ...spine({ flex: 1 }),
        neck: neck({ flex: -6 }),
        leftShoulder: clavicle('left', { elev: -2, prot: -3 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 5 }),
        leftUpperArm: shoulder('left', { flex: -18, abd: 14 }),
        rightUpperArm: shoulder('right', { flex: 38, abd: 14 }),
        leftLowerArm: lowerArm('left', { flex: 84, pron: 0 }),
        rightLowerArm: lowerArm('right', { flex: 84, pron: 0 }),
        // Rodilla delantera en 80° (rango §9: 70-90°)
        leftUpperLeg: hip('left', { flex: 76, abd: 3 }),
        leftLowerLeg: knee('left', 80),
        leftFoot: ankle('left', { dorsi: 8 }),
        // Pierna trasera apoyando antepié en el suelo con talón elevado
        rightUpperLeg: hip('right', { flex: -22, abd: 3 }),
        rightLowerLeg: knee('right', 36),
        rightFoot: ankle('right', { dorsi: 8 }),
      },
      hands: { left: 'puno_relajado', right: 'puno_relajado' },
    },
  },
  timeline: [
    { at: 'start', pose: 'bipedestacion', ease: 'smooth' },
    { at: 0.2, pose: 'paso_adelante', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'zancada', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'zancada', ease: 'smooth' },
    { at: 0.72, pose: 'paso_adelante', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'bipedestacion', ease: 'linear' },
    { at: 'end', pose: 'bipedestacion', ease: 'linear' },
  ],
  ik: [],
  muscles: [
    {
      region: 'cuadriceps',
      side: 'left',
      level: { eccentric: 0.78, bottomHold: 0.88, concentric: 0.94, topHold: 0.15 },
    },
    {
      region: 'gluteos',
      side: 'left',
      level: { eccentric: 0.65, bottomHold: 0.8, concentric: 0.92, topHold: 0.15 },
    },
    { region: 'flexoresCadera', side: 'both', level: 0.7 },
    { region: 'gemelos', side: 'both', level: 0.5 },
  ],
  angles: [
    {
      id: 'rodilla_delantera',
      label: 'Rodilla delantera',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'zancada', min: 70, max: 90 },
    },
    {
      id: 'tronco',
      label: 'Torso erguido',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 18 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.35, 1.3, 2.35],
      target: [0, 0.9, 0.1],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.02, 3.15],
        target: [0, 0.9, 0.1],
        fov: 36,
      },
      lateral: {
        position: [3.15, 1.02, 0.1],
        target: [0, 0.9, 0.1],
        fov: 36,
      },
    },
  },
  checks: ZANCADA_DINAMICA_CHECKS,
  voice: {
    repStart: 'Paso corto adelante manteniendo el torso erguido',
    concentricStart: 'Impulsa con el pie delantero y vuelve al centro',
  },
};
