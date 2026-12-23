import { useEffect, useMemo, useState } from 'react';
import { Button, Pill } from '@/components/ui';
import type { PhaseNumber } from '@/data/plan/cargas';
import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import { useStudioPreferences } from '@/features/motor3d/studio/useStudioPreferences';
import { AtlasCard } from './AtlasCard';
import {
  ATLAS_CATEGORY_OPTIONS,
  ATLAS_CONTEXT_OPTIONS,
  ATLAS_PHASE_OPTIONS,
  computeCategoryCounts,
  computeContextCounts,
  filterAtlasExercises,
  type AtlasExerciseItem,
  type CategoryFilterValue,
  type ContextFilterValue,
} from './atlasUtils';

const SPEED_OPTIONS: readonly { value: VelocidadPreferida; label: string }[] = [
  { value: 0.5, label: '0.5× Lenta' },
  { value: 1, label: '1.0× Normal' },
  { value: 1.5, label: '1.5× Rápida' },
];

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface AtlasProps {
  items: readonly AtlasExerciseItem[];
}

/**
 * Atlas interactivo de 38 ejercicios (`/ejercicios`, `RF-ATL-01…06`, `D8`):
 * - Filtros combinables por categoría y contexto con contadores dinámicos + búsqueda por nombre.
 * - Selector de fase (1–3) leyendo cargas desde fuente única, avatar (Hombre/Mujer) y velocidad global.
 * - Previsualizaciones en video en bucle reproducidas solo cuando son visibles; solo póster en movimiento reducido.
 */
export default function Atlas({ items }: AtlasProps) {
  const { avatarId, speed, setAvatarId, setSpeed } = useStudioPreferences();
  const [phase, setPhase] = useState<PhaseNumber>(1);
  const [category, setCategory] = useState<CategoryFilterValue>('all');
  const [context, setContext] = useState<ContextFilterValue>('all');
  const [query, setQuery] = useState('');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => detectReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const filteredItems = useMemo(
    () => filterAtlasExercises(items, { category, context, query }),
    [items, category, context, query],
  );

  const categoryCounts = useMemo(
    () => computeCategoryCounts(items, context, query),
    [items, context, query],
  );

  const contextCounts = useMemo(
    () => computeContextCounts(items, category, query),
    [items, category, query],
  );

  const hasActiveFilters = category !== 'all' || context !== 'all' || query.trim() !== '';

  return (
    <div className="space-y-5" data-testid="atlas-root">
      {/* Panel de controles */}
      <section
        aria-label="Filtros y opciones del Atlas"
        className="bg-card border-border space-y-3.5 rounded-[var(--radius-card)] border-[1.5px] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
      >
        {/* Fila 1: Fase, Avatar y Velocidad global */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Fase para cargas"
          >
            <span className="text-navy text-xs font-extrabold tracking-wide uppercase">Fase:</span>
            {ATLAS_PHASE_OPTIONS.map((opt) => (
              <Pill
                key={opt.value}
                active={phase === opt.value}
                activeVariant="teal"
                onClick={() => setPhase(opt.value)}
              >
                {opt.label}
              </Pill>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Avatar de previsualización"
          >
            <span className="text-navy text-xs font-extrabold tracking-wide uppercase">
              Avatar:
            </span>
            <Pill
              active={avatarId === 'hombre'}
              activeVariant="teal"
              onClick={() => setAvatarId('hombre')}
            >
              🧍‍♂️ Hombre
            </Pill>
            <Pill
              active={avatarId === 'mujer'}
              activeVariant="teal"
              onClick={() => setAvatarId('mujer')}
            >
              🧍‍♀️ Mujer
            </Pill>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Velocidad global"
          >
            <span className="text-navy text-xs font-extrabold tracking-wide uppercase">
              Velocidad global:
            </span>
            {SPEED_OPTIONS.map((opt) => (
              <Pill
                key={opt.value}
                active={speed === opt.value}
                activeVariant="coral"
                onClick={() => setSpeed(opt.value)}
              >
                {opt.label}
              </Pill>
            ))}
          </div>
        </div>

        {/* Fila 2: Categorías con contadores */}
        <div
          className="border-border flex flex-wrap items-center gap-1.5 border-t pt-3"
          role="group"
          aria-label="Filtrar por categoría"
        >
          <span className="text-navy text-xs font-extrabold tracking-wide uppercase">
            Categoría:
          </span>
          {ATLAS_CATEGORY_OPTIONS.map((opt) => (
            <Pill
              key={opt.value}
              active={category === opt.value}
              activeVariant="teal"
              onClick={() => setCategory(opt.value)}
              data-testid={`atlas-cat-${opt.value}`}
            >
              {opt.label} ({categoryCounts[opt.value]})
            </Pill>
          ))}
        </div>

        {/* Fila 3: Contextos con contadores */}
        <div
          className="border-border flex flex-wrap items-center gap-1.5 border-t pt-3"
          role="group"
          aria-label="Filtrar por contexto"
        >
          <span className="text-navy text-xs font-extrabold tracking-wide uppercase">
            Contexto:
          </span>
          {ATLAS_CONTEXT_OPTIONS.map((opt) => (
            <Pill
              key={opt.value}
              active={context === opt.value}
              activeVariant="coral"
              onClick={() => setContext(opt.value)}
              data-testid={`atlas-ctx-${opt.value}`}
            >
              {opt.label} ({contextCounts[opt.value]})
            </Pill>
          ))}
        </div>

        {/* Fila 4: Búsqueda por nombre + contador */}
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="flex min-w-[240px] flex-1 items-center gap-2">
            <label
              htmlFor="atlas-search"
              className="text-navy text-xs font-extrabold whitespace-nowrap"
            >
              Buscar:
            </label>
            <input
              id="atlas-search"
              type="search"
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              placeholder="Ej. sentadilla, barra Z, running, plancha, glúteo…"
              className="border-border bg-bg text-navy focus:border-teal-dark focus:outline-teal-dark min-h-9 w-full max-w-md rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-medium focus:outline-2"
            />
            {query && (
              <Button variant="ghost" size="sm" onClick={() => setQuery('')}>
                Limpiar
              </Button>
            )}
          </div>

          <p
            role="status"
            aria-live="polite"
            data-testid="atlas-results-summary"
            className="text-muted text-xs font-bold"
          >
            Mostrando <strong className="text-navy">{filteredItems.length}</strong> de{' '}
            {items.length} ejercicios • Fase {phase} • {avatarId === 'mujer' ? 'Mujer' : 'Hombre'} •{' '}
            {speed.toFixed(1)}×{reducedMotion ? ' • Movimiento reducido' : ''}
          </p>
        </div>
      </section>

      {/* Grilla de tarjetas */}
      {filteredItems.length > 0 ? (
        <div
          data-testid="atlas-grid"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filteredItems.map((item, idx) => (
            <AtlasCard
              key={item.id}
              item={item}
              phase={phase}
              avatarId={avatarId}
              speed={speed}
              reducedMotion={reducedMotion}
              isPriorityLcp={idx < 2}
            />
          ))}
        </div>
      ) : (
        <div
          data-testid="atlas-empty-state"
          className="bg-card border-border rounded-[var(--radius-card)] border-[1.5px] p-8 text-center"
        >
          <p className="text-navy text-base font-extrabold">
            No se encontraron ejercicios con los filtros actuales.
          </p>
          <p className="text-muted mt-1 text-sm">
            Prueba cambiar la categoría, el contexto o borrar el texto de búsqueda.
          </p>
          {hasActiveFilters && (
            <div className="mt-4">
              <Button
                variant="primary"
                onClick={() => {
                  setCategory('all');
                  setContext('all');
                  setQuery('');
                }}
              >
                Restablecer filtros
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
