import type { ExerciseCategory, ExerciseContext, ExerciseId } from '@/data/plan/enlaces';

export type { ExerciseCategory, ExerciseContext, ExerciseId };

export type Side = 'left' | 'right';
export type AvatarId = 'hombre' | 'mujer';
export type AvatarZoneId =
  'piel' | 'camiseta' | 'short' | 'medias' | 'zapatillas' | 'pelo' | 'detalle';
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]
export type EulerDeg = [number, number, number]; // Orden XYZ local en grados (marco normalizado T-pose)

export type HumanBone =
  // Tronco y cabeza (9: 6 articulares + 3 craneales opcionales VRM 1.0)
  | 'hips'
  | 'spine'
  | 'chest'
  | 'upperChest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'leftEye'
  | 'rightEye'
  // Extremidad superior izquierda (4)
  | 'leftShoulder'
  | 'leftUpperArm'
  | 'leftLowerArm'
  | 'leftHand'
  // Extremidad superior derecha (4)
  | 'rightShoulder'
  | 'rightUpperArm'
  | 'rightLowerArm'
  | 'rightHand'
  // Dedos mano izquierda (15)
  | 'leftThumbMetacarpal'
  | 'leftThumbProximal'
  | 'leftThumbDistal'
  | 'leftIndexProximal'
  | 'leftIndexIntermediate'
  | 'leftIndexDistal'
  | 'leftMiddleProximal'
  | 'leftMiddleIntermediate'
  | 'leftMiddleDistal'
  | 'leftRingProximal'
  | 'leftRingIntermediate'
  | 'leftRingDistal'
  | 'leftLittleProximal'
  | 'leftLittleIntermediate'
  | 'leftLittleDistal'
  // Dedos mano derecha (15)
  | 'rightThumbMetacarpal'
  | 'rightThumbProximal'
  | 'rightThumbDistal'
  | 'rightIndexProximal'
  | 'rightIndexIntermediate'
  | 'rightIndexDistal'
  | 'rightMiddleProximal'
  | 'rightMiddleIntermediate'
  | 'rightMiddleDistal'
  | 'rightRingProximal'
  | 'rightRingIntermediate'
  | 'rightRingDistal'
  | 'rightLittleProximal'
  | 'rightLittleIntermediate'
  | 'rightLittleDistal'
  // Extremidad inferior izquierda (4)
  | 'leftUpperLeg'
  | 'leftLowerLeg'
  | 'leftFoot'
  | 'leftToes'
  // Extremidad inferior derecha (4)
  | 'rightUpperLeg'
  | 'rightLowerLeg'
  | 'rightFoot'
  | 'rightToes';

export type HandPoseId =
  'relajada' | 'puno_relajado' | 'plana' | 'agarre_cilindro' | 'copa' | 'apoyo_muslo' | 'antebrazo';

export type MuscleRegion =
  | 'cuadriceps'
  | 'isquios'
  | 'gluteos'
  | 'gemelos'
  | 'aductores'
  | 'flexoresCadera'
  | 'abdomen'
  | 'oblicuos'
  | 'lumbar'
  | 'dorsales'
  | 'trapecioRomboides'
  | 'pectoral'
  | 'deltoideAnterior'
  | 'deltoideLateral'
  | 'deltoidePosterior'
  | 'biceps'
  | 'triceps'
  | 'antebrazo';

export type EquipmentId = string;
export type PropId = string;

export type EquipmentType = 'dumbbell' | 'barbell' | 'ezbar' | 'abwheel' | 'mat';
export type PropType = 'wall' | 'step' | 'doorframe' | 'bedEdge' | 'towel' | 'terrain';

export interface PoseKey {
  /** Posición (en unidades H = altura de cadera) y rotación de hips en el marco normalizado. */
  root?: { position: Vec3; rotation?: EulerDeg };
  /** Rotaciones locales Euler XYZ (grados) por hueso en el marco normalizado T-pose. */
  bones?: Partial<Record<HumanBone, EulerDeg>>;
  /** Pose base de cada mano. */
  hands?: Partial<Record<Side, HandPoseId>>;
  /** Objetivo de mirada de cuello/cabeza. */
  gaze?: 'forward' | Vec3 | { follow: 'leftHand' | 'rightHand' | EquipmentId };
}

export type TempoPhase =
  'eccentric' | 'bottomHold' | 'concentric' | 'topHold' | 'cycle' | 'enter' | 'hold' | 'exit';

export type TempoEvent =
  | 'repStart'
  | 'eccentricEnd'
  | 'concentricStart'
  | 'concentricEnd'
  | 'repEnd'
  | 'holdStart'
  | 'holdEnd'
  | 'segmentChange';

export type TempoMark =
  'start' | 'eccentricEnd' | 'bottomHoldEnd' | 'concentricEnd' | 'topHoldEnd' | 'end';

export type EaseCurve = 'linear' | 'smooth' | 'easeIn' | 'easeOut';

export interface TimelineKey {
  at: TempoMark | number;
  pose: string;
  ease?: EaseCurve;
}

export type TempoSpec =
  | {
      kind: 'reps';
      eccentric: number;
      bottomHold: number;
      concentric: number;
      topHold: number;
      startAt: 'top' | 'bottom';
    }
  | { kind: 'cycle'; periodSec: number }
  | {
      kind: 'hold';
      enterSec: number;
      holdSec: number;
      exitSec: number;
      breathPeriodSec: number;
    }
  | {
      kind: 'sequence';
      segments: { label: string; tempo: TempoSpec; timeline: TimelineKey[] }[];
    };

export type IKChainName = 'leftLeg' | 'rightLeg' | 'leftArm' | 'rightArm';

export type IKTarget =
  | { kind: 'world'; position: Vec3 }
  | { kind: 'grip'; equipment: EquipmentId; grip: string }
  | { kind: 'surface'; prop: PropId; point: Vec3 }
  | { kind: 'bone'; bone: HumanBone; offset: Vec3 };

export interface GripFrame {
  position: Vec3;
  axis: Vec3;
  palmDirection: Vec3;
  radius: number;
}

export interface EquipmentTransform {
  id: EquipmentId;
  type: EquipmentType;
  position: Vec3;
  rotation: EulerDeg;
  quaternion: Quat;
  grips: Record<string, GripFrame>;
  wheelAngleRad?: number;
}

export interface SolveState {
  u: number;
  rep: number;
  side: Side;
  phase: TempoPhase;
  hipHeight: number;
  skeleton?: SkeletonDefinition;
  poseA?: string;
  poseB?: string;
  blendWeight?: number;
  faultId?: string;
  faultAmount?: number;
  boneWorldPositions: Partial<Record<HumanBone, Vec3>>;
  equipmentTransforms: Record<EquipmentId, EquipmentTransform>;
}

export interface IKConstraint {
  chain: IKChainName;
  target: IKTarget | ((s: SolveState) => IKTarget);
  pole: Vec3 | { relativeTo: HumanBone; offset: Vec3 } | ((s: SolveState) => Vec3);
  alignEnd?: 'ground' | 'grip' | 'surface';
  headingHint?: Vec3 | ((s: SolveState) => Vec3);
  groundYAtToes?: number | ((s: SolveState) => number);
  heelLiftDeg?: number | ((s: SolveState) => number);
  surfaceNormal?: Vec3 | ((s: SolveState) => Vec3);
  fingerDirectionHint?: Vec3 | ((s: SolveState) => Vec3);
  weight?: number | ((u: number) => number);
}

export type EquipmentDriver =
  | {
      kind: 'attach';
      to: HumanBone;
      offset: Vec3;
      rotation?: EulerDeg;
      units?: 'meters' | 'H';
    }
  | {
      kind: 'path';
      keys: Record<string, { position: Vec3; rotation?: EulerDeg }>;
      faultKeys?: Record<string, Record<string, { position?: Vec3; rotation?: EulerDeg }>>;
      units?: 'H' | 'meters';
    }
  | {
      kind: 'static';
      position: Vec3;
      rotation?: EulerDeg;
      units?: 'meters' | 'H';
    };

export interface EquipmentSpec {
  id: EquipmentId;
  type: EquipmentType;
  params: Record<string, number>;
  driver: EquipmentDriver;
}

export interface PropSpec {
  id: PropId;
  type: PropType;
  params: Record<string, number>;
  position: Vec3;
  rotation?: EulerDeg;
}

export type AngleMeasure =
  | 'kneeFlexion'
  | 'hipFlexion'
  | 'hipExtension'
  | 'hipAbduction'
  | 'trunkFromVertical'
  | 'elbowFlexion'
  | 'elbowExtensionAngle'
  | 'shoulderAbduction'
  | 'shoulderFlexion'
  | 'shoulderHorizontalAbduction'
  | 'ankleDorsiflexion'
  | 'anklePlantarFlexion'
  | 'spineFlexionSum'
  | 'pelvisTilt'
  | 'pelvisRotation'
  | 'trunkRotation'
  | 'scapularElevation';

export interface AngleSpec {
  id: string;
  label: string;
  measure: AngleMeasure;
  side?: Side;
  target?: { pose: string; min: number; max: number };
}

export interface MeasuredAngle {
  id: string;
  label: string;
  measure: AngleMeasure;
  side?: Side;
  degrees: number;
  inTarget: boolean | null;
}

export interface MuscleSpec {
  region: MuscleRegion;
  side?: Side | 'both';
  level: number | Partial<Record<TempoPhase, number>>;
}

export interface FaultSpec {
  id: string;
  overrides: Record<string, PoseKey>;
  regions: MuscleRegion[];
  amount?: number;
}

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov?: number;
}

export type PointRef =
  | { kind: 'bone'; bone: HumanBone; offset?: Vec3 }
  | { kind: 'equipment'; equipment: EquipmentId; grip?: string; offset?: Vec3 }
  | { kind: 'prop'; prop: PropId; point?: Vec3 }
  | { kind: 'world'; position: Vec3 };

export interface LimitViolation {
  bone: HumanBone;
  component: string;
  degrees: number;
  min: number;
  max: number;
}

export interface IKDiagnostic {
  chain: IKChainName;
  targetPosition: Vec3;
  achievedPosition: Vec3;
  errorMeters: number;
  extensionRatio: number;
  unreachable: boolean;
}

export interface FingerWrapDiagnostic {
  side: Side;
  equipment: EquipmentId;
  maxPenetrationMeters: number;
  maxGapMeters: number;
}

export interface ContactState {
  bone: HumanBone;
  worldPosition: Vec3;
  groundClearanceMeters: number;
}

export interface FrameResult {
  timeSec: number;
  u: number;
  segmentU: number;
  segmentIndex: number;
  segmentLabel?: string;
  rep: number;
  side: Side;
  mirrored: boolean;
  phase: TempoPhase;
  phaseLabel: string;
  phaseColor: string;
  poseA: string;
  poseB: string;
  blendWeight: number;
  breathPhase: number;
  holdRemainingSec: number | null;
  events: TempoEvent[];
  rootPosition: Vec3;
  rootRotation: EulerDeg;
  rootQuaternion: Quat;
  boneRotations: Record<HumanBone, EulerDeg>;
  boneQuaternions: Record<HumanBone, Quat>;
  boneWorldPositions: Record<HumanBone, Vec3>;
  boneWorldQuaternions: Record<HumanBone, Quat>;
  equipment: Record<EquipmentId, EquipmentTransform>;
  angles: MeasuredAngle[];
  /** 36 canales (18 regiones × 2 lados: índice = regionIdx * 2 + (side === 'left' ? 0 : 1)). */
  muscleActivation: number[];
  faultActivation: number[];
  activeMuscles: Partial<Record<MuscleRegion, { left: number; right: number }>>;
  contacts: Record<HumanBone, ContactState>;
  minGroundClearanceMeters: number;
  limitViolations: LimitViolation[];
  ikDiagnostics: IKDiagnostic[];
  fingerDiagnostics: FingerWrapDiagnostic[];
}

export interface FrameSample {
  index: number;
  frame: FrameResult;
}

export type BiomechCheck =
  | {
      kind: 'angle';
      measure: AngleMeasure;
      side?: Side;
      at: string | 'all';
      min: number;
      max: number;
    }
  | {
      kind: 'contactFixed';
      bone: HumanBone;
      maxSlideCm: number;
      during?: [number, number];
    }
  | {
      kind: 'gripAttached';
      side: Side;
      equipment: EquipmentId;
      grip?: string;
      maxCm: number;
    }
  | {
      kind: 'level';
      equipment: EquipmentId;
      maxDeltaCm: number;
    }
  | {
      kind: 'distance';
      a: PointRef;
      b: PointRef;
      at: string | 'all';
      minCm?: number;
      maxCm?: number;
      axis?: '3d' | 'horizontal' | 'vertical' | 'lateral';
    }
  | {
      kind: 'custom';
      name: string;
      fn: (f: FrameSample) => string | null;
    };

export interface ExerciseDefinition {
  id: ExerciseId;
  category: ExerciseCategory;
  contexts: ExerciseContext[];
  environment: 'casa' | 'exterior';
  equipment: EquipmentSpec[];
  props?: PropSpec[];
  tempo: TempoSpec;
  alternateSides?: boolean;
  poses: Record<string, PoseKey>;
  timeline: TimelineKey[];
  ik: IKConstraint[];
  muscles: MuscleSpec[];
  angles: AngleSpec[];
  faults: FaultSpec[];
  variants?: Record<string, Partial<Omit<ExerciseDefinition, 'id' | 'variants'>>>;
  camera: {
    default: CameraPose;
    presets?: Partial<Record<'iso' | 'lateral' | 'frontal' | 'superior', CameraPose>>;
  };
  checks: BiomechCheck[];
  voice?: Partial<Record<TempoEvent, string>>;
  secondaryMotion?: {
    breathing?: boolean;
    microSway?: boolean;
  };
}

export interface SkeletonBoneDef {
  name: HumanBone;
  parent: HumanBone | null;
  localOffset: Vec3;
  restRotation?: Quat;
  restWorldRotation?: Quat;
  distalLengthMeters?: number;
  radius?: number;
}

export interface SkeletonDefinition {
  id: string;
  heightMeters: number;
  hipHeight: number;
  bones: Partial<Record<HumanBone, SkeletonBoneDef>>;
}
