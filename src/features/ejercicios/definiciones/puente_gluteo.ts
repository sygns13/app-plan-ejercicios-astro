import {
  hip,
  knee,
  lowerArm,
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

function resolveBridgeFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, m.restAnkleY + MAT_THICKNESS, 0.54 * m.hipHeight];
}

function resolveBridgeKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.28, 1.15 * m.hipHeight, 0.36 * m.hipHeight];
}

/**
 * Calcula la posición de `hips` (en unidades H) sobre el arco circular exacto alrededor
 * de `upperChest` anclado en la colchoneta (`yAnchor = 0.165 H`, `zAnchor = -0.38 H`)
 * para garantizar deslizamiento escapular <= 0.5 cm.
 */
function bridgeRootPosition(alphaDeg: number): Vec3 {
  const dy = 0.379;
  const dz = 0.049;
  const yAnchor = 0.165;
  const zAnchor = -0.38;
  const rad = (alphaDeg * Math.PI) / 180;
  return [
    0,
    yAnchor + dy * Math.sin(rad) - dz * Math.cos(rad),
    zAnchor + dy * Math.cos(rad) + dz * Math.sin(rad),
  ];
}

const BASE_BRIDGE_POSES: Record<string, PoseKey> = {
  abajo: {
    root: {
      position: bridgeRootPosition(0),
      rotation: [-90, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 8 }),
      head: neck({ flex: 4 }),
      leftUpperArm: shoulder('left', { flex: 12, abd: 14 }),
      rightUpperArm: shoulder('right', { flex: 12, abd: 14 }),
    },
    hands: {
      left: 'agarre_cilindro',
      right: 'agarre_cilindro',
    },
  },
  medio: {
    root: {
      position: bridgeRootPosition(15),
      rotation: [-105, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 16 }),
      head: neck({ flex: 10 }),
      leftUpperArm: shoulder('left', { flex: 26, abd: 14 }),
      rightUpperArm: shoulder('right', { flex: 26, abd: 14 }),
    },
    hands: {
      left: 'agarre_cilindro',
      right: 'agarre_cilindro',
    },
  },
  arriba: {
    root: {
      position: bridgeRootPosition(30),
      rotation: [-120, 0, 0],
    },
    bones: {
      ...spine({ flex: 0 }),
      neck: neck({ flex: 24 }),
      head: neck({ flex: 14 }),
      leftUpperArm: shoulder('left', { flex: 40, abd: 14 }),
      rightUpperArm: shoulder('right', { flex: 40, abd: 14 }),
    },
    hands: {
      left: 'agarre_cilindro',
      right: 'agarre_cilindro',
    },
  },
};

const HANDS_MAT_POSES: Record<string, PoseKey> = {
  abajo: {
    ...BASE_BRIDGE_POSES.abajo!,
    bones: {
      ...BASE_BRIDGE_POSES.abajo!.bones,
      leftUpperArm: shoulder('left', { flex: -4, abd: 16 }),
      rightUpperArm: shoulder('right', { flex: -4, abd: 16 }),
      leftLowerArm: lowerArm('left', { flex: 8, pron: 70 }),
      rightLowerArm: lowerArm('right', { flex: 8, pron: 70 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  medio: {
    ...BASE_BRIDGE_POSES.medio!,
    bones: {
      ...BASE_BRIDGE_POSES.medio!.bones,
      leftUpperArm: shoulder('left', { flex: -18, abd: 16 }),
      rightUpperArm: shoulder('right', { flex: -18, abd: 16 }),
      leftLowerArm: lowerArm('left', { flex: 8, pron: 70 }),
      rightLowerArm: lowerArm('right', { flex: 8, pron: 70 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
  arriba: {
    ...BASE_BRIDGE_POSES.arriba!,
    bones: {
      ...BASE_BRIDGE_POSES.arriba!.bones,
      leftUpperArm: shoulder('left', { flex: -32, abd: 16 }),
      rightUpperArm: shoulder('right', { flex: -32, abd: 16 }),
      leftLowerArm: lowerArm('left', { flex: 8, pron: 70 }),
      rightLowerArm: lowerArm('right', { flex: 8, pron: 70 }),
    },
    hands: { left: 'plana', right: 'plana' },
  },
};

const SINGLE_LEG_POSES: Record<string, PoseKey> = {
  abajo: {
    ...HANDS_MAT_POSES.abajo!,
    bones: {
      ...HANDS_MAT_POSES.abajo!.bones,
      rightUpperLeg: hip('right', { flex: 44, abd: 4 }),
      rightLowerLeg: knee('right', 14),
    },
  },
  medio: {
    ...HANDS_MAT_POSES.medio!,
    bones: {
      ...HANDS_MAT_POSES.medio!.bones,
      rightUpperLeg: hip('right', { flex: 24, abd: 4 }),
      rightLowerLeg: knee('right', 12),
    },
  },
  arriba: {
    ...HANDS_MAT_POSES.arriba!,
    bones: {
      ...HANDS_MAT_POSES.arriba!.bones,
      rightUpperLeg: hip('right', { flex: 4, abd: 4 }),
      rightLowerLeg: knee('right', 10),
    },
  },
};

const BRIDGE_TIMELINE = [
  { at: 'start' as const, pose: 'abajo', ease: 'smooth' as const },
  { at: 0.14, pose: 'medio', ease: 'smooth' as const },
  { at: 'concentricEnd' as const, pose: 'arriba', ease: 'linear' as const },
  { at: 'topHoldEnd' as const, pose: 'arriba', ease: 'smooth' as const },
  { at: 0.72, pose: 'medio', ease: 'smooth' as const },
  { at: 'eccentricEnd' as const, pose: 'abajo', ease: 'linear' as const },
  { at: 'end' as const, pose: 'abajo', ease: 'linear' as const },
];

const COMMON_LINE_CHECK: BiomechCheck = {
  kind: 'custom',
  name: 'hombro_cadera_rodilla_en_linea',
  fn: ({ frame }) => {
    if (frame.poseA !== 'arriba' && frame.poseB !== 'arriba') return null;
    if (frame.poseA === 'arriba' && frame.blendWeight > 0.1) return null;
    if (frame.poseB === 'arriba' && frame.blendWeight < 0.9) return null;

    const shoulderMid = midpointBones(frame, 'leftUpperArm', 'rightUpperArm');
    const hipPos = frame.boneWorldPositions.hips;
    const kneeBone = frame.mirrored ? 'rightLowerLeg' : 'leftLowerLeg';
    const kneePos = frame.boneWorldPositions[kneeBone];

    // Proyectar en el plano sagital (YZ) para medir la alineación hombro–cadera–rodilla
    const shSag: Vec3 = [0, shoulderMid[1], shoulderMid[2]];
    const hipSag: Vec3 = [0, hipPos[1], hipPos[2]];
    const kneeSag: Vec3 = [0, kneePos[1], kneePos[2]];
    const devDeg = measureThreePointDeviationDeg(shSag, hipSag, kneeSag);
    return devDeg <= 10
      ? null
      : `Alineación hombro–cadera–rodilla desviada ${devDeg.toFixed(1)}° > 10.0° arriba.`;
  },
};

const BARBELL_CHECKS: BiomechCheck[] = [
  COMMON_LINE_CHECK,
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'arriba', min: 80, max: 100 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'arriba', min: 80, max: 100 },
  { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 10 },
  { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
  { kind: 'level', equipment: 'barra', maxDeltaCm: 1 },
  { kind: 'gripAttached', side: 'left', equipment: 'barra', grip: 'left', maxCm: 2.5 },
  { kind: 'gripAttached', side: 'right', equipment: 'barra', grip: 'right', maxCm: 2.5 },
  {
    kind: 'distance',
    a: { kind: 'equipment', equipment: 'barra' },
    b: { kind: 'bone', bone: 'hips', offset: [0, 0, 0.11] },
    at: 'all',
    maxCm: 10,
  },
];

const BODYWEIGHT_CHECKS: BiomechCheck[] = [
  COMMON_LINE_CHECK,
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'arriba', min: 80, max: 100 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'arriba', min: 80, max: 100 },
  { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 10 },
  { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
];

const SINGLE_LEG_CHECKS: BiomechCheck[] = [
  COMMON_LINE_CHECK,
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'arriba', min: 80, max: 100 },
  { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 10 },
  { kind: 'angle', measure: 'pelvisRotation', at: 'all', min: 0, max: 8 },
  { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
  {
    kind: 'custom',
    name: 'pie_libre_elevado',
    fn: ({ frame }) => {
      const freeFoot = frame.mirrored ? 'leftFoot' : 'rightFoot';
      const clearanceCm = frame.contacts[freeFoot].groundClearanceMeters * 100;
      return clearanceCm >= 15
        ? null
        : `Pie libre demasiado bajo (${clearanceCm.toFixed(1)} cm < 15 cm).`;
    },
  },
];

const BARBELL_EQUIPMENT: ExerciseDefinition['equipment'] = [
  {
    id: 'colchoneta',
    type: 'mat',
    params: { width: 0.86, length: 1.9, thickness: MAT_THICKNESS },
    driver: { kind: 'static', position: [0, 0, -0.05] },
  },
  {
    id: 'barra',
    type: 'barbell',
    params: {
      handleDiameter: 0.028,
      gripHalfWidth: 0.22,
      plateRadius: 0.145,
    },
    driver: {
      kind: 'path',
      units: 'H',
      keys: {
        abajo: { position: [0, 0.235, -0.025], rotation: [-102, 0, 0] },
        medio: { position: [0, 0.32, -0.06], rotation: [-114, 0, 0] },
        arriba: { position: [0, 0.405, -0.105], rotation: [-126, 0, 0] },
      },
    },
  },
];

const MAT_ONLY_EQUIPMENT: ExerciseDefinition['equipment'] = [
  {
    id: 'colchoneta',
    type: 'mat',
    params: { width: 0.86, length: 1.9, thickness: MAT_THICKNESS },
    driver: { kind: 'static', position: [0, 0, -0.05] },
  },
];

const BARBELL_IK: IKConstraint[] = [
  {
    chain: 'leftLeg',
    target: (s) => ({ kind: 'world', position: resolveBridgeFootTarget('left', s) }),
    pole: (s) => resolveBridgeKneePole('left', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: MAT_THICKNESS,
    heelLiftDeg: 0,
  },
  {
    chain: 'rightLeg',
    target: (s) => ({ kind: 'world', position: resolveBridgeFootTarget('right', s) }),
    pole: (s) => resolveBridgeKneePole('right', s),
    alignEnd: 'ground',
    headingHint: [0, 0, 1],
    groundYAtToes: MAT_THICKNESS,
    heelLiftDeg: 0,
  },
  {
    chain: 'leftArm',
    target: { kind: 'grip', equipment: 'barra', grip: 'left' },
    pole: { relativeTo: 'upperChest', offset: [0.23, -0.18, -0.2] },
    alignEnd: 'grip',
  },
  {
    chain: 'rightArm',
    target: { kind: 'grip', equipment: 'barra', grip: 'right' },
    pole: { relativeTo: 'upperChest', offset: [-0.23, -0.18, -0.2] },
    alignEnd: 'grip',
  },
];

/**
 * 04. Puente de Glúteo (3 variantes: `barra`, `sin_peso`, `una_pierna`) — `T8.1` (`requirements.md` §9, `P-026`).
 */
export const puenteGluteoDefinition: ExerciseDefinition = {
  id: 'puente_gluteo',
  category: 'pierna',
  contexts: ['F', 'CF', 'H'],
  environment: 'casa',
  equipment: BARBELL_EQUIPMENT,
  tempo: {
    kind: 'reps',
    concentric: 1.2,
    topHold: 1.0,
    eccentric: 2.0,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: BASE_BRIDGE_POSES,
  timeline: BRIDGE_TIMELINE,
  ik: BARBELL_IK,
  muscles: [
    {
      region: 'gluteos',
      side: 'both',
      level: { concentric: 0.95, topHold: 1.0, eccentric: 0.72, bottomHold: 0.14 },
    },
    {
      region: 'isquios',
      side: 'both',
      level: { concentric: 0.75, topHold: 0.82, eccentric: 0.6, bottomHold: 0.12 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.48,
    },
    {
      region: 'lumbar',
      side: 'both',
      level: 0.35,
    },
  ],
  angles: [
    {
      id: 'rodilla',
      label: 'Flexión de rodilla',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'arriba', min: 80, max: 100 },
    },
    {
      id: 'columna',
      label: 'Extensión columna',
      measure: 'spineFlexionSum',
      target: { pose: 'arriba', min: -10, max: 10 },
    },
  ],
  faults: [
    {
      id: 'hiperextension_lumbar',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        arriba: {
          root: {
            position: [0, 0.39, -0.04],
            rotation: [-136, 0, 0],
          },
          bones: {
            ...spine({ flex: -26 }),
            neck: neck({ flex: 32 }),
            head: neck({ flex: 16 }),
          },
        },
      },
    },
  ],
  variants: {
    barra: {},
    sin_peso: {
      equipment: MAT_ONLY_EQUIPMENT,
      poses: HANDS_MAT_POSES,
      ik: [BARBELL_IK[0]!, BARBELL_IK[1]!],
      checks: BODYWEIGHT_CHECKS,
    },
    una_pierna: {
      alternateSides: true,
      equipment: MAT_ONLY_EQUIPMENT,
      tempo: {
        kind: 'reps',
        concentric: 1.2,
        topHold: 2.0, // pausa 2 s arriba (requirements §8 & puente_gluteo.md)
        eccentric: 2.0,
        bottomHold: 0.4,
        startAt: 'bottom',
      },
      poses: SINGLE_LEG_POSES,
      timeline: [
        { at: 'start', pose: 'abajo', ease: 'smooth' },
        { at: 0.11, pose: 'medio', ease: 'smooth' },
        { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
        { at: 'topHoldEnd', pose: 'arriba', ease: 'smooth' },
        { at: 0.75, pose: 'medio', ease: 'smooth' },
        { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
        { at: 'end', pose: 'abajo', ease: 'linear' },
      ],
      ik: [BARBELL_IK[0]!],
      muscles: [
        {
          region: 'gluteos',
          side: 'left',
          level: { concentric: 0.96, topHold: 1.0, eccentric: 0.78, bottomHold: 0.14 },
        },
        {
          region: 'isquios',
          side: 'left',
          level: { concentric: 0.8, topHold: 0.86, eccentric: 0.64, bottomHold: 0.12 },
        },
        {
          region: 'abdomen',
          side: 'both',
          level: 0.62,
        },
        {
          region: 'oblicuos',
          side: 'both',
          level: 0.52,
        },
      ],
      checks: SINGLE_LEG_CHECKS,
    },
  },
  camera: {
    default: {
      position: [1.95, 0.88, 1.85],
      target: [0, 0.34, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.75, 2.75],
        target: [0, 0.34, 0.05],
        fov: 36,
      },
      lateral: {
        position: [2.75, 0.62, 0.05],
        target: [0, 0.34, 0.05],
        fov: 36,
      },
    },
  },
  checks: BARBELL_CHECKS,
  voice: {
    repStart: 'Empuja fuerte desde los talones',
    concentricEnd: 'Aprieta glúteos arriba sin arquear lumbar',
    eccentricEnd: 'Baja controlado hasta la colchoneta',
  },
};
