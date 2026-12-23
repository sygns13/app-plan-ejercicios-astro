import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';
import type { BuiltPropObject } from './wall';

/**
 * Toalla deportiva doblada o enrollada (`towel`, design.md §3 / RF-ANI-07).
 */
export function createTowelProp(params: Readonly<Record<string, number>> = {}): BuiltPropObject {
  const width = params.width ?? 0.44;
  const thickness = params.thickness ?? 0.032;
  const length = params.length ?? 0.28;
  const rolled = Boolean(params.rolled);

  const group = new Group();
  group.name = 'prop-towel';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const fabricMat = new MeshStandardMaterial({
    color: '#CCFBF1',
    roughness: 0.92,
    metalness: 0.0,
  });
  const stripeMat = new MeshStandardMaterial({
    color: '#0D9488',
    roughness: 0.86,
    metalness: 0.0,
  });
  materials.push(fabricMat, stripeMat);

  if (rolled) {
    const r = thickness;
    const cylGeo = new CylinderGeometry(r, r, width, 20);
    cylGeo.rotateZ(Math.PI / 2);
    geometries.push(cylGeo);
    const rollMesh = new Mesh(cylGeo, fabricMat);
    rollMesh.position.set(0, r, 0);
    rollMesh.castShadow = true;
    rollMesh.receiveShadow = true;
    group.add(rollMesh);
  } else {
    const bodyGeo = new BoxGeometry(width, thickness, length);
    const stripeGeo = new BoxGeometry(width + 0.002, thickness + 0.002, 0.024);
    geometries.push(bodyGeo, stripeGeo);

    const bodyMesh = new Mesh(bodyGeo, fabricMat);
    bodyMesh.position.set(0, thickness / 2, 0);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    const stripeMesh = new Mesh(stripeGeo, stripeMat);
    stripeMesh.position.set(0, thickness / 2, length * 0.34);
    group.add(stripeMesh);
  }

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
