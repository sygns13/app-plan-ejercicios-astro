import { describe, expect, it } from 'vitest';
import rawSkeleton from '@/features/motor3d/skeletons/prueba.json';
import {
  MUSCLE_CHANNEL_COUNT,
  MUSCLE_REGIONS,
  MUSCLE_REGION_LABELS,
  getMuscleChannelIndex,
  hip,
  knee,
  shoulder,
  solveExerciseFrame,
  spine,
  validateExerciseBiomechanics,
  type ExerciseDefinition,
  type SkeletonDefinition,
} from '@/features/motor3d/core';

const SKELETON = rawSkeleton as unknown as SkeletonDefinition;

function buildGobletSquatTestExercise(): ExerciseDefinition {
  return {
    id: 'sentadilla_copa',
    category: 'pierna',
    contexts: ['F'],
    environment: 'casa',
    equipment: [
      {
        id: 'mancuerna',
        type: 'dumbbell',
        params: { handleDiameter: 0.032, handleLength: 0.14 },
        driver: {
          kind: 'attach',
          to: 'chest',
          offset: [0, 0.06, 0.17],
        },
      },
    ],
    tempo: {
      kind: 'reps',
      eccentric: 2.0,
      bottomHold: 0.8,
      concentric: 1.0,
      topHold: 0.4,
      startAt: 'top',
    },
    poses: {
      inicio: {
        root: { position: [0, 0.97, 0] },
        bones: {
          ...spine({ flex: 4 }),
          leftUpperArm: shoulder('left', { flex: 32, abd: -12 }),
          rightUpperArm: shoulder('right', { flex: 32, abd: -12 }),
        },
        hands: { left: 'copa', right: 'copa' },
        gaze: 'forward',
      },
      abajo: {
        root: { position: [0, 0.58, -0.19] },
        bones: {
          ...spine({ flex: 22 }),
          leftUpperArm: shoulder('left', { flex: 40, abd: -14 }),
          rightUpperArm: shoulder('right', { flex: 40, abd: -14 }),
        },
        hands: { left: 'copa', right: 'copa' },
        gaze: 'forward',
      },
    },
    timeline: [
      { at: 'start', pose: 'inicio', ease: 'smooth' },
      { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
      { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
      { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    ],
    ik: [
      {
        chain: 'leftLeg',
        target: { kind: 'world', position: [0.17, 0.07, 0.08] },
        pole: [0.34, 0.45, 0.85],
        alignEnd: 'ground',
      },
      {
        chain: 'rightLeg',
        target: { kind: 'world', position: [-0.17, 0.07, 0.08] },
        pole: [-0.34, 0.45, 0.85],
        alignEnd: 'ground',
      },
      {
        chain: 'leftArm',
        target: { kind: 'grip', equipment: 'mancuerna', grip: 'cupLeft' },
        pole: { relativeTo: 'hips', offset: [0.18, 0.05, 0.28] },
      },
      {
        chain: 'rightArm',
        target: { kind: 'grip', equipment: 'mancuerna', grip: 'cupRight' },
        pole: { relativeTo: 'hips', offset: [-0.18, 0.05, 0.28] },
      },
    ],
    muscles: [
      {
        region: 'cuadriceps',
        side: 'both',
        level: { eccentric: 0.85, bottomHold: 1.0, concentric: 0.95, topHold: 0.2 },
      },
      {
        region: 'gluteos',
        side: 'both',
        level: { eccentric: 0.7, bottomHold: 0.9, concentric: 1.0, topHold: 0.15 },
      },
      { region: 'abdomen', level: 0.6 },
    ],
    angles: [
      {
        id: 'knee',
        label: 'Flexión de rodilla',
        measure: 'kneeFlexion',
        side: 'left',
        target: { pose: 'abajo', min: 95, max: 125 },
      },
      {
        id: 'trunk',
        label: 'Inclinación de tronco',
        measure: 'trunkFromVertical',
        target: { pose: 'abajo', min: 0, max: 45 },
      },
    ],
    faults: [
      {
        id: 'rodillas_valgo',
        regions: ['cuadriceps', 'aductores'],
        amount: 1,
        overrides: {
          abajo: {
            root: { position: [0, 0.56, -0.1] },
          },
        },
      },
    ],
    variants: {
      pausa_larga: {
        tempo: {
          kind: 'reps',
          eccentric: 2.0,
          bottomHold: 2.0,
          concentric: 1.0,
          topHold: 0.4,
          startAt: 'top',
        },
      },
    },
    camera: {
      default: { position: [1.8, 1.3, 2.2], target: [0, 0.85, 0] },
    },
    checks: [
      { kind: 'angle', measure: 'kneeFlexion', side: 'left', at: 'abajo', min: 95, max: 130 },
      { kind: 'angle', measure: 'trunkFromVertical', at: 'abajo', min: 5, max: 45 },
      { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.0 },
      { kind: 'contactFixed', bone: 'rightFoot', maxSlideCm: 1.0 },
      { kind: 'gripAttached', side: 'left', equipment: 'mancuerna', grip: 'cupLeft', maxCm: 1.5 },
      {
        kind: 'distance',
        a: { kind: 'equipment', equipment: 'mancuerna' },
        b: { kind: 'bone', bone: 'chest' },
        at: 'abajo',
        maxCm: 22,
      },
      {
        kind: 'custom',
        name: 'codos_bajo_mancuerna',
        fn: ({ frame }) =>
          frame.boneWorldPositions.leftLowerArm[1] < frame.equipment.mancuerna!.position[1]
            ? null
            : 'El codo izquierdo debe mantenerse por debajo de la mancuerna',
      },
    ],
  };
}

function buildBarbellRdlTestExercise(): ExerciseDefinition {
  return {
    id: 'peso_muerto_rumano',
    category: 'pierna',
    contexts: ['F'],
    environment: 'casa',
    equipment: [
      {
        id: 'barra',
        type: 'barbell',
        params: { handleDiameter: 0.028, gripHalfWidth: 0.24 },
        driver: {
          kind: 'path',
          units: 'H',
          keys: {
            inicio: { position: [0, 0.94, 0.14] },
            abajo: { position: [0, 0.56, 0.12] },
          },
        },
      },
    ],
    tempo: {
      kind: 'reps',
      eccentric: 2.0,
      bottomHold: 0.5,
      concentric: 1.2,
      topHold: 0.3,
      startAt: 'top',
    },
    poses: {
      inicio: {
        root: { position: [0, 0.98, 0], rotation: [4, 0, 0] },
        bones: {
          ...spine({ flex: 4 }),
          leftUpperArm: shoulder('left', { flex: 12, abd: 4 }),
          rightUpperArm: shoulder('right', { flex: 12, abd: 4 }),
        },
        hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
        gaze: { follow: 'barra' },
      },
      abajo: {
        root: { position: [0, 0.89, -0.18], rotation: [55, 0, 0] },
        bones: {
          ...spine({ flex: 10 }),
          leftUpperArm: shoulder('left', { flex: 65, abd: 4 }),
          rightUpperArm: shoulder('right', { flex: 65, abd: 4 }),
        },
        hands: { left: 'agarre_cilindro', right: 'agarre_cilindro' },
        gaze: { follow: 'barra' },
      },
    },
    timeline: [
      { at: 'start', pose: 'inicio', ease: 'smooth' },
      { at: 'eccentricEnd', pose: 'abajo', ease: 'linear' },
      { at: 'bottomHoldEnd', pose: 'abajo', ease: 'smooth' },
      { at: 'concentricEnd', pose: 'inicio', ease: 'linear' },
    ],
    ik: [
      {
        chain: 'leftLeg',
        target: { kind: 'world', position: [0.13, 0.07, 0.02] },
        pole: [0.13, 0.5, 0.7],
        alignEnd: 'ground',
      },
      {
        chain: 'rightLeg',
        target: { kind: 'world', position: [-0.13, 0.07, 0.02] },
        pole: [-0.13, 0.5, 0.7],
        alignEnd: 'ground',
      },
      {
        chain: 'leftArm',
        target: { kind: 'grip', equipment: 'barra', grip: 'left' },
        pole: [0.3, 0.9, -0.6],
        alignEnd: 'grip',
      },
      {
        chain: 'rightArm',
        target: { kind: 'grip', equipment: 'barra', grip: 'right' },
        pole: [-0.3, 0.9, -0.6],
        alignEnd: 'grip',
      },
    ],
    muscles: [
      { region: 'isquios', level: { eccentric: 0.9, bottomHold: 1.0, concentric: 0.85 } },
      { region: 'gluteos', level: { eccentric: 0.7, bottomHold: 0.85, concentric: 1.0 } },
      { region: 'lumbar', level: 0.65 },
    ],
    angles: [],
    faults: [],
    camera: {
      default: { position: [2.2, 1.2, 1.4], target: [0, 0.8, 0] },
    },
    checks: [
      { kind: 'level', equipment: 'barra', maxDeltaCm: 1.0 },
      { kind: 'gripAttached', side: 'left', equipment: 'barra', grip: 'left', maxCm: 1.0 },
      { kind: 'gripAttached', side: 'right', equipment: 'barra', grip: 'right', maxCm: 1.0 },
      { kind: 'angle', measure: 'spineFlexionSum', at: 'all', min: -15, max: 15 },
    ],
  };
}

describe('T5.7 — Regiones musculares, solver completo y validador biomecánico', () => {
  it('expone las 18 regiones musculares y 36 canales (región × lado) con etiquetas en español', () => {
    expect(MUSCLE_REGIONS).toHaveLength(18);
    expect(MUSCLE_CHANNEL_COUNT).toBe(36);
    for (const r of MUSCLE_REGIONS) {
      expect(MUSCLE_REGION_LABELS[r].length).toBeGreaterThan(3);
      expect(getMuscleChannelIndex(r, 'right')).toBe(getMuscleChannelIndex(r, 'left') + 1);
    }
  });

  it('valida >= 240 cuadros en verde en Sentadilla Copa (attach, IK, ángulos, variante y fault)', () => {
    const goblet = buildGobletSquatTestExercise();
    const report = validateExerciseBiomechanics(goblet, SKELETON);

    expect(report.sampleCount).toBeGreaterThanOrEqual(240);
    expect(report.failures).toEqual([]);
    expect(report.passed).toBe(true);

    // Verifica variante
    const variantReport = validateExerciseBiomechanics(goblet, SKELETON, {
      variantId: 'pausa_larga',
    });
    expect(variantReport.passed).toBe(true);
    expect(variantReport.run.durationSec).toBeCloseTo(5.4, 5);

    // Verifica canales en rojo (faultActivation) al activar faultId
    const faultFrame = solveExerciseFrame(goblet, SKELETON, {
      timeSec: 2.3,
      faultId: 'rodillas_valgo',
    });
    expect(faultFrame.faultActivation[getMuscleChannelIndex('cuadriceps', 'left')]).toBeCloseTo(
      1,
      5,
    );
    expect(faultFrame.faultActivation[getMuscleChannelIndex('aductores', 'right')]).toBeCloseTo(
      1,
      5,
    );
  });

  it('valida >= 240 cuadros con Barra Plana (path, wrap de dedos <= 3 mm y barra nivelada <= 1 cm)', () => {
    const rdl = buildBarbellRdlTestExercise();
    const report = validateExerciseBiomechanics(rdl, SKELETON);

    expect(report.sampleCount).toBeGreaterThanOrEqual(240);
    expect(report.failures).toEqual([]);
    expect(report.passed).toBe(true);
  });

  it('soporta alternateSides (2 ciclos × 240 cuadros) espejando activación muscular unilateral y props/abwheel', () => {
    const unilateral: ExerciseDefinition = {
      id: 'rodillo_abdominal',
      category: 'core',
      contexts: ['F'],
      environment: 'casa',
      alternateSides: true,
      equipment: [
        {
          id: 'rodillo',
          type: 'abwheel',
          params: { wheelRadius: 0.09 },
          driver: {
            kind: 'path',
            units: 'meters',
            keys: {
              inicio: { position: [0, 0.09, 0.35] },
              fin: { position: [0, 0.09, 0.62] },
            },
          },
        },
        {
          id: 'colchoneta',
          type: 'mat',
          params: { thickness: 0.015 },
          driver: { kind: 'static', position: [0, 0, 0] },
        },
      ],
      props: [
        {
          id: 'pared',
          type: 'wall',
          params: {},
          position: [0, 0, 1.1],
        },
      ],
      tempo: {
        kind: 'hold',
        enterSec: 1.0,
        holdSec: 2.0,
        exitSec: 1.0,
        breathPeriodSec: 2.0,
      },
      poses: {
        inicio: {
          root: { position: [0.03, 1.0, 0] },
          bones: {
            leftUpperLeg: hip('left', { flex: 15 }),
            leftLowerLeg: knee('left', 25),
          },
          hands: { left: 'plana', right: 'relajada' },
          gaze: { follow: 'leftHand' },
        },
        fin: {
          root: { position: [0.03, 1.0, 0.02] },
          bones: {
            leftUpperLeg: hip('left', { flex: 28 }),
            leftLowerLeg: knee('left', 30),
          },
          hands: { left: 'plana', right: 'relajada' },
          gaze: { follow: 'leftHand' },
        },
      },
      timeline: [
        { at: 'start', pose: 'inicio' },
        { at: 'eccentricEnd', pose: 'fin' },
        { at: 'bottomHoldEnd', pose: 'fin' },
        { at: 'end', pose: 'inicio' },
      ],
      ik: [
        {
          chain: 'leftArm',
          target: (s) => ({
            kind: 'surface',
            prop: 'pared',
            point: [0.18, 1.54 + s.u * 0.01, -0.64],
          }),
          pole: [0.35, 0.9, -0.2],
          alignEnd: 'surface',
        },
      ],
      muscles: [{ region: 'oblicuos', side: 'left', level: { hold: 0.9 } }],
      angles: [],
      faults: [],
      camera: { default: { position: [2, 1.2, 2], target: [0, 0.8, 0] } },
      checks: [{ kind: 'angle', measure: 'hipFlexion', side: 'left', at: 'fin', min: 20, max: 35 }],
    };

    const report = validateExerciseBiomechanics(unilateral, SKELETON);
    expect(report.sampleCount).toBeGreaterThanOrEqual(480);
    expect(report.failures).toEqual([]);
    expect(report.passed).toBe(true);

    // En rep 0 (t = 2.0 s, hold) activa oblicuos izquierdos; en rep 1 (t = 6.0 s, hold) activa oblicuos derechos
    const rep0 = solveExerciseFrame(unilateral, SKELETON, { timeSec: 2.0 });
    const rep1 = solveExerciseFrame(unilateral, SKELETON, { timeSec: 6.0 });
    expect(rep0.activeMuscles.oblicuos?.left).toBeCloseTo(0.9, 5);
    expect(rep0.activeMuscles.oblicuos?.right).toBe(0);
    expect(rep1.activeMuscles.oblicuos?.right).toBeCloseTo(0.9, 5);
    expect(rep1.activeMuscles.oblicuos?.left).toBe(0);
    expect(rep0.equipment.rodillo?.wheelAngleRad).toBeCloseTo((0.62 - 0.35) / 0.09, 4);
  });

  it('detecta violaciones deliberadas en chequeos globales (suelo, IK, límites) y BiomechChecks (level, contactFixed, angle)', () => {
    const base = buildGobletSquatTestExercise();

    // 1) Penetración de suelo (> 0.5 cm) e IK inalcanzable
    const badGroundAndIk: ExerciseDefinition = {
      ...base,
      ik: [
        {
          chain: 'leftLeg',
          target: { kind: 'world', position: [0.17, -0.4, 0.03] }, // bajo suelo e inalcanzable
          pole: [0.3, 0.2, 0.8],
        },
      ],
      checks: [],
    };
    const repBadGround = validateExerciseBiomechanics(badGroundAndIk, SKELETON, {
      minFramesPerCycle: 60,
    });
    expect(repBadGround.passed).toBe(false);
    expect(
      repBadGround.failures.some((f) => f.kind === 'ground' || f.kind === 'ikUnreachable'),
    ).toBe(true);

    // 2) Violación de límites anatómicos (rodilla flexionada 170° > 145°)
    const badLimits: ExerciseDefinition = {
      ...base,
      ik: [],
      poses: {
        inicio: { root: { position: [0, 1.05, 0] }, bones: { leftLowerLeg: knee('left', 170) } },
        abajo: { root: { position: [0, 1.05, 0] }, bones: { leftLowerLeg: knee('left', 170) } },
      },
      checks: [],
    };
    const repBadLimits = validateExerciseBiomechanics(badLimits, SKELETON, {
      minFramesPerCycle: 60,
    });
    expect(repBadLimits.passed).toBe(false);
    expect(repBadLimits.failures.some((f) => f.kind === 'limits')).toBe(true);

    // 3) Barra desnivelada (> 1 cm), pie que desliza y ángulo fuera de rango
    const rdl = buildBarbellRdlTestExercise();
    const tiltedBar: ExerciseDefinition = {
      ...rdl,
      equipment: [
        {
          id: 'barra',
          type: 'barbell',
          params: { gripHalfWidth: 0.25 },
          driver: {
            kind: 'static',
            position: [0, 0.75, 0.15],
            rotation: [0, 0, 12], // inclinada 12° => desnivel ~10 cm > 1 cm
          },
        },
      ],
      ik: [
        {
          chain: 'leftLeg',
          target: (s) => ({ kind: 'world', position: [0.13, 0.07, s.u * 0.15] }), // desliza 15 cm
          pole: [0.13, 0.5, 0.7],
        },
      ],
      checks: [
        { kind: 'level', equipment: 'barra', maxDeltaCm: 1.0 },
        { kind: 'contactFixed', bone: 'leftFoot', maxSlideCm: 1.0 },
        { kind: 'angle', measure: 'kneeFlexion', side: 'right', at: 'abajo', min: 80, max: 110 },
      ],
    };
    const repTilted = validateExerciseBiomechanics(tiltedBar, SKELETON, { minFramesPerCycle: 60 });
    expect(repTilted.passed).toBe(false);
    expect(repTilted.failures.map((f) => f.kind)).toEqual(
      expect.arrayContaining(['level', 'contactFixed', 'angle']),
    );

    // 4) Chequeos adicionales: ezbar, terreno con pendiente, target IK 'bone', distance (axis + PointRef) y custom/gripAttached/continuity/nan
    const ezAndTerrain: ExerciseDefinition = {
      ...base,
      id: 'running_subida',
      category: 'running',
      contexts: ['R'],
      environment: 'exterior',
      secondaryMotion: { breathing: false },
      equipment: [
        {
          id: 'barra_z',
          type: 'ezbar',
          params: { camberDeg: 22 },
          driver: { kind: 'static', position: [0, 1.0, 0.35] },
        },
      ],
      props: [
        {
          id: 'cuesta',
          type: 'terrain',
          params: { slopeDeg: 12 },
          position: [0, 0, 0],
        },
      ],
      ik: [
        {
          chain: 'leftArm',
          target: { kind: 'bone', bone: 'leftUpperLeg', offset: [0.02, -0.15, 0.08] },
          pole: [0.25, 0.9, -0.3],
        },
      ],
      angles: [
        { id: 'habd', label: 'Abd horiz', measure: 'shoulderHorizontalAbduction', side: 'left' },
        { id: 'ptilt', label: 'Pelvis tilt', measure: 'pelvisTilt' },
        { id: 'prot', label: 'Pelvis rot', measure: 'pelvisRotation' },
      ],
      checks: [
        {
          kind: 'distance',
          a: { kind: 'bone', bone: 'leftHand', offset: [0.01, 0, 0] },
          b: { kind: 'prop', prop: 'cuesta', point: [0, 0, 0] },
          at: 'inicio',
          axis: 'vertical',
          maxCm: 5, // fallará porque la mano está a ~80 cm de altura
        },
        {
          kind: 'distance',
          a: { kind: 'equipment', equipment: 'barra_z', grip: 'left' },
          b: { kind: 'world', position: [0, 1.0, 0.35] },
          at: 'inicio',
          axis: 'lateral',
          minCm: 50, // fallará porque gripHalfWidth es 18 cm < 50 cm
        },
        {
          kind: 'gripAttached',
          side: 'right',
          equipment: 'barra_z',
          grip: 'right',
          maxCm: 1.0, // fallará porque el brazo derecho no sujeta la barra_z estática
        },
        {
          kind: 'custom',
          name: 'fallo_intencional',
          fn: () => 'fallo custom verificado',
        },
      ],
    };

    const repEz = validateExerciseBiomechanics(ezAndTerrain, SKELETON, {
      minFramesPerCycle: 60,
      clampLimits: false,
    });
    expect(repEz.passed).toBe(false);
    expect(repEz.failures.map((f) => f.kind)).toEqual(
      expect.arrayContaining(['distance', 'gripAttached', 'custom']),
    );
  });
});
