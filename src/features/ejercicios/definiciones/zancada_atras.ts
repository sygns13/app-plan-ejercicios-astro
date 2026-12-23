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

/**
 * Progreso normalizado [0, 1] de descenso de la zancada a partir de la altura de pelvis.
 */
function getLungeProgress(s: SolveState): number {
  const hipsY = s.boneWorldPositions.hips?.[1] ?? s.hipHeight;
  return clampScalar((0.978 - hipsY / s.hipHeight) / 0.456, 0, 1);
}

/**
 * Calcula la altura exacta del tobillo trasero para que los dedos apoyados (`toes`)
 * permanezcan sobre Y = 0 sin penetrar el suelo al elevarse el talón `heelLiftDeg`.
 */
function computeAnkleYForHeelLift(s: SolveState, heelLiftDeg: number): number {
  const toesDef = s.skeleton?.bones.rightToes;
  const offY = toesDef?.localOffset[1] ?? -0.06;
  const offZ = toesDef?.localOffset[2] ?? 0.13;
  const radius = toesDef?.radius ?? 0.022;
  const rad = degToRad(heelLiftDeg);
  return -offY * Math.cos(rad) + offZ * Math.sin(rad) + radius;
}

function resolveFrontFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  // Pie delantero izquierdo (espejado automáticamente a derecho en rep impar) 100 % fijo
  return [m.hipHalfWidth * 1.28, m.restAnkleY, 0.28 * m.hipHeight];
}

function resolveBackFootHeelLiftDeg(s: SolveState): number {
  const p = getLungeProgress(s);
  return 81 * Math.pow(p, 0.58);
}

function resolveBackFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const p = getLungeProgress(s);
  const heelDeg = resolveBackFootHeelLiftDeg(s);
  const yBase = computeAnkleYForHeelLift(s, heelDeg);
  // Pequeño arco vertical al dar el paso hacia atrás para evitar arrastre y aterrizar en antepié
  const stepArc = 0.015 * Math.sin(Math.PI * p);
  const z = (0.28 - 0.88 * p) * m.hipHeight;
  return [-m.hipHalfWidth * 1.28, yBase + stepArc, z];
}

function resolveFrontKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const baseX = m.hipHalfWidth * 1.28;
  if (s.faultId === 'rodilla_delantera_valgo' && (s.faultAmount ?? 0) > 0) {
    const valgusMix = getLungeProgress(s) * (s.faultAmount ?? 1);
    const x = baseX + (-0.015 - baseX) * valgusMix;
    return [x, 0.48 * m.hipHeight, 0.9 * m.hipHeight];
  }
  return [baseX, 0.48 * m.hipHeight, 0.9 * m.hipHeight];
}

function resolveBackKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth * 1.28, 0.25 * m.hipHeight, 0.7 * m.hipHeight];
}

/**
 * 03. Zancada Atrás con 2 Mancuernas (Reverse Lunge) — `T8.1` (`requirements.md` §9, `P-025`).
 */
export const zancadaAtrasDefinition: ExerciseDefinition = {
  id: 'zancada_atras',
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
            position: [0.195, 0.938, 0.22],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [0.198, 0.478, -0.1],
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
            position: [-0.195, 0.938, 0.22],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [-0.198, 0.478, -0.1],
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
    concentric: 1.4,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: {
        position: [0, 0.978, 0.24],
        rotation: [2, 0, 0],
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
        position: [0, 0.522, -0.16],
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
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveBackFootTarget(s) }),
      pole: (s) => resolveBackKneePole(s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: (s) => resolveBackFootHeelLiftDeg(s),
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
      level: { eccentric: 0.85, bottomHold: 1.0, concentric: 0.96, topHold: 0.16 },
    },
    {
      region: 'gluteos',
      side: 'left',
      level: { eccentric: 0.78, bottomHold: 0.95, concentric: 1.0, topHold: 0.18 },
    },
    {
      region: 'cuadriceps',
      side: 'right',
      level: { eccentric: 0.45, bottomHold: 0.58, concentric: 0.5, topHold: 0.1 },
    },
    {
      region: 'isquios',
      side: 'left',
      level: { eccentric: 0.5, bottomHold: 0.62, concentric: 0.65, topHold: 0.1 },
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
            position: [0, 0.485, -0.175],
            rotation: [10, 0, 0],
          },
        },
      },
    },
    {
      id: 'rodilla_trasera_golpea',
      regions: ['cuadriceps', 'gluteos'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.44, -0.185],
            rotation: [10, 0, 0],
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.15, 1.05, 2.35],
      target: [0, 0.78, -0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.9, 3.2],
        target: [0, 0.78, -0.05],
        fov: 36,
      },
      lateral: {
        position: [3.2, 0.9, -0.05],
        target: [0, 0.78, -0.05],
        fov: 36,
      },
    },
  },
  checks: [
    // abajo: rodilla delantera 80–100°
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'abajo', min: 80, max: 100 },
    // tronco <= 20°
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 20 },
    // pie delantero fijo (<= 1 cm; espejado automáticamente en rep impar)
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
    // manos sujetando mancuernas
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
    // abajo: rodilla trasera a 2–6 cm sobre el suelo (descontando radio rotuliano ~5.4 cm)
    {
      kind: 'custom',
      name: 'rodilla_trasera_2_6_cm',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const rearKneeBone = frame.mirrored ? 'leftLowerLeg' : 'rightLowerLeg';
        const kneeJointY = frame.boneWorldPositions[rearKneeBone][1];
        const surfaceClearanceCm = (kneeJointY - 0.054) * 100;
        if (surfaceClearanceCm < 2 || surfaceClearanceCm > 6) {
          return `Rodilla trasera a ${surfaceClearanceCm.toFixed(2)} cm del suelo (rango requerido 2–6 cm).`;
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
    // brazos/mancuernas verticales a los costados (inclinación hombro→mano <= 18°)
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
    repStart: 'Paso largo atrás y baja controlado',
    eccentricEnd: 'Rodilla casi rozando el suelo',
    concentricStart: 'Empuja fuerte con el pie delantero',
  },
};
