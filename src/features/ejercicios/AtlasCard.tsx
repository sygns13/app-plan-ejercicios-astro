import { useEffect, useRef, useState } from 'react';
import type { PhaseNumber } from '@/data/plan/cargas';
import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import {
  ATLAS_CATEGORY_SHORT_LABELS,
  resolveAtlasPreviewPaths,
  resolveAtlasStudioHref,
  type AtlasAvatarId,
  type AtlasExerciseItem,
} from './atlasUtils';

const prefetchedAvatarModels = new Set<AtlasAvatarId>();

function prefetchAvatarGlbQuietly(avatarId: AtlasAvatarId): void {
  if (typeof window === 'undefined' || prefetchedAvatarModels.has(avatarId)) return;
  prefetchedAvatarModels.add(avatarId);
  void fetch(`/models/avatar-${avatarId}.glb`, { credentials: 'same-origin' }).catch(() => {
    // Silencioso: solo es una precarga oportunista en caché HTTP/SW (sin cargar Three.js)
  });
}

export interface AtlasCardProps {
  item: AtlasExerciseItem;
  phase: PhaseNumber;
  avatarId: AtlasAvatarId;
  speed: VelocidadPreferida;
  reducedMotion: boolean;
  isPriorityLcp?: boolean;
}

/**
 * Tarjeta individual del Atlas de Ejercicios (`/ejercicios`, `RF-ATL-01…06`):
 * - Previsualización en video en bucle pre-renderizado que solo se reproduce cuando la tarjeta es visible.
 * - Con `prefers-reduced-motion: reduce`, muestra únicamente el póster WebP estático.
 * - Muestra carga de la fase seleccionada desde la fuente única (`cargas.ts`).
 * - Sin dependencias de Three.js (`RNF-02`).
 */
export function AtlasCard({
  item,
  phase,
  avatarId,
  speed,
  reducedMotion,
  isPriorityLcp = false,
}: AtlasCardProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    () => item.variantes?.[0]?.id,
  );
  const [isVisible, setIsVisible] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const cardRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const previewPaths = resolveAtlasPreviewPaths(avatarId, item, selectedVariantId);
  const studioHref = resolveAtlasStudioHref(item, selectedVariantId);
  const activeLoad = item.cargas[phase];

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.2 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Reproducir solo cuando la tarjeta está visible y respetar velocidad global (`RF-ATL-02`, `RF-ATL-05`)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || reducedMotion) return;

    video.playbackRate = speed;

    if (isVisible) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Algunos entornos bloquean autoplay hasta interacción; el póster WebP permanece visible
        });
      }
    } else if (!video.paused) {
      video.pause();
    }
  }, [isVisible, reducedMotion, speed, previewPaths.webm]);

  return (
    <article
      ref={cardRef}
      data-testid={`atlas-card-${item.id}`}
      data-visible={isVisible ? 'true' : 'false'}
      onMouseEnter={() => prefetchAvatarGlbQuietly(avatarId)}
      onFocus={() => prefetchAvatarGlbQuietly(avatarId)}
      className="bg-card border-border flex flex-col overflow-hidden rounded-[var(--radius-card)] border-[1.5px] shadow-[0_3px_10px_rgba(15,23,42,0.05)] transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(15,23,42,0.09)]"
    >
      {/* Área visual 4:3 enlazada al Estudio 3D */}
      <div className="group relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <a
          href={studioHref}
          aria-label={`Abrir Estudio 3D de ${item.titulo}`}
          className="focus-visible:outline-teal-dark block h-full w-full focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        >
          <img
            src={previewPaths.poster}
            alt={`Previsualización 3D de ${item.titulo} (${avatarId === 'mujer' ? 'avatar mujer' : 'avatar hombre'})`}
            width={640}
            height={480}
            loading={isPriorityLcp ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isPriorityLcp ? 'high' : 'auto'}
            className="h-full w-full object-cover"
          />

          {!reducedMotion && isVisible && (
            <video
              key={`${avatarId}-${previewPaths.stem}`}
              ref={videoRef}
              poster={previewPaths.poster}
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              onLoadedMetadata={(ev) => {
                ev.currentTarget.playbackRate = speed;
              }}
              onCanPlay={() => setVideoReady(true)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <source src={previewPaths.webm} type="video/webm" />
              <source src={previewPaths.mp4} type="video/mp4" />
            </video>
          )}
        </a>

        <span
          aria-hidden="true"
          className="bg-navy/85 pointer-events-none absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white backdrop-blur-xs"
        >
          {ATLAS_CATEGORY_SHORT_LABELS[item.categoria]}
        </span>

        {reducedMotion && (
          <span
            aria-hidden="true"
            className="bg-navy/85 pointer-events-none absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-teal-200 backdrop-blur-xs"
          >
            Vista estática
          </span>
        )}

        <span
          aria-hidden="true"
          className="bg-coral-dark group-hover:bg-navy pointer-events-none absolute right-2.5 bottom-2.5 rounded-full px-3 py-1 text-xs font-extrabold text-white shadow-sm transition-colors"
        >
          Estudio 3D →
        </span>
      </div>

      {/* Cuerpo técnico */}
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex flex-wrap gap-1.5">
          <span
            data-testid={`atlas-load-${item.id}`}
            className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-extrabold text-indigo-900"
          >
            F{phase}: {activeLoad}
          </span>
          <span className="bg-teal-light text-teal-dark rounded-md px-2 py-0.5 text-[11px] font-bold">
            {item.equipo}
          </span>
        </div>

        <h2 className="text-navy text-base leading-snug font-extrabold">
          <a
            href={studioHref}
            className="hover:text-teal-dark focus-visible:outline-teal-dark rounded-xs no-underline focus-visible:outline-2"
          >
            {item.titulo}
          </a>
        </h2>

        <p className="text-xs font-semibold text-amber-900">{item.musculos}</p>

        <p className="text-muted text-xs leading-relaxed">{item.cue}</p>

        {/* Selector rápido de variantes si el ejercicio tiene más de una */}
        {item.variantes && item.variantes.length > 1 && (
          <div
            className="mt-0.5 flex flex-wrap gap-1"
            role="group"
            aria-label={`Variantes de ${item.tituloCorto}`}
          >
            {item.variantes.map((variant) => {
              const isSelected = variant.id === selectedVariantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (variant.id !== selectedVariantId) {
                      setVideoReady(false);
                      setSelectedVariantId(variant.id);
                    }
                  }}
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                    isSelected
                      ? 'border-teal-dark bg-teal-dark text-white'
                      : 'border-border bg-bg text-navy hover:border-teal-dark'
                  }`}
                >
                  {variant.nombre}
                </button>
              );
            })}
          </div>
        )}

        <div className="border-border mt-auto flex items-center justify-between border-t border-dashed pt-2.5 text-xs">
          <span className="text-muted font-semibold">
            {item.variantes && item.variantes.length > 1
              ? `${item.variantes.length} variantes`
              : 'Estudio interactivo 360°'}
          </span>
          <a
            href={studioHref}
            className="text-teal-dark hover:text-navy focus-visible:outline-teal-dark font-extrabold underline underline-offset-2 focus-visible:outline-2"
          >
            Abrir 3D →
          </a>
        </div>
      </div>
    </article>
  );
}
