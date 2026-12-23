import {
  clavicle,
  elbow,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type PoseKey,
} from '@/features/motor3d/core';

function buildPullApartPose(flexDeg: number, abdDeg: number, clavProtDeg: number): PoseKey {
  return {
    root: { position: [0, 1.0, 0], rotation: [0, 0, 0] },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 0 }),
      leftShoulder: clavicle('left', { elev: -2, prot: clavProtDeg }),
      rightShoulder: clavicle('right', { elev: -2, prot: clavProtDeg }),
      leftUpperArm: shoulder('left', { flex: flexDeg, abd: abdDeg, rot: 0 }),
      rightUpperArm: shoulder('right', { flex: flexDeg, abd: abdDeg, rot: 0 }),
      // Codos casi extendidos (0-10°) en FK exacta
      leftLowerArm: elbow('left', 4),
      rightLowerArm: elbow('right', 4),
    },
    hands: { left: 'plana', right: 'plana' },
  };
}

const RETRACCION_CHECKS: BiomechCheck[] = [
  // codos 0-10° durante todo el recorrido
  { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'all', min: 0, max: 10 },
  { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'all', min: 0, max: 10 },
  // abducción horizontal 0° al inicio -> ~90° en apertura
  {
    kind: 'angle',
    measure: 'shoulderHorizontalAbduction',
    side: 'left',
    at: 'inicio',
    min: -8,
    max: 12,
  },
  {
    kind: 'angle',
    measure: 'shoulderHorizontalAbduction',
    side: 'right',
    at: 'inicio',
    min: -8,
    max: 12,
  },
  {
    kind: 'angle',
    measure: 'shoulderHorizontalAbduction',
    side: 'left',
    at: 'abierto',
    min: 78,
    max: 108,
  },
  {
    kind: 'angle',
    measure: 'shoulderHorizontalAbduction',
    side: 'right',
    at: 'abierto',
    min: 78,
    max: 108,
  },
  // brazos a altura de hombros (muñecas a ±12 cm de la altura de los hombros)
  {
    kind: 'custom',
    name: 'brazos_altura_hombros',
    fn: ({ frame }) => {
      const shY = frame.boneWorldPositions.leftUpperArm[1];
      const handY = frame.boneWorldPositions.leftHand[1];
      const dyCm = Math.abs(handY - shY) * 100;
      return dyCm <= 12
        ? null
        : `Mano desviada verticalmente ${dyCm.toFixed(1)} cm > 12 cm respecto al hombro.`;
    },
  },
  // pies fijos
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 0.5 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 0.5 },
];

/**
 * 23. Retracción Escapular (Pull-Apart sin Banda)
 * — `T8.5` (`requirements.md` §9).
 */
export const retraccionEscapularDefinition: ExerciseDefinition = {
  id: 'retraccion_escapular',
  category: 'movilidad',
  contexts: ['CF'],
  environment: 'casa',
  equipment: [],
  tempo: {
    kind: 'reps',
    concentric: 1.4,
    topHold: 0.8,
    eccentric: 1.6,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: {
    inicio: buildPullApartPose(90, 12, 12),
    medio: buildPullApartPose(64, 64, 0),
    abierto: buildPullApartPose(0, 90, -14),
  },
  timeline: [
    { at: 'start', pose: 'inicio', ease: 'smooth' },
    { at: 0.17, pose: 'medio', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'abierto', ease: 'linear' },
    { at: 'topHoldEnd', pose: 'abierto', ease: 'smooth' },
    { at: 0.72, pose: 'medio', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'inicio', ease: 'linear' },
    { at: 'end', pose: 'inicio', ease: 'linear' },
  ],
  ik: [],
  muscles: [
    {
      region: 'trapecioRomboides',
      side: 'both',
      level: { concentric: 0.94, topHold: 1.0, eccentric: 0.72, bottomHold: 0.2 },
    },
    {
      region: 'deltoidePosterior',
      side: 'both',
      level: { concentric: 0.88, topHold: 0.94, eccentric: 0.65, bottomHold: 0.2 },
    },
    { region: 'deltoideLateral', side: 'both', level: 0.52 },
  ],
  angles: [
    {
      id: 'abduccion_horizontal',
      label: 'Apertura horizontal',
      measure: 'shoulderHorizontalAbduction',
      side: 'left',
      target: { pose: 'abierto', min: 78, max: 108 },
    },
    {
      id: 'codo',
      label: 'Codos extendidos',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [2.25, 1.38, 2.35],
      target: [0, 1.02, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.15, 3.1],
        target: [0, 1.02, 0],
        fov: 36,
      },
      lateral: {
        position: [3.1, 1.15, 0],
        target: [0, 1.02, 0],
        fov: 36,
      },
    },
  },
  checks: RETRACCION_CHECKS,
  voice: {
    repStart: 'Abre el pecho juntando los omóplatos con codos extendidos',
    concentricEnd: 'Sostén un instante apretando espalda alta sin encoger hombros',
  },
};
