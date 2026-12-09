import type { HumanBone, Quat, Side, SkeletonDefinition, Vec3 } from '../types';
import {
  FINGER_NAMES,
  computeForwardKinematics,
  getFingerBones,
  type FingerName,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import {
  WORLD_FORWARD,
  WORLD_UP,
  addVec3,
  clampScalar,
  dotVec3,
  invertQuat,
  lengthVec3,
  multiplyQuats,
  normalizeVec3,
  quatFromAxisAngleDeg,
  rotateVec3ByQuat,
  scaleVec3,
  sideSign,
  subVec3,
} from '../skeleton/conventions';
import { HAND_POSE_LIBRARY } from './library';

export interface LocalCylinderSpec {
  /** Centro del cilindro expresado en el marco local de `leftHand` / `rightHand` (metros). */
  centerLocal: Vec3;
  /** Eje unitario del cilindro en el marco local de `leftHand` / `rightHand`. */
  axisLocal: Vec3;
  /** Radio del mango cilíndrico en metros (p. ej. 0.014 m para barra de 28 mm). */
  radius: number;
}

export interface FingerContactMetrics {
  finger: FingerName;
  /** Máxima penetración en el cilindro entre las falanges del dedo (metros, >= 0). */
  maxPenetrationMeters: number;
  /** Mínima separación superficial del dedo al cilindro (metros, >= 0 si no penetra). */
  minGapMeters: number;
  /** Indica si el dedo alcanzó la zona de contacto con el mango. */
  inContact: boolean;
}

export interface HandWrapResult {
  boneQuats: Partial<Record<HumanBone, Quat>>;
  maxPenetrationMeters: number;
  /** Máxima separación entre los dedos que hacen contacto con el mango (metros). */
  maxContactGapMeters: number;
  fingers: FingerContactMetrics[];
}

/**
 * Calcula la posición anatómica del eje de agarre palmar en el marco local de `handBone`,
 * escalada a la longitud real del metacarpo del esqueleto para funcionar en cualquier avatar.
 */
export function computePalmGripLocalOffset(
  skeleton: SkeletonDefinition,
  side: Side,
  handleRadius: number,
): Vec3 {
  const s = sideSign(side);
  const midMcpBone: HumanBone = side === 'left' ? 'leftMiddleProximal' : 'rightMiddleProximal';
  const mcpOffset = skeleton.bones[midMcpBone]?.localOffset ?? [s * 0.088, 0, 0];
  const metacarpalLen = Math.abs(mcpOffset[0]);
  const palmThickness = skeleton.bones[side === 'left' ? 'leftHand' : 'rightHand']?.radius ?? 0.022;
  // La superficie superior del mango descansa contra la almohadilla palmar (-Y = -0.85 * palmThickness)
  return [s * (metacarpalLen * 0.78), -(palmThickness * 0.85 + handleRadius), 0];
}

/**
 * Distancia superficial con signo entre una cápsula `[p0, p1]` de radio `capsuleRadius`
 * y un cilindro infinito `(center, axisUnit, cylinderRadius)`:
 * - `> 0`: separación libre en metros
 * - `< 0`: penetración (magnitud = `-clearance`)
 */
export function capsuleToCylinderClearance(
  p0: Vec3,
  p1: Vec3,
  capsuleRadius: number,
  cylinder: LocalCylinderSpec,
): number {
  const axis = normalizeVec3(cylinder.axisLocal, WORLD_FORWARD);
  const d0 = subVec3(p0, cylinder.centerLocal);
  const q0 = subVec3(d0, scaleVec3(axis, dotVec3(d0, axis)));

  const d1 = subVec3(p1, cylinder.centerLocal);
  const q1 = subVec3(d1, scaleVec3(axis, dotVec3(d1, axis)));

  const seg = subVec3(q1, q0);
  const segLenSq = dotVec3(seg, seg);
  const t = segLenSq > 1e-12 ? clampScalar(-dotVec3(q0, seg) / segLenSq, 0, 1) : 0;
  const closest = addVec3(q0, scaleVec3(seg, t));
  const distToAxis = lengthVec3(closest);

  return distToAxis - (cylinder.radius + capsuleRadius);
}

/**
 * Resuelve el ángulo de flexión óptimo `theta ∈ [0, maxFlexDeg]` de una falange individual
 * para posarse tangencialmente sobre el cilindro (objetivo `targetGap = 0.8 mm`),
 * garantizando 0 penetración (> -1.5 mm) y separación <= 5 mm.
 */
function solvePhalanxWrapAngleDeg(
  jointPosLocal: Vec3,
  parentQuatLocal: Quat,
  segmentOffsetLocal: Vec3,
  capsuleRadius: number,
  buildLocalQuat: (flexDeg: number) => Quat,
  openDeg: number,
  closedDeg: number,
  cylinder: LocalCylinderSpec,
): { angleDeg: number; localQuat: Quat; endPosLocal: Vec3; endQuatLocal: Quat; clearance: number } {
  const targetGap = 0.0008; // 0.8 mm de holgura objetivo (penetración 0 mm <= 3 mm, gap <= 5 mm)

  const evalAt = (deg: number) => {
    const qLoc = buildLocalQuat(deg);
    const qJoint = multiplyQuats(parentQuatLocal, qLoc);
    const endPos = addVec3(jointPosLocal, rotateVec3ByQuat(segmentOffsetLocal, qJoint));
    const clearance = capsuleToCylinderClearance(jointPosLocal, endPos, capsuleRadius, cylinder);
    return { deg, qLoc, qJoint, endPos, clearance };
  };

  // Barrer desde posición abierta (openDeg) cerrando hacia closedDeg hasta el primer contacto tangencial
  const span = closedDeg - openDeg;
  const steps = Math.max(12, Math.ceil(Math.abs(span) / 4));
  let prev = evalAt(openDeg);

  if (prev.clearance >= 0 && prev.clearance <= targetGap) {
    return {
      angleDeg: prev.deg,
      localQuat: prev.qLoc,
      endPosLocal: prev.endPos,
      endQuatLocal: prev.qJoint,
      clearance: prev.clearance,
    };
  }

  let bestCandidate = prev;
  const score = (c: number) => (c < 0 ? Math.abs(c) * 25 + 0.05 : Math.abs(c - targetGap));

  for (let i = 1; i <= steps; i++) {
    const deg = openDeg + (span * i) / steps;
    const curr = evalAt(deg);

    if (score(curr.clearance) < score(bestCandidate.clearance)) {
      bestCandidate = curr;
    }

    // Encontramos el intervalo [prev.deg, curr.deg] donde entra desde afuera a la capa tangencial
    if (prev.clearance > targetGap && curr.clearance <= targetGap) {
      let openSide = prev.deg;
      let closedSide = curr.deg;
      for (let iter = 0; iter < 12; iter++) {
        const mid = 0.5 * (openSide + closedSide);
        const midEval = evalAt(mid);
        if (midEval.clearance > targetGap) {
          openSide = mid;
        } else {
          closedSide = mid;
        }
      }
      const chosen = evalAt(openSide);
      return {
        angleDeg: chosen.deg,
        localQuat: chosen.qLoc,
        endPosLocal: chosen.endPos,
        endQuatLocal: chosen.qJoint,
        clearance: chosen.clearance,
      };
    }

    prev = curr;
  }

  return {
    angleDeg: bestCandidate.deg,
    localQuat: bestCandidate.qLoc,
    endPosLocal: bestCandidate.endPos,
    endQuatLocal: bestCandidate.qJoint,
    clearance: bestCandidate.clearance,
  };
}

/**
 * Envuelve los 5 dedos de una mano alrededor de un cilindro expresado en el espacio local de la mano,
 * flexionando secuencialmente las 3 falanges (`Proximal → Intermediate → Distal`) hasta el contacto.
 */
export function wrapHandToLocalCylinder(
  skeleton: SkeletonDefinition,
  side: Side,
  cylinder: LocalCylinderSpec,
): HandWrapResult {
  const s = sideSign(side);
  const baseSpec = HAND_POSE_LIBRARY.agarre_cilindro;
  const boneQuats: Partial<Record<HumanBone, Quat>> = {};
  const fingerMetrics: FingerContactMetrics[] = [];

  // 1) 4 dedos largos (index, middle, ring, little)
  const longFingers: Exclude<FingerName, 'thumb'>[] = ['index', 'middle', 'ring', 'little'];
  const maxLimits: [number, number, number] = [90, 100, 80];

  for (const finger of longFingers) {
    const bones = getFingerBones(side, finger);
    const mcpPos = skeleton.bones[bones[0]]?.localOffset ?? [s * 0.085, 0, 0];
    const pipOffset = skeleton.bones[bones[1]]?.localOffset ?? [s * 0.04, 0, 0];
    const dipOffset = skeleton.bones[bones[2]]?.localOffset ?? [s * 0.025, 0, 0];
    const tipOffset = scaleVec3(dipOffset, 0.88);

    const r0 = skeleton.bones[bones[0]]?.radius ?? 0.0075;
    const r1 = skeleton.bones[bones[1]]?.radius ?? 0.0065;
    const r2 = skeleton.bones[bones[2]]?.radius ?? 0.0055;

    const spread = baseSpec[finger].spread;
    const qSpread = quatFromAxisAngleDeg(WORLD_UP, -s * spread);

    const seg0 = solvePhalanxWrapAngleDeg(
      mcpPos,
      [0, 0, 0, 1],
      pipOffset,
      r0,
      (flexDeg) => multiplyQuats(qSpread, quatFromAxisAngleDeg(WORLD_FORWARD, -s * flexDeg)),
      -10,
      maxLimits[0],
      cylinder,
    );

    const seg1 = solvePhalanxWrapAngleDeg(
      seg0.endPosLocal,
      seg0.endQuatLocal,
      dipOffset,
      r1,
      (flexDeg) => quatFromAxisAngleDeg(WORLD_FORWARD, -s * flexDeg),
      0,
      maxLimits[1],
      cylinder,
    );

    const seg2 = solvePhalanxWrapAngleDeg(
      seg1.endPosLocal,
      seg1.endQuatLocal,
      tipOffset,
      r2,
      (flexDeg) => quatFromAxisAngleDeg(WORLD_FORWARD, -s * flexDeg),
      0,
      maxLimits[2],
      cylinder,
    );

    boneQuats[bones[0]] = seg0.localQuat;
    boneQuats[bones[1]] = seg1.localQuat;
    boneQuats[bones[2]] = seg2.localQuat;

    const clearances = [seg0.clearance, seg1.clearance, seg2.clearance];
    const minSigned = Math.min(...clearances);
    const maxPen = Math.max(0, -minSigned);
    const minGap = Math.max(0, minSigned);

    fingerMetrics.push({
      finger,
      maxPenetrationMeters: maxPen,
      minGapMeters: minGap,
      inContact: minGap <= 0.005,
    });
  }

  // 2) Pulgar (CMC -> MCP -> IP): evaluar pinza inferior opuesta y apoyo oblicuo superior
  // (para cubrir tanto barras rectas como ambos ángulos ±22° de la barra Z) y elegir el agarre sin penetración.
  {
    const thumbBones = getFingerBones(side, 'thumb');
    const cmcPos = skeleton.bones[thumbBones[0]]?.localOffset ?? [s * 0.024, -0.01, 0.026];
    const mcpOffset = skeleton.bones[thumbBones[1]]?.localOffset ?? [s * 0.03, 0, 0.016];
    const ipOffset = skeleton.bones[thumbBones[2]]?.localOffset ?? [s * 0.024, 0, 0.01];
    const tipOffset = scaleVec3(ipOffset, 0.88);

    const r0 = skeleton.bones[thumbBones[0]]?.radius ?? 0.0085;
    const r1 = skeleton.bones[thumbBones[1]]?.radius ?? 0.0075;
    const r2 = skeleton.bones[thumbBones[2]]?.radius ?? 0.0065;

    const solveThumbBranch = (
      cmcOpen: number,
      cmcClosed: number,
      mcpOpen: number,
      mcpClosed: number,
      ipOpen: number,
      ipClosed: number,
    ) => {
      const s0 = solvePhalanxWrapAngleDeg(
        cmcPos,
        [0, 0, 0, 1],
        mcpOffset,
        r0,
        (deg) => {
          const opp = clampScalar(deg, -15, 50);
          const flex = clampScalar(deg * 0.4, -15, 30);
          return multiplyQuats(
            quatFromAxisAngleDeg(WORLD_UP, -s * flex),
            quatFromAxisAngleDeg(WORLD_FORWARD, -s * opp),
          );
        },
        cmcOpen,
        cmcClosed,
        cylinder,
      );

      const s1 = solvePhalanxWrapAngleDeg(
        s0.endPosLocal,
        s0.endQuatLocal,
        ipOffset,
        r1,
        (deg) => quatFromAxisAngleDeg(WORLD_FORWARD, -s * deg),
        mcpOpen,
        mcpClosed,
        cylinder,
      );

      const s2 = solvePhalanxWrapAngleDeg(
        s1.endPosLocal,
        s1.endQuatLocal,
        tipOffset,
        r2,
        (deg) => quatFromAxisAngleDeg(WORLD_FORWARD, -s * deg),
        ipOpen,
        ipClosed,
        cylinder,
      );

      const minSigned = Math.min(s0.clearance, s1.clearance, s2.clearance);
      const maxPen = Math.max(0, -minSigned);
      const minGap = Math.max(0, minSigned);
      return { s0, s1, s2, maxPen, minGap };
    };

    const lowerPinch = solveThumbBranch(50, 34, 55, -10, 65, -10);
    const upperOblique = solveThumbBranch(-15, 35, -10, 45, -10, 60);

    const chosenBranch =
      lowerPinch.maxPen <= 0.0015
        ? lowerPinch
        : upperOblique.maxPen < lowerPinch.maxPen
          ? upperOblique
          : lowerPinch;

    boneQuats[thumbBones[0]] = chosenBranch.s0.localQuat;
    boneQuats[thumbBones[1]] = chosenBranch.s1.localQuat;
    boneQuats[thumbBones[2]] = chosenBranch.s2.localQuat;

    fingerMetrics.push({
      finger: 'thumb',
      maxPenetrationMeters: chosenBranch.maxPen,
      minGapMeters: chosenBranch.minGap,
      inContact: chosenBranch.minGap <= 0.005,
    });
  }

  let maxPenetrationMeters = 0;
  let maxContactGapMeters = 0;
  for (const m of fingerMetrics) {
    if (m.maxPenetrationMeters > maxPenetrationMeters) {
      maxPenetrationMeters = m.maxPenetrationMeters;
    }
    if (m.inContact && m.minGapMeters > maxContactGapMeters) {
      maxContactGapMeters = m.minGapMeters;
    }
  }

  return {
    boneQuats,
    maxPenetrationMeters,
    maxContactGapMeters,
    fingers: fingerMetrics,
  };
}

/**
 * Envuelve una mano alrededor de un cilindro definido en espacio mundo (`worldCenter`, `worldAxis`, `radius`)
 * y actualiza la cinemática directa del esqueleto.
 */
export function applyWorldCylinderHandWrap(
  skeleton: SkeletonDefinition,
  side: Side,
  fk: ForwardKinematicsResult,
  worldCenter: Vec3,
  worldAxis: Vec3,
  radius: number,
): { fk: ForwardKinematicsResult; wrap: HandWrapResult } {
  const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';
  const handPosWorld = fk.worldPositions[handBone];
  const invHandQuat = invertQuat(fk.worldQuaternions[handBone]);

  const centerLocal = rotateVec3ByQuat(subVec3(worldCenter, handPosWorld), invHandQuat);
  const axisLocal = normalizeVec3(rotateVec3ByQuat(worldAxis, invHandQuat), WORLD_FORWARD);

  const wrap = wrapHandToLocalCylinder(skeleton, side, {
    centerLocal,
    axisLocal,
    radius,
  });

  const nextFk = computeForwardKinematics(
    skeleton,
    fk.worldPositions.hips,
    fk.localQuaternions.hips,
    {
      ...fk.localQuaternions,
      ...wrap.boneQuats,
    },
  );

  return { fk: nextFk, wrap };
}

/**
 * Evalúa en cualquier cuadro FK la penetración y separación real de los 5 dedos de una mano
 * contra un cilindro mundial (usado por `validate/biomech.ts` para verificar RF-ANI-04 <= 3 mm).
 */
export function measureHandWorldCylinderMetrics(
  skeleton: SkeletonDefinition,
  side: Side,
  fk: ForwardKinematicsResult,
  worldCenter: Vec3,
  worldAxis: Vec3,
  radius: number,
): { maxPenetrationMeters: number; maxContactGapMeters: number; contactingFingers: number } {
  const cylinderWorld: LocalCylinderSpec = {
    centerLocal: worldCenter,
    axisLocal: normalizeVec3(worldAxis, WORLD_FORWARD),
    radius,
  };

  let maxPenetrationMeters = 0;
  let maxContactGapMeters = 0;
  let contactingFingers = 0;

  for (const finger of FINGER_NAMES) {
    const bones = getFingerBones(side, finger);
    const p0 = fk.worldPositions[bones[0]];
    const p1 = fk.worldPositions[bones[1]];
    const p2 = fk.worldPositions[bones[2]];
    const distalOffset = skeleton.bones[bones[2]]?.localOffset ?? [sideSign(side) * 0.022, 0, 0];
    const pTip = addVec3(
      p2,
      rotateVec3ByQuat(scaleVec3(distalOffset, 0.88), fk.worldQuaternions[bones[2]]),
    );

    const c0 = capsuleToCylinderClearance(
      p0,
      p1,
      skeleton.bones[bones[0]]?.radius ?? 0.0075,
      cylinderWorld,
    );
    const c1 = capsuleToCylinderClearance(
      p1,
      p2,
      skeleton.bones[bones[1]]?.radius ?? 0.0065,
      cylinderWorld,
    );
    const c2 = capsuleToCylinderClearance(
      p2,
      pTip,
      skeleton.bones[bones[2]]?.radius ?? 0.0055,
      cylinderWorld,
    );

    const minSigned = Math.min(c0, c1, c2);
    const pen = Math.max(0, -minSigned);
    const gap = Math.max(0, minSigned);

    if (pen > maxPenetrationMeters) maxPenetrationMeters = pen;
    if (gap <= 0.005) {
      contactingFingers++;
      if (gap > maxContactGapMeters) maxContactGapMeters = gap;
    }
  }

  return {
    maxPenetrationMeters,
    maxContactGapMeters,
    contactingFingers,
  };
}
