import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import type { BuiltEquipmentObject } from './dumbbell';
import { resolveBarbellDimensions } from './grips';

export function createBarbellObject(
  params: Readonly<Record<string, number>> = {},
): BuiltEquipmentObject {
  const dims = resolveBarbellDimensions(params);
  const group = new Group();
  group.name = 'equipment-barbell';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const steelMat = new MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.74,
    roughness: 0.26,
  });
  const ironMat = new MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.22,
    roughness: 0.64,
  });
  const accentMat = new MeshStandardMaterial({
    color: '#0D9488',
    metalness: 0.15,
    roughness: 0.45,
  });
  materials.push(steelMat, ironMat, accentMat);

  const shaftRadius = dims.handleDiameter / 2;
  const shaftGeo = new CylinderGeometry(shaftRadius, shaftRadius, dims.shaftLength, 20);
  // Orientar el cilindro a lo largo del eje X (de -X a +X)
  shaftGeo.rotateZ(Math.PI / 2);
  geometries.push(shaftGeo);

  const shaftMesh = new Mesh(shaftGeo, steelMat);
  shaftMesh.castShadow = true;
  shaftMesh.receiveShadow = true;
  group.add(shaftMesh);

  // Marcas moleteadas en los puntos de agarre (±gripHalfWidth)
  const knurlGeo = new CylinderGeometry(shaftRadius * 1.04, shaftRadius * 1.04, 0.14, 16);
  knurlGeo.rotateZ(Math.PI / 2);
  const knurlMat = new MeshStandardMaterial({
    color: '#94A3B8',
    metalness: 0.55,
    roughness: 0.48,
  });
  geometries.push(knurlGeo);
  materials.push(knurlMat);

  for (const sign of [1, -1] as const) {
    const knurl = new Mesh(knurlGeo, knurlMat);
    knurl.position.set(sign * dims.gripHalfWidth, 0, 0);
    group.add(knurl);
  }

  // Topes interiores + discos por lado
  const stopGeo = new CylinderGeometry(shaftRadius * 1.7, shaftRadius * 1.7, 0.018, 16);
  stopGeo.rotateZ(Math.PI / 2);
  const plateGeo = new CylinderGeometry(
    dims.plateRadius,
    dims.plateRadius,
    dims.plateThickness,
    28,
  );
  plateGeo.rotateZ(Math.PI / 2);
  const rimGeo = new TorusGeometry(dims.plateRadius * 0.9, 0.004, 8, 28);
  rimGeo.rotateY(Math.PI / 2);
  geometries.push(stopGeo, plateGeo, rimGeo);

  for (const sign of [1, -1] as const) {
    const innerStop = new Mesh(stopGeo, steelMat);
    innerStop.position.set(sign * dims.collarInnerHalfWidth, 0, 0);
    group.add(innerStop);

    for (let i = 0; i < dims.plateCountPerSide; i++) {
      const rFactor = i === 0 ? 1 : 0.86;
      const plateX =
        sign * (dims.collarInnerHalfWidth + 0.012 + dims.plateThickness * (i + 0.5) + i * 0.004);
      const plate = new Mesh(plateGeo, ironMat);
      plate.scale.set(1, rFactor, rFactor);
      plate.position.set(plateX, 0, 0);
      plate.castShadow = true;
      plate.receiveShadow = true;
      group.add(plate);

      const rim = new Mesh(rimGeo, accentMat);
      rim.scale.set(1, rFactor, rFactor);
      rim.position.set(plateX + sign * (dims.plateThickness / 2 + 0.0005), 0, 0);
      group.add(rim);
    }
  }

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
