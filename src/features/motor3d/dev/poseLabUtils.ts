import {
  DEFAULT_ROOT_POS_H,
  IDENTITY_EULER,
  ankle,
  composeBoneEuler,
  hip,
  knee,
  lowerArm,
  neck,
  normalizeZero,
  shoulder,
  spine,
  wrist,
  type EulerDeg,
  type ExerciseDefinition,
  type HandPoseId,
  type HumanBone,
  type PoseKey,
  type Vec3,
} from '../core';

export function isDevToolsAuthorized(devToolsFlag: boolean | undefined): boolean {
  return devToolsFlag === true;
}

export interface AnatomicalDeltaParams {
  rootDx: number;
  rootDy: number;
  rootDz: number;
  pelvisPitch: number;
  pelvisYaw: number;
  spineFlex: number;
  spineLat: number;
  spineRot: number;
  neckFlex: number;
  shFlex: number;
  shAbd: number;
  shRot: number;
  elbowFlex: number;
  forearmPron: number;
  wristFlex: number;
  hipFlex: number;
  hipAbd: number;
  hipRot: number;
  kneeFlex: number;
  ankleDorsi: number;
  handPose: HandPoseId;
}

export const ZERO_ANATOMICAL_DELTAS: AnatomicalDeltaParams = {
  rootDx: 0,
  rootDy: 0,
  rootDz: 0,
  pelvisPitch: 0,
  pelvisYaw: 0,
  spineFlex: 0,
  spineLat: 0,
  spineRot: 0,
  neckFlex: 0,
  shFlex: 0,
  shAbd: 0,
  shRot: 0,
  elbowFlex: 0,
  forearmPron: 0,
  wristFlex: 0,
  hipFlex: 0,
  hipAbd: 0,
  hipRot: 0,
  kneeFlex: 0,
  ankleDorsi: 0,
  handPose: 'relajada',
};

function roundNum(n: number, decimals = 4): number {
  const f = 10 ** decimals;
  return normalizeZero(Math.round(n * f) / f);
}

function isNearZeroEuler(e: EulerDeg | undefined): boolean {
  if (!e) return true;
  return Math.abs(e[0]) < 1e-4 && Math.abs(e[1]) < 1e-4 && Math.abs(e[2]) < 1e-4;
}

function addBoneDelta(
  bones: Partial<Record<HumanBone, EulerDeg>>,
  bone: HumanBone,
  delta: EulerDeg,
): void {
  if (isNearZeroEuler(delta)) return;
  const existing = bones[bone] ?? IDENTITY_EULER;
  bones[bone] = composeBoneEuler(existing, delta);
}

/**
 * Compone ajustes anatómicos interactivos de Pose Lab sobre una `PoseKey` base.
 * Con `ZERO_ANATOMICAL_DELTAS` conserva intactas las rotaciones y posición de `basePose`.
 */
export function applyAnatomicalDeltasToPose(
  basePose: PoseKey,
  deltas: AnatomicalDeltaParams,
  overrideHands = false,
): PoseKey {
  const basePos = basePose.root?.position ?? DEFAULT_ROOT_POS_H;
  const baseRot = basePose.root?.rotation ?? IDENTITY_EULER;

  const nextPos: Vec3 = [
    roundNum(basePos[0] + deltas.rootDx),
    roundNum(basePos[1] + deltas.rootDy),
    roundNum(basePos[2] + deltas.rootDz),
  ];

  const pelvisDelta: EulerDeg = [deltas.pelvisPitch, deltas.pelvisYaw, 0];
  const nextRot = isNearZeroEuler(pelvisDelta) ? baseRot : composeBoneEuler(baseRot, pelvisDelta);

  const bones: Partial<Record<HumanBone, EulerDeg>> = {
    ...(basePose.bones ?? {}),
  };

  if (deltas.spineFlex !== 0 || deltas.spineLat !== 0 || deltas.spineRot !== 0) {
    const sp = spine({
      flex: deltas.spineFlex,
      lat: deltas.spineLat,
      rot: deltas.spineRot,
    });
    addBoneDelta(bones, 'spine', sp.spine);
    addBoneDelta(bones, 'chest', sp.chest);
    addBoneDelta(bones, 'upperChest', sp.upperChest);
  }

  if (deltas.neckFlex !== 0) {
    addBoneDelta(bones, 'neck', neck({ flex: deltas.neckFlex }));
  }

  for (const side of ['left', 'right'] as const) {
    const upperArmBone: HumanBone = side === 'left' ? 'leftUpperArm' : 'rightUpperArm';
    const lowerArmBone: HumanBone = side === 'left' ? 'leftLowerArm' : 'rightLowerArm';
    const handBone: HumanBone = side === 'left' ? 'leftHand' : 'rightHand';
    const upperLegBone: HumanBone = side === 'left' ? 'leftUpperLeg' : 'rightUpperLeg';
    const lowerLegBone: HumanBone = side === 'left' ? 'leftLowerLeg' : 'rightLowerLeg';
    const footBone: HumanBone = side === 'left' ? 'leftFoot' : 'rightFoot';

    // Para shoulder, abd=90 es identidad T-pose; para sumar un delta relativo sobre la pose actual
    // componemos respecto a shoulder(side, { abd: 90 }) = [0, 0, 0].
    if (deltas.shFlex !== 0 || deltas.shAbd !== 0 || deltas.shRot !== 0) {
      const shDelta = shoulder(side, {
        flex: deltas.shFlex,
        abd: 90 + deltas.shAbd,
        rot: deltas.shRot,
      });
      addBoneDelta(bones, upperArmBone, shDelta);
    }

    if (deltas.elbowFlex !== 0 || deltas.forearmPron !== 0) {
      addBoneDelta(
        bones,
        lowerArmBone,
        lowerArm(side, { flex: deltas.elbowFlex, pron: deltas.forearmPron }),
      );
    }

    if (deltas.wristFlex !== 0) {
      addBoneDelta(bones, handBone, wrist(side, { flex: deltas.wristFlex }));
    }

    if (deltas.hipFlex !== 0 || deltas.hipAbd !== 0 || deltas.hipRot !== 0) {
      addBoneDelta(
        bones,
        upperLegBone,
        hip(side, { flex: deltas.hipFlex, abd: deltas.hipAbd, rot: deltas.hipRot }),
      );
    }

    if (deltas.kneeFlex !== 0) {
      addBoneDelta(bones, lowerLegBone, knee(side, deltas.kneeFlex));
    }

    if (deltas.ankleDorsi !== 0) {
      addBoneDelta(bones, footBone, ankle(side, { dorsi: deltas.ankleDorsi }));
    }
  }

  const hands = overrideHands ? { left: deltas.handPose, right: deltas.handPose } : basePose.hands;

  return {
    root: {
      position: nextPos,
      ...(!isNearZeroEuler(nextRot) ? { rotation: nextRot } : {}),
    },
    ...(Object.keys(bones).length > 0 ? { bones } : {}),
    ...(hands ? { hands } : {}),
    ...(basePose.gaze !== undefined ? { gaze: basePose.gaze } : {}),
  };
}

function formatVec3(v: Vec3, decimals = 3): string {
  return `[${roundNum(v[0], decimals)}, ${roundNum(v[1], decimals)}, ${roundNum(v[2], decimals)}]`;
}

/**
 * Serializa una `PoseKey` a código TypeScript limpio y tipado ("Copiar como TS", design.md §5.17).
 */
export function serializePoseKeyToTs(poseName: string, pose: PoseKey): string {
  const safeName = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(poseName) ? poseName : `'${poseName}'`;
  const lines: string[] = [`${safeName}: {`];

  if (pose.root) {
    const rotPart =
      pose.root.rotation && !isNearZeroEuler(pose.root.rotation)
        ? `, rotation: ${formatVec3(pose.root.rotation, 2)}`
        : '';
    lines.push(`  root: { position: ${formatVec3(pose.root.position, 4)}${rotPart} },`);
  }

  if (pose.bones && Object.keys(pose.bones).length > 0) {
    lines.push('  bones: {');
    for (const [bone, euler] of Object.entries(pose.bones) as Array<
      [HumanBone, EulerDeg | undefined]
    >) {
      if (euler && !isNearZeroEuler(euler)) {
        lines.push(`    ${bone}: ${formatVec3(euler, 2)},`);
      }
    }
    lines.push('  },');
  }

  if (pose.hands && (pose.hands.left || pose.hands.right)) {
    const parts: string[] = [];
    if (pose.hands.left) parts.push(`left: '${pose.hands.left}'`);
    if (pose.hands.right) parts.push(`right: '${pose.hands.right}'`);
    lines.push(`  hands: { ${parts.join(', ')} },`);
  }

  if (pose.gaze !== undefined) {
    if (typeof pose.gaze === 'string') {
      lines.push(`  gaze: '${pose.gaze}',`);
    } else if (Array.isArray(pose.gaze)) {
      lines.push(`  gaze: ${formatVec3(pose.gaze, 3)},`);
    } else {
      lines.push(`  gaze: { follow: '${pose.gaze.follow}' },`);
    }
  }

  lines.push('},');
  return lines.join('\n');
}

export function createFallbackSandboxExercise(): ExerciseDefinition {
  return {
    id: 'sentadilla_copa',
    category: 'pierna',
    contexts: ['F'],
    environment: 'casa',
    equipment: [],
    tempo: {
      kind: 'reps',
      eccentric: 2,
      bottomHold: 1,
      concentric: 1,
      topHold: 0.5,
      startAt: 'top',
    },
    poses: {
      tpose: {
        root: { position: [0, 1, 0] },
        hands: { left: 'relajada', right: 'relajada' },
      },
    },
    timeline: [
      { at: 'start', pose: 'tpose' },
      { at: 'end', pose: 'tpose' },
    ],
    ik: [],
    muscles: [],
    angles: [],
    faults: [],
    camera: {
      default: {
        position: [1.7, 1.15, 2.5],
        target: [0, 0.88, 0],
        fov: 36,
      },
    },
    checks: [],
  };
}
