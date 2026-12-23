import {
  degToRad,
  hip,
  rotateVec3ByQuat,
  shoulder,
  spine,
  wrist,
  type ExerciseDefinition,
  type PointRef,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';

const STERNUM_SURFACE_REF: PointRef = {
  kind: 'bone',
  bone: 'upperChest',
  // Punto anatómico superficial anterior del cuerpo del esternón (~10.8 cm delante de la columna torácica)
  offset: [0, 0.055, 0.108],
};

const TOE_OUT_RAD = degToRad(16);

function resolveFootTarget(side: Side, s: SolveState): Vec3 {
  const sign = side === 'left' ? 1 : -1;
  const sk = s.skeleton;
  const upperLegBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
  const toesBone = side === 'left' ? 'leftToes' : 'rightToes';

  const hipHalfWidth = sk?.bones[upperLegBone]
    ? Math.abs(sk.bones[upperLegBone]!.localOffset[0])
    : 0.105 * s.hipHeight;
  const toesDef = sk?.bones[toesBone];
  const restAnkleY = toesDef
    ? -toesDef.localOffset[1] + (toesDef.radius ?? 0.02)
    : 0.088 * s.hipHeight;

  // Separación un poco más ancha que hombros (~1.62× ancho pélvico articular)
  // y pie ligeramente adelantado para que la dorsiflexión de tobillo abajo se mantenga <= 24° (límite 25°)
  const footX = sign * hipHalfWidth * 1.62;
  let footY = restAnkleY;
  let footZ = 0.095 * s.hipHeight;

  // En el error "talones_despegados", el talón se despega progresivamente al bajar pivotando sobre el antepié
  if (s.faultId === 'talones_despegados' && (s.faultAmount ?? 0) > 0) {
    const currentHipsY = s.boneWorldPositions.hips?.[1] ?? s.hipHeight;
    const squatProgress = Math.max(0, Math.min(1, (0.95 - currentHipsY / s.hipHeight) / 0.34));
    const amt = squatProgress * (s.faultAmount ?? 1);
    footY += 0.048 * amt;
    footZ += 0.022 * amt;
  }

  return [footX, footY, footZ];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const sign = side === 'left' ? 1 : -1;
  const baseFoot = resolveFootTarget(side, s);
  const forwardDist = 0.78;

  // En técnica correcta la rodilla sigue el eje de 16° afuera (2.º–3.º dedo);
  // en el error "rodillas_valgo" colapsa medialmente hacia la línea media.
  if (s.faultId === 'rodillas_valgo' && (s.faultAmount ?? 0) > 0) {
    const currentHipsY = s.boneWorldPositions.hips?.[1] ?? s.hipHeight;
    const squatProgress = Math.max(0, Math.min(1, (0.95 - currentHipsY / s.hipHeight) / 0.34));
    const valgusMix = squatProgress * (s.faultAmount ?? 1);
    const idealX = baseFoot[0] + sign * forwardDist * Math.sin(TOE_OUT_RAD);
    const collapsedX = sign * 0.008;
    const x = idealX + (collapsedX - idealX) * valgusMix;
    return [x, 0.48 * s.hipHeight, baseFoot[2] + forwardDist * Math.cos(TOE_OUT_RAD)];
  }

  return [
    baseFoot[0] + sign * forwardDist * Math.sin(TOE_OUT_RAD),
    0.48 * s.hipHeight,
    baseFoot[2] + forwardDist * Math.cos(TOE_OUT_RAD),
  ];
}

function measureKneeLateralDeviationFromToeAxisCm(
  hipPos: Vec3,
  kneePos: Vec3,
  toePos: Vec3,
): number {
  const dx = toePos[0] - hipPos[0];
  const dz = toePos[2] - hipPos[2];
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return 0;
  // Normal unitaria perpendicular al plano vertical que une cadera y 2.º–3.º dedo
  const nx = -dz / len;
  const nz = dx / len;
  const devMeters = Math.abs((kneePos[0] - hipPos[0]) * nx + (kneePos[2] - hipPos[2]) * nz);
  return devMeters * 100;
}

/**
 * Definición biomecánica procedural completa de `01. Sentadilla Copa (Goblet Squat)` (`T7.6`).
 * Cumple todos los criterios de `specs/requirements.md` §9 en ambos avatares (`hombre` y `mujer`).
 */
export const sentadillaCopaDefinition: ExerciseDefinition = {
  id: 'sentadilla_copa',
  category: 'pierna',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'mancuerna',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.056,
        plateThickness: 0.036,
        cupOffsetX: 0.056,
        cupOffsetY: 0.022,
        cupOffsetZ: -0.028,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          inicio: {
            position: [0, 1.396, 0.242],
            rotation: [0, 0, 0],
          },
          abajo: {
            position: [0, 0.932, 0.224],
            rotation: [0, 0, 0],
          },
        },
      },
    },
  ],
  // "Baja en 3 s, pausa 1 s abajo, sube firme" (sentadilla_copa.md)
  tempo: {
    kind: 'reps',
    eccentric: 3.0,
    bottomHold: 1.0,
    concentric: 1.0,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: {
        position: [0, 0.968, 0.015],
        rotation: [2, 0, 0],
      },
      bones: {
        ...spine({ flex: 3 }),
        leftUpperLeg: hip('left', { rot: 16 }),
        rightUpperLeg: hip('right', { rot: 16 }),
        leftUpperArm: shoulder('left', { flex: 36, abd: -12 }),
        rightUpperArm: shoulder('right', { flex: 36, abd: -12 }),
        leftHand: wrist('left', { dev: 8 }),
        rightHand: wrist('right', { dev: 8 }),
      },
      hands: {
        left: 'copa',
        right: 'copa',
      },
      gaze: 'forward',
    },
    abajo: {
      root: {
        position: [0, 0.59, -0.18],
        rotation: [19, 0, 0],
      },
      bones: {
        ...spine({ flex: 12 }),
        leftUpperLeg: hip('left', { rot: 16 }),
        rightUpperLeg: hip('right', { rot: 16 }),
        leftUpperArm: shoulder('left', { flex: 42, abd: -14 }),
        rightUpperArm: shoulder('right', { flex: 42, abd: -14 }),
        leftHand: wrist('left', { dev: 8 }),
        rightHand: wrist('right', { dev: 8 }),
      },
      hands: {
        left: 'copa',
        right: 'copa',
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
      target: (s) => ({ kind: 'world', position: resolveFootTarget('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [Math.sin(TOE_OUT_RAD), 0, Math.cos(TOE_OUT_RAD)],
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [-Math.sin(TOE_OUT_RAD), 0, Math.cos(TOE_OUT_RAD)],
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'mancuerna', grip: 'cupLeft' },
      pole: { relativeTo: 'hips', offset: [0.14, -0.1, 0.3] },
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'mancuerna', grip: 'cupRight' },
      pole: { relativeTo: 'hips', offset: [-0.14, -0.1, 0.3] },
    },
  ],
  muscles: [
    {
      region: 'cuadriceps',
      side: 'both',
      level: { eccentric: 0.82, bottomHold: 1.0, concentric: 0.96, topHold: 0.18 },
    },
    {
      region: 'gluteos',
      side: 'both',
      level: { eccentric: 0.72, bottomHold: 0.92, concentric: 1.0, topHold: 0.16 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: { eccentric: 0.65, bottomHold: 0.8, concentric: 0.75, topHold: 0.35 },
    },
    {
      region: 'aductores',
      side: 'both',
      level: { eccentric: 0.5, bottomHold: 0.72, concentric: 0.68, topHold: 0.12 },
    },
    {
      region: 'isquios',
      side: 'both',
      level: { eccentric: 0.42, bottomHold: 0.55, concentric: 0.5, topHold: 0.1 },
    },
    {
      region: 'lumbar',
      side: 'both',
      level: { eccentric: 0.48, bottomHold: 0.62, concentric: 0.58, topHold: 0.22 },
    },
    {
      region: 'biceps',
      side: 'both',
      level: 0.38,
    },
    {
      region: 'deltoideAnterior',
      side: 'both',
      level: 0.34,
    },
  ],
  angles: [
    {
      id: 'rodilla',
      label: 'Flexión de rodilla',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 95, max: 125 },
    },
    {
      id: 'cadera',
      label: 'Flexión de cadera',
      measure: 'hipFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 90, max: 120 },
    },
    {
      id: 'tronco',
      label: 'Inclinación de tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'abajo', min: 0, max: 45 },
    },
  ],
  faults: [
    {
      id: 'rodillas_valgo',
      regions: ['cuadriceps', 'aductores', 'gluteos'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.585, -0.14],
            rotation: [20, 0, 0],
          },
        },
      },
    },
    {
      id: 'talones_despegados',
      regions: ['gemelos', 'cuadriceps', 'lumbar'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.59, -0.05],
            rotation: [32, 0, 0],
          },
          bones: {
            ...spine({ flex: 28 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [1.82, 1.16, 2.58],
      target: [0, 0.88, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.96, 3.15],
        target: [0, 0.88, 0],
        fov: 36,
      },
      lateral: {
        position: [3.15, 0.96, 0],
        target: [0, 0.88, 0],
        fov: 36,
      },
    },
  },
  checks: [
    // 1. abajo: rodilla 95–125° en ambos lados
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'abajo', min: 95, max: 125 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'abajo', min: 95, max: 125 },
    // 2. abajo: cadera 90–120° en ambos lados
    { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'abajo', min: 90, max: 120 },
    { kind: 'angle', measure: 'hipFlexion', side: 'right', at: 'abajo', min: 90, max: 120 },
    // 3. abajo (y todo el ciclo): tronco <= 45°
    { kind: 'angle', measure: 'trunkFromVertical', at: 'abajo', min: 0, max: 45 },
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 0, max: 45 },
    // 4. talones y antepiés fijos (deslizamiento <= 1 cm, RF-ANI-05)
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
    // 5. manos adheridas al agarre en copa y dedos sin penetrar mango (> 3 mm verificado globalmente)
    { kind: 'gripAttached', side: 'left', equipment: 'mancuerna', grip: 'cupLeft', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'mancuerna', grip: 'cupRight', maxCm: 2.5 },
    // 6. mancuerna a <= 8 cm del esternón en todo el ciclo
    {
      kind: 'distance',
      a: { kind: 'equipment', equipment: 'mancuerna' },
      b: STERNUM_SURFACE_REF,
      at: 'all',
      maxCm: 8,
    },
    // 7. mancuerna vertical (eje +Y de la mancuerna alineado con la vertical +/- 5°)
    {
      kind: 'custom',
      name: 'mancuerna_vertical',
      fn: ({ frame }) => {
        const db = frame.equipment.mancuerna;
        if (!db) return 'No se encontró la mancuerna.';
        const upAxis = rotateVec3ByQuat([0, 1, 0], db.quaternion);
        const tiltDeg = (Math.acos(Math.max(-1, Math.min(1, upAxis[1]))) * 180) / Math.PI;
        return tiltDeg <= 5
          ? null
          : `Mancuerna inclinada ${tiltDeg.toFixed(1)}° > 5.0° respecto a la vertical.`;
      },
    },
    // 8. codos situados bajo la mancuerna durante todo el movimiento
    {
      kind: 'custom',
      name: 'codos_bajo_mancuerna',
      fn: ({ frame }) => {
        const db = frame.equipment.mancuerna;
        if (!db) return 'No se encontró la mancuerna.';
        const elbowLeftY = frame.boneWorldPositions.leftLowerArm[1];
        const elbowRightY = frame.boneWorldPositions.rightLowerArm[1];
        if (elbowLeftY >= db.position[1] - 0.04 || elbowRightY >= db.position[1] - 0.04) {
          return `Codos no están bajo la mancuerna (elbY=${Math.max(elbowLeftY, elbowRightY).toFixed(3)} m vs dbY=${db.position[1].toFixed(3)} m).`;
        }
        return null;
      },
    },
    // 9. rodilla alineada sobre 2.º–3.º dedo (desvío lateral <= 3 cm)
    {
      kind: 'custom',
      name: 'rodilla_sobre_2_3_dedo',
      fn: ({ frame }) => {
        const devL = measureKneeLateralDeviationFromToeAxisCm(
          frame.boneWorldPositions.leftUpperLeg,
          frame.boneWorldPositions.leftLowerLeg,
          frame.boneWorldPositions.leftToes,
        );
        const devR = measureKneeLateralDeviationFromToeAxisCm(
          frame.boneWorldPositions.rightUpperLeg,
          frame.boneWorldPositions.rightLowerLeg,
          frame.boneWorldPositions.rightToes,
        );
        const maxDev = Math.max(devL, devR);
        return maxDev <= 3
          ? null
          : `Desvío lateral de rodilla ${maxDev.toFixed(2)} cm > 3.00 cm respecto al eje 2.º–3.º dedo.`;
      },
    },
  ],
  voice: {
    repStart: 'Baja controlado en tres segundos',
    eccentricEnd: 'Pausa abajo',
    concentricStart: 'Sube firme empujando el suelo',
  },
};
