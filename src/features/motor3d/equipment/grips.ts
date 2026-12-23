import type { EquipmentSpec, GripFrame, Quat, Vec3 } from '../core/types';
import { HANDLE_DIAMETERS_METERS } from '../core/hands/library';
import {
  WORLD_DOWN,
  WORLD_LEFT,
  WORLD_UP,
  addVec3,
  degToRad,
  normalizeVec3,
  rotateVec3ByQuat,
} from '../core/skeleton/conventions';

export interface DumbbellDimensions {
  handleDiameter: number;
  handleLength: number;
  plateRadius: number;
  plateThickness: number;
}

export interface BarbellDimensions {
  handleDiameter: number;
  gripHalfWidth: number;
  shaftLength: number;
  collarInnerHalfWidth: number;
  plateRadius: number;
  plateThickness: number;
  plateCountPerSide: number;
}

export interface EzBarDimensions {
  handleDiameter: number;
  gripHalfWidth: number;
  camberDeg: number;
  shaftLength: number;
  collarInnerHalfWidth: number;
  plateRadius: number;
  plateThickness: number;
}

export interface AbWheelDimensions {
  handleDiameter: number;
  gripHalfWidth: number;
  axleLength: number;
  wheelRadius: number;
  wheelThickness: number;
}

export interface MatDimensions {
  width: number;
  length: number;
  thickness: number;
}

export function resolveDumbbellDimensions(
  params: Readonly<Record<string, number>> = {},
): DumbbellDimensions {
  return {
    handleDiameter: params.handleDiameter ?? HANDLE_DIAMETERS_METERS.dumbbell,
    handleLength: params.handleLength ?? 0.13,
    plateRadius: params.plateRadius ?? 0.068,
    plateThickness: params.plateThickness ?? 0.04,
  };
}

export function resolveBarbellDimensions(
  params: Readonly<Record<string, number>> = {},
): BarbellDimensions {
  return {
    handleDiameter: params.handleDiameter ?? HANDLE_DIAMETERS_METERS.barbell,
    gripHalfWidth: params.gripHalfWidth ?? 0.26,
    shaftLength: params.shaftLength ?? 1.52,
    collarInnerHalfWidth: params.collarInnerHalfWidth ?? 0.5,
    plateRadius: params.plateRadius ?? 0.145,
    plateThickness: params.plateThickness ?? 0.028,
    plateCountPerSide: Math.max(1, Math.round(params.plateCountPerSide ?? 2)),
  };
}

export function resolveEzBarDimensions(
  params: Readonly<Record<string, number>> = {},
): EzBarDimensions {
  return {
    handleDiameter: params.handleDiameter ?? HANDLE_DIAMETERS_METERS.ezbar,
    gripHalfWidth: params.gripHalfWidth ?? 0.18,
    camberDeg: params.camberDeg ?? 22,
    shaftLength: params.shaftLength ?? 1.22,
    collarInnerHalfWidth: params.collarInnerHalfWidth ?? 0.38,
    plateRadius: params.plateRadius ?? 0.125,
    plateThickness: params.plateThickness ?? 0.026,
  };
}

export function resolveAbWheelDimensions(
  params: Readonly<Record<string, number>> = {},
): AbWheelDimensions {
  return {
    handleDiameter: params.handleDiameter ?? HANDLE_DIAMETERS_METERS.abwheel,
    gripHalfWidth: params.gripHalfWidth ?? 0.13,
    axleLength: params.axleLength ?? 0.32,
    wheelRadius: Math.max(0.03, params.wheelRadius ?? 0.09),
    wheelThickness: params.wheelThickness ?? 0.034,
  };
}

export function resolveMatDimensions(params: Readonly<Record<string, number>> = {}): MatDimensions {
  return {
    width: params.width ?? 0.84,
    length: params.length ?? 1.82,
    thickness: params.thickness ?? 0.012,
  };
}

/**
 * Construye los marcos de agarre (`GripFrame`) en coordenadas mundiales para cualquier equipo,
 * garantizando correspondencia exacta 1:1 entre el solver biomecánico y las mallas paramétricas 3D.
 */
export function buildEquipmentGrips(
  spec: Pick<EquipmentSpec, 'type' | 'params'>,
  worldPos: Vec3,
  worldQuat: Quat,
): Record<string, GripFrame> {
  const transformPoint = (localPt: Vec3): Vec3 =>
    addVec3(worldPos, rotateVec3ByQuat(localPt, worldQuat));
  const transformDir = (localDir: Vec3): Vec3 =>
    normalizeVec3(rotateVec3ByQuat(localDir, worldQuat));

  if (spec.type === 'dumbbell') {
    const dims = resolveDumbbellDimensions(spec.params);
    const radius = dims.handleDiameter / 2;
    const handleHalfLen = dims.handleLength / 2;
    const axis = transformDir(WORLD_UP); // eje local +Y = mango de la mancuerna
    const defaultPalm = transformDir(WORLD_DOWN);
    const cupSpanX = spec.params.cupOffsetX ?? 0.038;
    const cupOffsetY = spec.params.cupOffsetY ?? handleHalfLen * 0.65;
    const cupOffsetZ = spec.params.cupOffsetZ ?? 0;
    return {
      center: {
        position: worldPos,
        axis,
        palmDirection: defaultPalm,
        radius,
      },
      // Agarres cilíndricos ortogonales al mango (+Y local) para evitar productos cruzados colineales:
      // - gripLeft: palma orientada hacia -X local (hacia el muslo al colgar al lado izquierdo +X)
      // - gripRight: palma orientada hacia +X local (hacia el muslo al colgar al lado derecho -X)
      // - gripBack: palma orientada hacia -Z local (p. ej. mancuerna horizontal con mango en X o Z)
      // - gripFront: palma orientada hacia +Z local
      gripLeft: {
        position: worldPos,
        axis,
        palmDirection: transformDir([-1, 0, 0]),
        radius,
      },
      gripRight: {
        position: worldPos,
        axis,
        palmDirection: transformDir([1, 0, 0]),
        radius,
      },
      gripBack: {
        position: worldPos,
        axis,
        palmDirection: transformDir([0, 0, -1]),
        radius,
      },
      gripFront: {
        position: worldPos,
        axis,
        palmDirection: transformDir([0, 0, 1]),
        radius,
      },
      // Agarre en copa bajo el disco superior (Sentadilla Copa)
      cupLeft: {
        position: transformPoint([cupSpanX, cupOffsetY, cupOffsetZ]),
        axis,
        palmDirection: transformDir(normalizeVec3([-1, 0.35, 0])),
        radius,
      },
      cupRight: {
        position: transformPoint([-cupSpanX, cupOffsetY, cupOffsetZ]),
        axis,
        palmDirection: transformDir(normalizeVec3([1, 0.35, 0])),
        radius,
      },
    };
  }

  if (spec.type === 'barbell') {
    const dims = resolveBarbellDimensions(spec.params);
    const radius = dims.handleDiameter / 2;
    const halfSpan = dims.gripHalfWidth;
    const barAxis = transformDir(WORLD_LEFT); // eje de derecha (-X) a izquierda (+X)
    const pronePalm = transformDir([0, 0, -1]);
    const supinePalm = transformDir([0, 0, 1]);
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: pronePalm,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: pronePalm,
        radius,
      },
      supineLeft: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: supinePalm,
        radius,
      },
      supineRight: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: barAxis,
        palmDirection: supinePalm,
        radius,
      },
    };
  }

  if (spec.type === 'ezbar') {
    const dims = resolveEzBarDimensions(spec.params);
    const radius = dims.handleDiameter / 2;
    const halfSpan = dims.gripHalfWidth;
    const camberRad = degToRad(dims.camberDeg);
    const leftAxisLocal: Vec3 = [Math.cos(camberRad), 0, -Math.sin(camberRad)];
    const rightAxisLocal: Vec3 = [Math.cos(camberRad), 0, Math.sin(camberRad)];
    const semiSupineLeftPalm = transformDir(normalizeVec3([-Math.sin(camberRad), 0.7, 0.7]));
    const semiSupineRightPalm = transformDir(normalizeVec3([Math.sin(camberRad), 0.7, 0.7]));
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: transformDir(leftAxisLocal),
        palmDirection: semiSupineLeftPalm,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: transformDir(rightAxisLocal),
        palmDirection: semiSupineRightPalm,
        radius,
      },
    };
  }

  if (spec.type === 'abwheel') {
    const dims = resolveAbWheelDimensions(spec.params);
    const radius = dims.handleDiameter / 2;
    const halfSpan = dims.gripHalfWidth;
    const axleAxis = transformDir(WORLD_LEFT);
    const palmDown = transformDir(WORLD_DOWN);
    return {
      left: {
        position: transformPoint([halfSpan, 0, 0]),
        axis: axleAxis,
        palmDirection: palmDown,
        radius,
      },
      right: {
        position: transformPoint([-halfSpan, 0, 0]),
        axis: axleAxis,
        palmDirection: palmDown,
        radius,
      },
    };
  }

  // mat (colchoneta)
  return {};
}
