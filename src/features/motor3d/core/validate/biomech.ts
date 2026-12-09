import type {
  BiomechCheck,
  ExerciseDefinition,
  FrameResult,
  FrameSample,
  HumanBone,
  PointRef,
  Side,
  SkeletonDefinition,
  Vec3,
} from '../types';
import {
  ARTICULATED_BONES,
  MIRROR_BONE_MAP,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import {
  IDENTITY_QUAT,
  WORLD_UP,
  addVec3,
  degToRad,
  distanceVec3,
  eulerDegToQuat,
  normalizeVec3,
  oppositeSide,
  quatAngleDeg,
  rotateVec3ByQuat,
} from '../skeleton/conventions';
import { mirrorIdentifier } from '../skeleton/mirror';
import { computePalmGripLocalOffset, measureHandWorldCylinderMetrics } from '../hands/wrap';
import { measureAngle } from '../measure/angles';
import { measureMaxContactSlideCm } from '../measure/contacts';
import { sampleExercise, type SampleExerciseOptions, type SampledExerciseRun } from './sample';

export interface BiomechFailure {
  kind:
    'nan' | 'limits' | 'ground' | 'fingers' | 'ikUnreachable' | 'continuity' | BiomechCheck['kind'];
  message: string;
  frameIndex?: number;
  timeSec?: number;
}

export interface BiomechValidationReport {
  passed: boolean;
  sampleCount: number;
  failures: BiomechFailure[];
  run: SampledExerciseRun;
}

function frameToFkView(frame: FrameResult): ForwardKinematicsResult {
  return {
    localRotations: frame.boneRotations,
    localQuaternions: frame.boneQuaternions,
    worldPositions: frame.boneWorldPositions,
    worldQuaternions: frame.boneWorldQuaternions,
  };
}

function resolveGroundUp(definition: ExerciseDefinition): Vec3 {
  const terrain = definition.props?.find((p) => p.type === 'terrain');
  if (!terrain) return WORLD_UP;
  const slopeRad = degToRad(terrain.params.slopeDeg ?? 0);
  return normalizeVec3([0, Math.cos(slopeRad), -Math.sin(slopeRad)], WORLD_UP);
}

function hasNonFiniteInVec3(v: Vec3): boolean {
  return !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !Number.isFinite(v[2]);
}

function resolvePointRefWorld(
  ref: PointRef,
  frame: FrameResult,
  definition: ExerciseDefinition,
): Vec3 | null {
  switch (ref.kind) {
    case 'world':
      return ref.position;
    case 'bone': {
      const bone = frame.mirrored ? MIRROR_BONE_MAP[ref.bone] : ref.bone;
      const pos = frame.boneWorldPositions[bone];
      if (!ref.offset) return pos;
      const off: Vec3 = frame.mirrored
        ? [-ref.offset[0], ref.offset[1], ref.offset[2]]
        : ref.offset;
      return addVec3(pos, rotateVec3ByQuat(off, frame.boneWorldQuaternions[bone]));
    }
    case 'equipment': {
      const eqId = frame.mirrored ? mirrorIdentifier(ref.equipment) : ref.equipment;
      const eq = frame.equipment[eqId];
      if (!eq) return null;
      if (ref.grip) {
        const gripId = frame.mirrored ? mirrorIdentifier(ref.grip) : ref.grip;
        const g = eq.grips[gripId];
        if (g) return g.position;
      }
      if (!ref.offset) return eq.position;
      return addVec3(eq.position, rotateVec3ByQuat(ref.offset, eq.quaternion));
    }
    case 'prop': {
      const propId = frame.mirrored ? mirrorIdentifier(ref.prop) : ref.prop;
      const prop = definition.props?.find((p) => p.id === propId);
      if (!prop) return null;
      if (!ref.point) return prop.position;
      const q = prop.rotation ? eulerDegToQuat(prop.rotation) : IDENTITY_QUAT;
      return addVec3(prop.position, rotateVec3ByQuat(ref.point, q));
    }
  }
}

function measureDistanceByAxisMeters(
  a: Vec3,
  b: Vec3,
  axis: '3d' | 'horizontal' | 'vertical' | 'lateral' = '3d',
): number {
  switch (axis) {
    case '3d':
      return distanceVec3(a, b);
    case 'horizontal':
      return Math.hypot(a[0] - b[0], a[2] - b[2]);
    case 'vertical':
      return Math.abs(a[1] - b[1]);
    case 'lateral':
      return Math.abs(a[0] - b[0]);
  }
}

/**
 * Ejecuta el validador biomecánico completo sobre un ejercicio y un esqueleto:
 * 1) Los 6 chequeos globales automáticos (design.md §5.9: NaN, límites §5.6, suelo <= 0.5 cm,
 *    dedos <= 3 mm, IK alcanzable <= 99.5%, continuidad <= 25°/cuadro a 60 fps).
 * 2) Todos los `BiomechCheck` declarados en `definition.checks`.
 */
export function validateExerciseBiomechanics(
  rawDefinition: ExerciseDefinition,
  skeleton: SkeletonDefinition,
  options: SampleExerciseOptions = {},
): BiomechValidationReport {
  const run = sampleExercise(rawDefinition, skeleton, options);
  const { definition, samples, poseKeySamples, dtSec } = run;
  const failures: BiomechFailure[] = [];
  const referenceUp = resolveGroundUp(definition);

  // Escalar el umbral de continuidad si muestreamos a más de 60 fps:
  // design.md §5.9: "sin saltos de rotación > 25° entre cuadros consecutivos a 60 fps"
  const maxStepDeg = 25 * Math.max(1, dtSec * 60);

  // --- A. Chequeos globales cuadro a cuadro ---
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i]!;
    const f = sample.frame;

    // 1) Sin NaN / Infinity
    let nanDetected = hasNonFiniteInVec3(f.rootPosition);
    for (const bone of ARTICULATED_BONES) {
      if (hasNonFiniteInVec3(f.boneWorldPositions[bone])) {
        nanDetected = true;
        break;
      }
    }
    if (nanDetected) {
      failures.push({
        kind: 'nan',
        message: `Valores NaN/Infinity detectados en cuadro ${i} (t=${f.timeSec.toFixed(3)}s).`,
        frameIndex: i,
        timeSec: f.timeSec,
      });
      break;
    }

    // 2) Límites anatómicos (RF-ANI-06) — solo cuando no estamos probando un fault deliberado
    if (!options.faultId && f.limitViolations.length > 0) {
      const v = f.limitViolations[0]!;
      failures.push({
        kind: 'limits',
        message: `Violación de límite anatómico en ${v.bone}.${v.component}: ${v.degrees.toFixed(1)}° fuera de [${v.min}, ${v.max}] (cuadro ${i}).`,
        frameIndex: i,
        timeSec: f.timeSec,
      });
      break;
    }

    // 3) Penetración de suelo <= 0.5 cm = -0.005 m (RF-ANI-05)
    if (f.minGroundClearanceMeters < -0.005) {
      failures.push({
        kind: 'ground',
        message: `Penetración de suelo ${(Math.abs(f.minGroundClearanceMeters) * 100).toFixed(2)} cm > 0.50 cm en cuadro ${i}.`,
        frameIndex: i,
        timeSec: f.timeSec,
      });
      break;
    }

    // 4) Penetración de dedos en mango <= 3 mm = 0.003 m (RF-ANI-04)
    const badFinger = f.fingerDiagnostics.find((d) => d.maxPenetrationMeters > 0.003);
    if (badFinger) {
      failures.push({
        kind: 'fingers',
        message: `Dedos (${badFinger.side}) penetran mango de ${badFinger.equipment} ${(badFinger.maxPenetrationMeters * 1000).toFixed(2)} mm > 3.00 mm (cuadro ${i}).`,
        frameIndex: i,
        timeSec: f.timeSec,
      });
      break;
    }

    // 5) IK alcanzable <= 99.5% (design.md §5.5)
    const badIk = f.ikDiagnostics.find((d) => d.unreachable);
    if (badIk) {
      failures.push({
        kind: 'ikUnreachable',
        message: `Objetivo IK inalcanzable en ${badIk.chain}: extensión ${(badIk.extensionRatio * 100).toFixed(1)}% > 99.5% (cuadro ${i}).`,
        frameIndex: i,
        timeSec: f.timeSec,
      });
      break;
    }

    // 6) Continuidad <= 25° entre cuadros consecutivos a 60 fps (salvo cambio de lado)
    if (i > 0) {
      const prev = samples[i - 1]!.frame;
      if (prev.mirrored === f.mirrored) {
        let jumpBone: HumanBone | null = null;
        let jumpDeg = 0;
        for (const bone of ARTICULATED_BONES) {
          const delta = quatAngleDeg(prev.boneQuaternions[bone], f.boneQuaternions[bone]);
          if (delta > maxStepDeg) {
            jumpBone = bone;
            jumpDeg = delta;
            break;
          }
        }
        if (jumpBone) {
          failures.push({
            kind: 'continuity',
            message: `Salto discontinuo en ${jumpBone}: ${jumpDeg.toFixed(1)}° > ${maxStepDeg.toFixed(1)}° entre cuadros ${i - 1} y ${i}.`,
            frameIndex: i,
            timeSec: f.timeSec,
          });
          break;
        }
      }
    }
  }

  // --- B. Chequeos biomecánicos específicos del ejercicio (`definition.checks`) ---
  const getTargetSamples = (at: string | 'all'): FrameSample[] => {
    if (at === 'all') return samples;
    const exact = poseKeySamples[at];
    if (exact && exact.length > 0) return exact;
    return samples.filter(
      (s) =>
        (s.frame.poseA === at && s.frame.blendWeight <= 0.1) ||
        (s.frame.poseB === at && s.frame.blendWeight >= 0.9),
    );
  };

  for (const check of definition.checks) {
    if (check.kind === 'angle') {
      const targetSamples = getTargetSamples(check.at);
      if (targetSamples.length === 0) {
        failures.push({
          kind: 'angle',
          message: `No se encontraron cuadros para la pose '${check.at}' en chequeo de ángulo ${check.measure}.`,
        });
        continue;
      }

      for (const s of targetSamples) {
        const baseSide: Side = check.side ?? 'left';
        const effectiveSide: Side = s.frame.mirrored ? oppositeSide(baseSide) : baseSide;
        const deg = measureAngle(frameToFkView(s.frame), check.measure, effectiveSide, referenceUp);
        if (deg < check.min || deg > check.max) {
          failures.push({
            kind: 'angle',
            message: `Ángulo ${check.measure} (${effectiveSide}) = ${deg.toFixed(1)}° fuera de [${check.min}°, ${check.max}°] en '${check.at}'.`,
            frameIndex: s.index,
            timeSec: s.frame.timeSec,
          });
          break;
        }
      }
    } else if (check.kind === 'contactFixed') {
      const primaryFrames = samples.map((s) => s.frame).filter((f) => !f.mirrored);
      const slidePrimary = measureMaxContactSlideCm(primaryFrames, check.bone, check.during);
      if (slidePrimary > check.maxSlideCm) {
        failures.push({
          kind: 'contactFixed',
          message: `Apoyo ${check.bone} deslizó ${slidePrimary.toFixed(2)} cm > ${check.maxSlideCm} cm.`,
        });
      }
      if (definition.alternateSides) {
        const mirroredBone = MIRROR_BONE_MAP[check.bone];
        const mirroredFrames = samples
          .map((s) => s.frame)
          .filter((f) => f.mirrored)
          .map((f) => ({ ...f, mirrored: false }));
        const slideMirror = measureMaxContactSlideCm(mirroredFrames, mirroredBone, check.during);
        if (slideMirror > check.maxSlideCm) {
          failures.push({
            kind: 'contactFixed',
            message: `Apoyo espejado ${mirroredBone} deslizó ${slideMirror.toFixed(2)} cm > ${check.maxSlideCm} cm.`,
          });
        }
      }
    } else if (check.kind === 'gripAttached') {
      for (const s of samples) {
        const f = s.frame;
        const side: Side = f.mirrored ? oppositeSide(check.side) : check.side;
        const eqId = f.mirrored ? mirrorIdentifier(check.equipment) : check.equipment;
        const eq = f.equipment[eqId];
        if (!eq) {
          failures.push({
            kind: 'gripAttached',
            message: `Equipo '${eqId}' no encontrado para gripAttached (${side}).`,
            frameIndex: s.index,
          });
          break;
        }
        const preferredGripId = check.grip
          ? f.mirrored
            ? mirrorIdentifier(check.grip)
            : check.grip
          : side;
        const grip = eq.grips[preferredGripId] ?? eq.grips.center ?? Object.values(eq.grips)[0];
        if (!grip) {
          failures.push({
            kind: 'gripAttached',
            message: `Sin GripFrame en equipo '${eqId}' para gripAttached.`,
            frameIndex: s.index,
          });
          break;
        }

        const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';
        const palmOffset = computePalmGripLocalOffset(skeleton, side, grip.radius);
        const palmWorld = addVec3(
          f.boneWorldPositions[handBone],
          rotateVec3ByQuat(palmOffset, f.boneWorldQuaternions[handBone]),
        );
        const distCm =
          Math.min(
            distanceVec3(palmWorld, grip.position),
            distanceVec3(f.boneWorldPositions[handBone], grip.position),
          ) * 100;

        if (distCm > check.maxCm) {
          failures.push({
            kind: 'gripAttached',
            message: `Mano ${side} separada ${distCm.toFixed(2)} cm > ${check.maxCm} cm del agarre '${eqId}'.`,
            frameIndex: s.index,
            timeSec: f.timeSec,
          });
          break;
        }

        // Si el equipo es cilíndrico y no tenía fingerDiagnostics automático, verificar penetración de dedos <= 3 mm
        if (f.fingerDiagnostics.every((fd) => fd.side !== side)) {
          const fingerMetrics = measureHandWorldCylinderMetrics(
            skeleton,
            side,
            frameToFkView(f),
            grip.position,
            grip.axis,
            grip.radius,
          );
          if (fingerMetrics.maxPenetrationMeters > 0.003) {
            failures.push({
              kind: 'fingers',
              message: `Dedos (${side}) penetran ${eqId} ${(fingerMetrics.maxPenetrationMeters * 1000).toFixed(2)} mm > 3.00 mm.`,
              frameIndex: s.index,
              timeSec: f.timeSec,
            });
            break;
          }
        }
      }
    } else if (check.kind === 'level') {
      for (const s of samples) {
        const f = s.frame;
        const eqId = f.mirrored ? mirrorIdentifier(check.equipment) : check.equipment;
        const eq = f.equipment[eqId];
        if (!eq) {
          failures.push({
            kind: 'level',
            message: `Equipo '${eqId}' no encontrado en chequeo level.`,
            frameIndex: s.index,
          });
          break;
        }
        const leftGrip = eq.grips.left ?? eq.grips.supineLeft ?? eq.grips.cupLeft;
        const rightGrip = eq.grips.right ?? eq.grips.supineRight ?? eq.grips.cupRight;
        let deltaCm: number;
        if (leftGrip && rightGrip) {
          deltaCm = Math.abs(leftGrip.position[1] - rightGrip.position[1]) * 100;
        } else {
          // Medir inclinación de un segmento de 1.0 m a lo largo del eje X del equipo
          const barDir = rotateVec3ByQuat([1, 0, 0], eq.quaternion);
          deltaCm = Math.abs(barDir[1]) * 100;
        }
        if (deltaCm > check.maxDeltaCm) {
          failures.push({
            kind: 'level',
            message: `Equipo '${eqId}' desnivelado ${deltaCm.toFixed(2)} cm > ${check.maxDeltaCm} cm (cuadro ${s.index}).`,
            frameIndex: s.index,
            timeSec: f.timeSec,
          });
          break;
        }
      }
    } else if (check.kind === 'distance') {
      const targetSamples = getTargetSamples(check.at);
      if (targetSamples.length === 0) {
        failures.push({
          kind: 'distance',
          message: `No se encontraron cuadros para '${check.at}' en chequeo distance.`,
        });
        continue;
      }
      for (const s of targetSamples) {
        const ptA = resolvePointRefWorld(check.a, s.frame, definition);
        const ptB = resolvePointRefWorld(check.b, s.frame, definition);
        if (!ptA || !ptB) {
          failures.push({
            kind: 'distance',
            message: `Referencia de punto inválida en chequeo distance en '${check.at}'.`,
            frameIndex: s.index,
          });
          break;
        }
        const distCm = measureDistanceByAxisMeters(ptA, ptB, check.axis) * 100;
        if (check.minCm !== undefined && distCm < check.minCm) {
          failures.push({
            kind: 'distance',
            message: `Distancia ${distCm.toFixed(2)} cm < mín ${check.minCm} cm en '${check.at}'.`,
            frameIndex: s.index,
            timeSec: s.frame.timeSec,
          });
          break;
        }
        if (check.maxCm !== undefined && distCm > check.maxCm) {
          failures.push({
            kind: 'distance',
            message: `Distancia ${distCm.toFixed(2)} cm > máx ${check.maxCm} cm en '${check.at}'.`,
            frameIndex: s.index,
            timeSec: s.frame.timeSec,
          });
          break;
        }
      }
    } else if (check.kind === 'custom') {
      for (const s of samples) {
        const err = check.fn(s);
        if (err !== null) {
          failures.push({
            kind: 'custom',
            message: `[${check.name}] ${err}`,
            frameIndex: s.index,
            timeSec: s.frame.timeSec,
          });
          break;
        }
      }
    }
  }

  return {
    passed: failures.length === 0,
    sampleCount: samples.length,
    failures,
    run,
  };
}
