import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import {
  IDENTITY_EULER,
  eulerDegToQuat,
  mirrorEulerDegSagittal,
  mirrorVec3Sagittal,
  type FrameResult,
  type PropSpec,
} from '../core';
import { createPropObject } from '../props';

export interface PropModelProps {
  /** Lista de apoyos de escena declarados por el ejercicio (`wall`, `step`, `terrain`, etc.). */
  specs?: readonly PropSpec[];
  /** Ref opcional al último `FrameResult` para espejar props laterales si `mirrored` cambia. */
  frameRef?: RefObject<FrameResult | null>;
}

function applyPropPlacement(
  built: ReturnType<typeof createPropObject>,
  spec: PropSpec,
  mirrored: boolean,
): void {
  const shouldMirror = mirrored && spec.type !== 'terrain';
  const pos = shouldMirror ? mirrorVec3Sagittal(spec.position) : spec.position;
  const rotEuler = spec.rotation ?? IDENTITY_EULER;
  const quat = eulerDegToQuat(shouldMirror ? mirrorEulerDegSagittal(rotEuler) : rotEuler);

  built.group.position.set(pos[0], pos[1], pos[2]);
  built.group.quaternion.set(quat[0], quat[1], quat[2], quat[3]);
}

function SinglePropItem({
  spec,
  frameRef,
}: {
  spec: PropSpec;
  frameRef?: RefObject<FrameResult | null>;
}) {
  const paramsKey = JSON.stringify(spec.params);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Reconstruir prop solo si cambian tipo o parámetros numéricos
  const built = useMemo(() => createPropObject(spec), [spec.type, paramsKey]);

  useEffect(() => {
    const mirrored = Boolean(frameRef?.current?.mirrored);
    applyPropPlacement(built, spec, mirrored);
    return () => {
      built.dispose();
    };
  }, [built, frameRef, spec]);

  useFrame(() => {
    if (!frameRef?.current) return;
    applyPropPlacement(built, spec, frameRef.current.mirrored);
  });

  return <primitive object={built.group} />;
}

/**
 * Renderiza los apoyos de escena (`ExerciseDefinition.props`) con dimensiones reales en metros.
 */
export function PropModel({ specs, frameRef }: PropModelProps) {
  if (!specs || specs.length === 0) return null;

  return (
    <group name="exercise-props">
      {specs.map((spec) => (
        <SinglePropItem
          key={`${spec.id}-${spec.type}`}
          spec={spec}
          {...(frameRef ? { frameRef } : {})}
        />
      ))}
    </group>
  );
}
