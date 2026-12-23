import { Suspense, lazy, useState } from 'react';
import { Banner } from '@/components/ui';
import type { CompareExerciseSummary } from './CompareStudio';
import { useStudioPreferences } from './useStudioPreferences';
import { detectWebGL2Support } from './webglSupport';

const LazyCompareStudio = lazy(() => import('./CompareStudio'));

export interface CompareIslandProps {
  exercises: readonly CompareExerciseSummary[];
  devToolsEnabled?: boolean;
}

/**
 * Isla cliente ligera (`client:only="react"`) para `/comparar` (`T9.4`, `RNF-02`).
 * Solo descarga Three.js/R3F si WebGL2 está disponible.
 */
export default function CompareIsland({ exercises, devToolsEnabled = false }: CompareIslandProps) {
  const [webgl2Supported] = useState<boolean>(() => detectWebGL2Support());
  const { avatarId } = useStudioPreferences();

  if (!webgl2Supported) {
    return (
      <Banner variant="warning" title="WebGL2 requerido para el comparador 3D:">
        Tu navegador no reporta soporte para WebGL2. Puedes revisar las fichas técnicas y videos de
        previsualización de cada ejercicio desde el catálogo.
      </Banner>
    );
  }

  return (
    <Suspense
      fallback={
        <div
          className="border-border bg-card flex h-[420px] items-center justify-center rounded-[var(--radius-card)] border-[1.5px]"
          role="status"
        >
          <p className="text-navy text-sm font-extrabold">Cargando comparador 3D lado a lado…</p>
        </div>
      }
    >
      <LazyCompareStudio
        exercises={exercises}
        defaultAvatar={avatarId}
        devToolsEnabled={devToolsEnabled}
      />
    </Suspense>
  );
}
