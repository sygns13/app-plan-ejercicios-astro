import { useState } from 'react';
import { Banner, Card, Pill } from '@/components/ui';
import type { PhaseNumber } from '@/data/plan/cargas';
import type { ExerciseStudioContent } from '@/features/ejercicios/schema';
import type { AvatarId } from '../core/types';
import { InfoPanel } from './InfoPanel';

export interface WebGLFallbackProps {
  content: ExerciseStudioContent;
  avatarId: AvatarId;
  onAvatarChange: (avatar: AvatarId) => void;
  variantId?: string;
}

/**
 * Vista de respaldo cuando el navegador o dispositivo no soporta WebGL2 (`RF-EST-10`).
 * No carga Three.js (`RNF-02`), muestra el aviso informativo, el clip de previsualización
 * en bucle (o tarjeta de respaldo si aún no existe el clip) y el `InfoPanel` íntegro.
 */
export function WebGLFallback({
  content,
  avatarId,
  onAvatarChange,
  variantId,
}: WebGLFallbackProps) {
  const [selectedPhase, setSelectedPhase] = useState<PhaseNumber>(1);
  const [videoUnavailable, setVideoUnavailable] = useState(false);

  const effectiveVariantId = variantId ?? content.variantes?.[0]?.id;
  const fileStem = effectiveVariantId ? `${content.id}--${effectiveVariantId}` : content.id;
  const basePath = `/previews/${avatarId}/${fileStem}`;

  return (
    <div className="space-y-4" data-testid="studio-webgl-fallback">
      <Banner variant="warning" title="Modo compatible sin WebGL2:">
        Tu navegador o dispositivo no tiene aceleración WebGL2 disponible. Se muestra la vista de
        previsualización y la ficha técnica completa sin cargar el motor 3D en tiempo real.
      </Banner>

      <div className="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border-[1.5px] px-4 py-2.5">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Selección de avatar"
        >
          <span className="text-navy text-xs font-extrabold">Avatar:</span>
          <Pill
            active={avatarId === 'hombre'}
            activeVariant="teal"
            onClick={() => {
              setVideoUnavailable(false);
              onAvatarChange('hombre');
            }}
          >
            🧍‍♂️ Hombre
          </Pill>
          <Pill
            active={avatarId === 'mujer'}
            activeVariant="teal"
            onClick={() => {
              setVideoUnavailable(false);
              onAvatarChange('mujer');
            }}
          >
            🧍‍♀️ Mujer
          </Pill>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 xl:col-span-8">
          <Card accent="navy" className="space-y-3">
            {!videoUnavailable ? (
              <video
                key={basePath}
                poster={`${basePath}.webp`}
                autoPlay
                loop
                muted
                playsInline
                controls
                onError={() => setVideoUnavailable(true)}
                className="aspect-[4/3] w-full rounded-xl bg-slate-900 object-contain"
              >
                <source src={`${basePath}.webm`} type="video/webm" />
                <source src={`${basePath}.mp4`} type="video/mp4" />
              </video>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-xl bg-slate-900 p-6 text-center text-slate-100">
                <p className="text-base font-extrabold">{content.titulo}</p>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300">
                  {content.cue}
                </p>
                <p className="mt-3 rounded-full bg-slate-800 px-3 py-1 text-[11px] font-semibold text-teal-300">
                  Previsualización en video para avatar {avatarId}
                </p>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <InfoPanel
            content={content}
            selectedPhase={selectedPhase}
            onSelectPhase={setSelectedPhase}
          />
        </div>
      </div>
    </div>
  );
}
