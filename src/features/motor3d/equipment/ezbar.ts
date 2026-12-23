import {
  CurvePath,
  CylinderGeometry,
  Group,
  LineCurve3,
  Mesh,
  MeshStandardMaterial,
  QuadraticBezierCurve3,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { degToRad } from '../core/skeleton/conventions';
import type { BuiltEquipmentObject } from './dumbbell';
import { resolveEzBarDimensions } from './grips';

/**
 * Construye la curva 3D del eje de la Barra Z pasando exactamente por `(±gripHalfWidth, 0, 0)`
 * con tangentes `[cos(camber), 0, ∓sin(camber)]`, idénticas a los `GripFrame` de `grips.ts`.
 */
export function buildEzBarCenterlinePath(
  params: Readonly<Record<string, number>> = {},
): CurvePath<Vector3> {
  const dims = resolveEzBarDimensions(params);
  const halfLen = dims.shaftLength / 2;
  const s = dims.gripHalfWidth;
  const camberRad = degToRad(dims.camberDeg);
  const tanC = Math.tan(camberRad);

  // Semilongitud del tramo recto de agarre en torno a x = ±s
  const gripStraightHalf = Math.min(0.055, s * 0.34);
  const bendSpan = 0.025;
  const zPeak = gripStraightHalf * tanC;
  const collarX = Math.max(dims.collarInnerHalfWidth, s + gripStraightHalf + bendSpan + 0.04);

  // Puntos de izquierda (-X = derecha anatómica) hacia derecha (+X = izquierda anatómica)
  const pEndR = new Vector3(-halfLen, 0, 0);
  const pSleeveR = new Vector3(-collarX, 0, 0);
  const pOuterBendStartR = new Vector3(-(s + gripStraightHalf + bendSpan), 0, -zPeak);
  const pGripStartR = new Vector3(-(s + gripStraightHalf), 0, -zPeak);
  // Tramo recto derecho: pasa por (-s, 0, 0) con pendiente dz/dx = +tan(camber)
  const pGripEndR = new Vector3(-(s - gripStraightHalf), 0, zPeak);
  const pInnerPeakR = new Vector3(-Math.max(0.03, (s - gripStraightHalf) * 0.55), 0, zPeak + 0.012);
  const pCenterValley = new Vector3(0, 0, -zPeak * 0.65);
  const pInnerPeakL = new Vector3(Math.max(0.03, (s - gripStraightHalf) * 0.55), 0, zPeak + 0.012);
  // Tramo recto izquierdo: pasa por (+s, 0, 0) con pendiente dz/dx = -tan(camber)
  const pGripStartL = new Vector3(s - gripStraightHalf, 0, zPeak);
  const pGripEndL = new Vector3(s + gripStraightHalf, 0, -zPeak);
  const pOuterBendEndL = new Vector3(s + gripStraightHalf + bendSpan, 0, -zPeak);
  const pSleeveL = new Vector3(collarX, 0, 0);
  const pEndL = new Vector3(halfLen, 0, 0);

  const path = new CurvePath<Vector3>();
  path.add(new LineCurve3(pEndR, pSleeveR));
  path.add(
    new QuadraticBezierCurve3(
      pSleeveR,
      new Vector3(-(s + gripStraightHalf + bendSpan * 1.6), 0, 0),
      pOuterBendStartR,
    ),
  );
  path.add(new LineCurve3(pOuterBendStartR, pGripStartR));
  path.add(new LineCurve3(pGripStartR, pGripEndR));
  path.add(new QuadraticBezierCurve3(pGripEndR, pInnerPeakR, pCenterValley));
  path.add(new QuadraticBezierCurve3(pCenterValley, pInnerPeakL, pGripStartL));
  path.add(new LineCurve3(pGripStartL, pGripEndL));
  path.add(new LineCurve3(pGripEndL, pOuterBendEndL));
  path.add(
    new QuadraticBezierCurve3(
      pOuterBendEndL,
      new Vector3(s + gripStraightHalf + bendSpan * 1.6, 0, 0),
      pSleeveL,
    ),
  );
  path.add(new LineCurve3(pSleeveL, pEndL));

  return path;
}

export function createEzBarObject(
  params: Readonly<Record<string, number>> = {},
): BuiltEquipmentObject {
  const dims = resolveEzBarDimensions(params);
  const group = new Group();
  group.name = 'equipment-ezbar';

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
  const centerline = buildEzBarCenterlinePath(params);
  const tubeGeo = new TubeGeometry(centerline, 72, shaftRadius, 16, false);
  geometries.push(tubeGeo);

  const tubeMesh = new Mesh(tubeGeo, steelMat);
  tubeMesh.castShadow = true;
  tubeMesh.receiveShadow = true;
  group.add(tubeMesh);

  const collarX = Math.max(dims.collarInnerHalfWidth, dims.gripHalfWidth + 0.16);
  const stopGeo = new CylinderGeometry(shaftRadius * 1.7, shaftRadius * 1.7, 0.016, 16);
  stopGeo.rotateZ(Math.PI / 2);
  const plateGeo = new CylinderGeometry(
    dims.plateRadius,
    dims.plateRadius,
    dims.plateThickness,
    26,
  );
  plateGeo.rotateZ(Math.PI / 2);
  const rimGeo = new TorusGeometry(dims.plateRadius * 0.88, 0.0038, 8, 26);
  rimGeo.rotateY(Math.PI / 2);
  geometries.push(stopGeo, plateGeo, rimGeo);

  for (const sign of [1, -1] as const) {
    const stop = new Mesh(stopGeo, steelMat);
    stop.position.set(sign * collarX, 0, 0);
    group.add(stop);

    const plateX = sign * (collarX + 0.012 + dims.plateThickness / 2);
    const plate = new Mesh(plateGeo, ironMat);
    plate.position.set(plateX, 0, 0);
    plate.castShadow = true;
    plate.receiveShadow = true;
    group.add(plate);

    const rim = new Mesh(rimGeo, accentMat);
    rim.position.set(plateX + sign * (dims.plateThickness / 2 + 0.0005), 0, 0);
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
