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
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureThreePointDeviationDeg, midpointBones } from './_helpers';

const MAT_THICKNESS = 0.012;
const WHEEL_RADIUS = 0.09;
const WHEEL_Y_METERS = MAT_THICKNESS + WHEEL_RADIUS; // 0.102 m (rueda rodando sobre colchoneta)
const WHEEL_START_Z_METERS = 0.06;

// Rodillas fijas sobre la colchoneta en Z = -0.62 H, Y = 0.088 H
const KNEE_ANCHOR_Y = 0.088;
const KNEE_ANCHOR_Z = -0.62;
const THIGH_RADIUS_H = 0.442;
const HIP_JOINT_OFFSET_Y_H = 0.018;

function kneePivotRootPos(thighInclineDeg: number, trunkFromVerticalDeg: number): Vec3 {
  const rad = degToRad(thighInclineDeg);
  const trunkRad = degToRad(trunkFromVerticalDeg);
  return [
    0,
    KNEE_ANCHOR_Y + THIGH_RADIUS_H * Math.sin(rad) - HIP_JOINT_OFFSET_Y_H * Math.cos(trunkRad),
    KNEE_ANCHOR_Z + THIGH_RADIUS_H * Math.cos(rad) - HIP_JOINT_OFFSET_Y_H * Math.sin(trunkRad),
  ];
}

/**
 * Construye una pose de rodillo abdominal con rodillas fijas en la colchoneta.
 * `thighInclineDeg`: inclinación del muslo sobre la horizontal (90° = vertical, 13° = extendido).
 * `trunkFromVerticalDeg`: inclinación del torso respecto a la vertical (90 - thighInclineDeg => cuerpo en línea).
 * Pantorrillas: ángulo respecto a la horizontal = `kneeFlex - thighInclineDeg` ≈ 12° (bajas, descansando sobre la colchoneta).
 */
function buildRolloutPose(
  thighInclineDeg: number,
  trunkFromVerticalDeg: number,
  armFlexDeg: number,
  spineFlexDeg = 5,
): PoseKey {
  const hipFlexDeg = Math.max(0, trunkFromVerticalDeg - (90 - thighInclineDeg));
  const kneeFlexDeg = Math.max(22, thighInclineDeg + 11);
  return {
    root: {
      position: kneePivotRootPos(thighInclineDeg, trunkFromVerticalDeg),
      rotation: [trunkFromVerticalDeg, 0, 0],
    },
    bones: {
      ...spine({ flex: spineFlexDeg }),
      neck: neck({ flex: -10 }),
      head: neck({ flex: -4 }),
      leftShoulder: clavicle('left', { elev: 4, prot: 6 }),
      rightShoulder: clavicle('right', { elev: 4, prot: 6 }),
      leftUpperArm: shoulder('left', { flex: armFlexDeg, abd: 6 }),
      rightUpperArm: shoulder('right', { flex: armFlexDeg, abd: 6 }),
      leftUpperLeg: hip('left', { flex: hipFlexDeg, abd: 0 }),
      rightUpperLeg: hip('right', { flex: hipFlexDeg, abd: 0 }),
      leftLowerLeg: knee('left', kneeFlexDeg),
      rightLowerLeg: knee('right', kneeFlexDeg),
      leftFoot: ankle('left', { dorsi: -28 }),
      rightFoot: ankle('right', { dorsi: -28 }),
    },
    hands: {
      left: 'agarre_cilindro',
      right: 'agarre_cilindro',
    },
  };
}

function makeRolloutEquipment(
  reachZMeters: number,
  endRotXDeg: number,
): ExerciseDefinition['equipment'] {
  const startRotX = 76;
  const q1 = WHEEL_START_Z_METERS + (reachZMeters - WHEEL_START_Z_METERS) * 0.33;
  const q2 = WHEEL_START_Z_METERS + (reachZMeters - WHEEL_START_Z_METERS) * 0.67;
  const r1 = startRotX + (endRotXDeg - startRotX) * 0.33;
  const r2 = startRotX + (endRotXDeg - startRotX) * 0.67;
  return [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 2.05, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.05] },
    },
    {
      id: 'rodillo',
      type: 'abwheel',
      params: {
        handleDiameter: 0.03,
        gripHalfWidth: 0.16,
        axleLength: 0.36,
        wheelRadius: WHEEL_RADIUS,
      },
      driver: {
        kind: 'path',
        units: 'meters',
        keys: {
          inicio: {
            position: [0, WHEEL_Y_METERS, WHEEL_START_Z_METERS],
            rotation: [startRotX, 0, 0],
          },
          medio1: {
            position: [0, WHEEL_Y_METERS, q1],
            rotation: [r1, 0, 0],
          },
          medio2: {
            position: [0, WHEEL_Y_METERS, q2],
            rotation: [r2, 0, 0],
          },
          extendido: {
            position: [0, WHEEL_Y_METERS, reachZMeters],
            rotation: [endRotXDeg, 0, 0],
          },
        },
      },
    },
  ];
}

const F1_REACH_Z = 0.53; // Fase 1: tope pared seguro (recorrido parcial, brazos rectos)
const F2_REACH_Z = 0.65; // Fase 2: recorrido ~75 %
const F3_REACH_Z = 0.73; // Fase 3: recorrido completo de rodillas

const F1_POSES: Record<string, PoseKey> = {
  inicio: buildRolloutPose(76, 70, 82, 5),
  medio1: buildRolloutPose(58, 67, 100, 5),
  medio2: buildRolloutPose(42, 65, 118, 4),
  extendido: buildRolloutPose(28, 62, 136, 4),
};

const F2_POSES: Record<string, PoseKey> = {
  inicio: buildRolloutPose(76, 70, 82, 5),
  medio1: buildRolloutPose(56, 70, 104, 5),
  medio2: buildRolloutPose(37, 70, 126, 4),
  extendido: buildRolloutPose(21, 69, 148, 4),
};

const F3_POSES: Record<string, PoseKey> = {
  inicio: buildRolloutPose(76, 70, 82, 5),
  medio1: buildRolloutPose(54, 72, 108, 5),
  medio2: buildRolloutPose(33, 74, 134, 4),
  extendido: buildRolloutPose(14, 76, 158, 4),
};

const ROLLOUT_TIMELINE = [
  { at: 'start' as const, pose: 'inicio', ease: 'smooth' as const },
  { at: 0.17, pose: 'medio1', ease: 'linear' as const },
  { at: 0.34, pose: 'medio2', ease: 'smooth' as const },
  { at: 'eccentricEnd' as const, pose: 'extendido', ease: 'linear' as const },
  { at: 'bottomHoldEnd' as const, pose: 'extendido', ease: 'smooth' as const },
  { at: 0.72, pose: 'medio2', ease: 'linear' as const },
  { at: 0.81, pose: 'medio1', ease: 'smooth' as const },
  { at: 'concentricEnd' as const, pose: 'inicio', ease: 'linear' as const },
  { at: 'end' as const, pose: 'inicio', ease: 'linear' as const },
];

const ROLLOUT_CHECKS: BiomechCheck[] = [
  // rodillas fijas en la colchoneta
  { kind: 'contactFixed', bone: 'leftLowerLeg', maxSlideCm: 1.5 },
  { kind: 'contactFixed', bone: 'rightLowerLeg', maxSlideCm: 1.5 },
  // sin hiperextensión lumbar (retroversión / columna neutra >= -8°)
  { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -8, max: 18 },
  // agarre en el rodillo
  { kind: 'gripAttached', side: 'left', equipment: 'rodillo', grip: 'left', maxCm: 2.5 },
  { kind: 'gripAttached', side: 'right', equipment: 'rodillo', grip: 'right', maxCm: 2.5 },
  // extendido: hombro–cadera–rodilla en línea (±10°)
  {
    kind: 'custom',
    name: 'hombro_cadera_rodilla_en_linea_extendido',
    fn: ({ frame }) => {
      if (frame.poseA !== 'extendido' || frame.poseB !== 'extendido') return null;
      const shMid = midpointBones(frame, 'leftUpperArm', 'rightUpperArm');
      const hipPos = frame.boneWorldPositions.hips;
      const kneeMid = midpointBones(frame, 'leftLowerLeg', 'rightLowerLeg');
      const devDeg = measureThreePointDeviationDeg(
        [0, shMid[1], shMid[2]],
        [0, hipPos[1], hipPos[2]],
        [0, kneeMid[1], kneeMid[2]],
      );
      return devDeg <= 10
        ? null
        : `En extensión hombro–cadera–rodilla desvía ${devDeg.toFixed(1)}° > 10.0°.`;
    },
  },
  // rueda sin deslizar: giro = distancia / radio (±5 %)
  {
    kind: 'custom',
    name: 'rueda_sin_deslizar',
    fn: ({ frame }) => {
      const wheel = frame.equipment.rodillo;
      if (!wheel) return 'Falta rodillo abdominal.';
      const expectedRad = (wheel.position[2] - WHEEL_START_Z_METERS) / WHEEL_RADIUS;
      const actualRad = wheel.wheelAngleRad ?? 0;
      const tol = Math.max(0.05, Math.abs(expectedRad) * 0.05);
      if (Math.abs(actualRad - expectedRad) > tol) {
        return `Giro de rueda ${actualRad.toFixed(3)} rad difiere de distancia/radio ${expectedRad.toFixed(3)} rad.`;
      }
      return null;
    },
  },
];

function makeRolloutFaults(baseExtIncline: number): ExerciseDefinition['faults'] {
  const slumpedTrunk = 90 - baseExtIncline + 12;
  return [
    {
      id: 'cadera_hundida_lumbar',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        extendido: {
          root: {
            position: [
              0,
              kneePivotRootPos(Math.max(12, baseExtIncline - 14), slumpedTrunk)[1],
              kneePivotRootPos(baseExtIncline, slumpedTrunk)[2] + 0.05,
            ],
            rotation: [slumpedTrunk, 0, 0],
          },
          bones: {
            ...spine({ flex: -28 }),
          },
        },
      },
    },
    {
      id: 'cadera_atras_sin_extension',
      regions: ['abdomen', 'lumbar'],
      amount: 1,
      overrides: {
        extendido: {
          root: {
            position: kneePivotRootPos(72, 68),
            rotation: [68, 0, 0],
          },
          bones: {
            leftUpperLeg: hip('left', { flex: 50, abd: 4 }),
            rightUpperLeg: hip('right', { flex: 50, abd: 4 }),
          },
        },
      },
    },
  ];
}

/**
 * 14. Rodillo Abdominal de Rodillas (3 variantes sincronizadas por fase: `f1_parcial`, `f2_75`, `f3_completo`)
 * — `T8.3` (`requirements.md` §9, `P-036`).
 */
export const rodilloAbdominalDefinition: ExerciseDefinition = {
  id: 'rodillo_abdominal',
  category: 'core',
  contexts: ['F'],
  environment: 'casa',
  equipment: makeRolloutEquipment(F1_REACH_Z, 52),
  props: [
    {
      id: 'pared_tope',
      type: 'wall',
      params: { width: 1.4, height: 1.15, thickness: 0.08 },
      position: [0, 0, F1_REACH_Z + WHEEL_RADIUS + 0.015],
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.6,
    bottomHold: 0.6,
    concentric: 1.4,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: F1_POSES,
  timeline: ROLLOUT_TIMELINE,
  ik: [
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'rodillo', grip: 'left' },
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        const uc = s.boneWorldPositions.upperChest ?? [0, 0.5 * s.hipHeight, 0];
        return [uc[0] + m.shoulderHalfWidth * 1.03, uc[1] - 0.27, uc[2] - 0.28];
      },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'rodillo', grip: 'right' },
      pole: (s) => {
        const m = getSkeletonMetrics(s);
        const uc = s.boneWorldPositions.upperChest ?? [0, 0.5 * s.hipHeight, 0];
        return [uc[0] - m.shoulderHalfWidth * 1.03, uc[1] - 0.27, uc[2] - 0.28];
      },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'abdomen',
      side: 'both',
      level: { eccentric: 0.88, bottomHold: 1.0, concentric: 0.96, topHold: 0.35 },
    },
    {
      region: 'oblicuos',
      side: 'both',
      level: { eccentric: 0.72, bottomHold: 0.86, concentric: 0.8, topHold: 0.28 },
    },
    {
      region: 'dorsales',
      side: 'both',
      level: { eccentric: 0.65, bottomHold: 0.78, concentric: 0.85, topHold: 0.2 },
    },
    {
      region: 'triceps',
      side: 'both',
      level: 0.45,
    },
    {
      region: 'gluteos',
      side: 'both',
      level: 0.5,
    },
  ],
  angles: [
    {
      id: 'columna',
      label: 'Control lumbar',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -8, max: 18 },
    },
  ],
  faults: makeRolloutFaults(28),
  variants: {
    f1_parcial: {},
    f2_75: {
      equipment: makeRolloutEquipment(F2_REACH_Z, 36),
      props: [],
      poses: F2_POSES,
      faults: makeRolloutFaults(21),
    },
    f3_completo: {
      equipment: makeRolloutEquipment(F3_REACH_Z, 22),
      props: [],
      poses: F3_POSES,
      faults: makeRolloutFaults(14),
    },
  },
  camera: {
    default: {
      position: [2.15, 0.95, 2.0],
      target: [0, 0.36, 0.06],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.78, 2.95],
        target: [0, 0.36, 0.06],
        fov: 36,
      },
      lateral: {
        position: [3.0, 0.68, 0.06],
        target: [0, 0.36, 0.06],
        fov: 36,
      },
    },
  },
  checks: ROLLOUT_CHECKS,
  voice: {
    repStart: 'Mete la pelvis y rueda controlado hacia adelante',
    eccentricEnd: 'Mantén costillas abajo sin arquear la espalda baja',
    concentricStart: 'Regresa contrayendo abdomen y dorsales',
  },
};
