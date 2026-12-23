import { describe, expect, it } from 'vitest';
import type { PoseKey } from '@/features/motor3d/core';
import {
  ZERO_ANATOMICAL_DELTAS,
  applyAnatomicalDeltasToPose,
  isDevToolsAuthorized,
  serializePoseKeyToTs,
} from '@/features/motor3d/dev/poseLabUtils';

describe('T7.5 — Utilidades de Pose Lab y guard DEV_TOOLS', () => {
  it('autoriza /dev/pose-lab únicamente cuando DEV_TOOLS es estrictamente true', () => {
    expect(isDevToolsAuthorized(true)).toBe(true);
    expect(isDevToolsAuthorized(false)).toBe(false);
    expect(isDevToolsAuthorized(undefined)).toBe(false);
  });

  it('conserva la PoseKey original con deltas en cero y compone ajustes anatómicos simétricos', () => {
    const base: PoseKey = {
      root: { position: [0, 0.65, -0.14] },
      hands: { left: 'copa', right: 'copa' },
      gaze: 'forward',
    };

    const untouched = applyAnatomicalDeltasToPose(base, ZERO_ANATOMICAL_DELTAS, false);
    expect(untouched.root?.position).toEqual([0, 0.65, -0.14]);
    expect(untouched.hands).toEqual({ left: 'copa', right: 'copa' });

    const adjusted = applyAnatomicalDeltasToPose(
      base,
      {
        ...ZERO_ANATOMICAL_DELTAS,
        rootDy: -0.05,
        spineFlex: 18,
        kneeFlex: 95,
        handPose: 'puno_relajado',
      },
      true,
    );
    expect(adjusted.root?.position[1]).toBeCloseTo(0.6, 4);
    expect(adjusted.bones?.spine).toBeDefined();
    expect(adjusted.bones?.leftLowerLeg?.[0]).toBeCloseTo(95, 3);
    expect(adjusted.bones?.rightLowerLeg?.[0]).toBeCloseTo(95, 3);
    expect(adjusted.hands).toEqual({ left: 'puno_relajado', right: 'puno_relajado' });
  });

  it('serializa una PoseKey a código TypeScript válido y legible para "Copiar como TS"', () => {
    const code = serializePoseKeyToTs('abajo', {
      root: { position: [0, 0.625, -0.135] },
      bones: {
        leftLowerLeg: [108, 0, 0],
      },
      hands: { left: 'copa', right: 'copa' },
      gaze: 'forward',
    });

    expect(code).toContain('abajo: {');
    expect(code).toContain('root: { position: [0, 0.625, -0.135] },');
    expect(code).toContain('leftLowerLeg: [108, 0, 0],');
    expect(code).toContain("hands: { left: 'copa', right: 'copa' },");
    expect(code).toContain("gaze: 'forward',");
  });
});
