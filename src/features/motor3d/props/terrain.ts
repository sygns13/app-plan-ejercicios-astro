import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';
import { degToRad } from '../core/skeleton/conventions';
import type { BuiltPropObject } from './wall';

/**
 * Terreno / sendero con pendiente configurable (`terrain`, RF-ANI-09 / design.md §5.10).
 * Con `slopeDeg > 0` (subida hacia +Z), el plano se inclina `Rx(-slopeRad)`, produciendo
 * la normal mundial `[0, cos(slopeRad), -sin(slopeRad)]` idéntica a `resolveGroundPlane` en `solver.ts`.
 */
export function createTerrainProp(params: Readonly<Record<string, number>> = {}): BuiltPropObject {
  const width = params.width ?? 2.2;
  const length = params.length ?? 7.5;
  const slopeDeg = params.slopeDeg ?? 0;
  const slabThickness = 0.06;

  const group = new Group();
  group.name = 'prop-terrain';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const surfaceMat = new MeshStandardMaterial({
    color: slopeDeg === 0 ? '#CBD5E1' : '#94A3B8',
    roughness: 0.92,
    metalness: 0.02,
  });
  const sideMat = new MeshStandardMaterial({
    color: '#475569',
    roughness: 0.85,
    metalness: 0.04,
  });
  const edgeMat = new MeshBasicMaterial({
    color: slopeDeg !== 0 ? '#EA580C' : '#0D9488',
  });
  materials.push(surfaceMat, sideMat, edgeMat);

  const tiltedPlane = new Group();
  tiltedPlane.rotation.x = -degToRad(slopeDeg);

  const slabGeo = new BoxGeometry(width, slabThickness, length);
  const borderGeo = new BoxGeometry(0.03, 0.003, length);
  const rungGeo = new BoxGeometry(width - 0.14, 0.002, 0.015);
  geometries.push(slabGeo, borderGeo, rungGeo);

  // Cara superior exactamente en y = 0 del plano inclinado
  const slabMesh = new Mesh(slabGeo, surfaceMat);
  slabMesh.position.set(0, -slabThickness / 2, 0);
  slabMesh.receiveShadow = true;
  tiltedPlane.add(slabMesh);

  for (const sign of [1, -1] as const) {
    const border = new Mesh(borderGeo, edgeMat);
    border.position.set(sign * (width / 2 - 0.04), 0.0015, 0);
    tiltedPlane.add(border);
  }

  for (let z = -3.0; z <= 3.0; z += 0.6) {
    const rung = new Mesh(rungGeo, edgeMat);
    rung.position.set(0, 0.001, z);
    tiltedPlane.add(rung);
  }

  group.add(tiltedPlane);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
