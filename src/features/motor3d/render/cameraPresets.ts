import type { CameraPose, ExerciseDefinition, Vec3 } from '../core/types';
import {
  addVec3,
  clampScalar,
  distanceVec3,
  lengthVec3,
  normalizeVec3,
  scaleVec3,
  subVec3,
} from '../core/skeleton/conventions';

export type CameraPresetId = 'iso' | 'lateral' | 'frontal' | 'superior' | 'auto';
export type StaticCameraPresetId = Exclude<CameraPresetId, 'auto'>;

export const CAMERA_PRESET_ORDER: readonly CameraPresetId[] = [
  'iso',
  'lateral',
  'frontal',
  'superior',
  'auto',
] as const;

export const CAMERA_PRESET_LABELS: Record<CameraPresetId, string> = {
  iso: 'Vista 3/4',
  lateral: 'Lateral',
  frontal: 'Frontal',
  superior: 'Superior',
  auto: 'Giro 360°',
};

/** Límites orbitales de distancia (metros) y suelo definidos en design.md §5.10. */
export const CAMERA_DISTANCE_MIN = 1.2;
export const CAMERA_DISTANCE_MAX = 6.0;
export const CAMERA_MIN_FLOOR_Y = 0.08;
export const CAMERA_MIN_POLAR_ANGLE = 0.08;
export const CAMERA_MAX_POLAR_ANGLE = Math.PI * 0.492;

const FALLBACK_OFFSET_DIR: Vec3 = normalizeVec3([0.55, 0.24, 0.8]);

/**
 * Ajusta una pose de cámara para garantizar distancia dentro de [1.2, 6.0] m
 * respecto a `target` y altura por encima del suelo (`y >= CAMERA_MIN_FLOOR_Y`).
 */
export function clampCameraPoseToLimits(pose: CameraPose): CameraPose {
  const target: Vec3 = [pose.target[0], Math.max(0, pose.target[1]), pose.target[2]];
  const rawOffset = subVec3(pose.position, target);
  const rawLen = lengthVec3(rawOffset);
  const clampedDist = clampScalar(
    rawLen > 1e-4 ? rawLen : 2.8,
    CAMERA_DISTANCE_MIN,
    CAMERA_DISTANCE_MAX,
  );
  const dir = rawLen > 1e-4 ? normalizeVec3(rawOffset, FALLBACK_OFFSET_DIR) : FALLBACK_OFFSET_DIR;

  let nextPos = addVec3(target, scaleVec3(dir, clampedDist));

  if (nextPos[1] < CAMERA_MIN_FLOOR_Y) {
    // Elevar al plano mínimo del suelo conservando la distancia orbital acotada
    const lifted: Vec3 = [nextPos[0], CAMERA_MIN_FLOOR_Y, nextPos[2]];
    const liftedOffset = subVec3(lifted, target);
    const liftedLen = lengthVec3(liftedOffset);
    const finalDist = clampScalar(liftedLen, CAMERA_DISTANCE_MIN, CAMERA_DISTANCE_MAX);
    const liftedDir = normalizeVec3(liftedOffset, FALLBACK_OFFSET_DIR);
    nextPos = addVec3(target, scaleVec3(liftedDir, finalDist));
    if (nextPos[1] < CAMERA_MIN_FLOOR_Y) {
      nextPos = [nextPos[0], CAMERA_MIN_FLOOR_Y, nextPos[2]];
    }
  }

  return {
    position: nextPos,
    target,
    ...(pose.fov !== undefined ? { fov: pose.fov } : {}),
  };
}

/**
 * Resuelve la pose exacta de cámara para cualquiera de los 4 presets estáticos
 * (`iso`, `lateral`, `frontal`, `superior`), usando el override del ejercicio si existe
 * o derivándola geométricamente de `camera.default`.
 */
export function resolveCameraPresetPose(
  cameraSpec: ExerciseDefinition['camera'],
  preset: StaticCameraPresetId,
): CameraPose {
  const base = clampCameraPoseToLimits(cameraSpec.default);
  const explicit = cameraSpec.presets?.[preset];
  if (explicit) {
    return clampCameraPoseToLimits({
      ...(base.fov !== undefined ? { fov: base.fov } : {}),
      ...explicit,
    });
  }

  if (preset === 'iso') {
    return base;
  }

  const dist = clampScalar(
    distanceVec3(base.position, base.target),
    CAMERA_DISTANCE_MIN,
    CAMERA_DISTANCE_MAX,
  );

  let dir: Vec3;
  switch (preset) {
    case 'lateral':
      // Perfil desde +X (izquierda anatómica del avatar, perpendicular al plano sagital YZ)
      dir = normalizeVec3([1, 0.08, 0]);
      break;
    case 'frontal':
      // Frente desde +Z (el avatar mira hacia +Z en el marco canónico, design.md §5.1)
      dir = normalizeVec3([0, 0.08, 1]);
      break;
    case 'superior':
      // Vista cenital desde +Y con leve inclinación +Z para evitar bloqueo polar (gimbal)
      dir = normalizeVec3([0, 0.97, 0.24]);
      break;
  }

  return clampCameraPoseToLimits({
    position: addVec3(base.target, scaleVec3(dir, dist)),
    target: base.target,
    ...(base.fov !== undefined ? { fov: base.fov } : {}),
  });
}

/**
 * Avanza cíclicamente al siguiente preset de cámara (`C` en atajos de teclado, RF-EST-09).
 */
export function cycleCameraPreset(current: CameraPresetId): CameraPresetId {
  const idx = CAMERA_PRESET_ORDER.indexOf(current);
  const nextIdx = idx < 0 ? 0 : (idx + 1) % CAMERA_PRESET_ORDER.length;
  return CAMERA_PRESET_ORDER[nextIdx]!;
}
