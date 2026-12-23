import {
  clavicle,
  lowerArm,
  neck,
  shoulder,
  spine,
  wrist,
  type ExerciseDefinition,
  type Side,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { getSkeletonMetrics, measureSegmentAngleToAxisDeg } from './_helpers';

const MAT_THICKNESS = 0.012;

function resolveSupineFootTarget(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.25, m.restAnkleY + MAT_THICKNESS, 0.54 * m.hipHeight];
}

function resolveSupineKneePole(side: Side, s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const sign = side === 'left' ? 1 : -1;
  return [sign * m.hipHalfWidth * 1.28, 1.15 * m.hipHeight, 0.36 * m.hipHeight];
}

/**
 * 06. Press de Pecho en Suelo (Floor Press) — `T8.2` (`requirements.md` §9, `P-028`).
 */
export const floorPressDefinition: ExerciseDefinition = {
  id: 'floor_press',
  category: 'torso',
  contexts: ['F'],
  environment: 'casa',
  equipment: [
    {
      id: 'colchoneta',
      type: 'mat',
      params: { width: 0.9, length: 1.9, thickness: MAT_THICKNESS },
      driver: { kind: 'static', position: [0, 0, -0.05] },
    },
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
        plateRadius: 0.056,
        plateThickness: 0.034,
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
    eccentric: 2.5,
    bottomHold: 0.6,
    concentric: 1.2,
    topHold: 0.5,
    startAt: 'top',
  },
  poses: {
    arriba: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: 0, prot: 4 }),
        rightShoulder: clavicle('right', { elev: 0, prot: 4 }),
        // Brazos verticales sobre los hombros con codo 160–178° (flexión ~10°)
        leftUpperArm: shoulder('left', { flex: 86, abd: 6, rot: 0 }),
        rightUpperArm: shoulder('right', { flex: 86, abd: 6, rot: 0 }),
        leftLowerArm: lowerArm('left', { flex: 10, pron: 70 }),
        rightLowerArm: lowerArm('right', { flex: 10, pron: 70 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
    },
    abajo: {
      root: {
        position: [0, 0.12, 0],
        rotation: [-90, 0, 0],
      },
      bones: {
        ...spine({ flex: 0 }),
        neck: neck({ flex: 8 }),
        head: neck({ flex: 4 }),
        leftShoulder: clavicle('left', { elev: -2, prot: -6 }),
        rightShoulder: clavicle('right', { elev: -2, prot: -6 }),
        // Codos apoyados en la colchoneta con abducción de hombro ~45° (30–60°) y antebrazo vertical
        leftUpperArm: shoulder('left', { flex: -2, abd: 46, rot: 4 }),
        rightUpperArm: shoulder('right', { flex: -2, abd: 46, rot: 4 }),
        leftLowerArm: lowerArm('left', { flex: 88, pron: 70 }),
        rightLowerArm: lowerArm('right', { flex: 88, pron: 70 }),
        leftHand: wrist('left', { flex: 0, dev: 0 }),
        rightHand: wrist('right', { flex: 0, dev: 0 }),
      },
      hands: {
        left: 'agarre_cilindro',
        right: 'agarre_cilindro',
      },
    },
  },
  timeline: [
    { at: 'start', pose: 'arriba', ease: 'smooth' },
    { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
    { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
    { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
    { at: 'end', pose: 'arriba', ease: 'linear' },
  ],
  ik: [
    {
      chain: 'leftLeg',
      target: (s) => ({ kind: 'world', position: resolveSupineFootTarget('left', s) }),
      pole: (s) => resolveSupineKneePole('left', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: 0,
    },
    {
      chain: 'rightLeg',
      target: (s) => ({ kind: 'world', position: resolveSupineFootTarget('right', s) }),
      pole: (s) => resolveSupineKneePole('right', s),
      alignEnd: 'ground',
      headingHint: [0, 0, 1],
      groundYAtToes: MAT_THICKNESS,
      heelLiftDeg: 0,
    },
  ],
  muscles: [
    {
      region: 'pectoral',
      side: 'both',
      level: { eccentric: 0.78, bottomHold: 0.92, concentric: 1.0, topHold: 0.25 },
    },
    {
      region: 'triceps',
      side: 'both',
      level: { eccentric: 0.62, bottomHold: 0.72, concentric: 0.96, topHold: 0.35 },
    },
    {
      region: 'deltoideAnterior',
      side: 'both',
      level: { eccentric: 0.65, bottomHold: 0.75, concentric: 0.85, topHold: 0.25 },
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.3,
    },
  ],
  angles: [
    {
      id: 'abduccion_hombro',
      label: 'Abducción hombro',
      measure: 'shoulderAbduction',
      side: 'left',
      target: { pose: 'abajo', min: 30, max: 60 },
    },
    {
      id: 'codo_arriba',
      label: 'Extensión codo',
      measure: 'elbowExtensionAngle',
      side: 'left',
      target: { pose: 'arriba', min: 160, max: 178 },
    },
  ],
  faults: [
    {
      id: 'codos_abiertos_90',
      regions: ['deltoideAnterior', 'pectoral'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            leftUpperArm: shoulder('left', { flex: -10, abd: 88, rot: 4 }),
            rightUpperArm: shoulder('right', { flex: -10, abd: 88, rot: 4 }),
            leftLowerArm: lowerArm('left', { flex: 96, pron: 70 }),
            rightLowerArm: lowerArm('right', { flex: 96, pron: 70 }),
          },
        },
      },
    },
    {
      id: 'rebote_codo_suelo',
      regions: ['triceps', 'deltoideAnterior'],
      amount: 1,
      overrides: {
        abajo: {
          bones: {
            leftUpperArm: shoulder('left', { flex: -32, abd: 48, rot: 12 }),
            rightUpperArm: shoulder('right', { flex: -32, abd: 48, rot: 12 }),
            leftLowerArm: lowerArm('left', { flex: 118, pron: 70 }),
            rightLowerArm: lowerArm('right', { flex: 118, pron: 70 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [1.85, 1.02, 1.75],
      target: [0, 0.34, -0.15],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.88, 2.55],
        target: [0, 0.34, -0.15],
        fov: 36,
      },
      lateral: {
        position: [2.65, 0.65, -0.15],
        target: [0, 0.34, -0.15],
        fov: 36,
      },
    },
  },
  checks: [
    // abajo: abducción hombro 30–60°
    { kind: 'angle', measure: 'shoulderAbduction', side: 'left', at: 'abajo', min: 30, max: 60 },
    { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'abajo', min: 30, max: 60 },
    // arriba: extensión codo 160–178°
    {
      kind: 'angle',
      measure: 'elbowExtensionAngle',
      side: 'left',
      at: 'arriba',
      min: 160,
      max: 178,
    },
    {
      kind: 'angle',
      measure: 'elbowExtensionAngle',
      side: 'right',
      at: 'arriba',
      min: 160,
      max: 178,
    },
    // cabeza, escápulas, glúteos y pies fijos en la colchoneta
    { kind: 'contactFixed', bone: 'head', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'upperChest', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'hips', maxSlideCm: 1.5 },
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    // agarre adherido a ambas mancuernas
    {
      kind: 'gripAttached',
      side: 'left',
      equipment: 'mancuerna_izq',
      grip: 'center',
      maxCm: 2.5,
    },
    {
      kind: 'gripAttached',
      side: 'right',
      equipment: 'mancuerna_der',
      grip: 'center',
      maxCm: 2.5,
    },
    // abajo: codos apoyan suavemente en la colchoneta sin hundirse ni flotar alto
    {
      kind: 'custom',
      name: 'codos_apoyan_colchoneta_abajo',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const elbLY = frame.boneWorldPositions.leftLowerArm[1];
        const elbRY = frame.boneWorldPositions.rightLowerArm[1];
        const minY = Math.min(elbLY, elbRY);
        const maxY = Math.max(elbLY, elbRY);
        if (minY < MAT_THICKNESS + 0.032) {
          return `Codo se hunde contra la colchoneta (${(minY * 100).toFixed(1)} cm < ${((MAT_THICKNESS + 0.032) * 100).toFixed(1)} cm).`;
        }
        if (maxY > MAT_THICKNESS + 0.105) {
          return `Codo queda demasiado separado de la colchoneta (${(maxY * 100).toFixed(1)} cm).`;
        }
        return null;
      },
    },
    // abajo: antebrazo vertical ±15°
    {
      kind: 'custom',
      name: 'antebrazo_vertical_abajo',
      fn: ({ frame }) => {
        if (frame.poseA !== 'abajo' || frame.poseB !== 'abajo') return null;
        const tiltL = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.leftLowerArm,
          frame.boneWorldPositions.leftHand,
          [0, 1, 0],
        );
        const tiltR = measureSegmentAngleToAxisDeg(
          frame.boneWorldPositions.rightLowerArm,
          frame.boneWorldPositions.rightHand,
          [0, 1, 0],
        );
        const worst = Math.max(tiltL, tiltR);
        return worst <= 15
          ? null
          : `Antebrazo inclinado ${worst.toFixed(1)}° > 15° respecto a la vertical abajo.`;
      },
    },
    // arriba: mancuernas sobre hombros (<= 10 cm en plano horizontal XZ)
    {
      kind: 'custom',
      name: 'mancuernas_sobre_hombros_arriba',
      fn: ({ frame }) => {
        if (frame.poseA !== 'arriba' || frame.poseB !== 'arriba') return null;
        const dbL = frame.equipment.mancuerna_izq;
        const dbR = frame.equipment.mancuerna_der;
        if (!dbL || !dbR) return 'Faltan mancuernas.';
        const shL = frame.boneWorldPositions.leftUpperArm;
        const shR = frame.boneWorldPositions.rightUpperArm;
        const dL = Math.hypot(dbL.position[0] - shL[0], dbL.position[2] - shL[2]) * 100;
        const dR = Math.hypot(dbR.position[0] - shR[0], dbR.position[2] - shR[2]) * 100;
        const worst = Math.max(dL, dR);
        return worst <= 10
          ? null
          : `Mancuernas desplazadas ${worst.toFixed(1)} cm > 10 cm sobre los hombros arriba.`;
      },
    },
  ],
  voice: {
    repStart: 'Baja los codos a cuarenta y cinco grados',
    eccentricEnd: 'Pausa breve en la colchoneta sin rebotar',
    concentricStart: 'Empuja firme hacia el techo',
  },
};
