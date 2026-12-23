import {
  ankle,
  clavicle,
  degToRad,
  elbow,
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
  type Side,
} from '@/features/motor3d/core';
import { measureThreePointDeviationDeg, midpointBones } from './_helpers';

const MAT_THICKNESS = 0.012;
const SIDE_INCLINE_DEG = 15.0;
const FEET_X_H = -0.68;
const FEET_Y_H = 0.205;
const LEG_LEN_H = 0.895;

function sidePlankHipsPos(inclineDeg: number): [number, number, number] {
  const rad = degToRad(inclineDeg);
  return [FEET_X_H + LEG_LEN_H * Math.cos(rad), FEET_Y_H + LEG_LEN_H * Math.sin(rad), 0];
}

// Lado izquierdo: antebrazo izquierdo apoyado en colchoneta, cuerpo mirando hacia +Z
const ENTRADA_IZQ: PoseKey = {
  root: {
    position: sidePlankHipsPos(12.5),
    rotation: [0, 0, -(90 - 12.5)],
  },
  bones: {
    ...spine({ flex: 0, lat: -10 }),
    neck: neck({ flex: 0, lat: 4 }),
    leftShoulder: clavicle('left', { elev: 2, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    leftUpperArm: shoulder('left', { flex: 0, abd: 84 }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 70 }),
    rightUpperArm: shoulder('right', { flex: 6, abd: 14 }),
    rightLowerArm: elbow('right', 20),
    leftUpperLeg: hip('left', { flex: 4, abd: -3 }),
    rightUpperLeg: hip('right', { flex: 4, abd: -11 }),
    leftLowerLeg: knee('left', 8),
    rightLowerLeg: knee('right', 8),
    leftFoot: ankle('left', { dorsi: 4 }),
    rightFoot: ankle('right', { dorsi: 4 }),
  },
  hands: { left: 'antebrazo', right: 'relajada' },
};

const SOSTENIDO_IZQ: PoseKey = {
  root: {
    position: sidePlankHipsPos(SIDE_INCLINE_DEG),
    rotation: [0, 0, -(90 - SIDE_INCLINE_DEG)],
  },
  bones: {
    ...spine({ flex: 0, lat: 0 }),
    neck: neck({ flex: 0, lat: 0 }),
    leftShoulder: clavicle('left', { elev: -4, prot: 0 }),
    rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
    // Húmero izquierdo estrictamente vertical bajo el hombro izquierdo (90 - SIDE_INCLINE_DEG)
    leftUpperArm: shoulder('left', { flex: 0, abd: 90 - SIDE_INCLINE_DEG }),
    leftLowerArm: lowerArm('left', { flex: 90, pron: 70 }),
    // Brazo superior descansando estable a lo largo de la cadera
    rightUpperArm: shoulder('right', { flex: 0, abd: 10 }),
    rightLowerArm: elbow('right', 14),
    // Piernas apiladas juntas (pie superior apoyado sobre pie inferior, sin flotar separado)
    leftUpperLeg: hip('left', { flex: 0, abd: -3 }),
    rightUpperLeg: hip('right', { flex: 0, abd: -11 }),
    leftLowerLeg: knee('left', 4),
    rightLowerLeg: knee('right', 4),
    leftFoot: ankle('left', { dorsi: 4 }),
    rightFoot: ankle('right', { dorsi: 4 }),
  },
  hands: { left: 'antebrazo', right: 'relajada' },
};

function makeSidePlankChecks(supportSide: Side): BiomechCheck[] {
  const shBone = supportSide === 'left' ? 'leftUpperArm' : 'rightUpperArm';
  const elBone = supportSide === 'left' ? 'leftLowerArm' : 'rightLowerArm';
  return [
    // codo de apoyo directamente bajo el hombro (±5 cm horizontal)
    {
      kind: 'custom',
      name: 'codo_bajo_hombro',
      fn: ({ frame }) => {
        if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
        const sh = frame.boneWorldPositions[shBone];
        const el = frame.boneWorldPositions[elBone];
        const errCm = Math.hypot(el[0] - sh[0], el[2] - sh[2]) * 100;
        return errCm <= 5
          ? null
          : `Codo de apoyo (${supportSide}) fuera de vertical del hombro (${errCm.toFixed(1)} cm > 5 cm).`;
      },
    },
    // alineación lateral hombro-cadera-tobillo en línea recta (±5°)
    {
      kind: 'custom',
      name: 'alineacion_lateral_en_linea',
      fn: ({ frame }) => {
        if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
        const shMid = midpointBones(frame, 'leftUpperArm', 'rightUpperArm');
        const hipPos = frame.boneWorldPositions.hips;
        const ankMid = midpointBones(frame, 'leftFoot', 'rightFoot');
        const devDeg = measureThreePointDeviationDeg(
          [shMid[0], shMid[1], 0],
          [hipPos[0], hipPos[1], 0],
          [ankMid[0], ankMid[1], 0],
        );
        return devDeg <= 5 ? null : `Alineación lateral desviada ${devDeg.toFixed(1)}° > 5.0°.`;
      },
    },
    // cadera claramente elevada sobre la colchoneta (>= 24 cm)
    {
      kind: 'custom',
      name: 'cadera_elevada',
      fn: ({ frame }) => {
        if (frame.poseA !== 'sostenido' || frame.poseB !== 'sostenido') return null;
        const hipYCm = frame.boneWorldPositions.hips[1] * 100;
        return hipYCm >= 24
          ? null
          : `Cadera caída en plancha lateral (${hipYCm.toFixed(1)} cm < 24 cm).`;
      },
    },
  ];
}

const FAULT_CADERA_CAIDA_IZQ: PoseKey = {
  root: {
    position: [0.16, 0.17, 0],
    rotation: [0, 0, -84],
  },
  bones: {
    ...spine({ flex: 0, lat: -24 }),
  },
};

/**
 * 34. Plancha Lateral (variantes `izquierda` y `derecha`, error `cadera_caida`)
 * — `T8.6` (`requirements.md` §9).
 */
export const planchaLateralDefinition: ExerciseDefinition = {
  id: 'plancha_lateral',
  category: 'core',
  contexts: ['H'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 1.95, length: 0.88, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0.05, 0, 0] },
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
    entrada: ENTRADA_IZQ,
    sostenido: SOSTENIDO_IZQ,
  },
  timeline: [
    { at: 'start', pose: 'entrada', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'sostenido', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'sostenido', ease: 'smooth' },
    { at: 'end', pose: 'entrada', ease: 'linear' },
  ],
  ik: [],
  muscles: [
    {
      region: 'oblicuos',
      side: 'left',
      level: { enter: 0.65, hold: 1.0, exit: 0.45 },
    },
    {
      region: 'gluteos',
      side: 'left',
      level: { enter: 0.55, hold: 0.9, exit: 0.35 },
    },
    { region: 'abdomen', side: 'both', level: 0.72 },
    { region: 'deltoideLateral', side: 'left', level: 0.68 },
  ],
  angles: [
    {
      id: 'columna',
      label: 'Alineación lateral',
      measure: 'spineFlexionSum',
      target: { pose: 'sostenido', min: -8, max: 8 },
    },
  ],
  faults: [
    {
      id: 'cadera_caida',
      regions: ['oblicuos', 'gluteos'],
      amount: 1,
      overrides: {
        sostenido: FAULT_CADERA_CAIDA_IZQ,
      },
    },
  ],
  variants: {
    izquierda: {},
    derecha: {
      equipment: [
        {
          id: 'colchoneta',
          type: 'mat',
          params: { width: 1.95, length: 0.88, thickness: MAT_THICKNESS },
          driver: { kind: 'static', position: [-0.05, 0, 0] },
        },
      ],
      poses: {
        entrada: mirrorPoseKey(ENTRADA_IZQ),
        sostenido: mirrorPoseKey(SOSTENIDO_IZQ),
      },
      muscles: [
        {
          region: 'oblicuos',
          side: 'right',
          level: { enter: 0.65, hold: 1.0, exit: 0.45 },
        },
        {
          region: 'gluteos',
          side: 'right',
          level: { enter: 0.55, hold: 0.9, exit: 0.35 },
        },
        { region: 'abdomen', side: 'both', level: 0.72 },
        { region: 'deltoideLateral', side: 'right', level: 0.68 },
      ],
      checks: makeSidePlankChecks('right'),
      faults: [
        {
          id: 'cadera_caida',
          regions: ['oblicuos', 'gluteos'],
          amount: 1,
          overrides: {
            sostenido: mirrorPoseKey(FAULT_CADERA_CAIDA_IZQ),
          },
        },
      ],
    },
  },
  camera: {
    default: {
      position: [1.6, 0.92, 2.35],
      target: [0, 0.36, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.65, 2.95],
        target: [0, 0.36, 0],
        fov: 36,
      },
      lateral: {
        position: [2.85, 0.65, 0],
        target: [0, 0.36, 0],
        fov: 36,
      },
    },
  },
  checks: makeSidePlankChecks('left'),
  voice: {
    repStart: 'Empuja la cadera arriba formando una línea recta lateral',
  },
};
