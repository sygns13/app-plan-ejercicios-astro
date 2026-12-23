import {
  clavicle,
  distanceVec3,
  neck,
  shoulder,
  spine,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureSegmentAngleToAxisDeg } from './_helpers';

const MAT_THICKNESS = 0.012;

function resolveSupineFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, m.restAnkleY + MAT_THICKNESS, 0.54 * m.hipHeight];
}

function resolveSupineKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.28, 1.15 * m.hipHeight, 0.36 * m.hipHeight];
}

function resolveTricepsElbowPole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  if (s.faultId === 'codos_abiertos' && (s.faultAmount ?? 0) > 0) {
    const amt = s.faultAmount ?? 1;
    // Abre los codos lateralmente hacia afuera
    return [sign * (m.shoulderHalfWidth + 0.55 * amt), 0.42 * m.hipHeight, -0.45 * m.hipHeight];
  }
  // Codos paralelos apuntando hacia arriba/pies sin abrirse
  return [sign * m.shoulderHalfWidth, 0.56 * m.hipHeight, -0.22 * m.hipHeight];
}

function frenchPressBarKey(forearmBehindVertDeg: number): {
  position: Vec3;
  rotation: [number, number, number];
} {
  // Arco circular exacto en torno al codo fijo (Y = 0.422 H, Z = -0.50 H, radio antebrazo+palma ~0.295–0.335 H)
  const rad = (forearmBehindVertDeg * Math.PI) / 180;
  const r = 0.293 + (forearmBehindVertDeg - 16) * 0.00044;
  const y = 0.422 + r * Math.cos(rad);
  const z = -0.5 - r * Math.sin(rad);
  const rotX = -96 - forearmBehindVertDeg * 0.98;
  return { position: [0, y, z], rotation: [rotX, 0, 0] };
}

/**
 * 13. Press Francés en Suelo con Barra Z — `T8.3` (`requirements.md` §9, `P-035`).
 */
export const pressFrancesBarraZDefinition: ExerciseDefinition = {
  id: 'press_frances_barra_z',
  category: 'brazos',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.9, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.08] },
    },
    {
      id: 'barra_z',
      type: 'ezbar',
      params: {
        handleDiameter: 0.028,
        gripHalfWidth: 0.18,
        camberDeg: 22,
        plateRadius: 0.105,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          arriba: frenchPressBarKey(16),
          cuarto: frenchPressBarKey(42),
          medio: frenchPressBarKey(68),
          tres_cuartos: frenchPressBarKey(92),
          abajo: frenchPressBarKey(114),
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.5,
    bottomHold: 0.5,
    concentric: 1.2,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    arriba: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: 102, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 102, abd: 4 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
    },
    cuarto: {
      root: { position: [0, 0.12, 0], rotation: [-90, 0, 0] },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: 102, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 102, abd: 4 }),
      },
      hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
    },
    medio: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: 102, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 102, abd: 4 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
    },
    tres_cuartos: {
      root: { position: [0, 0.12, 0], rotation: [-90, 0, 0] },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: 102, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 102, abd: 4 }),
      },
      hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
    },
    abajo: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        leftUpperArm: shoulder('left', { flex: 102, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 102, abd: 4 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
    },
  },
  timeline: [
    { at: 'start', pose: 'arriba', ease: 'smooth' },
    { at: 0.14, pose: 'cuarto', ease: 'linear' },
    { at: 0.28, pose: 'medio', ease: 'linear' },
    { at: 0.41, pose: 'tres_cuartos', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
    { at: 0.71, pose: 'tres_cuartos', ease: 'linear' },
    { at: 0.78, pose: 'medio', ease: 'linear' },
    { at: 0.84, pose: 'cuarto', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    { at: 'end', pose: 'arriba', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveSupineFootTarget('left', s) }),
      pole: (s) => resolveSupineKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveSupineFootTarget('right', s) }),
      pole: (s) => resolveSupineKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: 0,
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'barra_z', grip: 'left' },
      pole: (s) => resolveTricepsElbowPole('left', s),
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'barra_z', grip: 'right' },
      pole: (s) => resolveTricepsElbowPole('right', s),
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'triceps',
      side: 'both',
      level: { eccentric: 0.88, bottomHold: 0.96, concentric: 1.0, topHold: 0.35 },
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: 0.45,
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.28,
    },
  ],
  angles: [
    {
      id: 'codo_abajo',
      label: 'Flexión codo abajo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 100, max: 130 },
    },
  ],
  faults: [
    {
      id: 'codos_abiertos',
      regions: ['triceps', 'deltoideAnterior'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            leftShoulder: clavicle('left', { elev: 4, prot: -4 }),
            rightShoulder: clavicle('right', { elev: 4, prot: -4 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [1.95, 0.98, 1.65],
      target: [0, 0.34, -0.25],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.85, 2.55],
        target: [0, 0.34, -0.25],
        fov: 36,
      },
      lateral: {
        position: [2.65, 0.62, -0.25],
        target: [0, 0.34, -0.25],
        fov: 36,
      },
    },
  },
  checks: [
    // abajo: flexión de codo 100–130°
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'abajo', min: 100, max: 130 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'abajo', min: 100, max: 130 },
    // codo fijo (desplazamiento <= 5 cm)
    { kind: 'contactFixed', bone: 'leftLowerArm', maxSlideCm: 5 },
    { kind: 'contactFixed', bone: 'rightLowerArm', maxSlideCm: 5 },
    // cuerpo y pies fijos en colchoneta
    { kind: 'contactFixed', bone: 'head', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // barra nivelada y agarre adherido
    { kind: 'level', equipment: 'barra_z', maxDeltaCm: 1 },
    { kind: 'gripAttached', side: 'left', equipment: 'barra_z', grip: 'left', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'barra_z', grip: 'right', maxCm: 2.5 },
    // húmero fijo 0–20° detrás de la vertical
    {
      kind: 'custom',
      name: 'humero_inclinado_0_20_atras',
      fn: ({ frame }) => {
        const angleL = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.leftUpperArm,
          frame.boneWorldPositions.leftLowerArm,
          [0, 1, 0],
        );
        const angleR = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.rightUpperArm,
          frame.boneWorldPositions.rightLowerArm,
          [0, 1, 0],
        );
        const worst = Math.max(angleL, angleR);
        return worst <= 24
          ? null
          : `Húmero inclinado ${worst.toFixed(1)}° > 24° respecto a la vertical.`;
      },
    },
    // codos no se abren lateralmente (separación entre codos <= ancho de hombros + 12 cm)
    {
      kind: 'custom',
      name: 'codos_sin_abrirse',
      fn: ({ frame }) => {
        const shSpan = Math.abs(
          frame.boneWorldPositions.leftUpperArm[0] - frame.boneWorldPositions.rightUpperArm[0],
        );
        const elbSpan = Math.abs(
          frame.boneWorldPositions.leftLowerArm[0] - frame.boneWorldPositions.rightLowerArm[0],
        );
        const flareCm = (elbSpan - shSpan) * 100;
        return flareCm <= 12
          ? null
          : `Codos abiertos ${flareCm.toFixed(1)} cm > 12 cm respecto al ancho de hombros.`;
      },
    },
    // barra >= 5 cm libre de la cabeza (descontando radio craneal ~9.5 cm)
    {
      kind: 'custom',
      name: 'barra_segura_lejos_cabeza',
      fn: ({ frame }) => {
        const bar = frame.equipment.barra_z;
        if (!bar) return 'Falta barra Z.';
        const distMeters = distanceVec3(bar.position, frame.boneWorldPositions.head);
        const clearanceCm = (distMeters - 0.095) * 100;
        return clearanceCm >= 5
          ? null
          : `Barra demasiado cerca de la cabeza (${clearanceCm.toFixed(1)} cm < 5 cm).`;
      },
    },
  ],
  voice: {
    repStart: 'Fija los codos apuntando al techo y baja detrás de la frente',
    eccentricEnd: 'Controla sin abrir los codos',
    concentricStart: 'Extiende firme contrayendo los tríceps',
  },
};
