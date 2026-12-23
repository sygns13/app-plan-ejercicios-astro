import {
  clavicle,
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

function resolveStandingFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, m.restAnkleY, 0.02 * m.hipHeight];
}

function resolveStandingKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.28, 0.52 * m.hipHeight, 0.75 * m.hipHeight];
}

/**
 * 08. Press Militar de Pie con 2 Mancuernas — `T8.2` (`requirements.md` §9, `P-030`).
 */
export const pressMilitarDefinition: ExerciseDefinition = {
  id: 'press_militar',
  category: 'torso',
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
    eccentric: 2.4,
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
        ...spine({ flex: 2 }),
        leftShoulder: clavicle('left', { elev: 2, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 2, prot: 4 }),
        // Codos ligeramente adelantados (~30°, plano escapular) con mancuernas a altura de hombros
        leftUpperArm: shoulder('left', { flex: 26, abd: 34, rot: 22 }),
        rightUpperArm: shoulder('right', { flex: 26, abd: 34, rot: 22 }),
        leftLowerArm: lowerArm('left', { flex: 122, pron: 60 }),
        rightLowerArm: lowerArm('right', { flex: 122, pron: 60 }),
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
        // Ritmo escapulohumeral natural sin encoger el cuello
        leftShoulder: clavicle('left', { elev: 12, prot: 0 }),
        rightShoulder: clavicle('right', { elev: 12, prot: 0 }),
        // Brazos verticales alineados con las orejas y la línea media del pie, codo 165–180° (flex ~8°)
        leftUpperArm: shoulder('left', { flex: 168, abd: 8, rot: 14 }),
        rightUpperArm: shoulder('right', { flex: 168, abd: 8, rot: 14 }),
        leftLowerArm: lowerArm('left', { flex: 8, pron: 65 }),
        rightLowerArm: lowerArm('right', { flex: 8, pron: 65 }),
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
      target: (s) => ({ kind: 'world', position: resolveStandingFootTarget('left', s) }),
      pole: (s) => resolveStandingKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveStandingFootTarget('right', s) }),
      pole: (s) => resolveStandingKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      heelLiftDeg: 0,
    },
  ],
  muscles: [
    {
      region: 'deltoideAnterior',
      side: 'both',
      level: { concentric: 1.0, topHold: 0.92, eccentric: 0.78, bottomHold: 0.35 },
    },
    {
      region: 'deltoideLateral',
      side: 'both',
      level: { concentric: 0.85, topHold: 0.82, eccentric: 0.68, bottomHold: 0.3 },
    },
    {
      region: 'triceps',
      side: 'both',
      level: { concentric: 0.92, topHold: 0.88, eccentric: 0.62, bottomHold: 0.2 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.62,
    },
    {
      region: 'gluteos',
      side: 'both',
      level: 0.45,
    },
  ],
  angles: [
    {
      id: 'codo_arriba',
      label: 'Extensión codo',
      measure: 'elbowExtensionAngle',
      side: 'left',
      target: { pose: 'arriba', min: 165, max: 180 },
    },
    {
      id: 'columna',
      label: 'Extensión lumbar',
      measure: 'spineFlexionSum',
      target: { pose: 'all', min: -10, max: 12 },
    },
  ],
  faults: [
    {
      id: 'arqueo_lumbar',
      regions: ['lumbar', 'abdomen'],
      amount: 1,
      overrides: {
        arriba: {
          root: {
            position: [0, 0.985, 0.04],
            rotation: [-8, 0, 0],
          },
          bones: {
            ...spine({ flex: -24 }),
          },
        },
      },
    },
    {
      id: 'empuje_adelante',
      regions: ['deltoideAnterior', 'lumbar'],
      amount: 1,
      overrides: {
        arriba: {
          bones: {
            leftUpperArm: shoulder('left', { flex: 136, abd: 10, rot: 14 }),
            rightUpperArm: shoulder('right', { flex: 136, abd: 10, rot: 14 }),
            leftLowerArm: lowerArm('left', { flex: 12, pron: 65 }),
            rightLowerArm: lowerArm('right', { flex: 12, pron: 65 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [2.15, 1.25, 2.75],
      target: [0, 1.05, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 1.15, 3.6],
        target: [0, 1.05, 0],
        fov: 36,
      },
      lateral: {
        position: [3.6, 1.15, 0],
        target: [0, 1.05, 0],
        fov: 36,
      },
    },
  },
  checks: [
    // arriba: codo 165–180°
    {
      kind: 'angle',
      measure: 'elbowExtensionAngle',
      side: 'left',
      at: 'arriba',
      min: 165,
      max: 180,
    },
    {
      kind: 'angle',
      measure: 'elbowExtensionAngle',
      side: 'right',
      at: 'arriba',
      min: 165,
      max: 180,
    },
    // extensión lumbar <= 10° (spineFlexionSum >= -10)
    { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -10, max: 12 },
    // pies fijos
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // agarre adherido
    { kind: 'gripAttached', side: 'left', equipment: 'mancuerna_izq', grip: 'center', maxCm: 2.5 },
    { kind: 'gripAttached', side: 'right', equipment: 'mancuerna_der', grip: 'center', maxCm: 2.5 },
    // arriba: mancuernas sobre la línea media del pie (±5 cm en Z)
    {
      kind: 'custom',
      name: 'mancuernas_sobre_mediopie_arriba',
      fn: ({ frame }) => {
        if (frame.poseA !== 'arriba' || frame.poseB !== 'arriba') return null;
        const dbL = frame.equipment.mancuerna_izq;
        const dbR = frame.equipment.mancuerna_der;
        if (!dbL || !dbR) return 'Faltan mancuernas.';
        const midfootZ =
          (frame.boneWorldPositions.leftFoot[2] + frame.boneWorldPositions.leftToes[2]) * 0.5;
        const dzL = Math.abs(dbL.position[2] - midfootZ) * 100;
        const dzR = Math.abs(dbR.position[2] - midfootZ) * 100;
        const worst = Math.max(dzL, dzR);
        return worst <= 5
          ? null
          : `Mancuernas desplazadas ${worst.toFixed(2)} cm > 5.00 cm respecto a la línea media del pie arriba.`;
      },
    },
    // abajo: mancuernas a altura de hombros (±12 cm)
    {
      kind: 'custom',
      name: 'mancuernas_altura_hombros_abajo',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const dbL = frame.equipment.mancuerna_izq;
        const dbR = frame.equipment.mancuerna_der;
        if (!dbL || !dbR) return 'Faltan mancuernas.';
        const shY =
          (frame.boneWorldPositions.leftUpperArm[1] + frame.boneWorldPositions.rightUpperArm[1]) *
          0.5;
        const dy = Math.max(Math.abs(dbL.position[1] - shY), Math.abs(dbR.position[1] - shY)) * 100;
        return dy <= 12
          ? null
          : `Abajo las mancuernas se alejan ${dy.toFixed(1)} cm > 12 cm de la altura de los hombros.`;
      },
    },
  ],
  voice: {
    repStart: 'Aprieta abdomen y empuja recto sobre las orejas',
    concentricEnd: 'Extiende arriba sin arquear la espalda',
    eccentricEnd: 'Baja controlado hasta los hombros',
  },
};
