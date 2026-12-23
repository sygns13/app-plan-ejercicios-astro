import type { PropSpec } from '../core/types';
import { createBedEdgeProp } from './bedEdge';
import { createDoorframeProp } from './doorframe';
import { createStepProp } from './step';
import { createTerrainProp } from './terrain';
import { createTowelProp } from './towel';
import { createWallProp, type BuiltPropObject } from './wall';

export {
  createBedEdgeProp,
  createDoorframeProp,
  createStepProp,
  createTerrainProp,
  createTowelProp,
  createWallProp,
  type BuiltPropObject,
};

export function createPropObject(spec: Pick<PropSpec, 'type' | 'params'>): BuiltPropObject {
  switch (spec.type) {
    case 'wall':
      return createWallProp(spec.params);
    case 'step':
      return createStepProp(spec.params);
    case 'doorframe':
      return createDoorframeProp(spec.params);
    case 'bedEdge':
      return createBedEdgeProp(spec.params);
    case 'towel':
      return createTowelProp(spec.params);
    case 'terrain':
      return createTerrainProp(spec.params);
  }
}
