import type { HumanBone, Side } from '../types';

export interface RangeDeg {
  min: number;
  max: number;
}

/**
 * Tabla de límites anatómicos de referencia en grados (design.md §5.6).
 * Nota documentada: en `shoulder.abd` se admite hasta -45° de aducción horizontal/frontal
 * para permitir juntar las manos frente al esternón (sentadilla copa, rodillo, agarre estrecho).
 */
export const ANATOMICAL_LIMITS = {
  hip: {
    flexion: { min: -25, max: 125 } as RangeDeg, // extensión 0–25, flexión 0–125
    abduction: { min: -25, max: 45 } as RangeDeg, // aducción 0–25, abducción 0–45
    rotation: { min: -40, max: 45 } as RangeDeg, // interna 0–40 (-), externa 0–45 (+)
  },
  knee: {
    flexion: { min: -5, max: 145 } as RangeDeg, // hiperextensión <= 5, flexión 0–145
  },
  ankle: {
    dorsiflexion: { min: -50, max: 25 } as RangeDeg, // plantar 0–50 (-), dorsi 0–25 (+)
    inversion: { min: -25, max: 35 } as RangeDeg,
    twist: { min: -20, max: 20 } as RangeDeg,
  },
  toes: {
    extension: { min: -15, max: 60 } as RangeDeg, // extensión 0–60
  },
  spineSegment: {
    flexion: { min: -15, max: 20 } as RangeDeg, // extensión 0–15, flexión 0–20
    lateral: { min: -12, max: 12 } as RangeDeg, // ±12
    rotation: { min: -15, max: 15 } as RangeDeg, // ±15
  },
  neck: {
    flexion: { min: -45, max: 45 } as RangeDeg, // 0–45 / 0–45
    lateral: { min: -35, max: 35 } as RangeDeg,
    rotation: { min: -60, max: 60 } as RangeDeg, // ±60
  },
  clavicle: {
    elevation: { min: -10, max: 30 } as RangeDeg, // elevación 0–30 (ligera depresión -10)
    protraction: { min: -15, max: 15 } as RangeDeg, // ±15
  },
  shoulder: {
    flexion: { min: -50, max: 180 } as RangeDeg, // extensión 0–50, flexión 0–180
    abduction: { min: -45, max: 180 } as RangeDeg, // aducción frontal 0–45, abducción 0–180
    rotation: { min: -70, max: 90 } as RangeDeg, // interna 0–70 (-), externa 0–90 (+)
  },
  elbow: {
    flexion: { min: -5, max: 150 } as RangeDeg, // hiperextensión <= 5, flexión 0–150
    pronation: { min: -85, max: 80 } as RangeDeg, // supinación 0–85 (-), pronación 0–80 (+)
  },
  wrist: {
    flexion: { min: -70, max: 70 } as RangeDeg, // flex 0–70 / ext 0–70
    deviation: { min: -25, max: 25 } as RangeDeg, // ±25
    twist: { min: -25, max: 25 } as RangeDeg,
  },
  finger: {
    mcpFlexion: { min: -10, max: 90 } as RangeDeg, // 0–90 (+10 hiperext pasiva en apoyo plano)
    mcpSpread: { min: -20, max: 20 } as RangeDeg,
    pipFlexion: { min: 0, max: 100 } as RangeDeg, // 0–100
    dipFlexion: { min: 0, max: 80 } as RangeDeg, // 0–80
  },
  thumb: {
    cmcFlexion: { min: -15, max: 50 } as RangeDeg, // 0–50
    cmcOpposition: { min: -20, max: 55 } as RangeDeg,
    mcpFlexion: { min: -10, max: 55 } as RangeDeg, // 0–55
    ipFlexion: { min: -10, max: 80 } as RangeDeg, // 0–80
  },
} as const;

export type JointFamily =
  | { kind: 'root' }
  | { kind: 'optionalCranial' }
  | { kind: 'spine' }
  | { kind: 'neck' }
  | { kind: 'clavicle'; side: Side }
  | { kind: 'shoulder'; side: Side }
  | { kind: 'elbow'; side: Side }
  | { kind: 'wrist'; side: Side }
  | { kind: 'hip'; side: Side }
  | { kind: 'knee'; side: Side }
  | { kind: 'ankle'; side: Side }
  | { kind: 'toes'; side: Side }
  | { kind: 'fingerMcp'; side: Side }
  | { kind: 'fingerPip'; side: Side }
  | { kind: 'fingerDip'; side: Side }
  | { kind: 'thumbCmc'; side: Side }
  | { kind: 'thumbMcp'; side: Side }
  | { kind: 'thumbIp'; side: Side };

export function classifyBoneJoint(bone: HumanBone): JointFamily {
  if (bone === 'hips') return { kind: 'root' };
  if (bone === 'jaw' || bone === 'leftEye' || bone === 'rightEye') {
    return { kind: 'optionalCranial' };
  }
  if (bone === 'spine' || bone === 'chest' || bone === 'upperChest') {
    return { kind: 'spine' };
  }
  if (bone === 'neck' || bone === 'head') {
    return { kind: 'neck' };
  }

  const side: Side = bone.startsWith('left') ? 'left' : 'right';
  const suffix = bone.startsWith('left') ? bone.slice(4) : bone.slice(5);

  switch (suffix) {
    case 'Shoulder':
      return { kind: 'clavicle', side };
    case 'UpperArm':
      return { kind: 'shoulder', side };
    case 'LowerArm':
      return { kind: 'elbow', side };
    case 'Hand':
      return { kind: 'wrist', side };
    case 'UpperLeg':
      return { kind: 'hip', side };
    case 'LowerLeg':
      return { kind: 'knee', side };
    case 'Foot':
      return { kind: 'ankle', side };
    case 'Toes':
      return { kind: 'toes', side };
    case 'ThumbMetacarpal':
      return { kind: 'thumbCmc', side };
    case 'ThumbProximal':
      return { kind: 'thumbMcp', side };
    case 'ThumbDistal':
      return { kind: 'thumbIp', side };
  }

  if (suffix.endsWith('Proximal')) return { kind: 'fingerMcp', side };
  if (suffix.endsWith('Intermediate')) return { kind: 'fingerPip', side };
  return { kind: 'fingerDip', side };
}
