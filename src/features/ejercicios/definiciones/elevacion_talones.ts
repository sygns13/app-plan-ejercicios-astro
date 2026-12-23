import {
  ankle,
  hip,
  knee,
  shoulder,
  spine,
  type BiomechCheck,
  type EulerDeg,
  type ExerciseDefinition,
  type IKConstraint,
  type PoseKey,
  type Vec3,
} from '@/features/motor3d/core';

const STEP_HEIGHT = 0.1;
const PLANTAR_TOP_DEG = 37;
const PLANTAR_MID_DEG = 18.5;

/**
 * Calcula el desplazamiento exacto de `hips` (en unidades H) al girar el tobillo
 * en flexión plantar `plantarDeg` manteniendo el antepié 100 % fijo sobre la superficie.
 * Usa cinemática directa pura en la(s) pierna(s) extendida(s) (`kneeFlexion = 5° ∈ [0°, 10°]`)
 * para cumplir `requirements.md` §9 sin violar el límite de extensión IK (`99.5 %`).
 */
function calfRaiseRootPos(baseY: number, plantarDeg: number): Vec3 {
  const rad = (plantarDeg * Math.PI) / 180;
  // Vector tobillo -> dedos en unidades H (promedio normalizado de hombre y mujer: y=-0.067 H, z=+0.147 H)
  const fy = -0.067;
  const fz = 0.147;
  const dy = -(fy * (Math.cos(rad) - 1) - fz * Math.sin(rad));
  const dz = -(fy * Math.sin(rad) + fz * (Math.cos(rad) - 1));
  return [0, baseY + dy, dz];
}

function toesExt(deg: number): EulerDeg {
  return [-deg, 0, 0];
}

// Altura de pelvis de pie con rodilla a 5°: sobre suelo ~1.005 H; sobre escalón de 10 cm ~1.112 H
const SINGLE_BASE_Y = 1.112;
const FLOOR_BASE_Y = 1.005;

function buildSingleLegPose(plantarDeg: number): PoseKey {
  return {
    root: {
      position: calfRaiseRootPos(SINGLE_BASE_Y, plantarDeg),
      rotation: [0, 0, 0],
    },
    bones: {
      ...spine({ flex: 2 }),
      // Pierna derecha de apoyo (extendida a 5° de flexión de rodilla)
      rightUpperLeg: hip('right', { flex: 3, abd: 2 }),
      rightLowerLeg: knee('right', 5),
      rightFoot: ankle('right', { dorsi: -plantarDeg }),
      rightToes: toesExt(plantarDeg),
      // Pierna izquierda libre flexionada detrás, claramente elevada sin tocar suelo/escalón
      leftUpperLeg: hip('left', { flex: 12, abd: 4 }),
      leftLowerLeg: knee('left', 62),
      leftFoot: ankle('left', { dorsi: -12 }),
      // Brazos: mancuerna del mismo lado (derecha), brazo izquierdo ligeramente abierto por equilibrio
      leftUpperArm: shoulder('left', { flex: 10, abd: 16 }),
      rightUpperArm: shoulder('right', { flex: 4, abd: 8 }),
    },
    hands: {
      left: 'relajada',
      right: 'agarre_cilindro',
    },
    gaze: 'forward',
  };
}

function buildBilateralPose(plantarDeg: number): PoseKey {
  return {
    root: {
      position: calfRaiseRootPos(FLOOR_BASE_Y, plantarDeg),
      rotation: [0, 0, 0],
    },
    bones: {
      ...spine({ flex: 2 }),
      leftUpperLeg: hip('left', { flex: 3, abd: 3 }),
      leftLowerLeg: knee('left', 5),
      leftFoot: ankle('left', { dorsi: -plantarDeg }),
      leftToes: toesExt(plantarDeg),
      rightUpperLeg: hip('right', { flex: 3, abd: 3 }),
      rightLowerLeg: knee('right', 5),
      rightFoot: ankle('right', { dorsi: -plantarDeg }),
      rightToes: toesExt(plantarDeg),
      leftUpperArm: shoulder('left', { flex: 6, abd: 10 }),
      rightUpperArm: shoulder('right', { flex: 6, abd: 10 }),
    },
    hands: {
      left: 'relajada',
      right: 'relajada',
    },
    gaze: 'forward',
  };
}

const SINGLE_LEG_POSES: Record<string, PoseKey> = {
  abajo: buildSingleLegPose(0),
  medio: buildSingleLegPose(PLANTAR_MID_DEG),
  arriba: buildSingleLegPose(PLANTAR_TOP_DEG),
};

const BILATERAL_POSES: Record<string, PoseKey> = {
  abajo: buildBilateralPose(0),
  medio: buildBilateralPose(PLANTAR_MID_DEG),
  arriba: buildBilateralPose(PLANTAR_TOP_DEG),
};

const CALF_TIMELINE = [
  { at: 'start' as const, pose: 'abajo', ease: 'smooth' as const },
  { at: 0.1, pose: 'medio', ease: 'smooth' as const },
  { at: 'concentricEnd' as const, pose: 'arriba', ease: 'linear' as const },
  { at: 'topHoldEnd' as const, pose: 'arriba', ease: 'smooth' as const },
  { at: 0.62, pose: 'medio', ease: 'smooth' as const },
  { at: 'eccentricEnd' as const, pose: 'abajo', ease: 'linear' as const },
  { at: 'end' as const, pose: 'abajo', ease: 'linear' as const },
];

const SINGLE_LEG_IK: IKConstraint[] = [
  {
    chain: 'rightArm',
    target: { kind: 'grip', equipment: 'mancuerna_der', grip: 'gripRight' },
    pole: { relativeTo: 'upperChest', offset: [-0.28, -0.25, -0.22] },
    alignEnd: 'grip',
  },
];

const SINGLE_LEG_CHECKS: BiomechCheck[] = [
  { kind: 'angle', measure: 'anklePlantarFlexion', side: 'right', at: 'arriba', min: 30, max: 45 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 0, max: 10 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
  {
    kind: 'gripAttached',
    side: 'right',
    equipment: 'mancuerna_der',
    grip: 'gripRight',
    maxCm: 2.5,
  },
  {
    kind: 'custom',
    name: 'pie_libre_sin_tocar_suelo',
    fn: ({ frame }) => {
      const freeToes = frame.mirrored ? 'rightToes' : 'leftToes';
      const clearanceCm = frame.contacts[freeToes].groundClearanceMeters * 100;
      return clearanceCm >= 12
        ? null
        : `El pie libre debe mantenerse elevado sin tocar el suelo (${clearanceCm.toFixed(1)} cm).`;
    },
  },
];

const BILATERAL_CHECKS: BiomechCheck[] = [
  { kind: 'angle', measure: 'anklePlantarFlexion', side: 'left', at: 'arriba', min: 30, max: 45 },
  { kind: 'angle', measure: 'anklePlantarFlexion', side: 'right', at: 'arriba', min: 30, max: 45 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'all', min: 0, max: 10 },
  { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 0, max: 10 },
  { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
  { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
];

const singleAbajoPos = calfRaiseRootPos(SINGLE_BASE_Y, 0);
const singleMedioPos = calfRaiseRootPos(SINGLE_BASE_Y, PLANTAR_MID_DEG);
const singleArribaPos = calfRaiseRootPos(SINGLE_BASE_Y, PLANTAR_TOP_DEG);

/**
 * 05. Elevación de Talones (3 variantes: `una_pierna_mancuerna`, `bilateral_dinamica`, `bilateral_lenta`)
 * — `T8.1` (`requirements.md` §9, `P-027`).
 */
export const elevacionTalonesDefinition: ExerciseDefinition = {
  id: 'elevacion_talones',
  category: 'pierna',
  contexts: ['F', 'CR', 'H'],
  environment: 'casa',
  alternateSides: true,
  equipment: [
    {
      id: 'mancuerna_der',
      type: 'dumbbell',
      params: {
        handleDiameter: 0.032,
        handleLength: 0.13,
        plateRadius: 0.052,
        plateThickness: 0.03,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          abajo: {
            position: [-0.215, singleAbajoPos[1] - 0.048, singleAbajoPos[2] - 0.015],
            rotation: [90, 0, 0],
          },
          medio: {
            position: [-0.215, singleMedioPos[1] - 0.048, singleMedioPos[2] - 0.015],
            rotation: [90, 0, 0],
          },
          arriba: {
            position: [-0.215, singleArribaPos[1] - 0.048, singleArribaPos[2] - 0.015],
            rotation: [90, 0, 0],
          },
        },
      },
    },
  ],
  props: [
    {
      id: 'escalon',
      type: 'step',
      params: { width: 0.62, height: STEP_HEIGHT, depth: 0.36 },
      position: [0, 0, 0.24],
    },
  ],
  tempo: {
    kind: 'reps',
    concentric: 1.0,
    topHold: 0.6,
    eccentric: 3.0,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: SINGLE_LEG_POSES,
  timeline: CALF_TIMELINE,
  ik: SINGLE_LEG_IK,
  muscles: [
    {
      region: 'gemelos',
      side: 'right',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.88, bottomHold: 0.2 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.35,
    },
    {
      region: 'antebrazo',
      side: 'right',
      level: 0.32,
    },
  ],
  angles: [
    {
      id: 'tobillo_plantar',
      label: 'Flexión plantar',
      measure: 'anklePlantarFlexion',
      side: 'right',
      target: { pose: 'arriba', min: 30, max: 45 },
    },
    {
      id: 'rodilla',
      label: 'Flexión rodilla',
      measure: 'kneeFlexion',
      side: 'right',
      target: { pose: 'all', min: 0, max: 10 },
    },
  ],
  faults: [
    {
      id: 'rebote_sin_control',
      regions: ['gemelos'],
      amount: 1,
      overrides: {
        arriba: buildSingleLegPose(14),
      },
    },
  ],
  variants: {
    una_pierna_mancuerna: {},
    bilateral_dinamica: {
      alternateSides: false,
      equipment: [],
      props: [],
      tempo: {
        kind: 'reps',
        concentric: 0.6,
        topHold: 0.25,
        eccentric: 0.75,
        bottomHold: 0.2,
        startAt: 'bottom',
      },
      poses: BILATERAL_POSES,
      timeline: [
        { at: 'start', pose: 'abajo', ease: 'smooth' },
        { at: 0.16, pose: 'medio', ease: 'smooth' },
        { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
        { at: 'topHoldEnd', pose: 'arriba', ease: 'smooth' },
        { at: 0.68, pose: 'medio', ease: 'smooth' },
        { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
        { at: 'end', pose: 'abajo', ease: 'linear' },
      ],
      ik: [],
      muscles: [
        {
          region: 'gemelos',
          side: 'both',
          level: { concentric: 0.94, topHold: 1.0, eccentric: 0.78, bottomHold: 0.16 },
        },
      ],
      angles: [
        {
          id: 'tobillo_plantar',
          label: 'Flexión plantar',
          measure: 'anklePlantarFlexion',
          side: 'left',
          target: { pose: 'arriba', min: 30, max: 45 },
        },
        {
          id: 'rodilla',
          label: 'Flexión rodilla',
          measure: 'kneeFlexion',
          side: 'left',
          target: { pose: 'all', min: 0, max: 10 },
        },
      ],
      faults: [
        {
          id: 'rebote_sin_control',
          regions: ['gemelos'],
          amount: 1,
          overrides: {
            arriba: buildBilateralPose(14),
          },
        },
      ],
      checks: BILATERAL_CHECKS,
    },
    bilateral_lenta: {
      alternateSides: false,
      equipment: [],
      props: [],
      tempo: {
        kind: 'reps',
        concentric: 1.0,
        topHold: 0.8,
        eccentric: 3.0,
        bottomHold: 0.4,
        startAt: 'bottom',
      },
      poses: BILATERAL_POSES,
      timeline: CALF_TIMELINE,
      ik: [],
      muscles: [
        {
          region: 'gemelos',
          side: 'both',
          level: { concentric: 0.96, topHold: 1.0, eccentric: 0.9, bottomHold: 0.18 },
        },
      ],
      angles: [
        {
          id: 'tobillo_plantar',
          label: 'Flexión plantar',
          measure: 'anklePlantarFlexion',
          side: 'left',
          target: { pose: 'arriba', min: 30, max: 45 },
        },
        {
          id: 'rodilla',
          label: 'Flexión rodilla',
          measure: 'kneeFlexion',
          side: 'left',
          target: { pose: 'all', min: 0, max: 10 },
        },
      ],
      faults: [
        {
          id: 'rebote_sin_control',
          regions: ['gemelos'],
          amount: 1,
          overrides: {
            arriba: buildBilateralPose(14),
          },
        },
      ],
      checks: BILATERAL_CHECKS,
    },
  },
  camera: {
    default: {
      position: [2.1, 1.15, 2.7],
      target: [0, 0.96, 0.05],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.05, 3.45],
        target: [0, 0.96, 0.05],
        fov: 36,
      },
      lateral: {
        position: [3.45, 1.05, 0.05],
        target: [0, 0.96, 0.05],
        fov: 36,
      },
    },
  },
  checks: SINGLE_LEG_CHECKS,
  voice: {
    repStart: 'Sube fuerte sobre la punta del pie',
    concentricEnd: 'Sostén arriba contrayendo el gemelo',
    eccentricEnd: 'Baja lento en tres segundos',
  },
};
