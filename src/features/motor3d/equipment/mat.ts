import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';
import type { BuiltEquipmentObject } from './dumbbell';
import { resolveMatDimensions } from './grips';

export function createMatObject(
  params: Readonly<Record<string, number>> = {},
): BuiltEquipmentObject {
  const dims = resolveMatDimensions(params);
  const group = new Group();
  group.name = 'equipment-mat';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const bodyMat = new MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.86,
    metalness: 0.04,
  });
  const borderMat = new MeshStandardMaterial({
    color: '#0D9488',
    roughness: 0.7,
    metalness: 0.08,
  });
  materials.push(bodyMat, borderMat);

  const baseGeo = new BoxGeometry(dims.width, dims.thickness, dims.length);
  const trimGeo = new BoxGeometry(dims.width - 0.05, 0.0015, dims.length - 0.05);
  geometries.push(baseGeo, trimGeo);

  const baseMesh = new Mesh(baseGeo, bodyMat);
  // Base apoyada exactamente sobre Y = 0 local
  baseMesh.position.set(0, dims.thickness / 2, 0);
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const trimMesh = new Mesh(trimGeo, borderMat);
  trimMesh.position.set(0, dims.thickness + 0.0005, 0);
  trimMesh.receiveShadow = true;
  group.add(trimMesh);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
