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
  const footZ = (0.045 + (m.restAnkleY / m.hipHeight - 0.092) * 2.5) * m.hipHeight;
  return [sign * m.hipHalfWidth * 1.15, m.restAnkleY, footZ];
}

function resolveKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.18, 0.52 * m.hipHeight, 0.72 * m.hipHeight];
}

function measureDumbbellsToLegsClearanceCm({ frame }: FrameSample): number {
  const dbL = frame.equipment.mancuerna_izq;
  const dbR = frame.equipment.mancuerna_der;
  if (!dbL || !dbR) return 999;

  const dL = Math.min(
    distancePointToSegmentCm(
      dbL.position,
      frame.boneWorldPositions.leftUpperLeg,
      frame.boneWorldPositions.leftLowerLeg,
    ),
    distancePointToSegmentCm(
      dbL.position,
      frame.boneWorldPositions.leftLowerLeg,
      frame.boneWorldPositions.leftFoot,
    ),
  );
  const dR = Math.min(
    distancePointToSegmentCm(
      dbR.position,
      frame.boneWorldPositions.rightUpperLeg,
      frame.boneWorldPositions.rightLowerLeg,
    ),
    distancePointToSegmentCm(
      dbR.position,
      frame.boneWorldPositions.rightLowerLeg,
      frame.boneWorldPositions.rightFoot,
    ),
  );
  // Descontar radio lateral/anterior del muslo/pierna (~7.5 cm) y radio de mancuerna (~5 cm)
  return Math.max(0, Math.max(dL, dR) - 12.5);
}

/**
 * 35. Peso Muerto Rumano con Mancuernas — `T8.1` (Viernes Full Body, `P-075`).
 */
export const pesoMuertoRumanoMancuernasDefinition: ExerciseDefinition = {
  id: 'peso_muerto_rumano_mancuernas',
  category: 'pierna',
  contexts: ['F'],
  environment: 'casa',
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
            position: [0.195, 0.948, 0.02],
            rotation: [84, 0, 0],
          },
          medio: {
            position: [0.195, 0.815, 0.05],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [0.19, 0.566, 0.09],
            rotation: [90, 0, 0],
          },
        },
        faultKeys: {
          mancuernas_alejadas: {
            medio: {
              position: [0.225, 0.785, 0.18],
              rotation: [90, 0, 0],
            },
            abajo: {
              position: [0.225, 0.515, 0.285],
              rotation: [90, 0, 0],
            },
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
            position: [-0.195, 0.948, 0.02],
            rotation: [84, 0, 0],
          },
          medio: {
            position: [-0.195, 0.815, 0.05],
            rotation: [90, 0, 0],
          },
          abajo: {
            position: [-0.19, 0.566, 0.09],
            rotation: [90, 0, 0],
          },
        },
        faultKeys: {
          mancuernas_alejadas: {
            medio: {
              position: [-0.225, 0.785, 0.18],
              rotation: [90, 0, 0],
            },
            abajo: {
              position: [-0.225, 0.515, 0.285],
              rotation: [90, 0, 0],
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
        leftUpperArm: shoulder('left', { flex: 4, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 4, abd: 8 }),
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
        leftUpperArm: shoulder('left', { flex: 44, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 44, abd: 8 }),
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
        leftUpperArm: shoulder('left', { flex: 66, abd: 8 }),
        rightUpperArm: shoulder('right', { flex: 66, abd: 8 }),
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
      target: { kind: 'grip', equipment: 'mancuerna_izq', grip: 'gripLeft' },
      pole: { relativeTo: 'upperChest', offset: [0.28, -0.25, -0.24] },
      alignEnd: 'grip',
    },
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'mancuerna_der', grip: 'gripRight' },
      pole: { relativeTo: 'upperChest', offset: [-0.28, -0.25, -0.24] },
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
      level: { eccentric: 0.62, bottomHold: 0.74, concentric: 0.68, topHold: 0.22 },
    },
    {
      region: 'antebrazo',
      side: 'both',
      level: 0.45,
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
      id: 'mancuernas_alejadas',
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
    { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'all', min: 15, max: 30 },
    { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'all', min: 15, max: 30 },
    { kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'abajo', min: 70, max: 95 },
    { kind: 'angle', measure: 'hipFlexion', side: 'right', at: 'abajo', min: 70, max: 95 },
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 15 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'leftToes', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightToes', maxSlideCm: 1 },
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
    {
      kind: 'custom',
      name: 'mancuernas_pegadas_piernas',
      fn: (sample) => {
        const clearanceCm = measureDumbbellsToLegsClearanceCm(sample);
        return clearanceCm <= 8
          ? null
          : `Mancuernas alejadas ${clearanceCm.toFixed(2)} cm > 8.00 cm de las piernas.`;
      },
    },
    {
      kind: 'custom',
      name: 'mancuernas_simetricas_altura',
      fn: ({ frame }) => {
        const dbL = frame.equipment.mancuerna_izq;
        const dbR = frame.equipment.mancuerna_der;
        if (!dbL || !dbR) return 'Faltan las mancuernas.';
        const diffCm = Math.abs(dbL.position[1] - dbR.position[1]) * 100;
        return diffCm <= 2 ? null : `Desnivel entre mancuernas ${diffCm.toFixed(2)} cm > 2.00 cm.`;
      },
    },
    {
      kind: 'custom',
      name: 'mancuernas_bajo_rodillas_abajo',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const dbL = frame.equipment.mancuerna_izq;
        if (!dbL) return 'Falta la mancuerna izquierda.';
        const kneeY = frame.boneWorldPositions.leftLowerLeg[1];
        return dbL.position[1] < kneeY
          ? null
          : `Abajo las mancuernas (${dbL.position[1].toFixed(3)} m) deben descender bajo la rodilla (${kneeY.toFixed(3)} m).`;
      },
    },
  ],
  voice: {
    repStart: 'Empuja la cadera atrás con mancuernas pegadas a los muslos',
    eccentricEnd: 'Pausa breve abajo',
    concentricStart: 'Sube apretando glúteos',
  },
};
