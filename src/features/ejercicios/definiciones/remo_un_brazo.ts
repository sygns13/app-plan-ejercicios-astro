import {
  clavicle,
  degToRad,
  invertQuat,
  rotateVec3ByQuat,
  shoulder,
  spine,
  subVec3,
  type ExerciseDefinition,
  type SolveState,
  type Vec3,
} from '@/features/motor3d/core';
import { distancePointToSegmentCm, getSkeletonMetrics } from './_helpers';

const BACK_HEEL_LIFT_DEG = 28;

function resolveFrontFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [m.hipHalfWidth * 1.32, m.restAnkleY, 0.34 * m.hipHeight];
}

function resolveBackFootTarget(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  const toesDef = s.skeleton?.bones.rightToes;
  const offY = toesDef?.localOffset[1] ?? -0.06;
  const offZ = toesDef?.localOffset[2] ?? 0.13;
  const radius = toesDef?.radius ?? 0.022;
  const rad = degToRad(BACK_HEEL_LIFT_DEG);
  const ankleY = -offY * Math.cos(rad) + offZ * Math.sin(rad) + radius;
  return [-m.hipHalfWidth * 1.32, ankleY, -0.26 * m.hipHeight];
}

function resolveFrontKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [m.hipHalfWidth * 1.35, 0.52 * m.hipHeight, 0.9 * m.hipHeight];
}

function resolveBackKneePole(s: SolveState): Vec3 {
  const m = getSkeletonMetrics(s);
  return [-m.hipHalfWidth * 1.35, 0.45 * m.hipHeight, 0.45 * m.hipHeight];
}

/**
 * 11. Remo a Un Brazo sin Banco (con 1 Mancuerna, alterna lados)
 * — `T8.2` (`requirements.md` §9, `P-033`).
 */
export const remoUnBrazoDefinition: ExerciseDefinition = {
  id: 'remo_un_brazo',
  category: 'torso',
  contexts: ['F'],
  environment: 'casa',
  alternateSides: true,
  equipment: [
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
          abajo: {
            position: [-0.21, 0.72, 0.2],
            rotation: [90, 0, 0],
          },
          arriba: {
            position: [-0.195, 0.92, -0.025],
            rotation: [90, 0, 0],
          },
        },
      },
    },
  ],
  tempo: {
    kind: 'reps',
    concentric: 1.1,
    topHold: 0.8,
    eccentric: 2.2,
    bottomHold: 0.4,
    startAt: 'bottom',
  },
  poses: {
    abajo: {
      root: {
        position: [0, 0.895, -0.02],
        rotation: [36, 0, 0],
      },
      bones: {
        ...spine({ flex: 8 }),
        leftShoulder: clavicle('left', { elev: -4, prot: 6 }),
        rightShoulder: clavicle('right', { elev: -4, prot: 8 }),
        leftUpperArm: shoulder('left', { flex: 44, abd: 12 }),
        rightUpperArm: shoulder('right', { flex: 48, abd: 10 }),
      },
      hands: {
        left: 'plana',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.35, 1.45],
    },
    arriba: {
      root: {
        position: [0, 0.895, -0.02],
        rotation: [36, 0, 0],
      },
      bones: {
        ...spine({ flex: 8 }),
        leftShoulder: clavicle('left', { elev: -4, prot: 6 }),
        rightShoulder: clavicle('right', { elev: -4, prot: -12 }),
        leftUpperArm: shoulder('left', { flex: 44, abd: 12 }),
        rightUpperArm: shoulder('right', { flex: -26, abd: 18 }),
      },
      hands: {
        left: 'plana',
        right: 'agarre_cilindro',
      },
      gaze: [0, 0.35, 1.45],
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
      heelLiftDeg: BACK_HEEL_LIFT_DEG,
    },
    // Mano libre firmemente apoyada sobre el muslo delantero
    {
      chain: 'leftArm',
      target: { kind: 'bone', bone: 'leftUpperLeg', offset: [0.02, -0.17, 0.085] },
      pole: { relativeTo: 'upperChest', offset: [0.34, -0.18, -0.2] },
      alignEnd: 'surface',
      surfaceNormal: [0, 0.9, 0.44],
      fingerDirectionHint: [0, -0.44, 0.9],
    },
    // Brazo de trabajo remando con el codo pegado al costado
    {
      chain: 'rightArm',
      target: { kind: 'grip', equipment: 'mancuerna_der', grip: 'gripRight' },
      pole: { relativeTo: 'upperChest', offset: [-0.14, -0.35, -0.52] },
      alignEnd: 'grip',
    },
  ],
  muscles: [
    {
      region: 'dorsales',
      side: 'right',
      level: { concentric: 0.96, topHold: 1.0, eccentric: 0.8, bottomHold: 0.2 },
    },
    {
      region: 'trapecioRomboides',
      side: 'right',
      level: { concentric: 0.86, topHold: 0.95, eccentric: 0.68, bottomHold: 0.16 },
    },
    {
      region: 'biceps',
      side: 'right',
      level: { concentric: 0.66, topHold: 0.72, eccentric: 0.54, bottomHold: 0.14 },
    },
    {
      region: 'oblicuos',
      side: 'both',
      level: 0.62,
    },
    {
      region: 'abdomen',
      side: 'both',
      level: 0.58,
    },
    {
      region: 'lumbar',
      side: 'both',
      level: 0.45,
    },
  ],
  angles: [
    {
      id: 'tronco',
      label: 'Inclinación tronco',
      measure: 'trunkFromVertical',
      target: { pose: 'all', min: 30, max: 65 },
    },
    {
      id: 'rotacion_tronco',
      label: 'Rotación tronco',
      measure: 'trunkRotation',
      target: { pose: 'all', min: 0, max: 15 },
    },
    {
      id: 'codo_pegado',
      label: 'Abducción brazo',
      measure: 'shoulderAbduction',
      side: 'right',
      target: { pose: 'all', min: -10, max: 30 },
    },
  ],
  faults: [
    {
      id: 'rotacion_tronco',
      regions: ['oblicuos', 'lumbar'],
      amount: 1,
      overrides: {
        arriba: {
          bones: {
            ...spine({ flex: 8, rot: -26 }),
          },
        },
      },
    },
  ],
  camera: {
    default: {
      position: [-2.15, 1.05, 2.3],
      target: [0, 0.8, 0],
      fov: 36,
    },
    presets: {
      frontal: {
        position: [0, 0.92, 3.15],
        target: [0, 0.8, 0],
        fov: 36,
      },
      lateral: {
        position: [-3.15, 0.92, 0],
        target: [0, 0.8, 0],
        fov: 36,
      },
    },
  },
  checks: [
    // tronco >= 30° inclinado
    { kind: 'angle', measure: 'trunkFromVertical', at: 'all', min: 30, max: 65 },
    // rotación de tronco <= 15°
    { kind: 'angle', measure: 'trunkRotation', at: 'all', min: 0, max: 15 },
    // codo pegado (abducción <= 30°)
    { kind: 'angle', measure: 'shoulderAbduction', side: 'right', at: 'all', min: -15, max: 30 },
    // pies fijos y agarre adherido
    { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1 },
    { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1 },
    {
      kind: 'gripAttached',
      side: 'right',
      equipment: 'mancuerna_der',
      grip: 'gripRight',
      maxCm: 2.5,
    },
    // mano libre apoyada en el muslo delantero (<= 11 cm al eje del fémur = contacto superficial)
    {
      kind: 'custom',
      name: 'mano_libre_apoyada_muslo',
      fn: ({ frame }) => {
        const freeHand = frame.mirrored ? 'rightHand' : 'leftHand';
        const thighTop = frame.mirrored ? 'rightUpperLeg' : 'leftUpperLeg';
        const thighEnd = frame.mirrored ? 'rightLowerLeg' : 'leftLowerLeg';
        const distCm = distancePointToSegmentCm(
          frame.boneWorldPositions[freeHand],
          frame.boneWorldPositions[thighTop],
          frame.boneWorldPositions[thighEnd],
        );
        return distCm <= 12
          ? null
          : `Mano libre separada ${distCm.toFixed(1)} cm > 12 cm del muslo delantero.`;
      },
    },
    // arriba: codo del brazo de trabajo pasa la línea posterior del torso
    {
      kind: 'custom',
      name: 'codo_pasa_linea_torso_arriba',
      fn: ({ frame }) => {
        if (frame.poseA !== 'arriba' || frame.poseB !== 'arriba') return null;
        const elbowBone = frame.mirrored ? 'leftLowerArm' : 'rightLowerArm';
        const relWorld = subVec3(
          frame.boneWorldPositions[elbowBone],
          frame.boneWorldPositions.chest,
        );
        const relTorso = rotateVec3ByQuat(relWorld, invertQuat(frame.boneWorldQuaternions.chest));
        // En marco del torso +Z es anterior (pecho), -Z es posterior (espalda)
        return relTorso[2] <= -0.02
          ? null
          : `Arriba el codo (Z_torso = ${(relTorso[2] * 100).toFixed(1)} cm) no supera la línea del torso.`;
      },
    },
  ],
  voice: {
    repStart: 'Apoya la mano en el muslo y jala el codo hacia tu cadera',
    concentricEnd: 'Pausa breve sin girar los hombros',
    eccentricEnd: 'Baja controlado manteniendo la espalda plana',
  },
};
