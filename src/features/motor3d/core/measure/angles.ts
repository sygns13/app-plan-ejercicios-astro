import type { AngleMeasure, AngleSpec, HumanBone, MeasuredAngle, Side, Vec3 } from '../types';
import { SPINE_BONES, type ForwardKinematicsResult } from '../skeleton/canonical';
import {
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
  clampScalar,
  dotVec3,
  invertQuat,
  multiplyQuats,
  normalizeVec3,
  radToDeg,
  rotateVec3ByQuat,
  sideSign,
  subVec3,
} from '../skeleton/conventions';
import { decomposeSwingTwist } from '../limits/clamp';

function angleBetweenUnitVectorsDeg(a: Vec3, b: Vec3): number {
  return radToDeg(Math.acos(clampScalar(dotVec3(a, b), -1, 1)));
}

/**
 * Calcula una medida angular biomecánica en grados a partir del estado mundial del esqueleto.
 */
export function measureAngle(
  fk: ForwardKinematicsResult,
  measure: AngleMeasure,
  side: Side = 'left',
  referenceUp: Vec3 = WORLD_UP,
): number {
  const s = sideSign(side);

  switch (measure) {
    case 'kneeFlexion': {
      const hipBone: HumanBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
      const kneeBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
      const ankleBone: HumanBone = side === 'left' ? 'leftFoot' : 'rightFoot';
      const thighDir = normalizeVec3(
        subVec3(fk.worldPositions[kneeBone], fk.worldPositions[hipBone]),
      );
      const shinDir = normalizeVec3(
        subVec3(fk.worldPositions[ankleBone], fk.worldPositions[kneeBone]),
      );
      const mag = angleBetweenUnitVectorsDeg(thighDir, shinDir);
      // Detectar hiperextensión si la tibia se arquea hacia el frente del fémur (+Z local del fémur)
      const thighForward = rotateVec3ByQuat(WORLD_FORWARD, fk.worldQuaternions[hipBone]);
      const sign = dotVec3(shinDir, thighForward) > 0.02 ? -1 : 1;
      return sign * mag;
    }

    case 'hipFlexion': {
      const hipBone: HumanBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
      const kneeBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
      const thighWorld = normalizeVec3(
        subVec3(fk.worldPositions[kneeBone], fk.worldPositions[hipBone]),
      );
      const thighInPelvis = rotateVec3ByQuat(thighWorld, invertQuat(fk.worldQuaternions.hips));
      // Desacopla exactamente la flexión sagital respecto de cualquier abducción frontal:
      // cos(flex) = sign(-y) * hypot(x, y), sin(flex) = z
      const cosFlex =
        (thighInPelvis[1] <= 0 ? 1 : -1) * Math.hypot(thighInPelvis[0], thighInPelvis[1]);
      return radToDeg(Math.atan2(thighInPelvis[2], cosFlex));
    }

    case 'hipExtension':
      return -measureAngle(fk, 'hipFlexion', side, referenceUp);

    case 'hipAbduction': {
      const hipBone: HumanBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
      const kneeBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
      const thighWorld = normalizeVec3(
        subVec3(fk.worldPositions[kneeBone], fk.worldPositions[hipBone]),
      );
      const thighInPelvis = rotateVec3ByQuat(thighWorld, invertQuat(fk.worldQuaternions.hips));
      const outward = s * thighInPelvis[0];
      const frontalProj = Math.hypot(outward, thighInPelvis[1]);
      if (frontalProj > 0.15) {
        return radToDeg(Math.atan2(outward, Math.abs(thighInPelvis[1])));
      }
      return radToDeg(Math.atan2(outward, Math.max(1e-6, Math.abs(thighInPelvis[2]))));
    }

    case 'trunkFromVertical': {
      const trunkDir = normalizeVec3(subVec3(fk.worldPositions.neck, fk.worldPositions.hips));
      const upUnit = normalizeVec3(referenceUp, WORLD_UP);
      return angleBetweenUnitVectorsDeg(trunkDir, upUnit);
    }

    case 'elbowFlexion': {
      const shBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
      const elbBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';
      const upperDir = normalizeVec3(
        subVec3(fk.worldPositions[elbBone], fk.worldPositions[shBone]),
      );
      const foreDir = normalizeVec3(
        subVec3(fk.worldPositions[handBone], fk.worldPositions[elbBone]),
      );
      return angleBetweenUnitVectorsDeg(upperDir, foreDir);
    }

    case 'elbowExtensionAngle':
      return 180 - measureAngle(fk, 'elbowFlexion', side, referenceUp);

    case 'shoulderAbduction': {
      const shBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
      const elbBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const armWorld = normalizeVec3(
        subVec3(fk.worldPositions[elbBone], fk.worldPositions[shBone]),
      );
      const armInTorso = rotateVec3ByQuat(armWorld, invertQuat(fk.worldQuaternions.upperChest));
      const outward = s * armInTorso[0];
      return radToDeg(Math.atan2(outward, -armInTorso[1]));
    }

    case 'shoulderFlexion': {
      const shBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
      const elbBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const armWorld = normalizeVec3(
        subVec3(fk.worldPositions[elbBone], fk.worldPositions[shBone]),
      );
      const armInTorso = rotateVec3ByQuat(armWorld, invertQuat(fk.worldQuaternions.upperChest));
      return radToDeg(Math.atan2(armInTorso[2], -armInTorso[1]));
    }

    case 'shoulderHorizontalAbduction': {
      const shBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
      const elbBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
      const armWorld = normalizeVec3(
        subVec3(fk.worldPositions[elbBone], fk.worldPositions[shBone]),
      );
      const armInTorso = rotateVec3ByQuat(armWorld, invertQuat(fk.worldQuaternions.upperChest));
      return radToDeg(Math.atan2(s * armInTorso[0], armInTorso[2]));
    }

    case 'ankleDorsiflexion': {
      const footBone: HumanBone = side === 'left' ? 'leftFoot' : 'rightFoot';
      const st = decomposeSwingTwist(fk.localQuaternions[footBone], WORLD_UP);
      return -st.swingVecDeg[0];
    }

    case 'anklePlantarFlexion':
      return -measureAngle(fk, 'ankleDorsiflexion', side, referenceUp);

    case 'spineFlexionSum': {
      let sum = 0;
      for (const bone of SPINE_BONES) {
        const st = decomposeSwingTwist(fk.localQuaternions[bone], WORLD_UP);
        sum += st.swingVecDeg[0];
      }
      return sum;
    }

    case 'pelvisTilt': {
      const st = decomposeSwingTwist(fk.worldQuaternions.hips, WORLD_UP);
      return st.swingVecDeg[0];
    }

    case 'pelvisRotation': {
      const st = decomposeSwingTwist(fk.worldQuaternions.hips, WORLD_UP);
      return Math.hypot(st.twistDeg, st.swingVecDeg[2]);
    }

    case 'trunkRotation': {
      const qRel = multiplyQuats(
        invertQuat(fk.worldQuaternions.hips),
        fk.worldQuaternions.upperChest,
      );
      const st = decomposeSwingTwist(qRel, WORLD_UP);
      return Math.abs(st.twistDeg);
    }

    case 'scapularElevation': {
      const clavBone: HumanBone = side === 'left' ? 'leftShoulder' : 'rightShoulder';
      const st = decomposeSwingTwist(fk.localQuaternions[clavBone], WORLD_LEFT);
      return s * st.swingVecDeg[2];
    }
  }
}

export function evaluateExerciseAngles(
  fk: ForwardKinematicsResult,
  specs: readonly AngleSpec[],
  activePoseName: string,
  referenceUp: Vec3 = WORLD_UP,
): MeasuredAngle[] {
  return specs.map((spec) => {
    const degrees = measureAngle(fk, spec.measure, spec.side ?? 'left', referenceUp);
    let inTarget: boolean | null = null;
    if (spec.target && (spec.target.pose === 'all' || spec.target.pose === activePoseName)) {
      inTarget = degrees >= spec.target.min && degrees <= spec.target.max;
    }
    return {
      id: spec.id,
      label: spec.label,
      measure: spec.measure,
      ...(spec.side ? { side: spec.side } : {}),
      degrees,
      inTarget,
    };
  });
}
