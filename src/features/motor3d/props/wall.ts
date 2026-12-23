import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';

export interface BuiltPropObject {
  group: Group;
  dispose: () => void;
}

/**
 * Pared de apoyo (`wall`, design.md §3 / RF-ANI-07).
 * En rotación identidad `[0, 0, 0]`, la cara activa de contacto se ubica en `z = 0`
 * con normal exterior hacia `-Z` (coincidiendo con `solver.ts`) y espesor hacia `+Z`.
 */
export function createWallProp(params: Readonly<Record<string, number>> = {}): BuiltPropObject {
  const width = params.width ?? 1.7;
  const height = params.height ?? 2.15;
  const thickness = params.thickness ?? 0.08;

  const group = new Group();
  group.name = 'prop-wall';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const panelMat = new MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.88,
    metalness: 0.02,
    transparent: true,
    opacity: 0.76,
  });
  const baseboardMat = new MeshStandardMaterial({
    color: '#475569',
    roughness: 0.72,
    metalness: 0.06,
  });
  materials.push(panelMat, baseboardMat);

  const wallGeo = new BoxGeometry(width, height, thickness);
  const baseGeo = new BoxGeometry(width + 0.01, 0.075, thickness + 0.014);
  geometries.push(wallGeo, baseGeo);

  const wallMesh = new Mesh(wallGeo, panelMat);
  wallMesh.position.set(0, height / 2, thickness / 2);
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const baseMesh = new Mesh(baseGeo, baseboardMat);
  baseMesh.position.set(0, 0.0375, thickness / 2);
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
