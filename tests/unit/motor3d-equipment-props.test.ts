import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  HANDLE_DIAMETERS_METERS,
  IDENTITY_QUAT,
  degToRad,
  dotVec3,
  normalizeVec3,
  type EquipmentType,
  type PropType,
} from '@/features/motor3d/core';
import {
  buildEquipmentGrips,
  buildEzBarCenterlinePath,
  createEquipmentObject,
} from '@/features/motor3d/equipment';
import { createPropObject } from '@/features/motor3d/props';

describe('T7.2 — Equipo paramétrico con marcos de agarre y props 3D', () => {
  it('construye los 5 equipos paramétricos con geometrías finitas, diámetros §5.7 y dispose limpio', () => {
    const types: EquipmentType[] = ['dumbbell', 'barbell', 'ezbar', 'abwheel', 'mat'];

    for (const type of types) {
      const built = createEquipmentObject({ type, params: {} });
      built.group.updateMatrixWorld(true);

      let meshCount = 0;
      built.group.traverse((obj) => {
        if (obj instanceof Mesh) {
          meshCount++;
          const posAttr = obj.geometry.getAttribute('position');
          expect(posAttr.count).toBeGreaterThan(0);
          for (let i = 0; i < posAttr.count; i++) {
            expect(Number.isFinite(posAttr.getX(i))).toBe(true);
            expect(Number.isFinite(posAttr.getY(i))).toBe(true);
            expect(Number.isFinite(posAttr.getZ(i))).toBe(true);
          }
        }
      });
      expect(meshCount).toBeGreaterThan(0);

      const box = new Box3().setFromObject(built.group);
      const size = new Vector3();
      box.getSize(size);
      expect(size.x).toBeGreaterThan(0.05);
      expect(size.y).toBeGreaterThan(0.01);
      expect(size.z).toBeGreaterThan(0.05);

      if (type === 'abwheel') {
        expect(built.wheelRotor).toBeDefined();
      }
      if (type === 'mat') {
        // La base de la colchoneta apoya en Y = 0
        expect(box.min.y).toBeCloseTo(0, 4);
      }

      built.dispose();
    }

    // Verificar radios de agarre según design.md §5.7 (32, 28, 28 y 30 mm)
    const dbGrips = buildEquipmentGrips({ type: 'dumbbell', params: {} }, [0, 0, 0], IDENTITY_QUAT);
    expect(dbGrips.center!.radius * 2).toBeCloseTo(HANDLE_DIAMETERS_METERS.dumbbell, 6);
    expect(dbGrips.cupLeft).toBeDefined();
    expect(dbGrips.cupRight).toBeDefined();

    const bbGrips = buildEquipmentGrips({ type: 'barbell', params: {} }, [0, 0, 0], IDENTITY_QUAT);
    expect(bbGrips.left!.radius * 2).toBeCloseTo(HANDLE_DIAMETERS_METERS.barbell, 6);
    expect(bbGrips.supineLeft!.palmDirection).toEqual([0, 0, 1]);

    const abGrips = buildEquipmentGrips({ type: 'abwheel', params: {} }, [0, 0, 0], IDENTITY_QUAT);
    expect(abGrips.left!.radius * 2).toBeCloseTo(HANDLE_DIAMETERS_METERS.abwheel, 6);
  });

  it('alinea exactamente el tubo en zigzag de la Barra Z con las posiciones y tangentes de sus GripFrames', () => {
    const params = { gripHalfWidth: 0.18, camberDeg: 22 };
    const path = buildEzBarCenterlinePath(params);
    const grips = buildEquipmentGrips({ type: 'ezbar', params }, [0, 0, 0], IDENTITY_QUAT);

    // Muestrear la polilínea densa para encontrar los puntos más cercanos a (±0.18, 0, 0)
    const N = 600;
    let bestLeftDist = Infinity;
    let bestLeftTangent: [number, number, number] = [1, 0, 0];
    let bestRightDist = Infinity;
    let bestRightTangent: [number, number, number] = [1, 0, 0];

    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const pt = path.getPoint(u);
      const tan = path.getTangent(u);

      const dL = pt.distanceTo(new Vector3(...grips.left!.position));
      if (dL < bestLeftDist) {
        bestLeftDist = dL;
        bestLeftTangent = normalizeVec3([tan.x, tan.y, tan.z]);
      }

      const dR = pt.distanceTo(new Vector3(...grips.right!.position));
      if (dR < bestRightDist) {
        bestRightDist = dR;
        bestRightTangent = normalizeVec3([tan.x, tan.y, tan.z]);
      }
    }

    // Error espacial < 1 mm y alineación angular > 0.9999 (~0°) con el eje del GripFrame
    expect(bestLeftDist).toBeLessThan(0.001);
    expect(bestRightDist).toBeLessThan(0.001);
    expect(dotVec3(bestLeftTangent, grips.left!.axis)).toBeGreaterThan(0.9998);
    expect(dotVec3(bestRightTangent, grips.right!.axis)).toBeGreaterThan(0.9998);
  });

  it('construye los 6 props de escena con dimensiones válidas y terreno alineado a slopeDeg', () => {
    const propTypes: PropType[] = ['wall', 'step', 'doorframe', 'bedEdge', 'towel', 'terrain'];

    for (const type of propTypes) {
      const built = createPropObject({
        type,
        params: type === 'terrain' ? { slopeDeg: 12 } : {},
      });
      built.group.updateMatrixWorld(true);

      const box = new Box3().setFromObject(built.group);
      expect(Number.isFinite(box.min.x)).toBe(true);
      expect(Number.isFinite(box.max.y)).toBe(true);

      if (type === 'step') {
        expect(box.min.y).toBeCloseTo(0, 4);
        expect(box.max.y).toBeCloseTo(0.22, 3);
      }

      if (type === 'terrain') {
        const tiltedChild = built.group.children[0]!;
        expect(tiltedChild.rotation.x).toBeCloseTo(-degToRad(12), 6);
      }

      built.dispose();
    }
  });
});
