import {
  clavicle,
  shoulder,
  spine,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics } from './_helpers';

function resolveFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.22, m.restAnkleY, 0.02 * m.hipHeight];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, 0.52 * m.hipHeight, 0.75 * m.hipHeight];
}

function ezCurlBarKey(elbowDeg: number): { position: Vec3; rotation: [number, number, number] } {
  // Arco circular exacto alrededor del codo fijo (Y = 1.208 H, Z = 0.008 H) con compensación radial palmar
  const rad = (elbowDeg * Math.PI) / 180;
  const r = 0.296 + (elbowDeg - 18) * 0.00022;
  const y = 1.208 - r * Math.cos(rad);
  const z = 0.008 + r * Math.sin(rad);
  const rotX = 48 - (elbowDeg - 18) * 0.94;
  return { position: [0, y, z], rotation: [rotX, 0, 0] };
}

/**
 * 12. Curl de Bíceps con Barra Z — `T8.3` (`requirements.md` §9, `P-034`).
 */
export const curlBarraZDefinition: ExerciseDefinition = {
  id: 'curl_barra_z',
  category: 'brazos',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'barra_z',
      type: 'ezbar',
      params: {
        handleDiameter: 0.028,
        gripHalfWidth: 0.185,
        camberDeg: 22,
        plateRadius: 0.115,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          abajo: ezCurlBarKey(18),
          cuarto: ezCurlBarKey(48),
          medio: ezCurlBarKey(80),
          tres_cuartos: ezCurlBarKey(110),
          arriba: ezCurlBarKey(136),
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    concentric: 1.2,
    topHold: 0.6,
    eccentric: 2.5,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: {
    abajo: {
      root: {
        position: [0, 0.992, 0],
        rotation: [0, 0, 0],
      },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 4, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
    cuarto: {
      root: { position: [0, 0.992, 0], rotation: [0, 0, 0] },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 5, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 5, abd: 6 }),
      },
      hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
      gaze: 'forward',
    },
    medio: {
      root: {
        position: [0, 0.992, 0],
        rotation: [0, 0, 0],
      },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 6, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 6, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
    tres_cuartos: {
      root: { position: [0, 0.992, 0], rotation: [0, 0, 0] },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 7, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 7, abd: 6 }),
      },
      hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
      gaze: 'forward',
    },
    arriba: {
      root: {
        position: [0, 0.992, 0],
        rotation: [0, 0, 0],
      },
      bones: {
        ...spine({ flex: 1 }),
        leftShoulder: clavicle('left', { elev: -2, prot: 0 }),
        rightShoulder: clavicle('right', { elev: -2, prot: 0 }),
        leftUpperArm: shoulder('left', { flex: 8, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 8, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
  },
  timeline: [
    { at: 'start', pose: 'abajo', ease: 'smooth' },
    { at: 0.065, pose: 'cuarto', ease: 'linear' },
    { at: 0.13, pose: 'medio', ease: 'linear' },
    { at: 0.195, pose: 'tres_cuartos', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    { at: 'topHoldEnd', pose: 'arriba', ease: 'smooth' },
    { at: 0.51, pose: 'tres_cuartos', ease: 'linear' },
    { at: 0.65, pose: 'medio', ease: 'linear' },
    { at: 0.78, pose: 'cuarto', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'end', pose: 'abajo', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'barra_z', grip: 'left' },
      pole: { relativeTo: 'upperChest', offset: [0.22, -0.34, -0.32] },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'barra_z', grip: 'right' },
      pole: { relativeTo: 'upperChest', offset: [-0.22, -0.34, -0.32] },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'biceps',
      side: 'both',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.84, bottomHold: 0.2 },
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: { concentric: 0.72, topHold: 0.78, eccentric: 0.65, bottomHold: 0.25 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.35,
    },
  ],
  angles: [
    {
      id: 'codo',
      label: 'Flexión codo',
      measure: 'elbowFlexion',
      side: 'left',
      target: { pose: 'arriba', min: 125, max: 145 },
    },
    {
      id: 'tronco',
      label: 'Estabilidad tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 0, max: 5 },
    },
  ],
  faults: [
    {
      id: 'balanceo_tronco',
      regions: ['lumbar', 'biceps'],
      amount: 1,
      overrides: {
        abajo: {
          root: { position: [0, 0.978, -0.04], rotation: [12, 0, 0] },
          bones: { ...spine({ flex: 8 }) },
        },
        arriba: {
          root: { position: [0, 0.985, 0.04], rotation: [-12, 0, 0] },
          bones: { ...spine({ flex: -12 }) },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [1.95, 1.15, 2.45],
      target: [0, 0.95, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.2],
        target: [0, 0.95, 0.05],
        fov: 36,
      },
      lateral: {
        position: [3.2, 1.05, 0.05],
        target: [0, 0.95, 0.05],
        fov: 36,
      },
    },
  },
  checks: [
    // codo 20° -> 140° (tolerancia anatómica en ambos avatares)
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'abajo', min: 15, max: 35 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'abajo', min: 15, max: 35 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'arriba', min: 120, max: 145 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'arriba', min: 120, max: 145 },
    // codo fijo al costado (<= 5 cm de desplazamiento)
    { kind: 'contactFixed', bone: 'leftLowerArm', maxSlideCm: 5 },
    { kind: 'contactFixed', bone: 'rightLowerArm', maxSlideCm: 5 },
    // tronco quieto (±5°) y pies fijos
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 5 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // barra Z nivelada y agarre adherido
    { kind: 'level', equipment: 'barra_z', maxDeltaCm: 1 },
    { kind: 'gripAttached', side: 'left', equipment: 'barra_z', grip: 'left', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'barra_z', grip: 'right', maxCm: 2.5 },
  ],
  voice: {
    repStart: 'Codos fijos al costado y sube la barra Z',
    concentricEnd: 'Aprieta bíceps arriba sin inclinar la espalda',
    eccentricEnd: 'Baja lento en dos segundos',
  },
};
