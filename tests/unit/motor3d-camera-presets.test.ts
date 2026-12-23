import { describe, expect, it } from 'vitest';
import { distanceVec3 } from '@/features/motor3d/core';
import {
  CAMERA_DISTANCE_MAX,
  CAMERA_DISTANCE_MIN,
  CAMERA_MIN_FLOOR_Y,
  CAMERA_PRESET_ORDER,
  clampCameraPoseToLimits,
  cycleCameraPreset,
  resolveCameraPresetPose,
} from '@/features/motor3d/render/cameraPresets';

describe('T7.1 — Presets y límites de cámara del Estudio 3D', () => {
  const sampleSpec = {
    default: {
      position: [1.75, 1.15, 2.25] as [number, number, number],
      target: [0, 0.85, 0] as [number, number, number],
      fov: 36,
    },
  };

  it('calcula los 4 presets estáticos dentro de [1.2, 6.0] m y sobre el nivel del suelo', () => {
    for (const preset of ['iso', 'lateral', 'frontal', 'superior'] as const) {
      const pose = resolveCameraPresetPose(sampleSpec, preset);
      const dist = distanceVec3(pose.position, pose.target);
      expect(dist).toBeGreaterThanOrEqual(CAMERA_DISTANCE_MIN - 1e-4);
      expect(dist).toBeLessThanOrEqual(CAMERA_DISTANCE_MAX + 1e-4);
      expect(pose.position[1]).toBeGreaterThanOrEqual(CAMERA_MIN_FLOOR_Y);
      expect(pose.fov).toBe(36);
    }

    const frontal = resolveCameraPresetPose(sampleSpec, 'frontal');
    expect(Math.abs(frontal.position[0])).toBeLessThan(1e-5);
    expect(frontal.position[2]).toBeGreaterThan(frontal.target[2] + 1.5);

    const lateral = resolveCameraPresetPose(sampleSpec, 'lateral');
    expect(lateral.position[0]).toBeGreaterThan(lateral.target[0] + 1.5);
    expect(Math.abs(lateral.position[2])).toBeLessThan(1e-5);

    const superior = resolveCameraPresetPose(sampleSpec, 'superior');
    expect(superior.position[1]).toBeGreaterThan(superior.target[1] + 1.8);
  });

  it('recorta poses fuera de distancia [1.2, 6.0] m o por debajo del piso (Y < 0.08 m)', () => {
    const tooCloseBelowFloor = clampCameraPoseToLimits({
      position: [0, -0.5, 0.3],
      target: [0, 0.8, 0],
    });
    expect(tooCloseBelowFloor.position[1]).toBeGreaterThanOrEqual(CAMERA_MIN_FLOOR_Y);

    const tooFar = clampCameraPoseToLimits({
      position: [0, 3, 12],
      target: [0, 0.8, 0],
    });
    const distFar = distanceVec3(tooFar.position, tooFar.target);
    expect(distFar).toBeLessThanOrEqual(CAMERA_DISTANCE_MAX + 1e-4);
  });

  it('respeta overrides explícitos por ejercicio y cicla los 5 presets con el atajo C', () => {
    const withOverride = {
      ...sampleSpec,
      presets: {
        lateral: {
          position: [2.4, 0.95, 0.1] as [number, number, number],
          target: [0, 0.75, 0] as [number, number, number],
        },
      },
    };
    const resolved = resolveCameraPresetPose(withOverride, 'lateral');
    expect(resolved.position[0]).toBeCloseTo(2.4, 4);
    expect(resolved.target[1]).toBeCloseTo(0.75, 4);

    let current = CAMERA_PRESET_ORDER[0]!;
    const visited = [current];
    for (let i = 0; i < CAMERA_PRESET_ORDER.length; i++) {
      current = cycleCameraPreset(current);
      visited.push(current);
    }
    expect(visited).toEqual(['iso', 'lateral', 'frontal', 'superior', 'auto', 'iso']);
  });
});
