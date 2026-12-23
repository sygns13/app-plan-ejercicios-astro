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
 * Escalón / cajón estable (`step`, design.md §3 / RF-ANI-07).
 * Base apoyada en `y = 0` local y plataforma superior antideslizante en `y = height`.
 */
export function createStepProp(params: Readonly<Record<string, number>> = {}): BuiltPropObject {
  const width = params.width ?? 0.62;
  const height = params.height ?? 0.22;
  const depth = params.depth ?? 0.36;

  const group = new Group();
  group.name = 'prop-step';

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  const bodyMat = new MeshStandardMaterial({
    color: '#334155',
    roughness: 0.78,
    metalness: 0.06,
  });
  const topGripMat = new MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.92,
    metalness: 0.02,
  });
  const accentMat = new MeshStandardMaterial({
    color: '#0D9488',
    roughness: 0.55,
    metalness: 0.1,
  });
  materials.push(bodyMat, topGripMat, accentMat);

  const topPadH = 0.012;
  const bodyH = Math.max(0.02, height - topPadH);

  const bodyGeo = new BoxGeometry(width, bodyH, depth);
  const padGeo = new BoxGeometry(width - 0.02, topPadH, depth - 0.02);
  const stripGeo = new BoxGeometry(width + 0.004, 0.014, depth + 0.004);
  geometries.push(bodyGeo, padGeo, stripGeo);

  const bodyMesh = new Mesh(bodyGeo, bodyMat);
  bodyMesh.position.set(0, bodyH / 2, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  const padMesh = new Mesh(padGeo, topGripMat);
  padMesh.position.set(0, bodyH + topPadH / 2, 0);
  padMesh.castShadow = true;
  padMesh.receiveShadow = true;
  group.add(padMesh);

  const stripMesh = new Mesh(stripGeo, accentMat);
  stripMesh.position.set(0, bodyH - 0.012, 0);
  group.add(stripMesh);

  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
