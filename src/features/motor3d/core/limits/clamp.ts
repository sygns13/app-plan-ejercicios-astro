import type { HumanBone, LimitViolation, Quat, SkeletonDefinition, Vec3 } from '../types';
import {
  HUMAN_BONES,
  computeForwardKinematics,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import {
  IDENTITY_QUAT,
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
  clampScalar,
  dotVec3,
  invertQuat,
  lengthVec3,
  multiplyQuats,
  normalizeQuat,
  normalizeVec3,
  quatFromAxisAngleDeg,
  radToDeg,
  scaleVec3,
  sideSign,
} from '../skeleton/conventions';
import { ANATOMICAL_LIMITS, classifyBoneJoint, type RangeDeg } from './table';

const VIOLATION_TOLERANCE_DEG = 0.25;

export interface SwingTwistDecomposition {
  swing: Quat;
  twist: Quat;
  /** Vector rotación del swing en grados (dirección = eje de swing, norma = ángulo en grados). */
  swingVecDeg: Vec3;
  /** Ángulo con signo del twist alrededor de `twistAxis` en grados, en [-180, 180]. */
  twistDeg: number;
}

function canonicalHemisphere(q: Quat): Quat {
  const n = normalizeQuat(q);
  return n[3] < 0 ? [-n[0], -n[1], -n[2], -n[3]] : n;
}

function quatToAxisAngleVecDeg(qInput: Quat): Vec3 {
  const q = canonicalHemisphere(qInput);
  const v: Vec3 = [q[0], q[1], q[2]];
  const sinHalf = lengthVec3(v);
  if (sinHalf < 1e-8) return [0, 0, 0];
  const angleDeg = radToDeg(2 * Math.atan2(sinHalf, q[3]));
  return scaleVec3(v, angleDeg / sinHalf);
}

function axisAngleVecDegToQuat(rotVecDeg: Vec3): Quat {
  const angleDeg = lengthVec3(rotVecDeg);
  if (angleDeg < 1e-8) return [...IDENTITY_QUAT];
  return quatFromAxisAngleDeg(scaleVec3(rotVecDeg, 1 / angleDeg), angleDeg);
}

/**
 * Descompone una rotación `q` en `q = swing * twist` respecto a `twistAxis`:
 * - `twist` gira exclusivamente alrededor de `twistAxis`.
 * - `swing` gira alrededor de un eje ortogonal a `twistAxis`.
 */
export function decomposeSwingTwist(qInput: Quat, twistAxis: Vec3): SwingTwistDecomposition {
  const q = canonicalHemisphere(qInput);
  const axis = normalizeVec3(twistAxis);
  const v: Vec3 = [q[0], q[1], q[2]];
  const projScalar = dotVec3(v, axis);
  const vProj = scaleVec3(axis, projScalar);
  const twistNorm = Math.hypot(vProj[0], vProj[1], vProj[2], q[3]);

  let twist: Quat;
  let twistDeg: number;
  if (twistNorm < 1e-8) {
    twist = [...IDENTITY_QUAT];
    twistDeg = 0;
  } else {
    twist = [vProj[0] / twistNorm, vProj[1] / twistNorm, vProj[2] / twistNorm, q[3] / twistNorm];
    if (twist[3] < 0) {
      twist = [-twist[0], -twist[1], -twist[2], -twist[3]];
    }
    const signedSinHalf = dotVec3([twist[0], twist[1], twist[2]], axis);
    twistDeg = radToDeg(2 * Math.atan2(signedSinHalf, twist[3]));
  }

  const swing = canonicalHemisphere(multiplyQuats(q, invertQuat(twist)));
  const swingVecDeg = quatToAxisAngleVecDeg(swing);

  return {
    swing,
    twist,
    swingVecDeg,
    twistDeg,
  };
}

function checkAndClampComponent(
  bone: HumanBone,
  component: string,
  valueDeg: number,
  range: RangeDeg,
  violations: LimitViolation[],
): { clamped: number; changed: boolean } {
  if (valueDeg < range.min - VIOLATION_TOLERANCE_DEG) {
    violations.push({
      bone,
      component,
      degrees: valueDeg,
      min: range.min,
      max: range.max,
    });
    return { clamped: range.min, changed: true };
  }
  if (valueDeg > range.max + VIOLATION_TOLERANCE_DEG) {
    violations.push({
      bone,
      component,
      degrees: valueDeg,
      min: range.min,
      max: range.max,
    });
    return { clamped: range.max, changed: true };
  }
  return { clamped: valueDeg, changed: false };
}

/**
 * Recorta el cuaternión local de un hueso a sus límites anatómicos por descomposición swing-twist.
 * Si la rotación ya está dentro de límites, conserva el cuaternión original intacto.
 */
export function clampBoneQuaternion(
  bone: HumanBone,
  localQuat: Quat,
): { quat: Quat; violations: LimitViolation[] } {
  const family = classifyBoneJoint(bone);
  const violations: LimitViolation[] = [];

  if (family.kind === 'root' || family.kind === 'optionalCranial') {
    return { quat: localQuat, violations };
  }

  // 1) Columna y cuello: twist eje +Y (rotación axial), swing X (flexión) y Z (-lateral)
  if (family.kind === 'spine' || family.kind === 'neck') {
    const lim = family.kind === 'spine' ? ANATOMICAL_LIMITS.spineSegment : ANATOMICAL_LIMITS.neck;
    const st = decomposeSwingTwist(localQuat, WORLD_UP);
    const flexVal = st.swingVecDeg[0];
    const latVal = -st.swingVecDeg[2];
    const rotVal = st.twistDeg;

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.flexion, violations);
    const cLat = checkAndClampComponent(bone, 'lateral', latVal, lim.lateral, violations);
    const cRot = checkAndClampComponent(bone, 'rotation', rotVal, lim.rotation, violations);

    if (!cFlex.changed && !cLat.changed && !cRot.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([cFlex.clamped, 0, -cLat.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_UP, cRot.clamped);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  // 2) Cadera: twist eje +Y (s * rot), swing X (-flex) y Z (s * abd)
  if (family.kind === 'hip') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.hip;
    const st = decomposeSwingTwist(localQuat, WORLD_UP);
    const flexVal = -st.swingVecDeg[0];
    const abdVal = s * st.swingVecDeg[2];
    const rotVal = s * st.twistDeg;

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.flexion, violations);
    const cAbd = checkAndClampComponent(bone, 'abduction', abdVal, lim.abduction, violations);
    const cRot = checkAndClampComponent(bone, 'rotation', rotVal, lim.rotation, violations);

    if (!cFlex.changed && !cAbd.changed && !cRot.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([-cFlex.clamped, 0, s * cAbd.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_UP, s * cRot.clamped);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  // 3) Hombro: referenciado respecto a postura anatómica neutra brazo-abajo (qBase = Rz(-90 * s))
  if (family.kind === 'shoulder') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.shoulder;
    const qNeutralDown = quatFromAxisAngleDeg(WORLD_FORWARD, -90 * s);
    const qRel = multiplyQuats(localQuat, invertQuat(qNeutralDown));
    const st = decomposeSwingTwist(qRel, WORLD_UP);

    const flexVal = -st.swingVecDeg[0];
    const abdVal = s * st.swingVecDeg[2];
    const rotVal = s * st.twistDeg;

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.flexion, violations);
    const cAbd = checkAndClampComponent(bone, 'abduction', abdVal, lim.abduction, violations);
    const cRot = checkAndClampComponent(bone, 'rotation', rotVal, lim.rotation, violations);

    if (!cFlex.changed && !cAbd.changed && !cRot.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([-cFlex.clamped, 0, s * cAbd.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_UP, s * cRot.clamped);
    const qRelClamped = multiplyQuats(newSwing, newTwist);
    return { quat: multiplyQuats(qRelClamped, qNeutralDown), violations };
  }

  // 4) Rodilla: bisagra en +X (flexion ∈ [-5, 145]), sin varo/valgo ni torsión tibial
  if (family.kind === 'knee') {
    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const flexVal = st.twistDeg;
    const offAxisDeg = lengthVec3(st.swingVecDeg);

    const cFlex = checkAndClampComponent(
      bone,
      'flexion',
      flexVal,
      ANATOMICAL_LIMITS.knee.flexion,
      violations,
    );
    const cOffAxis = checkAndClampComponent(
      bone,
      'offAxis',
      offAxisDeg,
      { min: -5, max: 5 },
      violations,
    );

    if (!cFlex.changed && !cOffAxis.changed) {
      return { quat: localQuat, violations };
    }
    return { quat: quatFromAxisAngleDeg(WORLD_LEFT, cFlex.clamped), violations };
  }

  // 5) Codo + Antebrazo: q = qSwing(Ry(-s * flex)) * qTwist(Rx(pron))
  if (family.kind === 'elbow') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.elbow;
    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const pronVal = st.twistDeg;
    const flexVal = -s * st.swingVecDeg[1];
    const valgusVal = st.swingVecDeg[2];

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.flexion, violations);
    const cPron = checkAndClampComponent(bone, 'pronation', pronVal, lim.pronation, violations);
    const cValgus = checkAndClampComponent(
      bone,
      'offAxis',
      valgusVal,
      { min: -5, max: 5 },
      violations,
    );

    if (!cFlex.changed && !cPron.changed && !cValgus.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = quatFromAxisAngleDeg(WORLD_UP, -s * cFlex.clamped);
    const newTwist = quatFromAxisAngleDeg(WORLD_LEFT, cPron.clamped);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  // 6) Tobillo: twist alrededor de +Y, swing X (-dorsi) y Z (-s * inv)
  if (family.kind === 'ankle') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.ankle;
    const st = decomposeSwingTwist(localQuat, WORLD_UP);
    const dorsiVal = -st.swingVecDeg[0];
    const invVal = -s * st.swingVecDeg[2];
    const twistVal = st.twistDeg;

    const cDorsi = checkAndClampComponent(
      bone,
      'dorsiflexion',
      dorsiVal,
      lim.dorsiflexion,
      violations,
    );
    const cInv = checkAndClampComponent(bone, 'inversion', invVal, lim.inversion, violations);
    const cTwist = checkAndClampComponent(bone, 'twist', twistVal, lim.twist, violations);

    if (!cDorsi.changed && !cInv.changed && !cTwist.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([-cDorsi.clamped, 0, -s * cInv.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_UP, cTwist.clamped);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  // 7) Dedos del pie: extensión dorsal Rx(-ext)
  if (family.kind === 'toes') {
    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const extVal = -st.twistDeg;
    const cExt = checkAndClampComponent(
      bone,
      'extension',
      extVal,
      ANATOMICAL_LIMITS.toes.extension,
      violations,
    );
    if (!cExt.changed && lengthVec3(st.swingVecDeg) <= 5) {
      return { quat: localQuat, violations };
    }
    return { quat: quatFromAxisAngleDeg(WORLD_LEFT, -cExt.clamped), violations };
  }

  // 8) Clavícula: eje longitudinal X, swing Y (-s * prot) y Z (s * elev)
  if (family.kind === 'clavicle') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.clavicle;
    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const protVal = -s * st.swingVecDeg[1];
    const elevVal = s * st.swingVecDeg[2];

    const cElev = checkAndClampComponent(bone, 'elevation', elevVal, lim.elevation, violations);
    const cProt = checkAndClampComponent(bone, 'protraction', protVal, lim.protraction, violations);

    if (!cElev.changed && !cProt.changed && Math.abs(st.twistDeg) <= 10) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([0, -s * cProt.clamped, s * cElev.clamped]);
    return { quat: newSwing, violations };
  }

  // 9) Muñeca: eje longitudinal X, swing Y (-s * dev) y Z (-s * flex), twist X leve
  if (family.kind === 'wrist') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.wrist;
    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const devVal = -s * st.swingVecDeg[1];
    const flexVal = -s * st.swingVecDeg[2];
    const twistVal = st.twistDeg;

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.flexion, violations);
    const cDev = checkAndClampComponent(bone, 'deviation', devVal, lim.deviation, violations);
    const cTwist = checkAndClampComponent(bone, 'twist', twistVal, lim.twist, violations);

    if (!cFlex.changed && !cDev.changed && !cTwist.changed) {
      return { quat: localQuat, violations };
    }
    const newSwing = axisAngleVecDegToQuat([0, -s * cDev.clamped, -s * cFlex.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_LEFT, cTwist.clamped);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  // 10) Dedos largos (MCP, PIP, DIP): flexión palmar = Rz(-s * flex), abducción MCP = Ry(-s * spread)
  if (family.kind === 'fingerMcp' || family.kind === 'fingerPip' || family.kind === 'fingerDip') {
    const s = sideSign(family.side);
    const lim = ANATOMICAL_LIMITS.finger;
    const flexRange =
      family.kind === 'fingerMcp'
        ? lim.mcpFlexion
        : family.kind === 'fingerPip'
          ? lim.pipFlexion
          : lim.dipFlexion;
    const spreadRange = family.kind === 'fingerMcp' ? lim.mcpSpread : { min: -3, max: 3 };

    const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
    const spreadVal = -s * st.swingVecDeg[1];
    const flexVal = -s * st.swingVecDeg[2];

    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, flexRange, violations);
    const cSpread = checkAndClampComponent(bone, 'spread', spreadVal, spreadRange, violations);

    if (!cFlex.changed && !cSpread.changed && Math.abs(st.twistDeg) <= 5) {
      return { quat: localQuat, violations };
    }
    return {
      quat: axisAngleVecDegToQuat([0, -s * cSpread.clamped, -s * cFlex.clamped]),
      violations,
    };
  }

  // 11) Pulgar (CMC, MCP, IP)
  const s = sideSign(family.side);
  const lim = ANATOMICAL_LIMITS.thumb;
  const st = decomposeSwingTwist(localQuat, WORLD_LEFT);
  if (family.kind === 'thumbCmc') {
    const oppVal = -s * st.swingVecDeg[2];
    const flexVal = -s * st.swingVecDeg[1];
    const cFlex = checkAndClampComponent(bone, 'flexion', flexVal, lim.cmcFlexion, violations);
    const cOpp = checkAndClampComponent(bone, 'opposition', oppVal, lim.cmcOpposition, violations);
    if (!cFlex.changed && !cOpp.changed) {
      return { quat: localQuat, violations };
    }
    const clampedTwist = clampScalar(st.twistDeg, -35, 35);
    const newSwing = axisAngleVecDegToQuat([0, -s * cFlex.clamped, -s * cOpp.clamped]);
    const newTwist = quatFromAxisAngleDeg(WORLD_LEFT, clampedTwist);
    return { quat: multiplyQuats(newSwing, newTwist), violations };
  }

  const thumbRange = family.kind === 'thumbMcp' ? lim.mcpFlexion : lim.ipFlexion;
  // En pulgar MCP/IP la flexión hacia el mango puede combinar Y y Z según oposición
  const magFlex = Math.max(-s * st.swingVecDeg[1], -s * st.swingVecDeg[2]);
  const cThumb = checkAndClampComponent(bone, 'flexion', magFlex, thumbRange, violations);
  if (!cThumb.changed) {
    return { quat: localQuat, violations };
  }
  const clampedY = clampScalar(-s * st.swingVecDeg[1], thumbRange.min, thumbRange.max);
  const clampedZ = clampScalar(-s * st.swingVecDeg[2], thumbRange.min, thumbRange.max);
  return {
    quat: axisAngleVecDegToQuat([0, -s * clampedY, -s * clampedZ]),
    violations,
  };
}

/**
 * Aplica el clamp anatómico swing-twist a todo el esqueleto, devolviendo el FK actualizado
 * y todas las violaciones registradas previas al recorte.
 */
export function clampSkeletonPose(
  skeleton: SkeletonDefinition,
  fk: ForwardKinematicsResult,
): { fk: ForwardKinematicsResult; violations: LimitViolation[] } {
  const nextLocalQuats: Partial<Record<HumanBone, Quat>> = { ...fk.localQuaternions };
  const allViolations: LimitViolation[] = [];
  let anyChanged = false;

  for (const bone of HUMAN_BONES) {
    if (bone === 'hips') continue;
    const current = fk.localQuaternions[bone];
    const { quat, violations } = clampBoneQuaternion(bone, current);
    if (violations.length > 0) {
      allViolations.push(...violations);
      nextLocalQuats[bone] = quat;
      anyChanged = true;
    }
  }

  if (!anyChanged) {
    return { fk, violations: allViolations };
  }

  return {
    fk: computeForwardKinematics(
      skeleton,
      fk.worldPositions.hips,
      fk.localQuaternions.hips,
      nextLocalQuats,
    ),
    violations: allViolations,
  };
}
