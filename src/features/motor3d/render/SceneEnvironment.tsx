import { ContactShadows } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Color, Fog, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useQualitySettings } from './Quality';

export interface SceneEnvironmentProps {
  /** Tipo de entorno visual ('casa' o 'exterior', design.md §5.10). */
  environment: 'casa' | 'exterior';
  /** Si el ejercicio ya aporta un prop `terrain` propio (para no superponer el suelo plano). */
  hasCustomTerrain?: boolean;
  /** Si la animación está reproduciéndose en continuo (controla frecuencia de ContactShadows). */
  isAnimating?: boolean;
}

/**
 * Escenario e iluminación 100 % locales sin descargas de red (`RNF-14`, `design.md` §5.10):
 * - Reflejos PBR suaves generados en cliente con `RoomEnvironment` + `PMREMGenerator` (sin HDRI por CDN).
 * - `HemisphereLight` + `DirectionalLight` con sombras suaves (`PCFSoftShadowMap`, 2048/1024) + `ContactShadows`.
 * - Entorno procedural `casa` (piso claro + guías métricas sutiles) o `exterior` (sendero/calle deportiva).
 */
export function SceneEnvironment({
  environment,
  hasCustomTerrain = false,
  isAnimating = true,
}: SceneEnvironmentProps) {
  const getThree = useThree((state) => state.get);
  const { shadowMapSize, contactShadowsEnabled } = useQualitySettings();

  useEffect(() => {
    const { gl, scene } = getThree();
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);

    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget.dispose();
    };
  }, [getThree]);

  useEffect(() => {
    const { scene } = getThree();
    const bgHex = environment === 'exterior' ? '#E2E8F0' : '#F1F5F9';
    scene.background = new Color(bgHex);
    scene.fog = new Fog(bgHex, 6.5, 15.5);

    return () => {
      scene.fog = null;
    };
  }, [environment, getThree]);

  return (
    <group name="scene-environment">
      <hemisphereLight args={['#F8FAFC', '#CBD5E1', 0.94]} />

      <directionalLight
        position={[2.3, 4.0, 2.8]}
        intensity={1.88}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-2.1}
        shadow-camera-right={2.1}
        shadow-camera-top={2.1}
        shadow-camera-bottom={-2.1}
        shadow-bias={-0.0004}
      />

      <directionalLight position={[-2.4, 2.1, -2.0]} intensity={0.62} color="#E2E8F0" />

      {!hasCustomTerrain && environment === 'casa' && (
        <group name="floor-casa">
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <circleGeometry args={[7.5, 48]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.92} metalness={0.0} />
          </mesh>
          {/* Aro de referencia espacial en torno a la zona de apoyo del atleta */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
            <ringGeometry args={[0.92, 0.94, 48]} />
            <meshBasicMaterial color="#CBD5E1" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
            <ringGeometry args={[1.65, 1.665, 48]} />
            <meshBasicMaterial color="#CBD5E1" />
          </mesh>
        </group>
      )}

      {!hasCustomTerrain && environment === 'exterior' && (
        <group name="floor-exterior">
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
            <circleGeometry args={[8.5, 48]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.95} metalness={0.0} />
          </mesh>
          {/* Franja de sendero deportivo orientada hacia +Z */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[1.6, 12]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.9} metalness={0.02} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.78, 0.001, 0]}>
            <planeGeometry args={[0.03, 12]} />
            <meshBasicMaterial color="#0D9488" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.78, 0.001, 0]}>
            <planeGeometry args={[0.03, 12]} />
            <meshBasicMaterial color="#0D9488" />
          </mesh>
        </group>
      )}

      {contactShadowsEnabled && !hasCustomTerrain && (
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.32}
          scale={4.8}
          blur={2.2}
          far={2.2}
          frames={isAnimating ? Infinity : 1}
          resolution={shadowMapSize >= 2048 ? 512 : 256}
          color="#0F172A"
        />
      )}
    </group>
  );
}
