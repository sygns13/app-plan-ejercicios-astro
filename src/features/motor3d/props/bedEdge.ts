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
 * Borde de cama o banco estable (`bedEdge`) para flexiones inclinadas y rutina de hotel (`requirements.md` §8).
 * La superficie superior de apoyo queda en `y = height` y el frente en `z = -depth / 2`.
 */
export function createBedEdgeProp(params: Readonly<Record<string, number>> = {}): BuiltPropObject {
  const width = params.width ?? 1.15;
  const height = params.height ?? 0.48;
  const depth = params.depth ?? 0.62;

  const group = new Group();
  group.name = 'prop-bed-edge';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const frameMat = new MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.76,
    metalness: 0.08,
  });
  const mattressMat = new MeshStandardMaterial({
    color: '#E2E8F0',
    roughness: 0.88,
    metalness: 0.0,
  });
  const accentMat = new MeshStandardMaterial({
    color: '#0D9488',
    roughness: 0.72,
    metalness: 0.04,
  });
  materials.push(frameMat, mattressMat, accentMat);

  const mattressH = Math.min(0.18, height * 0.42);
  const baseH = Math.max(0.08, height - mattressH);

  const baseGeo = new BoxGeometry(width - 0.04, baseH, depth - 0.04);
  const mattressGeo = new BoxGeometry(width, mattressH, depth);
  const runnerGeo = new BoxGeometry(width + 0.004, 0.018, 0.16);
  geometries.push(baseGeo, mattressGeo, runnerGeo);

  const baseMesh = new Mesh(baseGeo, frameMat);
  baseMesh.position.set(0, baseH / 2, 0);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const mattressMesh = new Mesh(mattressGeo, mattressMat);
  mattressMesh.position.set(0, baseH + mattressH / 2, 0);
  mattressMesh.castShadow = true;
  mattressMesh.receiveShadow = true;
  group.add(mattressMesh);

  const runnerMesh = new Mesh(runnerGeo, accentMat);
  runnerMesh.position.set(0, height - 0.008, depth * 0.22);
  group.add(runnerMesh);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
