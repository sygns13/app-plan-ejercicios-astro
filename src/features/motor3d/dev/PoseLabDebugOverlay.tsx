import type { FrameResult, HumanBone } from '../core';

export interface PoseLabDebugOverlayProps {
  frame: FrameResult | null;
  showAxes: boolean;
  showIkTargets: boolean;
  showContacts: boolean;
}

const CONTACT_WATCH_BONES: readonly HumanBone[] = [
  'leftFoot',
  'rightFoot',
  'leftToes',
  'rightToes',
  'leftHand',
  'rightHand',
] as const;

/**
 * Superposición de depuración 3D para `/dev/pose-lab` (`design.md` §5.17):
 * ejes mundiales, objetivos/alcance de cadenas IK y semáforo de contactos con el suelo.
 */
export function PoseLabDebugOverlay({
  frame,
  showAxes,
  showIkTargets,
  showContacts,
}: PoseLabDebugOverlayProps) {
  return (
    <group name="pose-lab-debug-overlay">
      {showAxes && <axesHelper args={[0.85]} position={[0, 0.004, 0]} />}

      {showIkTargets &&
        frame?.ikDiagnostics.map((diag) => (
          <group key={diag.chain}>
            {/* Objetivo IK solicitado (turquesa) */}
            <mesh position={diag.targetPosition}>
              <sphereGeometry args={[0.024, 14, 14]} />
              <meshBasicMaterial color={diag.unreachable ? '#DC2626' : '#0D9488'} />
            </mesh>
            {/* Posición alcanzada por el efector (ámbar) */}
            <mesh position={diag.achievedPosition}>
              <sphereGeometry args={[0.016, 12, 12]} />
              <meshBasicMaterial color="#F59E0B" wireframe />
            </mesh>
          </group>
        ))}

      {showContacts &&
        frame &&
        CONTACT_WATCH_BONES.map((bone) => {
          const contact = frame.contacts[bone];
          if (!contact) return null;
          const clr = contact.groundClearanceMeters;
          const color = clr < -0.005 ? '#DC2626' : clr <= 0.025 ? '#10B981' : '#64748B';
          return (
            <mesh key={bone} position={contact.worldPosition}>
              <sphereGeometry args={[0.018, 12, 12]} />
              <meshBasicMaterial color={color} />
            </mesh>
          );
        })}
    </group>
  );
}
