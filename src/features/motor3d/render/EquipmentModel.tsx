import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import {
  mirrorIdentifier,
  type EquipmentSpec,
  type EquipmentTransform,
  type FrameResult,
} from '../core';
import { createEquipmentObject } from '../equipment';

export interface EquipmentModelProps {
  /** Lista de equipos paramétricos declarados por el ejercicio. */
  specs: readonly EquipmentSpec[];
  /** Ref al último `FrameResult` resuelto en el bucle de animación (60 fps sin re-render). */
  frameRef: RefObject<FrameResult | null>;
}

function applyTransformToBuilt(
  built: ReturnType<typeof createEquipmentObject>,
  transform: EquipmentTransform | undefined,
): void {
  if (!transform) return;
  built.group.position.set(transform.position[0], transform.position[1], transform.position[2]);
  built.group.quaternion.set(
    transform.quaternion[0],
    transform.quaternion[1],
    transform.quaternion[2],
    transform.quaternion[3],
  );
  if (built.wheelRotor && transform.wheelAngleRad !== undefined) {
    built.wheelRotor.rotation.x = transform.wheelAngleRad;
  }
}

function SingleEquipmentItem({
  spec,
  frameRef,
}: {
  spec: EquipmentSpec;
  frameRef: RefObject<FrameResult | null>;
}) {
  const paramsKey = JSON.stringify(spec.params);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Reconstruir malla solo si cambian tipo o parámetros numéricos
  const built = useMemo(() => createEquipmentObject(spec), [spec.type, paramsKey]);

  useEffect(() => {
    const current = frameRef.current;
    if (current) {
      const effectiveId = current.mirrored ? mirrorIdentifier(spec.id) : spec.id;
      applyTransformToBuilt(built, current.equipment[effectiveId] ?? current.equipment[spec.id]);
    }
    return () => {
      built.dispose();
    };
  }, [built, frameRef, spec.id]);

  useFrame(() => {
    const current = frameRef.current;
    if (!current) return;
    const effectiveId = current.mirrored ? mirrorIdentifier(spec.id) : spec.id;
    applyTransformToBuilt(built, current.equipment[effectiveId] ?? current.equipment[spec.id]);
  });

  return <primitive object={built.group} />;
}

/**
 * Renderiza todos los equipos paramétricos de `ExerciseDefinition.equipment`
 * sincronizados imperativamente cuadro a cuadro con `FrameResult.equipment`.
 */
export function EquipmentModel({ specs, frameRef }: EquipmentModelProps) {
  if (specs.length === 0) return null;

  return (
    <group name="exercise-equipment">
      {specs.map((spec) => (
        <SingleEquipmentItem key={`${spec.id}-${spec.type}`} spec={spec} frameRef={frameRef} />
      ))}
    </group>
  );
}
