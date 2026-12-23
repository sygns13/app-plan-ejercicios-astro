import {
  clampScalar,
  degToRad,
  shoulder,
  spine,
  type ExerciseDefinition,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import {
  getSkeletonMetrics,
  measureKneeLateralDeviationFromToeAxisCm,
  measureSegmentAngleToAxisDeg,
} from './_helpers';

function getSplitSquatProgress(s: SolveState): number {
  const hipsY = s.boneWorldPositions.hips?.[1] ?? s.hipHeight;
  return clampScalar((0.88 - hipsY / s.hipHeight) / 0.404, 0, 1);
}

function resolveFrontFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  let y = m.restAnkleY;
  let z = 0.41 * m.hipHeight;
  if (s.faultId === 'talon_delantero_despegado' && (s.faultAmount ?? 0) > 0) {
    const amt = getSplitSquatProgress(s) * (s.faultAmount ?? 1);
    y += 0.052 * amt;
    z += 0.025 * amt;
  }
  return [m.hipHalfWidth * 1.28, y, z];
}

function resolveBackHeelLiftDeg(s: SolveState): number {
  const p = getSplitSquatProgress(s);
  return 36 + 44 * Math.pow(p, 0.68);
}

/**
 * Mantiene el antepié trasero (`rightToes`) 100 % fijo en el suelo durante todo el descenso
 * pivotando el tobillo alrededor del punto fijo de los dedos del pie.
 */
function resolveBackFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const toesDef = s.skeleton?.bones.rightToes;
  const offY = toesDef?.localOffset[1] ?? -0.06;
  const offZ = toesDef?.localOffset[2] ?? 0.13;
  const radius = toesDef?.radius ?? 0.022;

  const fixedToesZ = -0.37 * m.hipHeight;
  const heelRad = degToRad(resolveBackHeelLiftDeg(s));
  // Vector ankle -> toes tras rotar Rx(+heelRad)
  const dy = offY * Math.cos(heelRad) - offZ * Math.sin(heelRad);
  const dz = offY * Math.sin(heelRad) + offZ * Math.cos(heelRad);

  return [-m.hipHalfWidth * 1.28, radius - dy, fixedToesZ - dz];
}

function resolveFrontKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const baseX = m.hipHalfWidth * 1.28;
  if (s.faultId === 'rodilla_delantera_valgo' && (s.faultAmount ?? 0) > 0) {
    const valgusMix = getSplitSquatProgress(s) * (s.faultAmount ?? 1);
    const x = baseX + (-0.015 - baseX) * valgusMix;
    return [x, 0.48 * m.hipHeight, 1.0 * m.hipHeight];
  }
  return [baseX, 0.48 * m.hipHeight, 1.0 * m.hipHeight];
}

function resolveBackKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth * 1.28, 0.25 * m.hipHeight, 0.7 * m.hipHeight];
}

/**
 * 36. Sentadilla Estática / Split Squat con 2 Mancuernas — `T8.1` (Viernes Full Body, `P-076`).
 */
export const splitSquatDefinition: ExerciseDefinition = {
  id: 'split_squat',
  category: 'pierna',
  contexts: ['F'],
  environment: 'casa',
  alternateSides: true,
  equipment: [
    {
      id: 'mancuerna_izq',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.056,
        plateThickness: 0.034,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          inicio: {
            position: [0.19, 0.842, -0.01],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [0.195, 0.436, 0.0],
            rotation: [90, 0, 0],
          },
        },
      },
    },
    {
      id: 'mancuerna_der',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.056,
        plateThickness: 0.034,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          inicio: {
            position: [-0.19, 0.842, -0.01],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [-0.195, 0.436, 0.0],
            rotation: [90, 0, 0],
          },
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.5,
    bottomHold: 0.8,
    concentric: 1.2,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: {
        position: [0, 0.88, -0.02],
        rotation: [4, 0, 0],
      },
      bones: {
        ...spine({ flex: 2 }),
        leftUpperArm: shoulder('left', { flex: 4, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 8 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
    abajo: {
      root: {
        position: [0, 0.476, -0.05],
        rotation: [8, 0, 0],
      },
      bones: {
        ...spine({ flex: 4 }),
        leftUpperArm: shoulder('left', { flex: 6, abd: 9 }),
        rightUpperArm: shoulder('right', { flex: 6, abd: 9 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
  },
  timeline: [
    { at: 'start', pose: 'inicio', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    { at: 'end', pose: 'inicio', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveFrontFootTarget(s) }),
      pole: (s) => resolveFrontKneePole(s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveBackFootTarget(s) }),
      pole: (s) => resolveBackKneePole(s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: (s) => resolveBackHeelLiftDeg(s),
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'mancuerna_izq', grip: 'gripLeft' },
      pole: { relativeTo: 'upperChest', offset: [0.3, -0.25, -0.22] },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'mancuerna_der', grip: 'gripRight' },
      pole: { relativeTo: 'upperChest', offset: [-0.3, -0.25, -0.22] },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'cuadriceps',
      side: 'left',
      level: { eccentric: 0.88, bottomHold: 1.0, concentric: 0.96, topHold: 0.2 },
    },
    {
      region: 'gluteos',
      side: 'left',
      level: { eccentric: 0.78, bottomHold: 0.94, concentric: 1.0, topHold: 0.2 },
    },
    {
      region: 'cuadriceps',
      side: 'right',
      level: { eccentric: 0.48, bottomHold: 0.62, concentric: 0.54, topHold: 0.14 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.45,
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: 0.38,
    },
  ],
  angles: [
    {
      id: 'rodilla_delantera',
      label: 'Rodilla delantera',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 80, max: 100 },
    },
    {
      id: 'tronco',
      label: 'Inclinación tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'abajo', min: 0, max: 20 },
    },
  ],
  faults: [
    {
      id: 'rodilla_delantera_valgo',
      regions: ['cuadriceps', 'aductores', 'gluteos'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.478, -0.07],
            rotation: [10, 0, 0],
          },
        },
      },
    },
    {
      id: 'talon_delantero_despegado',
      regions: ['gemelos', 'cuadriceps'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.478, -0.01],
            rotation: [22, 0, 0],
          },
          bones: {
            ...spine({ flex: 12 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.15, 1.05, 2.35],
      target: [0, 0.78, -0.06],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.9, 3.2],
        target: [0, 0.78, -0.06],
        fov: 36,
      },
      lateral: {
        position: [3.2, 0.9, -0.06],
        target: [0, 0.78, -0.06],
        fov: 36,
      },
    },
  },
  checks: [
    // abajo: rodilla delantera 80–100°
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'abajo', min: 80, max: 100 },
    // tronco <= 20°
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 20 },
    // ambos apoyos fijos en paso dividido (pie delantero + antepié trasero <= 1 cm)
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
    // agarres de mancuernas
    {
      kind: 'gripAttached',
      side: 'left',
      equipment: 'mancuerna_izq',
      grip: 'gripLeft',
      maxCm: 2.5,
    },
    {
      kind: 'gripAttached',
      side: 'right',
      equipment: 'mancuerna_der',
      grip: 'gripRight',
      maxCm: 2.5,
    },
    // abajo: rodilla trasera a 2–6 cm del suelo
    {
      kind: 'custom',
      name: 'rodilla_trasera_2_6_cm',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const rearKneeBone = frame.mirrored ? 'leftLowerLeg' : 'rightLowerLeg';
        const surfaceClearanceCm = (frame.boneWorldPositions[rearKneeBone][1] - 0.054) * 100;
        if (surfaceClearanceCm < 2 || surfaceClearanceCm > 6) {
          return `Rodilla trasera a ${surfaceClearanceCm.toFixed(2)} cm del suelo (rango 2–6 cm).`;
        }
        return null;
      },
    },
    // rodilla delantera sobre 2.º–3.º dedo (<= 3 cm)
    {
      kind: 'custom',
      name: 'rodilla_delantera_alineada',
      fn: ({ frame }) => {
        const hipBone = frame.mirrored ? 'rightUpperLeg' : 'leftUpperLeg';
        const kneeBone = frame.mirrored ? 'rightLowerLeg' : 'leftLowerLeg';
        const toesBone = frame.mirrored ? 'rightToes' : 'leftToes';
        const devCm = measureKneeLateralDeviationFromToeAxisCm(
          frame.boneWorldPositions[hipBone],
          frame.boneWorldPositions[kneeBone],
          frame.boneWorldPositions[toesBone],
        );
        return devCm <= 3
          ? null
          : `Rodilla delantera desvía ${devCm.toFixed(2)} cm > 3.00 cm respecto al eje del pie.`;
      },
    },
    // mancuernas verticales a los costados
    {
      kind: 'custom',
      name: 'mancuernas_verticales_costados',
      fn: ({ frame }) => {
        const tiltL = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.leftUpperArm,
          frame.boneWorldPositions.leftHand,
          [0, -1, 0],
        );
        const tiltR = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.rightUpperArm,
          frame.boneWorldPositions.rightHand,
          [0, -1, 0],
        );
        const maxTilt = Math.max(tiltL, tiltR);
        return maxTilt <= 18
          ? null
          : `Brazos con mancuernas inclinados ${maxTilt.toFixed(1)}° > 18° respecto a la vertical.`;
      },
    },
  ],
  voice: {
    repStart: 'Baja en vertical con ambos pies fijos',
    eccentricEnd: 'Controla sin golpear la rodilla',
    concentricStart: 'Sube empujando con el pie delantero',
  },
};
