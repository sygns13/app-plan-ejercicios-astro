import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';
import type { BuiltPropObject } from './wall';

/**
 * Marco de puerta abierto (`doorframe`) para estiramiento de pectoral 90/90 (`requirements.md` §9).
 * Las jambas internas quedan en `x = ±openingWidth / 2` sobre `y ∈ [0, height]`.
 */
export function createDoorframeProp(
  params: Readonly<Record<string, number>> = {},
): BuiltPropObject {
  const openingWidth = params.openingWidth ?? 0.84;
  const height = params.height ?? 2.1;
  const depth = params.depth ?? 0.12;
  const jambWidth = params.jambWidth ?? 0.075;

  const group = new Group();
  group.name = 'prop-doorframe';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const frameMat = new MeshStandardMaterial({
    color: '#475569',
    roughness: 0.72,
    metalness: 0.06,
  });
  const trimMat = new MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.65,
    metalness: 0.08,
  });
  materials.push(frameMat, trimMat);

  const jambGeo = new BoxGeometry(jambWidth, height, depth);
  const lintelGeo = new BoxGeometry(
    openingWidth + jambWidth * 2 + 0.04,
    jambWidth * 1.1,
    depth + 0.01,
  );
  geometries.push(jambGeo, lintelGeo);

  for (const sign of [1, -1] as const) {
    const jamb = new Mesh(jambGeo, frameMat);
    jamb.position.set(sign * (openingWidth / 2 + jambWidth / 2), height / 2, 0);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    group.add(jamb);
  }

  const lintel = new Mesh(lintelGeo, trimMat);
  lintel.position.set(0, height + (jambWidth * 1.1) / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
