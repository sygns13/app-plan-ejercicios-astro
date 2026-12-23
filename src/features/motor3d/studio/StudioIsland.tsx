import { Suspense, lazy, useState } from 'react';
import { Banner } from '@/components/ui';
import type { PhaseNumber } from '@/data/plan/cargas';
import type { ExerciseStudioContent } from '@/features/ejercicios/schema';
import { InfoPanel } from './InfoPanel';
import { useStudioPreferences } from './useStudioPreferences';
import { WebGLFallback } from './WebGLFallback';
import { detectWebGL2Support } from './webglSupport';

const LazyLoadedStudio = lazy(() => import('./LoadedStudio'));

export interface StudioIslandProps {
  content: ExerciseStudioContent;
  hasSimulation: boolean;
  devToolsEnabled?: boolean;
}

/**
 * Isla cliente ligera (`client:only="react"`) para `/ejercicios/[id]` (`T7.4`):
 * - Verifica WebGL2 antes de descargar el chunk de Three.js (`RF-EST-10`, `RNF-02`).
 * - Sincroniza preferencias de avatar y velocidad con `perfil_atleta` o `localStorage` (`RF-EST-07`).
 * - Muestra la ficha técnica completa si la simulación 3D pertenece a un lote pendiente de Fase 8.
 */
export default function StudioIsland({
  content,
  hasSimulation,
  devToolsEnabled = false,
}: StudioIslandProps) {
  const [webgl2Supported] = useState<boolean>(() => detectWebGL2Support());
  const [pendingPhase, setPendingPhase] = useState<PhaseNumber>(1);
  const {
    avatarId,
    speed,
    voiceEnabled,
    initialVariantId,
    setAvatarId,
    setSpeed,
    setVoiceEnabled,
  } = useStudioPreferences();

  if (!hasSimulation) {
    return (
      <div className="space-y-4" data-testid="studio-pending-simulation">
        <Banner variant="info" title="Ficha técnica disponible · Simulación 3D en Fase 8:">
          Los textos, cargas por fase, claves técnicas, errores comunes y prescripciones de este
          ejercicio ya están activos desde la fuente única del plan. Su animación 3D procedural se
          incorpora en los lotes de la Fase 8.
        </Banner>
        <InfoPanel content={content} selectedPhase={pendingPhase} onSelectPhase={setPendingPhase} />
      </div>
    );
  }

  if (!webgl2Supported) {
    return (
      <WebGLFallback
        content={content}
        avatarId={avatarId}
        onAvatarChange={setAvatarId}
        {...(initialVariantId ? { variantId: initialVariantId } : {})}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div
          className="border-border bg-card flex h-[440px] items-center justify-center rounded-[var(--radius-card)] border-[1.5px]"
          role="status"
        >
          <p className="text-navy text-sm font-extrabold">Inicializando Estudio 3D…</p>
        </div>
      }
    >
      <LazyLoadedStudio
        content={content}
        avatarId={avatarId}
        onAvatarChange={setAvatarId}
        speed={speed}
        onSpeedChange={setSpeed}
        voiceEnabled={voiceEnabled}
        onVoiceEnabledChange={setVoiceEnabled}
        {...(initialVariantId ? { initialVariantId } : {})}
        devToolsEnabled={devToolsEnabled}
      />
    </Suspense>
  );
}
