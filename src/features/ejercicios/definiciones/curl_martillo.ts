import {
  WORLD_LEFT,
  clavicle,
  decomposeSwingTwist,
  lowerArm,
  shoulder,
  spine,
  wrist,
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

/**
 * 38. Curl Martillo con 2 Mancuernas (agarre neutro) — `T8.3` (Viernes Full Body, `P-078`).
 */
export const curlMartilloDefinition: ExerciseDefinition = {
  id: 'curl_martillo',
  category: 'brazos',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'mancuerna_izq',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.052,
        plateThickness: 0.032,
      },
      driver: {
        kind: 'attach',
        to: 'leftHand',
        offset: [0, 0, 0],
        rotation: [90, 0, 0],
      },
    },
    {
      id: 'mancuerna_der',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.052,
        plateThickness: 0.032,
      },
      driver: {
        kind: 'attach',
        to: 'rightHand',
        offset: [0, 0, 0],
        rotation: [90, 0, 0],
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
        leftUpperArm: shoulder('left', { flex: 4, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 8 }),
        // Agarre neutro (martillo: pron = 0°, pulgar arriba, palmas enfrentadas)
        leftLowerArm: lowerArm('left', { flex: 20, pron: 0 }),
        rightLowerArm: lowerArm('right', { flex: 20, pron: 0 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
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
        leftUpperArm: shoulder('left', { flex: 6, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 6, abd: 8 }),
        leftLowerArm: lowerArm('left', { flex: 135, pron: 0 }),
        rightLowerArm: lowerArm('right', { flex: 135, pron: 0 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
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
    { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    { at: 'topHoldEnd', pose: 'arriba', ease: 'smooth' },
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
  ],
  muscles: [
    {
      region: 'biceps',
      side: 'both',
      level: { concentric: 0.92, topHold: 0.96, eccentric: 0.8, bottomHold: 0.2 },
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: { concentric: 0.94, topHold: 1.0, eccentric: 0.85, bottomHold: 0.25 },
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
      target: { pose: 'arriba', min: 125, max: 142 },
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
    // codo 20° -> 135°
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'abajo', min: 15, max: 28 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'abajo', min: 15, max: 28 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'left', at: 'arriba', min: 128, max: 142 },
    { kind: 'angle', measure: 'elbowFlexion', side: 'right', at: 'arriba', min: 128, max: 142 },
    // codos fijos <= 5 cm y tronco ±5°
    { kind: 'contactFixed', bone: 'leftLowerArm', maxSlideCm: 5 },
    { kind: 'contactFixed', bone: 'rightLowerArm', maxSlideCm: 5 },
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 5 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // agarres adheridos
    { kind: 'gripAttached', side: 'left', equipment: 'mancuerna_izq', grip: 'center', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'mancuerna_der', grip: 'center', maxCm: 2.5 },
    // agarre neutro (martillo: pronosupinación del antebrazo cerca de 0° ± 20° vía swing-twist)
    {
      kind: 'custom',
      name: 'agarre_neutro_martillo',
      fn: ({ frame }) => {
        const pronL = Math.abs(
          decomposeSwingTwist(frame.boneQuaternions.leftLowerArm, WORLD_LEFT).twistDeg,
        );
        const pronR = Math.abs(
          decomposeSwingTwist(frame.boneQuaternions.rightLowerArm, WORLD_LEFT).twistDeg,
        );
        const worst = Math.max(pronL, pronR);
        return worst <= 20
          ? null
          : `Antebrazo rota ${worst.toFixed(1)}° > 20° fuera del agarre neutro martillo.`;
      },
    },
  ],
  voice: {
    repStart: 'Palmas enfrentadas y sube con codos fijos',
    concentricEnd: 'Aprieta arriba sin mover el torso',
    eccentricEnd: 'Baja lento manteniendo las muñecas neutras',
  },
};
