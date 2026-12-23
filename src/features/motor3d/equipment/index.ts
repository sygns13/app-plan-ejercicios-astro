import type { EquipmentSpec } from '../core/types';
import { createAbWheelObject } from './abwheel';
import { createBarbellObject } from './barbell';
import { createDumbbellObject, type BuiltEquipmentObject } from './dumbbell';
import { buildEzBarCenterlinePath, createEzBarObject } from './ezbar';
import { createMatObject } from './mat';

export * from './grips';
export {
  buildEzBarCenterlinePath,
  createAbWheelObject,
  createBarbellObject,
  createDumbbellObject,
  createEzBarObject,
  createMatObject,
  type BuiltEquipmentObject,
};

export function createEquipmentObject(
  spec: Pick<EquipmentSpec, 'type' | 'params'>,
): BuiltEquipmentObject {
  switch (spec.type) {
    case 'dumbbell':
      return createDumbbellObject(spec.params);
    case 'barbell':
      return createBarbellObject(spec.params);
    case 'ezbar':
      return createEzBarObject(spec.params);
    case 'abwheel':
      return createAbWheelObject(spec.params);
    case 'mat':
      return createMatObject(spec.params);
  }
}
