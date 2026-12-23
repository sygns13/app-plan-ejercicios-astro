import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import type { ExerciseStudioContent } from '@/features/ejercicios/schema';
import type { AvatarId } from '../core/types';
import Studio from './Studio';

export interface LoadedStudioProps {
  content: ExerciseStudioContent;
  avatarId: AvatarId;
  onAvatarChange: (avatar: AvatarId) => void;
  speed: VelocidadPreferida;
  onSpeedChange: (speed: VelocidadPreferida) => void;
  voiceEnabled: boolean;
  onVoiceEnabledChange: (enabled: boolean) => void;
  initialVariantId?: string;
  devToolsEnabled?: boolean;
}

/**
 * Punto de entrada diferido (`React.lazy`) que agrupa en un chunk exclusivo
 * Three.js, React Three Fiber, Drei, el núcleo `motor3d/core` y las definiciones 3D (`RNF-02`).
 */
export default function LoadedStudio({
  content,
  avatarId,
  onAvatarChange,
  speed,
  onSpeedChange,
  voiceEnabled,
  onVoiceEnabledChange,
  initialVariantId,
  devToolsEnabled = false,
}: LoadedStudioProps) {
  const definition = getExerciseDefinition(content.id);

  if (!definition) {
    return null;
  }

  return (
    <Studio
      definition={definition}
      content={content}
      avatarId={avatarId}
      onAvatarChange={onAvatarChange}
      speed={speed}
      onSpeedChange={onSpeedChange}
      voiceEnabled={voiceEnabled}
      onVoiceEnabledChange={onVoiceEnabledChange}
      {...(initialVariantId ? { initialVariantId } : {})}
      devToolsEnabled={devToolsEnabled}
    />
  );
}
