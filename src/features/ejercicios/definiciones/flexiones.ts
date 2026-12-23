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
  type IKConstraint,
  type PoseKey,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureThreePointDeviationDeg, midpointBones } from './_helpers';

const MAT_THICKNESS = 0.012;
const BED_HEIGHT = 0.48;
const BED_DEPTH = 0.62;
const BED_Z = 0.56;

/**
 * Calcula la posición de `hips` (en unidades H) en plancha/flexión pivotando en torno al apoyo
 * fijo inferior (`anchorY`, `anchorZ`) a un radio `radiusH` con inclinación `inclineDeg` sobre horizontal.
 */
function plankRootPos(anchorY: number, anchorZ: number, radiusH: number, inclineDeg: number): Vec3 {
  const rad = degToRad(inclineDeg);
  return [0, anchorY + radiusH * Math.sin(rad), anchorZ + radiusH * Math.cos(rad)];
}

function computeAnkleYForHeelLift(s: SolveState, heelLiftDeg: number, surfaceY: number): number {
  const toesDef = s.skeleton?.bones.leftToes;
  const offY = toesDef?.localOffset[1] ?? -0.06;
  const offZ = toesDef?.localOffset[2] ?? 0.13;
  const radius = toesDef?.radius ?? 0.022;
  const rad = degToRad(heelLiftDeg);
  return -offY * Math.cos(rad) + offZ * Math.sin(rad) + radius + surfaceY;
}

// --- Variante 1: Suelo (apoyo en antepiés, pies y manos sobre colchoneta) ---
const FLOOR_HEEL_LIFT_DEG = 78;
const FLOOR_ANKLE_Y = 0.19;
const FLOOR_ANKLE_Z = -0.86;
const FLOOR_LEG_RADIUS = 0.895;

function resolveFloorToesTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [
    sign * m.hipHalfWidth * 0.95,
    computeAnkleYForHeelLift(s, FLOOR_HEEL_LIFT_DEG, MAT_THICKNESS),
    FLOOR_ANKLE_Z * m.hipHeight,
  ];
}

function resolvePushupHandTarget(
  side: Side,
  s: SolveState,
  surfaceY: number,
  handZInH: number,
): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  const handX = sign * (m.shoulderHalfWidth + 0.045);
  return [handX, surfaceY + 0.046, handZInH * m.hipHeight];
}

function resolvePushupElbowPole(side: Side, s: SolveState, lateralScale = 0.14): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  const sh = s.boneWorldPositions[side === 'left' ? 'leftUpperArm' : 'rightUpperArm'] ?? [
    sign * m.shoulderHalfWidth,
    0.35 * m.hipHeight,
    0.45 * m.hipHeight,
  ];
  if (s.faultId === 'codos_abiertos' && (s.faultAmount ?? 0) > 0) {
    const amt = s.faultAmount ?? 1;
    // Abre los codos en T (90° respecto al torso)
    return [sh[0] + sign * (0.45 + 0.35 * amt), sh[1] + 0.25, sh[2] + 0.08 * amt];
  }
  // Codos a ~40° respecto al torso (hacia afuera y hacia atrás)
  return [sh[0] + sign * lateralScale, sh[1] + 0.22, sh[2] - 0.58];
}

function resolveProneKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth, 0.05 * m.hipHeight, -0.45 * m.hipHeight];
}

const FLOOR_POSES: Record<string, PoseKey> = {
  arriba: {
    root: {
      position: plankRootPos(FLOOR_ANKLE_Y, FLOOR_ANKLE_Z, FLOOR_LEG_RADIUS, 12.5),
      rotation: [77.5, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -10 }),
      head: neck({ flex: -5 }),
      leftShoulder: clavicle('left', { elev: -4, prot: 6 }),
      rightShoulder: clavicle('right', { elev: -4, prot: 6 }),
      leftUpperArm: shoulder('left', { flex: 76, abd: 12 }),
      rightUpperArm: shoulder('right', { flex: 76, abd: 12 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  medio: {
    root: {
      position: plankRootPos(FLOOR_ANKLE_Y, FLOOR_ANKLE_Z, FLOOR_LEG_RADIUS, 7.2),
      rotation: [82.8, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -9 }),
      head: neck({ flex: -4 }),
      leftShoulder: clavicle('left', { elev: -4, prot: 0 }),
      rightShoulder: clavicle('right', { elev: -4, prot: 0 }),
      leftUpperArm: shoulder('left', { flex: 44, abd: 34 }),
      rightUpperArm: shoulder('right', { flex: 44, abd: 34 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  abajo: {
    root: {
      position: plankRootPos(FLOOR_ANKLE_Y, FLOOR_ANKLE_Z, FLOOR_LEG_RADIUS, 1.8),
      rotation: [88.2, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -8 }),
      head: neck({ flex: -4 }),
      leftShoulder: clavicle('left', { elev: -4, prot: -8 }),
      rightShoulder: clavicle('right', { elev: -4, prot: -8 }),
      leftUpperArm: shoulder('left', { flex: 12, abd: 42 }),
      rightUpperArm: shoulder('right', { flex: 12, abd: 42 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
};

// --- Variante 2: Rodillas (pivota alrededor de rodillas apoyadas en colchoneta) ---
const KNEE_ANCHOR_Y = 0.088;
const KNEE_ANCHOR_Z = -0.52;
const KNEE_THIGH_RADIUS = 0.445;

function buildKneePushupPose(inclineDeg: number, shoulderProt: number, armFlex: number): PoseKey {
  return {
    root: {
      position: plankRootPos(KNEE_ANCHOR_Y, KNEE_ANCHOR_Z, KNEE_THIGH_RADIUS, inclineDeg),
      rotation: [90 - inclineDeg, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -10 }),
      head: neck({ flex: -5 }),
      leftShoulder: clavicle('left', { elev: -4, prot: shoulderProt }),
      rightShoulder: clavicle('right', { elev: -4, prot: shoulderProt }),
      leftUpperArm: shoulder('left', { flex: armFlex, abd: 28 }),
      rightUpperArm: shoulder('right', { flex: armFlex, abd: 28 }),
      // Muslos en línea recta con el tronco (cadera extendida 0°), pantorrillas elevadas suavemente detrás
      leftUpperLeg: hip('left', { flex: 0, abd: 4 }),
      rightUpperLeg: hip('right', { flex: 0, abd: 4 }),
      leftLowerLeg: knee('left', 58),
      rightLowerLeg: knee('right', 58),
      leftFoot: ankle('left', { dorsi: -20 }),
      rightFoot: ankle('right', { dorsi: -20 }),
    },
    hands: { left: 'plana', right: 'plana' },
  };
}

const KNEE_POSES: Record<string, PoseKey> = {
  arriba: buildKneePushupPose(21.5, 6, 74),
  medio: buildKneePushupPose(16, 0, 44),
  abajo: buildKneePushupPose(10.5, -8, 12),
};

// --- Variante 3: Inclinadas (manos sobre borde de cama/escritorio, pies atrás en el suelo) ---
const INCLINE_HEEL_LIFT_DEG = 66;
const INCLINE_ANKLE_Y = 0.18;
const INCLINE_ANKLE_Z = -0.72;
const INCLINE_LEG_RADIUS = 0.895;

const INCLINE_POSES: Record<string, PoseKey> = {
  arriba: {
    root: {
      position: plankRootPos(INCLINE_ANKLE_Y, INCLINE_ANKLE_Z, INCLINE_LEG_RADIUS, 36.5),
      rotation: [53.5, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -6 }),
      head: neck({ flex: -3 }),
      leftShoulder: clavicle('left', { elev: -4, prot: 6 }),
      rightShoulder: clavicle('right', { elev: -4, prot: 6 }),
      leftUpperArm: shoulder('left', { flex: 74, abd: 14 }),
      rightUpperArm: shoulder('right', { flex: 74, abd: 14 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  medio: {
    root: {
      position: plankRootPos(INCLINE_ANKLE_Y, INCLINE_ANKLE_Z, INCLINE_LEG_RADIUS, 32),
      rotation: [58, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -6 }),
      head: neck({ flex: -3 }),
      leftShoulder: clavicle('left', { elev: -4, prot: 0 }),
      rightShoulder: clavicle('right', { elev: -4, prot: 0 }),
      leftUpperArm: shoulder('left', { flex: 44, abd: 32 }),
      rightUpperArm: shoulder('right', { flex: 44, abd: 32 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  abajo: {
    root: {
      position: plankRootPos(INCLINE_ANKLE_Y, INCLINE_ANKLE_Z, INCLINE_LEG_RADIUS, 28),
      rotation: [62, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: -6 }),
      head: neck({ flex: -3 }),
      leftShoulder: clavicle('left', { elev: -4, prot: -8 }),
      rightShoulder: clavicle('right', { elev: -4, prot: -8 }),
      leftUpperArm: shoulder('left', { flex: 16, abd: 42 }),
      rightUpperArm: shoulder('right', { flex: 16, abd: 42 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
};

const PUSHUP_TIMELINE = [
  { at: 'start' as const, pose: 'arriba', ease: 'smooth' as const },
  { at: 0.28, pose: 'medio', ease: 'smooth' as const },
  { at: 'eccentricEnd' as const, pose: 'abajo', ease: 'linear' as const },
  { at: 'bottomHoldEnd' as const, pose: 'abajo', ease: 'smooth' as const },
  { at: 0.78, pose: 'medio', ease: 'smooth' as const },
  { at: 'concentricEnd' as const, pose: 'arriba', ease: 'linear' as const },
  { at: 'end' as const, pose: 'arriba', ease: 'linear' as const },
];

function makeBodyLineCheck(
  endBoneLeft: 'leftFoot' | 'leftLowerLeg',
  endBoneRight: 'rightFoot' | 'rightLowerLeg',
): BiomechCheck {
  return {
    kind: 'custom',
    name: 'cuerpo_recto_hombro_cadera_apoyo',
    fn: ({ frame }) => {
      const shMid = midpointBones(frame, 'leftUpperArm', 'rightUpperArm');
      const hipPos = frame.boneWorldPositions.hips;
      const endMid = midpointBones(frame, endBoneLeft, endBoneRight);
      const devDeg = measureThreePointDeviationDeg(
        [0, shMid[1], shMid[2]],
        [0, hipPos[1], hipPos[2]],
        [0, endMid[1], endMid[2]],
      );
      return devDeg <= 10
        ? null
        : `Alineación cuerpo recto desviada ${devDeg.toFixed(1)}° > 10.0°.`;
    },
  };
}

function makeChestClearanceCheck(surfaceY: number, minCm: number, maxCm: number): BiomechCheck {
  return {
    kind: 'custom',
    name: 'pecho_cerca_superficie_abajo',
    fn: ({ frame }) => {
      if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
      // Superficie anterior del pecho ≈ upperChest.y - 0.11 m (mitad del espesor torácico)
      const chestSurfaceY = frame.boneWorldPositions.upperChest[1] - 0.11;
      const clearanceCm = (chestSurfaceY - surfaceY) * 100;
      if (clearanceCm < minCm || clearanceCm > maxCm) {
        return `Pecho a ${clearanceCm.toFixed(2)} cm de la superficie abajo (rango ${minCm}–${maxCm} cm).`;
      }
      return null;
    },
  };
}

const FLOOR_IK: IKConstraint[] = [
  {
    chain: 'leftLeg',
    target: (s) => ({ kind: 'world', position: resolveFloorToesTarget('left', s) }),
    pole: (s) => resolveProneKneePole('left', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: MAT_THICKNESS,
    heelLiftDeg: FLOOR_HEEL_LIFT_DEG,
  },
  {
    chain: 'rightLeg',
    target: (s) => ({ kind: 'world', position: resolveFloorToesTarget('right', s) }),
    pole: (s) => resolveProneKneePole('right', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: MAT_THICKNESS,
    heelLiftDeg: FLOOR_HEEL_LIFT_DEG,
  },
  {
    chain: 'leftArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('left', s, MAT_THICKNESS, 0.65),
    }),
    pole: (s) => resolvePushupElbowPole('left', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
  {
    chain: 'rightArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('right', s, MAT_THICKNESS, 0.65),
    }),
    pole: (s) => resolvePushupElbowPole('right', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
];

const KNEE_IK: IKConstraint[] = [
  {
    chain: 'leftArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('left', s, MAT_THICKNESS, 0.5),
    }),
    pole: (s) => resolvePushupElbowPole('left', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
  {
    chain: 'rightArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('right', s, MAT_THICKNESS, 0.5),
    }),
    pole: (s) => resolvePushupElbowPole('right', s),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
];

const INCLINE_IK: IKConstraint[] = [
  {
    chain: 'leftLeg',
    target: (s) => {
      const m = getSkeletonMetrics(s);
      return {
        kind: 'world',
        position: [
          m.hipHalfWidth * 0.95,
          computeAnkleYForHeelLift(s, INCLINE_HEEL_LIFT_DEG, 0),
          INCLINE_ANKLE_Z * m.hipHeight,
        ],
      };
    },
    pole: (s) => resolveProneKneePole('left', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
    heelLiftDeg: INCLINE_HEEL_LIFT_DEG,
  },
  {
    chain: 'rightLeg',
    target: (s) => {
      const m = getSkeletonMetrics(s);
      return {
        kind: 'world',
        position: [
          -m.hipHalfWidth * 0.95,
          computeAnkleYForHeelLift(s, INCLINE_HEEL_LIFT_DEG, 0),
          INCLINE_ANKLE_Z * m.hipHeight,
        ],
      };
    },
    pole: (s) => resolveProneKneePole('right', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: 0,
    heelLiftDeg: INCLINE_HEEL_LIFT_DEG,
  },
  {
    chain: 'leftArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('left', s, BED_HEIGHT, 0.56),
    }),
    pole: (s) => resolvePushupElbowPole('left', s, 0.26),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
  {
    chain: 'rightArm',
    target: (s) => ({
      kind: 'world',
      position: resolvePushupHandTarget('right', s, BED_HEIGHT, 0.56),
    }),
    pole: (s) => resolvePushupElbowPole('right', s, 0.26),
    alignEnd: 'surface',
    surfaceNormal: [0, 1, 0],
    fingerDirectionHint: [0, 0, 1],
  },
];

const FLOOR_CHECKS: BiomechCheck[] = [
  makeBodyLineCheck('leftFoot', 'rightFoot'),
  { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'abajo', min: 30, max: 50 },
  { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'abajo', min: 30, max: 50 },
  makeChestClearanceCheck(MAT_THICKNESS, 3, 8),
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
];

const KNEE_CHECKS: BiomechCheck[] = [
  makeBodyLineCheck('leftLowerLeg', 'rightLowerLeg'),
  { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'abajo', min: 30, max: 50 },
  { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'abajo', min: 30, max: 50 },
  makeChestClearanceCheck(MAT_THICKNESS, 3, 8),
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftLowerLeg', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightLowerLeg', maxSlideCm: 1.5 },
];

const INCLINE_CHECKS: BiomechCheck[] = [
  makeBodyLineCheck('leftFoot', 'rightFoot'),
  { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'abajo', min: 30, max: 50 },
  { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'abajo', min: 30, max: 50 },
  makeChestClearanceCheck(BED_HEIGHT, 3, 12),
  { kind: 'contactFixed', bone: 'leftHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightHand', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
];

/**
 * 07. Flexiones en Colchoneta (3 variantes: `suelo`, `rodillas`, `inclinadas`)
 * — `T8.2` (`requirements.md` §9, `P-029`).
 */
export const flexionesDefinition: ExerciseDefinition = {
  id: 'flexiones',
  category: 'torso',
  contexts: ['F', 'H'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.9, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.15] },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.2,
    bottomHold: 0.4,
    concentric: 1.2,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: FLOOR_POSES,
  timeline: PUSHUP_TIMELINE,
  ik: FLOOR_IK,
  muscles: [
    {
      region: 'pectoral',
      side: 'both',
      level: { eccentric: 0.82, bottomHold: 0.96, concentric: 1.0, topHold: 0.3 },
    },
    {
      region: 'triceps',
      side: 'both',
      level: { eccentric: 0.65, bottomHold: 0.78, concentric: 0.94, topHold: 0.4 },
    },
    {
      region: 'deltoideAnterior',
      side: 'both',
      level: { eccentric: 0.68, bottomHold: 0.8, concentric: 0.86, topHold: 0.3 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.72,
    },
    {
      region: 'gluteos',
      side: 'both',
      level: 0.48,
    },
  ],
  angles: [
    {
      id: 'abduccion_codo',
      label: 'Abducción codo',
      measure: 'shoulderAbduction',
      side: 'left',
      target: { pose: 'abajo', min: 30, max: 50 },
    },
    {
      id: 'columna',
      label: 'Alineación columna',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -10, max: 10 },
    },
  ],
  faults: [
    {
      id: 'cadera_hundida',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        arriba: {
          root: {
            position: [0, 0.24, -0.04],
            rotation: [88, 0, 0],
          },
          bones: {
            ...spine({ flex: -24 }),
          },
        },
        abajo: {
          root: {
            position: [0, 0.13, 0.02],
            rotation: [94, 0, 0],
          },
          bones: {
            ...spine({ flex: -24 }),
          },
        },
      },
    },
    {
      id: 'codos_abiertos',
      regions: ['deltoideAnterior', 'pectoral'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            leftShoulder: clavicle('left', { elev: 6, prot: 4 }),
            rightShoulder: clavicle('right', { elev: 6, prot: 4 }),
          },
        },
      },
    },
  ],
  variants: {
    suelo: {},
    rodillas: {
      poses: KNEE_POSES,
      ik: KNEE_IK,
      checks: KNEE_CHECKS,
      faults: [
        {
          id: 'cadera_hundida',
          regions: ['lumbar', 'abdomen'],
          amount: 1,
          overrides: {
            arriba: {
              root: {
                position: [0, 0.17, -0.14],
                rotation: [78, 0, 0],
              },
              bones: { ...spine({ flex: -24 }) },
            },
            abajo: {
              root: {
                position: [0, 0.1, -0.1],
                rotation: [86, 0, 0],
              },
              bones: { ...spine({ flex: -24 }) },
            },
          },
        },
        {
          id: 'codos_abiertos',
          regions: ['deltoideAnterior', 'pectoral'],
          amount: 1,
          overrides: {
            abajo: {
              bones: {
                leftShoulder: clavicle('left', { elev: 6, prot: 4 }),
                rightShoulder: clavicle('right', { elev: 6, prot: 4 }),
              },
            },
          },
        },
      ],
    },
    inclinadas: {
      equipment: [],
      props: [
        {
          id: 'borde_cama',
          type: 'bedEdge',
          params: { width: 1.15, height: BED_HEIGHT, depth: BED_DEPTH },
          position: [0, 0, BED_Z],
        },
      ],
      poses: INCLINE_POSES,
      ik: INCLINE_IK,
      checks: INCLINE_CHECKS,
      camera: {
        default: {
          position: [2.25, 1.08, 2.05],
          target: [0, 0.56, -0.05],
          fov: 36,
        },
        presets: {
          frontal: {
            position: [0, 0.85, 3.05],
            target: [0, 0.56, -0.05],
            fov: 36,
          },
          lateral: {
            position: [3.15, 0.85, -0.05],
            target: [0, 0.56, -0.05],
            fov: 36,
          },
        },
      },
      faults: [
        {
          id: 'cadera_hundida',
          regions: ['lumbar', 'abdomen'],
          amount: 1,
          overrides: {
            arriba: {
              root: {
                position: [0, 0.52, -0.32],
                rotation: [68, 0, 0],
              },
              bones: { ...spine({ flex: -24 }) },
            },
            abajo: {
              root: {
                position: [0, 0.36, -0.22],
                rotation: [76, 0, 0],
              },
              bones: { ...spine({ flex: -24 }) },
            },
          },
        },
        {
          id: 'codos_abiertos',
          regions: ['deltoideAnterior', 'pectoral'],
          amount: 1,
          overrides: {
            abajo: {
              bones: {
                leftShoulder: clavicle('left', { elev: 6, prot: 4 }),
                rightShoulder: clavicle('right', { elev: 6, prot: 4 }),
              },
            },
          },
        },
      ],
    },
  },
  camera: {
    default: {
      position: [2.05, 0.92, 1.85],
      target: [0, 0.36, -0.15],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.72, 2.75],
        target: [0, 0.36, -0.15],
        fov: 36,
      },
      lateral: {
        position: [2.85, 0.65, -0.15],
        target: [0, 0.36, -0.15],
        fov: 36,
      },
    },
  },
  checks: FLOOR_CHECKS,
  voice: {
    repStart: 'Aprieta abdomen y baja con los codos a cuarenta y cinco grados',
    eccentricEnd: 'Pecho cerca del suelo sin hundir cadera',
    concentricStart: 'Empuja fuerte el suelo',
  },
};
