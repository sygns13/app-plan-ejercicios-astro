import {
  ankle,
  elbow,
  hip,
  knee,
  neck,
  shoulder,
  spine,
  type ExerciseDefinition,
} from '@/features/motor3d/core';

const MAT_THICKNESS = 0.012;

/**
 * 15. Dead Bug (Bicho Muerto — alterna brazo y pierna contrarios)
 * — `T8.3` (`requirements.md` §9, `P-037`).
 */
export const deadBugDefinition: ExerciseDefinition = {
  id: 'dead_bug',
  category: 'core',
  contexts: ['F'],
  environment: 'casa',
  alternateSides: true,
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.88, length: 1.9, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.05] },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 2.5,
    bottomHold: 0.6,
    concentric: 1.4,
    topHold: 0.4,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        // Brazos verticales hacia el techo
        leftUpperArm: shoulder('left', { flex: 90, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 90, abd: 4 }),
        leftLowerArm: elbow('left', 8),
        rightLowerArm: elbow('right', 8),
        // Piernas a 90° cadera / 90° rodilla (tabletop)
        leftUpperLeg: hip('left', { flex: 90, abd: 5 }),
        rightUpperLeg: hip('right', { flex: 90, abd: 5 }),
        leftLowerLeg: knee('left', 90),
        rightLowerLeg: knee('right', 90),
        leftFoot: ankle('left', { dorsi: 6 }),
        rightFoot: ankle('right', { dorsi: 6 }),
      },
      hands: {
        left: 'relajada',
        right: 'relajada',
      },
    },
    extendido: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 2 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        // Brazo izquierdo quieto vertical; brazo derecho extendido atrás sobre la colchoneta
        leftUpperArm: shoulder('left', { flex: 90, abd: 4 }),
        rightUpperArm: shoulder('right', { flex: 162, abd: 6 }),
        leftLowerArm: elbow('left', 8),
        rightLowerArm: elbow('right', 10),
        // Pierna izquierda extendida a ~14 cm del suelo; pierna derecha fija a 90/90
        leftUpperLeg: hip('left', { flex: 9, abd: 5 }),
        rightUpperLeg: hip('right', { flex: 90, abd: 5 }),
        leftLowerLeg: knee('left', 8),
        rightLowerLeg: knee('right', 90),
        leftFoot: ankle('left', { dorsi: 6 }),
        rightFoot: ankle('right', { dorsi: 6 }),
      },
      hands: {
        left: 'relajada',
        right: 'relajada',
      },
    },
  },
  timeline: [
    { at: 'start', pose: 'inicio', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'extendido', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'extendido', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    { at: 'end', pose: 'inicio', ease: 'linear' },
  ],
  ik: [],
  muscles: [
    {
      region: 'abdomen',
      side: 'both',
      level: { eccentric: 0.9, bottomHold: 1.0, concentric: 0.85, topHold: 0.45 },
    },
    {
      region: 'oblicuos',
      side: 'both',
      level: { eccentric: 0.78, bottomHold: 0.9, concentric: 0.75, topHold: 0.35 },
    },
    {
      region: 'flexoresCadera',
      side: 'left',
      level: { eccentric: 0.65, bottomHold: 0.75, concentric: 0.6, topHold: 0.25 },
    },
  ],
  angles: [
    {
      id: 'rodilla_inicio',
      label: 'Rodilla inicio',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'inicio', min: 82, max: 98 },
    },
    {
      id: 'columna',
      label: 'Lumbar pegada',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -5, max: 12 },
    },
  ],
  faults: [
    {
      id: 'arco_lumbar',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        extendido: {
          root: {
            position: [0, 0.165, 0],
            rotation: [-78, 0, 0],
          },
          bones: {
            ...spine({ flex: -24 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [1.95, 0.92, 1.85],
      target: [0, 0.32, 0.02],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.85, 2.75],
        target: [0, 0.32, 0.02],
        fov: 36,
      },
      lateral: {
        position: [2.75, 0.62, 0.02],
        target: [0, 0.32, 0.02],
        fov: 36,
      },
    },
  },
  checks: [
    // inicio: rodillas a 90° (±8°)
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'inicio', min: 82, max: 98 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'inicio', min: 82, max: 98 },
    // lumbar pegada (sin hiperextensión)
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -5, max: 12 },
    // pelvis fija sin despegar ni rotar > 5°
    { kind: 'contactFixed', bone: 'hips', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1.5 },
    {
      kind: 'custom',
      name: 'pelvis_sin_rotar_ni_inclinar',
      fn: ({ frame }) => {
        // En supino hips.rotation ≈ [-90, 0, 0]; desviación en X/Y/Z <= 5°
        const [rx, ry, rz] = frame.boneRotations.hips;
        const dev = Math.max(Math.abs(rx + 90), Math.abs(ry), Math.abs(rz));
        return dev <= 5
          ? null
          : `Pelvis rotó/inclinó ${dev.toFixed(1)}° > 5.0° respecto a la colchoneta.`;
      },
    },
    // extendido: pierna de trabajo a 10–20 cm del suelo y brazo contrario extendido atrás
    {
      kind: 'custom',
      name: 'extension_contralateral_10_20_cm',
      fn: ({ frame }) => {
        if (frame.poseA !== 'extendido' || frame.poseB !== 'extendido') return null;
        const activeFoot = frame.mirrored ? 'rightFoot' : 'leftFoot';
        const clearanceCm = (frame.boneWorldPositions[activeFoot][1] - MAT_THICKNESS) * 100;
        if (clearanceCm < 10 || clearanceCm > 20) {
          return `Pie extendido a ${clearanceCm.toFixed(1)} cm del suelo (rango 10–20 cm).`;
        }
        return null;
      },
    },
  ],
  voice: {
    repStart: 'Exhala y extiende brazo y pierna contrarios',
    eccentricEnd: 'Mantén la espalda baja pegada a la colchoneta',
    concentricStart: 'Vuelve despacio al centro y cambia de lado',
  },
};
