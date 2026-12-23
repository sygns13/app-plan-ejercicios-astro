import {
  clavicle,
  shoulder,
  spine,
  type ExerciseDefinition,
  type FrameSample,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { distancePointToSegmentCm, getSkeletonMetrics } from './_helpers';

function resolveFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  // Compensa la ligera diferencia de relación tobillo/H entre hombre (0.100) y mujer (0.084)
  const footZ = (0.045 + (m.restAnkleY / m.hipHeight - 0.092) * 2.5) * m.hipHeight;
  return [sign * m.hipHalfWidth * 1.15, m.restAnkleY, footZ];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.18, 0.52 * m.hipHeight, 0.72 * m.hipHeight];
}

/**
 * Mide la distancia horizontal (cm) desde el centro de la barra hasta la superficie anterior
 * estimada de las piernas (eje muslo/espinilla + radio anatómico de la pierna).
 */
function measureBarToLegsClearanceCm({ frame }: FrameSample): number {
  const bar = frame.equipment.barra;
  if (!bar) return 999;

  // Evaluar en el plano de la pierna izquierda (el eje X de la barra recorre ambas piernas)
  const barAtLeftLeg: Vec3 = [
    frame.boneWorldPositions.leftLowerLeg[0],
    bar.position[1],
    bar.position[2],
  ];
  const dThigh = distancePointToSegmentCm(
    barAtLeftLeg,
    frame.boneWorldPositions.leftUpperLeg,
    frame.boneWorldPositions.leftLowerLeg,
  );
  const dShin = distancePointToSegmentCm(
    barAtLeftLeg,
    frame.boneWorldPositions.leftLowerLeg,
    frame.boneWorldPositions.leftFoot,
  );
  // Descontar radio medio anterior de pierna (~6.5 cm) y radio de la barra (1.4 cm)
  const rawMin = Math.min(dThigh, dShin);
  return Math.max(0, rawMin - 7.9);
}

/**
 * 02. Peso Muerto Rumano con Barra Plana (RDL) — `T8.1` (`requirements.md` §9, `P-024`).
 */
export const pesoMuertoRumanoDefinition: ExerciseDefinition = {
  id: 'peso_muerto_rumano',
  category: 'pierna',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'barra',
      type: 'barbell',
      params: {
        handleDiameter: 0.028,
        gripHalfWidth: 0.19,
        plateRadius: 0.145,
      },
      driver: {
        kind: 'path',
        units: 'H',
        keys: {
          inicio: {
            position: [0, 0.955, 0.088],
            rotation: [0, 0, 0],
          },
          medio: {
            position: [0, 0.815, 0.055],
            rotation: [0, 0, 0],
          },
          abajo: {
            position: [0, 0.566, 0.09],
            rotation: [0, 0, 0],
          },
        },
        faultKeys: {
          barra_alejada: {
            medio: {
              position: [0, 0.785, 0.2],
              rotation: [0, 0, 0],
            },
            abajo: {
              position: [0, 0.51, 0.27],
              rotation: [0, 0, 0],
            },
          },
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    eccentric: 3.0,
    bottomHold: 0.8,
    concentric: 1.2,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    inicio: {
      root: {
        position: [0, 0.986, -0.02],
        rotation: [5, 0, 0],
      },
      bones: {
        ...spine({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: -5, prot: 6 }),
        rightShoulder: clavicle('right', { elev: -5, prot: 6 }),
        leftUpperArm: shoulder('left', { flex: 10, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 10, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: 'forward',
    },
    medio: {
      root: {
        position: [0, 0.966, -0.16],
        rotation: [34, 0, 0],
      },
      bones: {
        ...spine({ flex: 9 }),
        leftShoulder: clavicle('left', { elev: -7, prot: 10 }),
        rightShoulder: clavicle('right', { elev: -7, prot: 10 }),
        leftUpperArm: shoulder('left', { flex: 44, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 44, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.65, 1.4],
    },
    abajo: {
      root: {
        position: [0, 0.933, -0.275],
        rotation: [55, 0, 0],
      },
      bones: {
        ...spine({ flex: 14 }),
        leftShoulder: clavicle('left', { elev: -9, prot: 14 }),
        rightShoulder: clavicle('right', { elev: -9, prot: 14 }),
        leftUpperArm: shoulder('left', { flex: 66, abd: 6 }),
        rightUpperArm: shoulder('right', { flex: 66, abd: 6 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.18, 1.35],
    },
  },
  timeline: [
    { at: 'start', pose: 'inicio', ease: 'smooth' },
    { at: 0.34, pose: 'medio', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
    { at: 0.78, pose: 'medio', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    { at: 'end', pose: 'inicio', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('left', s) }),
      pole: (s) => resolveKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveFootTarget('right', s) }),
      pole: (s) => resolveKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
    },
    {
      chain: 'leftArm',
      target: { kind: 'grip', equipment: 'barra', grip: 'left' },
      pole: { relativeTo: 'upperChest', offset: [0.24, -0.25, -0.25] },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'barra', grip: 'right' },
      pole: { relativeTo: 'upperChest', offset: [-0.24, -0.25, -0.25] },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'isquios',
      side: 'both',
      level: { eccentric: 0.9, bottomHold: 1.0, concentric: 0.92, topHold: 0.18 },
    },
    {
      region: 'gluteos',
      side: 'both',
      level: { eccentric: 0.72, bottomHold: 0.88, concentric: 1.0, topHold: 0.22 },
    },
    {
      region: 'lumbar',
      side: 'both',
      level: { eccentric: 0.65, bottomHold: 0.78, concentric: 0.72, topHold: 0.25 },
    },
    {
      region: 'dorsales',
      side: 'both',
      level: 0.45,
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: 0.42,
    },
  ],
  angles: [
    {
      id: 'cadera',
      label: 'Flexión de cadera',
      measure: 'hipFlexion',
      side: 'left',
      target: { pose: 'abajo', min: 70, max: 95 },
    },
    {
      id: 'rodilla',
      label: 'Flexión de rodilla',
      measure: 'kneeFlexion',
      side: 'left',
      target: { pose: 'all', min: 15, max: 30 },
    },
    {
      id: 'columna',
      label: 'Flexión columna',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -10, max: 15 },
    },
  ],
  faults: [
    {
      id: 'espalda_redondeada',
      regions: ['lumbar', 'dorsales'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.895, -0.18],
            rotation: [40, 0, 0],
          },
          bones: {
            ...spine({ flex: 38 }),
          },
        },
      },
    },
    {
      id: 'barra_alejada',
      regions: ['lumbar', 'isquios'],
      amount: 1,
      overrides: {
        abajo: {
          root: {
            position: [0, 0.895, -0.2],
            rotation: [56, 0, 0],
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.05, 1.08, 2.35],
      target: [0, 0.82, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.92, 3.15],
        target: [0, 0.82, 0],
        fov: 36,
      },
      lateral: {
        position: [3.15, 0.92, 0],
        target: [0, 0.82, 0],
        fov: 36,
      },
    },
  },
  checks: [
    // rodilla 15–30° constante (±8°)
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'all', min: 15, max: 30 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 15, max: 30 },
    // abajo: cadera 70–95°
    { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'abajo', min: 70, max: 95 },
    { kind: 'angle', measure: 'hipFlexion', side: 'right', at: 'abajo', min: 70, max: 95 },
    // columna neutra (<= 15°)
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 15 },
    // pies fijos (<= 1 cm)
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
    // barra nivelada (±1 cm) y agarre adherido
    { kind: 'level', equipment: 'barra', maxDeltaCm: 1 },
    { kind: 'gripAttached', side: 'left', equipment: 'barra', grip: 'left', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'barra', grip: 'right', maxCm: 2.5 },
    // barra a <= 5 cm de la superficie anterior de las piernas
    {
      kind: 'custom',
      name: 'barra_pegada_piernas',
      fn: (sample) => {
        const clearanceCm = measureBarToLegsClearanceCm(sample);
        return clearanceCm <= 5
          ? null
          : `Barra separada ${clearanceCm.toFixed(2)} cm > 5.00 cm de las piernas.`;
      },
    },
    // abajo: barra bajo rodillas / media tibia
    {
      kind: 'custom',
      name: 'barra_bajo_rodillas_abajo',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const bar = frame.equipment.barra;
        if (!bar) return 'Falta la barra.';
        const kneeY = frame.boneWorldPositions.leftLowerLeg[1];
        const ankleY = frame.boneWorldPositions.leftFoot[1];
        if (bar.position[1] >= kneeY) {
          return `Abajo la barra (${bar.position[1].toFixed(3)} m) debe bajar por debajo de la rodilla (${kneeY.toFixed(3)} m).`;
        }
        if (bar.position[1] < ankleY + 0.12) {
          return `Abajo la barra (${bar.position[1].toFixed(3)} m) baja demasiado cerca del tobillo (${ankleY.toFixed(3)} m).`;
        }
        return null;
      },
    },
  ],
  voice: {
    repStart: 'Cadera atrás con espalda plana y barra pegada',
    eccentricEnd: 'Siente el estiramiento en isquiotibiales',
    concentricStart: 'Sube apretando glúteos',
  },
};
