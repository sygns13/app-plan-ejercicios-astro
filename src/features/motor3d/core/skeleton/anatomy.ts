import type { EulerDeg, HumanBone, Side } from '../types';
import {
  IDENTITY_QUAT,
  eulerDegToQuat,
  multiplyQuats,
  normalizeZero,
  quatFromAxisAngleDeg,
  quatToEulerDeg,
  sideSign,
  WORLD_FORWARD,
  WORLD_LEFT,
  WORLD_UP,
} from './conventions';

export interface HipAngles {
  /** Flexión anterior (+, muslo hacia +Z) / extensión (-, muslo hacia -Z). */
  flex?: number;
  /** Abducción (+, separa de línea media) / aducción (-, cruza línea media). */
  abd?: number;
  /** Rotación externa (+, rodilla/punta gira hacia afuera) / rotación interna (-). */
  rot?: number;
}

export interface AnkleAngles {
  /** Dorsiflexión (+, punta sube hacia +Y) / flexión plantar (-, punta baja hacia -Y). */
  dorsi?: number;
  /** Inversión (+, planta mira a línea media) / eversión (-, planta mira afuera). */
  inv?: number;
}

export interface SpineAngles {
  /** Flexión anterior (+, pecho se inclina hacia +Z) / extensión (-, hacia -Z). */
  flex?: number;
  /** Inclinación lateral (+, hacia la izquierda +X / -, hacia la derecha -X). */
  lat?: number;
  /** Rotación axial (+, gira el pecho hacia la izquierda +X / -, hacia la derecha -X). */
  rot?: number;
}

export interface ShoulderAngles {
  /**
   * Flexión sagital (+, eleva el brazo hacia adelante +Z desde el costado -Y) /
   * extensión (-, lleva el brazo hacia atrás -Z).
   */
  flex?: number;
  /**
   * Abducción frontal desde posición anatómica neutra:
   * 0° = brazo colgando al costado (-Y), 90° = horizontal en T-pose, 180° = vertical arriba (+Y).
   */
  abd?: number;
  /** Rotación externa axial del húmero (+) / rotación interna (-). */
  rot?: number;
}

export interface ClavicleAngles {
  /** Elevación escapular (+, encoge hombro hacia +Y) / depresión (-). */
  elev?: number;
  /** Protracción (+, hombro hacia adelante +Z) / retracción escapular (-, hacia atrás -Z). */
  prot?: number;
}

export interface LowerArmAngles {
  /** Flexión del codo (+, 0° = extendido). */
  flex?: number;
  /** Pronación (+, palma gira hacia abajo/adentro) / supinación (-, palma gira hacia arriba/afuera). */
  pron?: number;
}

export interface WristAngles {
  /** Flexión palmar (+) / extensión dorsal (-). */
  flex?: number;
  /** Desviación radial (+, hacia el pulgar) / desviación cubital (-, hacia el meñique). */
  dev?: number;
}

export interface NeckAngles {
  /** Flexión cervical (+, barbilla hacia el pecho +Z/-Y) / extensión (-, mirar arriba). */
  flex?: number;
  /** Rotación cervical (+, mirar a la izquierda +X / -, mirar a la derecha -X). */
  rot?: number;
  /** Inclinación lateral opcional (+, oreja izquierda al hombro izquierdo +X). */
  lat?: number;
}

/** Compone dos rotaciones locales EulerDeg en orden intrínseco (first seguido de second). */
export function composeBoneEuler(first: EulerDeg, second: EulerDeg): EulerDeg {
  return quatToEulerDeg(multiplyQuats(eulerDegToQuat(first), eulerDegToQuat(second)));
}

/**
 * Cadera (`leftUpperLeg` / `rightUpperLeg`).
 * En T-pose el fémur apunta a -Y:
 * - flex > 0 lleva la rodilla hacia +Z (Rx(-flex))
 * - abd  > 0 separa la rodilla hacia +X (izq) / -X (der) (Rz(±abd))
 * - rot  > 0 gira externamente alrededor del eje del fémur (Ry(±rot))
 */
export function hip(side: Side, { flex = 0, abd = 0, rot = 0 }: HipAngles = {}): EulerDeg {
  const s = sideSign(side);
  const qAbd = quatFromAxisAngleDeg(WORLD_FORWARD, s * abd);
  const qFlex = quatFromAxisAngleDeg(WORLD_LEFT, -flex);
  const qRot = quatFromAxisAngleDeg(WORLD_UP, s * rot);
  return quatToEulerDeg(multiplyQuats(multiplyQuats(qAbd, qFlex), qRot));
}

/**
 * Rodilla (`leftLowerLeg` / `rightLowerLeg`).
 * En T-pose la tibia apunta a -Y: flex > 0 lleva el tobillo hacia -Z (Rx(+flex)).
 */
export function knee(_side: Side, flex: number): EulerDeg {
  return [normalizeZero(flex), 0, 0];
}

/**
 * Tobillo (`leftFoot` / `rightFoot`).
 * En T-pose el pie apunta a +Z y la planta mira a -Y:
 * - dorsi > 0 sube la punta +Z hacia +Y (Rx(-dorsi))
 * - inv   > 0 orienta la planta -Y hacia la línea media (Rz(-s * inv))
 */
export function ankle(side: Side, { dorsi = 0, inv = 0 }: AnkleAngles = {}): EulerDeg {
  const s = sideSign(side);
  const qDorsi = quatFromAxisAngleDeg(WORLD_LEFT, -dorsi);
  const qInv = quatFromAxisAngleDeg(WORLD_FORWARD, -s * inv);
  return quatToEulerDeg(multiplyQuats(qDorsi, qInv));
}

/**
 * Columna (`spine`, `chest`, `upperChest`) distribuida entre los 3 segmentos.
 * Por defecto reparte [0.40, 0.35, 0.25] (suma = 1.0).
 */
export function spine(
  { flex = 0, lat = 0, rot = 0 }: SpineAngles = {},
  reparto: readonly [number, number, number] = [0.4, 0.35, 0.25],
): Pick<Record<HumanBone, EulerDeg>, 'spine' | 'chest' | 'upperChest'> {
  const buildSegment = (w: number): EulerDeg => {
    const qFlex = quatFromAxisAngleDeg(WORLD_LEFT, flex * w);
    const qLat = quatFromAxisAngleDeg(WORLD_FORWARD, -lat * w);
    const qRot = quatFromAxisAngleDeg(WORLD_UP, rot * w);
    return quatToEulerDeg(multiplyQuats(multiplyQuats(qLat, qFlex), qRot));
  };

  return {
    spine: buildSegment(reparto[0]),
    chest: buildSegment(reparto[1]),
    upperChest: buildSegment(reparto[2]),
  };
}

/**
 * Clavícula (`leftShoulder` / `rightShoulder`).
 * En T-pose apunta a +X (izq) / -X (der):
 * - elev > 0 sube el muñón del hombro hacia +Y (Rz(s * elev))
 * - prot > 0 adelanta el hombro hacia +Z (Ry(-s * prot)); prot < 0 retrae escápula hacia -Z.
 */
export function clavicle(side: Side, { elev = 0, prot = 0 }: ClavicleAngles = {}): EulerDeg {
  const s = sideSign(side);
  const qProt = quatFromAxisAngleDeg(WORLD_UP, -s * prot);
  const qElev = quatFromAxisAngleDeg(WORLD_FORWARD, s * elev);
  return quatToEulerDeg(multiplyQuats(qProt, qElev));
}

/**
 * Hombro (`leftUpperArm` / `rightUpperArm`).
 * Recibe ángulos clínicos desde posición anatómica neutra (abd = 0 => brazo abajo -Y,
 * abd = 90 => T-pose [0, 0, 0], flex = 90 => brazo al frente +Z) y devuelve EulerDeg
 * relativos al marco normalizado T-pose.
 */
export function shoulder(
  side: Side,
  { flex = 0, abd = 0, rot = 0 }: ShoulderAngles = {},
): EulerDeg {
  const s = sideSign(side);
  // 1) Bajar desde T-pose (±X) a posición neutra anatómica (-Y): Rz(-90° * s)
  const qFromTPoseToNeutral = quatFromAxisAngleDeg(WORLD_FORWARD, -90 * s);
  // 2) En marco del torso: abducción en plano frontal y flexión en plano sagital
  const qAbd = quatFromAxisAngleDeg(WORLD_FORWARD, s * abd);
  const qFlex = quatFromAxisAngleDeg(WORLD_LEFT, -flex);
  // 3) Rotación externa/interna axial alrededor del eje longitudinal del húmero (±X en T-pose):
  //    Rx(-rot) produce rotación externa simétrica en ambos lados (ley M·Rx·M = Rx).
  const qAxialRot = rot !== 0 ? quatFromAxisAngleDeg(WORLD_LEFT, -rot) : IDENTITY_QUAT;

  const qTotal = multiplyQuats(
    multiplyQuats(multiplyQuats(qFlex, qAbd), qFromTPoseToNeutral),
    qAxialRot,
  );
  return quatToEulerDeg(qTotal);
}

/**
 * Codo (`leftLowerArm` / `rightLowerArm`): flexión pura de bisagra.
 * Con brazo al costado en posición neutra, flex > 0 dobla el antebrazo hacia +Z.
 */
export function elbow(side: Side, flex: number): EulerDeg {
  const s = sideSign(side);
  return [0, normalizeZero(-s * flex), 0];
}

/**
 * Antebrazo (`leftLowerArm` / `rightLowerArm`): pronación (+) / supinación (-)
 * alrededor del eje longitudinal del antebrazo.
 */
export function forearm(_side: Side, pron: number): EulerDeg {
  return [normalizeZero(pron), 0, 0];
}

/**
 * Ayudante combinado para `leftLowerArm` / `rightLowerArm` cuando una pose define
 * simultáneamente flexión de codo y pronosupinación del antebrazo.
 */
export function lowerArm(side: Side, { flex = 0, pron = 0 }: LowerArmAngles = {}): EulerDeg {
  return composeBoneEuler(elbow(side, flex), forearm(side, pron));
}

/**
 * Muñeca (`leftHand` / `rightHand`).
 * - flex > 0: flexión palmar (hacia la palma)
 * - dev  > 0: desviación radial (hacia el pulgar)
 */
export function wrist(side: Side, { flex = 0, dev = 0 }: WristAngles = {}): EulerDeg {
  const s = sideSign(side);
  const qFlex = quatFromAxisAngleDeg(WORLD_FORWARD, -s * flex);
  const qDev = quatFromAxisAngleDeg(WORLD_UP, -s * dev);
  return quatToEulerDeg(multiplyQuats(qDev, qFlex));
}

/**
 * Cuello (`neck` o `head`).
 * - flex > 0: inclina la mirada hacia abajo/adelante (+X)
 * - rot  > 0: gira la cara hacia la izquierda (+X) (+Y)
 * - lat  > 0: inclina la cabeza hacia el hombro izquierdo (-Z)
 */
export function neck({ flex = 0, rot = 0, lat = 0 }: NeckAngles = {}): EulerDeg {
  const qRot = quatFromAxisAngleDeg(WORLD_UP, rot);
  const qLat = quatFromAxisAngleDeg(WORLD_FORWARD, -lat);
  const qFlex = quatFromAxisAngleDeg(WORLD_LEFT, flex);
  return quatToEulerDeg(multiplyQuats(multiplyQuats(qLat, qFlex), qRot));
}
