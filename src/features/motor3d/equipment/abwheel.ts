import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import type { BuiltEquipmentObject } from './dumbbell';
import { resolveAbWheelDimensions } from './grips';

export function createAbWheelObject(
  params: Readonly<Record<string, number>> = {},
): BuiltEquipmentObject {
  const dims = resolveAbWheelDimensions(params);
  const group = new Group();
  group.name = 'equipment-abwheel';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const steelMat = new MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.7,
    roughness: 0.3,
  });
  const gripMat = new MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.08,
    roughness: 0.82,
  });
  const tireMat = new MeshStandardMaterial({
    color: '#0F172A',
    metalness: 0.12,
    roughness: 0.78,
  });
  const hubMat = new MeshStandardMaterial({
    color: '#0D9488',
    metalness: 0.25,
    roughness: 0.42,
  });
  const spokeMarkerMat = new MeshStandardMaterial({
    color: '#EA580C',
    metalness: 0.15,
    roughness: 0.4,
  });
  materials.push(steelMat, gripMat, tireMat, hubMat, spokeMarkerMat);

  const handleRadius = dims.handleDiameter / 2;
  const axleGeo = new CylinderGeometry(
    handleRadius * 0.78,
    handleRadius * 0.78,
    dims.axleLength,
    18,
  );
  axleGeo.rotateZ(Math.PI / 2);
  const gripGeo = new CylinderGeometry(handleRadius, handleRadius, 0.115, 18);
  gripGeo.rotateZ(Math.PI / 2);
  geometries.push(axleGeo, gripGeo);

  const axleMesh = new Mesh(axleGeo, steelMat);
  axleMesh.castShadow = true;
  group.add(axleMesh);

  for (const sign of [1, -1] as const) {
    const grip = new Mesh(gripGeo, gripMat);
    grip.position.set(sign * dims.gripHalfWidth, 0, 0);
    grip.castShadow = true;
    group.add(grip);
  }

  // Subgrupo giratorio que rota con `wheelAngleRad` alrededor del eje X
  const wheelRotor = new Group();
  wheelRotor.name = 'abwheel-rotor';

  const hubGeo = new CylinderGeometry(
    dims.wheelRadius * 0.72,
    dims.wheelRadius * 0.72,
    dims.wheelThickness * 0.82,
    24,
  );
  hubGeo.rotateZ(Math.PI / 2);
  const tireGeo = new TorusGeometry(
    dims.wheelRadius - dims.wheelThickness * 0.42,
    dims.wheelThickness * 0.45,
    14,
    32,
  );
  tireGeo.rotateY(Math.PI / 2);
  const markerGeo = new BoxGeometry(dims.wheelThickness * 0.9, dims.wheelRadius * 0.82, 0.01);
  geometries.push(hubGeo, tireGeo, markerGeo);

  const hubMesh = new Mesh(hubGeo, hubMat);
  hubMesh.castShadow = true;
  wheelRotor.add(hubMesh);

  const tireMesh = new Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheelRotor.add(tireMesh);

  const markerMesh = new Mesh(markerGeo, spokeMarkerMat);
  markerMesh.position.set(0, dims.wheelRadius * 0.36, 0);
  wheelRotor.add(markerMesh);

  group.add(wheelRotor);

  return {
    group,
    wheelRotor,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
