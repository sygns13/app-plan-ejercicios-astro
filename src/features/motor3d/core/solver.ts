import type {
  EquipmentId,
  EquipmentSpec,
  EquipmentTransform,
  ExerciseDefinition,
  FingerWrapDiagnostic,
  FrameResult,
  GripFrame,
  HumanBone,
  IKConstraint,
  IKDiagnostic,
  IKTarget,
  PoseKey,
  PropSpec,
  Quat,
  SkeletonDefinition,
  SolveState,
  Vec3,
} from './types';
import {
  IK_CHAIN_BONES,
  MIRROR_BONE_MAP,
  computeForwardKinematics,
  type ForwardKinematicsResult,
} from './skeleton/canonical';
import {
  IDENTITY_EULER,
  IDENTITY_QUAT,
  WORLD_DOWN,
  WORLD_LEFT,
  WORLD_UP,
  addVec3,
  clampScalar,
  degToRad,
  eulerDegToQuat,
  lerpVec3,
  mirrorEulerDegSagittal,
  mirrorVec3Sagittal,
  multiplyQuats,
  normalizeVec3,
  quatFromAxisAngleDeg,
  quatToEulerDeg,
  rotateVec3ByQuat,
  scaleVec3,
  slerpQuat,
  subVec3,
} from './skeleton/conventions';
import { mirrorIKConstraint, mirrorIdentifier, mirrorPoseKey } from './skeleton/mirror';
import { evaluateTempoAtTime, type TempoClockSnapshot } from './tempo/clock';
import { applyPoseOverride, blendPoses } from './pose/blend';
import { evaluateTimeline } from './pose/timeline';
import { solveTwoBoneIK } from './ik/twoBone';
import { applyFootPlant } from './ik/footPlant';
import { applyHandGripAlign, applyHandSurfaceAlign } from './ik/handAlign';
import { applyLookAt } from './ik/lookAt';
import { HANDLE_DIAMETERS_METERS, getHandPoseQuaternions } from './hands/library';
import { applyWorldCylinderHandWrap, computePalmGripLocalOffset } from './hands/wrap';
import { clampSkeletonPose } from './limits/clamp';
import { evaluateExerciseAngles } from './measure/angles';
import { computeSkeletonContacts, type GroundPlaneSpec } from './measure/contacts';
import { computeMuscleActivation } from './muscles/activation';

export interface SolveFrameOptions {
  /** Tiempo del ciclo en segundos (se ignora si se entrega `clockSnapshot`). */
  timeSec?: number;
  /** Snapshot opcional proveniente de una instancia viva de `TempoClock`. */
  clockSnapshot?: TempoClockSnapshot;
  /** Identificador de variante activa (`definition.variants[variantId]`). */
  variantId?: string;
  /** Identificador de error técnico activo (`definition.faults`). */
  faultId?: string;
  /** Intensidad [0, 1] del error técnico (por defecto `fault.amount ?? 1`). */
  faultAmount?: number;
  /** Si es false, registra violaciones de límites pero no recorta (por defecto true). */
  clampLimits?: boolean;
}

export function resolveExerciseDefinition(
  definition: ExerciseDefinition,
  variantId?: string,
): ExerciseDefinition {
  if (!variantId || !definition.variants?.[variantId]) {
    return definition;
  }
  const variant = definition.variants[variantId]!;
  return {
    ...definition,
    ...variant,
    poses: variant.poses ? { ...definition.poses, ...variant.poses } : definition.poses,
  };
}

function resolveGroundPlane(props?: readonly PropSpec[]): GroundPlaneSpec {
  const terrain = props?.find((p) => p.type === 'terrain');
  if (!terrain) {
    return { origin: [0, 0, 0], normal: WORLD_UP };
  }
  const slopeDeg = terrain.params.slopeDeg ?? 0;
  const slopeRad = degToRad(slopeDeg);
  // Pendiente positiva (+slopeDeg) sube hacia +Z => la normal del terreno se inclina hacia -Z
  const normal: Vec3 = normalizeVec3([0, Math.cos(slopeRad), -Math.sin(slopeRad)], WORLD_UP);
  return {
    origin: terrain.position,
    normal,
  };
}

function buildEquipmentGrips(
  spec: EquipmentSpec,
  worldPos: Vec3,
  worldQuat: Quat,
): Record<string, GripFrame> {
  const transformPoint = (localPt: Vec3): Vec3 =>
    addVec3(worldPos, rotateVec3ByQuat(localPt, worldQuat));
  const transformDir = (localDir: Vec3): Vec3 =>
    normalizeVec3(rotateVec3ByQuat(localDir, worldQuat));

  if (spec.type === 'dumbbell') {
    const radius = (spec.params.handleDiameter ?? HANDLE_DIAMETERS_METERS.dumbbell) / 2;
    const handleHalfLen = (spec.params.handleLength ?? 0.13) / 2;
    const axis = transformDir(WORLD_UP); // eje local +Y = mango de la mancuerna
    const defaultPalm = transformDir(WORLD_DOWN);
    return {
      center: {
        position: worldPos,
        axis,
        palmDirection: defaultPalm,
        radius,
      },
      // Agarre en copa bajo el disco superior (Sentadilla Copa)
      cupLeft: {
        position: transformPoint([0.038, handleHalfLen * 0.65, 0]),
        axis,
        palmDirection: transformDir(normalizeVec3([-1, 0.35, 0])),
        radius,
      },
      cupRight: {
        position: transformPoint([-0.038, handleHalfLen * 0.65, 0]),
        axis,
        palmDirection: transformDir(normalizeVec3([1, 0.35, 0])),
        radius,
      },
    };
  }

  if (spec.type === 'barbell') {
    const radius = (spec.params.handleDiameter ?? HANDLE_DIAMETERS_METERS.barbell) / 2;
    const halfSpan = spec.params.gripHalfWidth ?? 0.26;
    const barAxis = transformDir(WORLD_LEFT); // eje de derecha (-X) a izquierda (+X)
    const pronePalm = transformDir([0, 0, -1]);
    const supinePalm = transformDir([0, 0, 1]);
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: pronePalm,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: pronePalm,
        radius,
      },
      supineLeft: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: supinePalm,
        radius,
      },
      supineRight: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: supinePalm,
        radius,
      },
    };
  }

  if (spec.type === 'ezbar') {
    const radius = (spec.params.handleDiameter ?? HANDLE_DIAMETERS_METERS.ezbar) / 2;
    const halfSpan = spec.params.gripHalfWidth ?? 0.18;
    const camberRad = degToRad(spec.params.camberDeg ?? 22);
    // Tramo angulado semi-supino: pulgares ligeramente inclinados
    const leftAxisLocal: Vec3 = [Math.cos(camberRad), 0, -Math.sin(camberRad)];
    const rightAxisLocal: Vec3 = [Math.cos(camberRad), 0, Math.sin(camberRad)];
    const semiSupineLeftPalm = transformDir(normalizeVec3([-Math.sin(camberRad), 0.7, 0.7]));
    const semiSupineRightPalm = transformDir(normalizeVec3([Math.sin(camberRad), 0.7, 0.7]));
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: transformDir(leftAxisLocal),
        palmDirection: semiSupineLeftPalm,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: transformDir(rightAxisLocal),
        palmDirection: semiSupineRightPalm,
        radius,
      },
    };
  }

  if (spec.type === 'abwheel') {
    const radius = (spec.params.handleDiameter ?? HANDLE_DIAMETERS_METERS.abwheel) / 2;
    const halfSpan = spec.params.gripHalfWidth ?? 0.13;
    const axleAxis = transformDir(WORLD_LEFT);
    const palmDown = transformDir(WORLD_DOWN);
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: axleAxis,
        palmDirection: palmDown,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: axleAxis,
        palmDirection: palmDown,
        radius,
      },
    };
  }

  // mat (colchoneta)
  return {};
}

function evaluateSingleEquipment(
  spec: EquipmentSpec,
  fk: ForwardKinematicsResult,
  hipHeight: number,
  poseAName: string,
  poseBName: string,
  blendWeight: number,
  mirrored: boolean,
): EquipmentTransform {
  const driver = spec.driver;
  let worldPos: Vec3;
  let worldQuat: Quat;
  let wheelAngleRad: number | undefined;

  if (driver.kind === 'static') {
    const scale = driver.units === 'H' ? hipHeight : 1;
    const rawPos = scaleVec3(driver.position, scale);
    const rawRot = driver.rotation ?? IDENTITY_EULER;
    worldPos = mirrored ? mirrorVec3Sagittal(rawPos) : rawPos;
    worldQuat = eulerDegToQuat(mirrored ? mirrorEulerDegSagittal(rawRot) : rawRot);
  } else if (driver.kind === 'path') {
    const scale = (driver.units ?? 'H') === 'H' ? hipHeight : 1;
    const fallbackKey = Object.values(driver.keys)[0] ?? { position: [0, 0, 0] as Vec3 };
    const keyA = driver.keys[poseAName] ?? fallbackKey;
    const keyB = driver.keys[poseBName] ?? keyA;

    const pA = scaleVec3(mirrored ? mirrorVec3Sagittal(keyA.position) : keyA.position, scale);
    const pB = scaleVec3(mirrored ? mirrorVec3Sagittal(keyB.position) : keyB.position, scale);
    worldPos = lerpVec3(pA, pB, blendWeight);

    const rA = keyA.rotation
      ? eulerDegToQuat(mirrored ? mirrorEulerDegSagittal(keyA.rotation) : keyA.rotation)
      : IDENTITY_QUAT;
    const rB = keyB.rotation
      ? eulerDegToQuat(mirrored ? mirrorEulerDegSagittal(keyB.rotation) : keyB.rotation)
      : IDENTITY_QUAT;
    worldQuat = slerpQuat(rA, rB, blendWeight);

    if (spec.type === 'abwheel') {
      const wheelRadius = Math.max(0.03, spec.params.wheelRadius ?? 0.09);
      const firstKey = Object.values(driver.keys)[0];
      const originZ = firstKey ? firstKey.position[2] * scale : 0;
      wheelAngleRad = (worldPos[2] - originZ) / wheelRadius;
    }
  } else {
    // attach
    const targetBone = mirrored ? MIRROR_BONE_MAP[driver.to] : driver.to;
    const scale = driver.units === 'H' ? hipHeight : 1;
    const localOffset = scaleVec3(
      mirrored ? mirrorVec3Sagittal(driver.offset) : driver.offset,
      scale,
    );
    const localQuat = driver.rotation
      ? eulerDegToQuat(mirrored ? mirrorEulerDegSagittal(driver.rotation) : driver.rotation)
      : IDENTITY_QUAT;

    const bonePos = fk.worldPositions[targetBone];
    const boneQuat = fk.worldQuaternions[targetBone];
    worldPos = addVec3(bonePos, rotateVec3ByQuat(localOffset, boneQuat));
    worldQuat = multiplyQuats(boneQuat, localQuat);
  }

  const effectiveId = mirrored ? mirrorIdentifier(spec.id) : spec.id;
  const grips = buildEquipmentGrips(spec, worldPos, worldQuat);

  return {
    id: effectiveId,
    type: spec.type,
    position: worldPos,
    rotation: quatToEulerDeg(worldQuat),
    quaternion: worldQuat,
    grips,
    ...(wheelAngleRad !== undefined ? { wheelAngleRad } : {}),
  };
}

function resolvePropPointWorld(prop: PropSpec | undefined, localPoint: Vec3): Vec3 {
  if (!prop) return localPoint;
  const q = prop.rotation ? eulerDegToQuat(prop.rotation) : IDENTITY_QUAT;
  return addVec3(prop.position, rotateVec3ByQuat(localPoint, q));
}

function resolvePoleWorld(pole: IKConstraint['pole'], fk: ForwardKinematicsResult): Vec3 {
  if (Array.isArray(pole)) {
    return pole;
  }
  const refPos = fk.worldPositions[pole.relativeTo];
  const refQuat = fk.worldQuaternions[pole.relativeTo];
  return addVec3(refPos, rotateVec3ByQuat(pole.offset, refQuat));
}

/**
 * Ejecuta el pipeline completo por cuadro del motor 3D (design.md §5.4) y produce un `FrameResult` puro.
 */
export function solveExerciseFrame(
  rawDefinition: ExerciseDefinition,
  skeleton: SkeletonDefinition,
  options: SolveFrameOptions = {},
): FrameResult {
  const definition = resolveExerciseDefinition(rawDefinition, options.variantId);
  const snap =
    options.clockSnapshot ??
    evaluateTempoAtTime(definition.tempo, options.timeSec ?? 0, {
      alternateSides: definition.alternateSides,
    });

  // 1) Timeline
  const activeTimeline = snap.segmentTimeline ?? definition.timeline;
  const activeTempo = snap.segmentTempo;
  const timelineEval = evaluateTimeline(activeTimeline, activeTempo, snap.segmentU);

  const fallbackPose: PoseKey = {};
  let poseA = definition.poses[timelineEval.poseA] ?? fallbackPose;
  let poseB = definition.poses[timelineEval.poseB] ?? poseA;

  // 2) Fault overrides (antes de espejar para que el error se espeje también en lados alternos)
  const activeFault = options.faultId
    ? definition.faults.find((f) => f.id === options.faultId)
    : undefined;
  const faultAmount = activeFault ? (options.faultAmount ?? activeFault.amount ?? 1) : 0;

  if (activeFault && faultAmount > 0) {
    poseA = applyPoseOverride(poseA, activeFault.overrides[timelineEval.poseA], faultAmount);
    poseB = applyPoseOverride(poseB, activeFault.overrides[timelineEval.poseB], faultAmount);
  }

  // 3) Espejado en repeticiones impares si alternateSides está activo
  if (snap.mirrored) {
    poseA = mirrorPoseKey(poseA);
    poseB = mirrorPoseKey(poseB);
  }

  // 4) PoseBlend (raíz H -> metros + slerp cuaterniones)
  const blended = blendPoses(poseA, poseB, timelineEval.weight);
  const rootPositionMeters = scaleVec3(blended.rootPositionH, skeleton.hipHeight);
  let fk = computeForwardKinematics(
    skeleton,
    rootPositionMeters,
    blended.rootQuat,
    blended.boneQuats,
  );

  // 5) Equipo inicial
  const equipmentMap: Record<EquipmentId, EquipmentTransform> = {};
  for (const eqSpec of definition.equipment) {
    const eqTr = evaluateSingleEquipment(
      eqSpec,
      fk,
      skeleton.hipHeight,
      timelineEval.poseA,
      timelineEval.poseB,
      timelineEval.weight,
      snap.mirrored,
    );
    equipmentMap[eqTr.id] = eqTr;
  }

  const groundPlane = resolveGroundPlane(definition.props);
  const groundNormal = groundPlane.normal ?? WORLD_UP;

  // 6) IK: piernas primero, luego brazos (design.md §5.4)
  const effectiveConstraints = snap.mirrored
    ? definition.ik.map((c) => mirrorIKConstraint(c))
    : definition.ik;

  const legConstraints = effectiveConstraints.filter(
    (c) => c.chain === 'leftLeg' || c.chain === 'rightLeg',
  );
  const armConstraints = effectiveConstraints.filter(
    (c) => c.chain === 'leftArm' || c.chain === 'rightArm',
  );
  const orderedConstraints = [...legConstraints, ...armConstraints];

  const ikDiagnostics: IKDiagnostic[] = [];
  const activeCylinderGripBySide: Partial<
    Record<'left' | 'right', { equipmentId: EquipmentId; grip: GripFrame }>
  > = {};

  for (const constraint of orderedConstraints) {
    const rawWeight =
      typeof constraint.weight === 'function'
        ? constraint.weight(snap.u)
        : (constraint.weight ?? 1);
    const weight = clampScalar(rawWeight, 0, 1);
    if (weight <= 0) continue;

    const solveState: SolveState = {
      u: snap.u,
      rep: snap.rep,
      side: snap.side,
      phase: snap.phase,
      hipHeight: skeleton.hipHeight,
      boneWorldPositions: fk.worldPositions,
      equipmentTransforms: equipmentMap,
    };

    const resolvedTarget: IKTarget =
      typeof constraint.target === 'function' ? constraint.target(solveState) : constraint.target;

    const chainInfo = IK_CHAIN_BONES[constraint.chain];
    const poleWorld = resolvePoleWorld(constraint.pole, fk);
    let targetWorld: Vec3 = fk.worldPositions[chainInfo.end];
    let resolvedGrip: GripFrame | undefined;
    let resolvedSurfaceNormal: Vec3 = groundNormal;

    if (resolvedTarget.kind === 'world') {
      targetWorld = resolvedTarget.position;
    } else if (resolvedTarget.kind === 'bone') {
      const refPos = fk.worldPositions[resolvedTarget.bone];
      const refQuat = fk.worldQuaternions[resolvedTarget.bone];
      targetWorld = addVec3(refPos, rotateVec3ByQuat(resolvedTarget.offset, refQuat));
    } else if (resolvedTarget.kind === 'surface') {
      const prop = definition.props?.find(
        (p) => (snap.mirrored ? mirrorIdentifier(p.id) : p.id) === resolvedTarget.prop,
      );
      targetWorld = resolvePropPointWorld(prop, resolvedTarget.point);
      if (prop?.type === 'wall') {
        const q = prop.rotation ? eulerDegToQuat(prop.rotation) : IDENTITY_QUAT;
        resolvedSurfaceNormal = rotateVec3ByQuat([0, 0, -1], q);
      }
    } else if (resolvedTarget.kind === 'grip') {
      const eq = equipmentMap[resolvedTarget.equipment];
      resolvedGrip = eq?.grips[resolvedTarget.grip];
      if (resolvedGrip) {
        targetWorld = resolvedGrip.position;
        if (chainInfo.kind === 'arm') {
          activeCylinderGripBySide[chainInfo.side] = {
            equipmentId: resolvedTarget.equipment,
            grip: resolvedGrip,
          };
          const handPoseId = blended.pose.hands?.[chainInfo.side] ?? 'agarre_cilindro';
          if (handPoseId === 'agarre_cilindro' && constraint.alignEnd === 'grip') {
            // 1) Aproximar el brazo hacia el grip para conocer el eje real del antebrazo
            const roughIk = solveTwoBoneIK(
              skeleton,
              constraint.chain,
              fk,
              resolvedGrip.position,
              poleWorld,
              { weight: 1 },
            );
            // 2) Pre-orientar palma al marco del cilindro y descontar el offset palmar hacia la muñeca
            const preAlignedFk = applyHandGripAlign(
              skeleton,
              chainInfo.side,
              roughIk.fk,
              resolvedGrip,
              { weight: 1 },
            );
            const handBone: HumanBone = chainInfo.side === 'left' ? 'leftHand' : 'rightHand';
            const palmOffsetLocal = computePalmGripLocalOffset(
              skeleton,
              chainInfo.side,
              resolvedGrip.radius,
            );
            const palmOffsetWorld = rotateVec3ByQuat(
              palmOffsetLocal,
              preAlignedFk.worldQuaternions[handBone],
            );
            targetWorld = subVec3(resolvedGrip.position, palmOffsetWorld);
          }
        }
      }
    }

    const ikSolved = solveTwoBoneIK(skeleton, constraint.chain, fk, targetWorld, poleWorld, {
      weight,
    });
    fk = ikSolved.fk;
    ikDiagnostics.push(ikSolved.diagnostic);

    // Orientación del efector final (pie o mano)
    if (chainInfo.kind === 'leg' && constraint.alignEnd === 'ground') {
      fk = applyFootPlant(skeleton, chainInfo.side, fk, {
        surfaceNormal: groundNormal,
        groundYAtToes: groundPlane.origin?.[1] ?? 0,
        weight,
      });
    } else if (chainInfo.kind === 'arm') {
      if (constraint.alignEnd === 'grip' && resolvedGrip) {
        fk = applyHandGripAlign(skeleton, chainInfo.side, fk, resolvedGrip, { weight });
      } else if (constraint.alignEnd === 'surface') {
        fk = applyHandSurfaceAlign(skeleton, chainInfo.side, fk, resolvedSurfaceNormal, undefined, {
          weight,
        });
      }
    }
  }

  // Si algún equipo estaba adjunto (`attach`) a una mano o antebrazo, refrescar tras IK de brazos
  for (const eqSpec of definition.equipment) {
    if (eqSpec.driver.kind === 'attach') {
      const eqTr = evaluateSingleEquipment(
        eqSpec,
        fk,
        skeleton.hipHeight,
        timelineEval.poseA,
        timelineEval.poseB,
        timelineEval.weight,
        snap.mirrored,
      );
      equipmentMap[eqTr.id] = eqTr;
    }
  }

  // 7) Manos: biblioteca + wrap cilíndrico
  const fingerDiagnostics: FingerWrapDiagnostic[] = [];
  for (const side of ['left', 'right'] as const) {
    const activeGrip = activeCylinderGripBySide[side];
    const requestedHandPose =
      blended.pose.hands?.[side] ?? (activeGrip ? 'agarre_cilindro' : 'relajada');

    if (requestedHandPose === 'agarre_cilindro' && activeGrip) {
      const wrapped = applyWorldCylinderHandWrap(
        skeleton,
        side,
        fk,
        activeGrip.grip.position,
        activeGrip.grip.axis,
        activeGrip.grip.radius,
      );
      fk = wrapped.fk;
      fingerDiagnostics.push({
        side,
        equipment: activeGrip.equipmentId,
        maxPenetrationMeters: wrapped.wrap.maxPenetrationMeters,
        maxGapMeters: wrapped.wrap.maxContactGapMeters,
      });
    } else {
      const handQuats = getHandPoseQuaternions(side, requestedHandPose);
      fk = computeForwardKinematics(skeleton, fk.worldPositions.hips, fk.localQuaternions.hips, {
        ...fk.localQuaternions,
        ...handQuats,
      });
    }
  }

  // 8) Mirada (lookAt)
  if (blended.pose.gaze !== undefined) {
    if (blended.pose.gaze === 'forward' || Array.isArray(blended.pose.gaze)) {
      fk = applyLookAt(skeleton, fk, blended.pose.gaze);
    } else if (
      blended.pose.gaze.follow === 'leftHand' ||
      blended.pose.gaze.follow === 'rightHand'
    ) {
      fk = applyLookAt(skeleton, fk, fk.worldPositions[blended.pose.gaze.follow]);
    } else {
      const eq = equipmentMap[blended.pose.gaze.follow];
      if (eq) {
        fk = applyLookAt(skeleton, fk, eq.position);
      }
    }
  }

  // 9) Movimiento secundario sutil: respiración torácica y micro-balanceo (RF-ANI-08)
  if (definition.secondaryMotion?.breathing !== false) {
    const breathAmpDeg = snap.phase === 'hold' ? 1.6 : 0.7;
    const deltaDeg = snap.breathPhase * breathAmpDeg;
    if (Math.abs(deltaDeg) > 1e-4) {
      const qBreathChest = quatFromAxisAngleDeg(WORLD_LEFT, -deltaDeg * 0.45);
      const qBreathUpper = quatFromAxisAngleDeg(WORLD_LEFT, -deltaDeg * 0.55);
      fk = computeForwardKinematics(skeleton, fk.worldPositions.hips, fk.localQuaternions.hips, {
        ...fk.localQuaternions,
        chest: multiplyQuats(fk.localQuaternions.chest, qBreathChest),
        upperChest: multiplyQuats(fk.localQuaternions.upperChest, qBreathUpper),
      });
    }
  }

  // 10) Límites anatómicos swing-twist
  let limitViolations: FrameResult['limitViolations'];
  if (options.clampLimits !== false) {
    const clamped = clampSkeletonPose(skeleton, fk);
    fk = clamped.fk;
    limitViolations = clamped.violations;
  } else {
    limitViolations = clampSkeletonPose(skeleton, fk).violations;
  }

  // 11) Mediciones finales (ángulos, contactos, activación muscular) y salida pura FrameResult
  const dominantPoseName = timelineEval.weight < 0.5 ? timelineEval.poseA : timelineEval.poseB;
  const angles = evaluateExerciseAngles(fk, definition.angles, dominantPoseName, groundNormal);
  const { contacts, minGroundClearanceMeters } = computeSkeletonContacts(skeleton, fk, groundPlane);
  const muscles = computeMuscleActivation(
    definition.muscles,
    snap.phase,
    snap.phaseProgress,
    snap.mirrored,
    activeFault,
    faultAmount,
  );

  return {
    timeSec: snap.timeSec,
    u: snap.u,
    segmentU: snap.segmentU,
    segmentIndex: snap.segmentIndex,
    ...(snap.segmentLabel ? { segmentLabel: snap.segmentLabel } : {}),
    rep: snap.rep,
    side: snap.side,
    mirrored: snap.mirrored,
    phase: snap.phase,
    phaseLabel: snap.phaseLabel,
    phaseColor: snap.phaseColor,
    poseA: timelineEval.poseA,
    poseB: timelineEval.poseB,
    blendWeight: timelineEval.weight,
    breathPhase: snap.breathPhase,
    holdRemainingSec: snap.holdRemainingSec,
    events: snap.events,
    rootPosition: fk.worldPositions.hips,
    rootRotation: fk.localRotations.hips,
    rootQuaternion: fk.localQuaternions.hips,
    boneRotations: fk.localRotations,
    boneQuaternions: fk.localQuaternions,
    boneWorldPositions: fk.worldPositions,
    boneWorldQuaternions: fk.worldQuaternions,
    equipment: equipmentMap,
    angles,
    muscleActivation: muscles.muscleActivation,
    faultActivation: muscles.faultActivation,
    activeMuscles: muscles.activeMuscles,
    contacts,
    minGroundClearanceMeters,
    limitViolations,
    ikDiagnostics,
    fingerDiagnostics,
  };
}
