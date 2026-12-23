import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { resolveDumbbellDimensions } from './grips';

export interface BuiltEquipmentObject {
  group: Group;
  /** Referencia opcional al rotor en el rodillo abdominal (`abwheel`). */
  wheelRotor?: Group;
  dispose: () => void;
}

export function createDumbbellObject(
  params: Readonly<Record<string, number>> = {},
): BuiltEquipmentObject {
  const dims = resolveDumbbellDimensions(params);
  const group = new Group();
  group.name = 'equipment-dumbbell';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const steelMat = new MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.72,
    roughness: 0.28,
  });
  const ironMat = new MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.25,
    roughness: 0.62,
  });
  const accentMat = new MeshStandardMaterial({
    color: '#0D9488',
    metalness: 0.15,
    roughness: 0.45,
  });
  materials.push(steelMat, ironMat, accentMat);

  const handleRadius = dims.handleDiameter / 2;
  const totalHandleLen = dims.handleLength + dims.plateThickness * 2 + 0.012;
  const handleGeo = new CylinderGeometry(handleRadius, handleRadius, totalHandleLen, 20);
  geometries.push(handleGeo);

  const handleMesh = new Mesh(handleGeo, steelMat);
  handleMesh.castShadow = true;
  handleMesh.receiveShadow = true;
  group.add(handleMesh);

  // Cabezas hexagonales superior (+Y) e inferior (-Y)
  const plateGeo = new CylinderGeometry(dims.plateRadius, dims.plateRadius, dims.plateThickness, 6);
  const collarGeo = new CylinderGeometry(handleRadius * 1.45, handleRadius * 1.45, 0.008, 16);
  const rimGeo = new TorusGeometry(dims.plateRadius * 0.86, 0.0035, 8, 24);
  geometries.push(plateGeo, collarGeo, rimGeo);

  const halfClear = dims.handleLength / 2;
  for (const sign of [1, -1] as const) {
    const centerY = sign * (halfClear + dims.plateThickness / 2);
    const plate = new Mesh(plateGeo, ironMat);
    plate.position.set(0, centerY, 0);
    plate.castShadow = true;
    plate.receiveShadow = true;
    group.add(plate);

    const collar = new Mesh(collarGeo, steelMat);
    collar.position.set(0, sign * (halfClear - 0.003), 0);
    group.add(collar);

    const rim = new Mesh(rimGeo, accentMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, sign * (halfClear + dims.plateThickness - 0.001), 0);
    group.add(rim);
  }

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
