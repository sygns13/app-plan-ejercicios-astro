import {
  ankle,
  clavicle,
  degToRad,
  hip,
  knee,
  neck,
  shoulder,
  spine,
  type BiomechCheck,
  type ExerciseDefinition,
  type PoseKey,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

const MAT_THICKNESS = 0.012;
const KNEE_Z_H = -0.26;
const HIP_JOINT_Y_H = 0.488; // cuadrupedia relajada con codos suaves y muñeca <= 70°
const HIP_JOINT_OFFSET_Y_H = 0.018;
const HAND_Z_H = 0.288;

function quadrupedHipsPos(pelvisRotXDeg: number): Vec3 {
  const rad = degToRad(pelvisRotXDeg);
  return [
    0,
    HIP_JOINT_Y_H - HIP_JOINT_OFFSET_Y_H * Math.cos(rad),
    KNEE_Z_H + 0.025 - HIP_JOINT_OFFSET_Y_H * Math.sin(rad),
  ];
}

function buildQuadrupedPose(
  pelvisRotXDeg: number,
  spineFlexDeg: number,
  neckFlexDeg: number,
  headFlexDeg: number,
  clavProt: number,
): PoseKey {
  return {
    root: {
      position: quadrupedHipsPos(pelvisRotXDeg),
      rotation: [pelvisRotXDeg, 0, 0],
    },
    bones: {
      ...spine({ flex: spineFlexDeg }),
      neck: neck({ flex: neckFlexDeg }),
      head: neck({ flex: headFlexDeg }),
      leftShoulder: clavicle('left', { elev: 0, prot: clavProt }),
      rightShoulder: clavicle('right', { elev: 0, prot: clavProt }),
      leftUpperArm: shoulder('left', { flex: 84, abd: 4 }),
      rightUpperArm: shoulder('right', { flex: 84, abd: 4 }),
      // Rodillas fijas bajo la vertical de cadera (±5 cm)
      leftUpperLeg: hip('left', { flex: pelvisRotXDeg - 4, abd: 0 }),
      rightUpperLeg: hip('right', { flex: pelvisRotXDeg - 4, abd: 0 }),
      leftLowerLeg: knee('left', 94),
      rightLowerLeg: knee('right', 94),
      leftFoot: ankle('left', { dorsi: -28 }),
      rightFoot: ankle('right', { dorsi: -28 }),
    },
    hands: { left: 'plana', right: 'plana' },
  };
}

function resolveQuadrupedHandTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.shoulderHalfWidth * 0.96, MAT_THICKNESS + 0.044, HAND_Z_H * m.hipHeight];
}

function resolveQuadrupedElbowPole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.shoulderHalfWidth * 1.05, 0.34 * m.hipHeight, (HAND_Z_H - 0.55) * m.hipHeight];
}

const GATO_CAMELLO_CHECKS: BiomechCheck[] = [
  // apoyos fijos (manos y rodillas)
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1.2 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1.2 },
  { kind: 'contactFixed', bone: 'leftLowerLeg', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightLowerLeg', maxSlideCm: 1.5 },
  // manos bajo hombros y rodillas bajo cadera (±5 cm en neutro)
  {
    kind: 'custom',
    name: 'cuadrupedia_alineada',
    fn: ({ frame }) => {
      if (frame.poseA !== 'neutro' || frame.blendWeight > 0.1) return null;
      const shL = frame.boneWorldPositions.leftUpperArm;
      const hL = frame.boneWorldPositions.leftHand;
      const hipL = frame.boneWorldPositions.leftUpperLeg;
      const kneeL = frame.boneWorldPositions.leftLowerLeg;
      const handErrCm = Math.hypot(hL[0] - shL[0], hL[2] - shL[2]) * 100;
      const kneeErrCm = Math.hypot(kneeL[0] - hipL[0], kneeL[2] - hipL[2]) * 100;
      if (handErrCm > 5)
        return `Mano fuera de vertical de hombro (${handErrCm.toFixed(1)} cm > 5 cm).`;
      if (kneeErrCm > 5)
        return `Rodilla fuera de vertical de cadera (${kneeErrCm.toFixed(1)} cm > 5 cm).`;
      return null;
    },
  },
  // extensión en vaca (<= -16°) y flexión en gato (>= +24°) => rango total >= 40° distribuido en >= 4 segmentos
  { kind: 'angle', measure: 'spineFlexionSum', at: 'vaca', min: -35, max: -16 },
  { kind: 'angle', measure: 'spineFlexionSum', at: 'gato', min: 24, max: 45 },
];

/**
 * 20. Gato-Camello (Cat-Cow en cuadrupedia sobre colchoneta)
 * — `T8.5` (`requirements.md` §9).
 */
export const gatoCamelloDefinition: ExerciseDefinition = {
  id: 'gato_camello',
  category: 'movilidad',
  contexts: ['CF', 'H'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.85, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.08] },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.0,
    bottomHold: 0.6,
    concentric: 2.0,
    topHold: 0.6,
    startAt: 'top',
  },
  poses: {
    neutro: buildQuadrupedPose(90, 0, -10, -4, 0),
    vaca: buildQuadrupedPose(102, -24, -22, -8, -6),
    gato: buildQuadrupedPose(78, 30, 22, 10, 10),
  },
  timeline: [
    { at: 'start', pose: 'vaca', ease: 'smooth' },
    { at: 0.2, pose: 'neutro', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'gato', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'gato', ease: 'smooth' },
    { at: 0.72, pose: 'neutro', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'vaca', ease: 'linear' },
    { at: 'end', pose: 'vaca', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftArm',
      target: (s) => ({ kind: 'world', position: resolveQuadrupedHandTarget('left', s) }),
      pole: (s) => resolveQuadrupedElbowPole('left', s),
      alignEnd: 'surface',
      surfaceNormal: [0, 1, 0],
      fingerDirectionHint: [0, 0, 1],
    },
    {
      chain: 'rightArm',
      target: (s) => ({ kind: 'world', position: resolveQuadrupedHandTarget('right', s) }),
      pole: (s) => resolveQuadrupedElbowPole('right', s),
      alignEnd: 'surface',
      surfaceNormal: [0, 1, 0],
      fingerDirectionHint: [0, 0, 1],
    },
  ],
  muscles: [
    {
      region: 'lumbar',
      side: 'both',
      level: { eccentric: 0.55, bottomHold: 0.5, concentric: 0.85, topHold: 0.8 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: { eccentric: 0.8, bottomHold: 0.88, concentric: 0.4, topHold: 0.35 },
    },
    {
      region: 'trapecioRomboides',
      side: 'both',
      level: 0.65,
    },
  ],
  angles: [
    {
      id: 'columna',
      label: 'Flexión / Extensión columna',
      measure: 'spineFlexionSum',
      target: { pose: 'gato', min: 24, max: 45 },
    },
  ],
  faults: [],
  camera: {
    default: {
      position: [1.95, 0.92, 1.8],
      target: [0, 0.42, -0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.72, 2.55],
        target: [0, 0.42, -0.05],
        fov: 36,
      },
      lateral: {
        position: [2.65, 0.62, -0.05],
        target: [0, 0.42, -0.05],
        fov: 36,
      },
    },
  },
  checks: GATO_CAMELLO_CHECKS,
  voice: {
    repStart: 'Exhala redondeando vértebra a vértebra en gato',
    concentricStart: 'Inhala arqueando suavemente el pecho en vaca',
  },
};
