import type {
  HumanBone,
  IKChainName,
  IKDiagnostic,
  Quat,
  SkeletonDefinition,
  Vec3,
} from '../types';
import {
  IK_CHAIN_BONES,
  computeForwardKinematics,
  getEffectiveParent,
  type ForwardKinematicsResult,
} from '../skeleton/canonical';
import {
  WORLD_DOWN,
  WORLD_FORWARD,
  WORLD_LEFT,
  addVec3,
  clampScalar,
  crossVec3,
  distanceVec3,
  dotVec3,
  invertQuat,
  lengthVec3,
  multiplyQuats,
  normalizeVec3,
  quatFromUnitVectors,
  rotateVec3ByQuat,
  scaleVec3,
  slerpQuat,
  subVec3,
} from '../skeleton/conventions';

export interface TwoBoneIKOptions {
  /** Peso de mezcla [0, 1] con la rotación FK existente (por defecto 1). */
  weight?: number;
  /** Umbral de inicio del IK suave como fracción de L1 + L2 (por defecto 0.98). */
  softStartRatio?: number;
  /** Umbral de alcanzabilidad máxima antes de marcar `unreachable: true` (por defecto 0.995). */
  maxReachRatio?: number;
}

export interface TwoBoneIKResult {
  fk: ForwardKinematicsResult;
  diagnostic: IKDiagnostic;
}

/**
 * Curva C¹ de IK suave a partir de `softStartRatio` (98 % de extensión):
 * - Para d <= s0: identidad exacta (error 0.000 mm).
 * - Para d > s0: compresión polinómica monótona g(t) = t - t^n / n con derivada C¹ = 1 en s0
 *   y derivada 0 en Lmax, eliminando el latigazo 1/sin(θ) en rodilla/codo mientras garantiza
 *   error posicional < 0.85 mm (≤ 1 mm) en todo punto alcanzable.
 */
export function computeSoftReachDistance(
  rawDist: number,
  minDist: number,
  maxDist: number,
  softStartRatio = 0.98,
): number {
  if (rawDist <= minDist) return minDist;
  const s0 = maxDist * clampScalar(softStartRatio, 0.85, 0.999);
  if (rawDist <= s0) return rawDist;

  const span = maxDist - s0;
  if (span <= 1e-6) return maxDist - 1e-4;

  // Elegir exponente n para asegurar que el acortamiento máximo en t=1 (span / n) sea <= 0.8 mm
  const n = Math.max(6, Math.ceil(span / 0.0008));
  const t = (rawDist - s0) / span;
  const g = t >= 1 ? 1 - 1 / n : t - Math.pow(t, n) / n;
  return s0 + span * g;
}

function getLocalHingeAxis(chain: IKChainName): Vec3 {
  switch (chain) {
    case 'leftLeg':
    case 'rightLeg':
      // knee(side, +flex) rota +flex alrededor de +X local
      return WORLD_LEFT;
    case 'leftArm':
      // elbow('left', +flex) rota -flex alrededor de +Y local -> eje positivo [0, -1, 0]
      return [0, -1, 0];
    case 'rightArm':
      // elbow('right', +flex) rota +flex alrededor de +Y local -> eje positivo [0, +1, 0]
      return [0, 1, 0];
  }
}

/**
 * Resuelve analíticamente una cadena IK de 2 huesos en espacio mundo (ley de cosenos + plano polar),
 * orienta el eje de bisagra de rodilla/codo perpendicular al plano IK y reconvierte a rotaciones
 * locales normalizadas recalculando la cinemática directa.
 */
export function solveTwoBoneIK(
  skeleton: SkeletonDefinition,
  chainName: IKChainName,
  fk: ForwardKinematicsResult,
  targetWorld: Vec3,
  poleWorld: Vec3,
  options: TwoBoneIKOptions = {},
): TwoBoneIKResult {
  const weight = clampScalar(options.weight ?? 1, 0, 1);
  const softStartRatio = options.softStartRatio ?? 0.98;
  const maxReachRatio = options.maxReachRatio ?? 0.995;

  const chain = IK_CHAIN_BONES[chainName];
  const rootPos = fk.worldPositions[chain.root];
  const midDef = skeleton.bones[chain.mid];
  const endDef = skeleton.bones[chain.end];

  if (!midDef || !endDef) {
    return {
      fk,
      diagnostic: {
        chain: chainName,
        targetPosition: targetWorld,
        achievedPosition: fk.worldPositions[chain.end],
        errorMeters: distanceVec3(fk.worldPositions[chain.end], targetWorld),
        extensionRatio: 0,
        unreachable: false,
      },
    };
  }

  const v1Local = midDef.localOffset;
  const v2Local = endDef.localOffset;
  const l1 = lengthVec3(v1Local);
  const l2 = lengthVec3(v2Local);
  const maxLen = l1 + l2;
  const minLen = Math.abs(l1 - l2) + 1e-4;

  const toTarget = subVec3(targetWorld, rootPos);
  const rawDist = lengthVec3(toTarget);
  const extensionRatio = maxLen > 0 ? rawDist / maxLen : 0;
  const unreachable = extensionRatio > maxReachRatio;

  if (weight <= 0 || maxLen < 1e-6) {
    const achieved = fk.worldPositions[chain.end];
    return {
      fk,
      diagnostic: {
        chain: chainName,
        targetPosition: targetWorld,
        achievedPosition: achieved,
        errorMeters: distanceVec3(achieved, targetWorld),
        extensionRatio,
        unreachable,
      },
    };
  }

  const d = computeSoftReachDistance(rawDist, minLen, maxLen, softStartRatio);
  const uDir = normalizeVec3(toTarget, WORLD_DOWN);
  const effectiveEnd = addVec3(rootPos, scaleVec3(uDir, d));

  // Ley de cosenos en el triángulo (rootPos, midTarget, effectiveEnd)
  const cosAlpha = clampScalar((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const proj = l1 * cosAlpha;
  const perp = Math.sqrt(Math.max(0, l1 * l1 - proj * proj));

  // Proyectar vector polar ortogonalmente a uDir
  const rawPole = subVec3(poleWorld, rootPos);
  let poleOrtho = subVec3(rawPole, scaleVec3(uDir, dotVec3(rawPole, uDir)));
  if (lengthVec3(poleOrtho) < 1e-6) {
    const currentMidVec = subVec3(fk.worldPositions[chain.mid], rootPos);
    poleOrtho = subVec3(currentMidVec, scaleVec3(uDir, dotVec3(currentMidVec, uDir)));
  }
  if (lengthVec3(poleOrtho) < 1e-6) {
    const fallbackAxis = Math.abs(dotVec3(uDir, WORLD_FORWARD)) < 0.9 ? WORLD_FORWARD : WORLD_LEFT;
    poleOrtho = crossVec3(uDir, fallbackAxis);
  }
  const pDir = normalizeVec3(poleOrtho, WORLD_FORWARD);

  const midTarget = addVec3(addVec3(rootPos, scaleVec3(uDir, proj)), scaleVec3(pDir, perp));
  const dir1Target = normalizeVec3(subVec3(midTarget, rootPos), WORLD_DOWN);
  const dir2Target = normalizeVec3(subVec3(effectiveEnd, midTarget), WORLD_DOWN);

  // 1) Orientar hueso superior (rootBone) desde su dirección FK actual hacia dir1Target
  const qRootWorldFK = fk.worldQuaternions[chain.root];
  const dir1LocalNorm = normalizeVec3(v1Local, WORLD_DOWN);
  const dir1WorldFK = rotateVec3ByQuat(dir1LocalNorm, qRootWorldFK);
  const qSwing1 = quatFromUnitVectors(dir1WorldFK, dir1Target);
  let qRootWorldSolved = multiplyQuats(qSwing1, qRootWorldFK);

  // Alinear el eje de bisagra del hueso superior con la normal del plano IK (dir1Target × dir2Target)
  // para que la rodilla o el codo operen como bisagra pura sin valgo/varo artificial
  const planeCross = crossVec3(dir1Target, dir2Target);
  if (lengthVec3(planeCross) > 1e-5) {
    const planeNormal = normalizeVec3(planeCross);
    const hingeLocal = getLocalHingeAxis(chainName);
    const currentHingeWorld = rotateVec3ByQuat(hingeLocal, qRootWorldSolved);
    // Proyectar ortogonalmente a dir1Target para garantizar giro puramente axial alrededor del hueso superior
    const hingeProj = subVec3(
      currentHingeWorld,
      scaleVec3(dir1Target, dotVec3(currentHingeWorld, dir1Target)),
    );
    if (lengthVec3(hingeProj) > 1e-5) {
      const qTwist1 = quatFromUnitVectors(normalizeVec3(hingeProj), planeNormal);
      qRootWorldSolved = multiplyQuats(qTwist1, qRootWorldSolved);
    }
  }

  const rootParent = getEffectiveParent(skeleton, chain.root) ?? 'hips';
  const qRootParentWorld = fk.worldQuaternions[rootParent];
  const qRootLocalTarget = multiplyQuats(invertQuat(qRootParentWorld), qRootWorldSolved);
  const qRootLocalBlended =
    weight < 1
      ? slerpQuat(fk.localQuaternions[chain.root], qRootLocalTarget, weight)
      : qRootLocalTarget;
  const qRootWorldFinal = multiplyQuats(qRootParentWorld, qRootLocalBlended);

  // 2) Orientar hueso intermedio (midBone) hacia dir2Target conservando su pronosupinación FK
  const qMidLocalFK = fk.localQuaternions[chain.mid];
  const qMidWorldFromFK = multiplyQuats(qRootWorldFinal, qMidLocalFK);
  const dir2LocalNorm = normalizeVec3(v2Local, WORLD_DOWN);
  const dir2WorldCurrent = rotateVec3ByQuat(dir2LocalNorm, qMidWorldFromFK);
  const qSwing2 = quatFromUnitVectors(dir2WorldCurrent, dir2Target);
  const qMidWorldSolved = multiplyQuats(qSwing2, qMidWorldFromFK);
  const qMidLocalTarget = multiplyQuats(invertQuat(qRootWorldFinal), qMidWorldSolved);
  const qMidLocalBlended =
    weight < 1 ? slerpQuat(qMidLocalFK, qMidLocalTarget, weight) : qMidLocalTarget;

  // 3) Recomputar FK con las rotaciones locales actualizadas
  const updatedLocalQuats: Partial<Record<HumanBone, Quat>> = {
    ...fk.localQuaternions,
    [chain.root]: qRootLocalBlended,
    [chain.mid]: qMidLocalBlended,
  };

  const nextFk = computeForwardKinematics(
    skeleton,
    fk.worldPositions.hips,
    fk.localQuaternions.hips,
    updatedLocalQuats,
  );

  const achievedPosition = nextFk.worldPositions[chain.end];
  return {
    fk: nextFk,
    diagnostic: {
      chain: chainName,
      targetPosition: targetWorld,
      achievedPosition,
      errorMeters: distanceVec3(achievedPosition, targetWorld),
      extensionRatio,
      unreachable,
    },
  };
}
