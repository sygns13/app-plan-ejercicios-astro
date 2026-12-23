import { Card } from '@/components/ui';
import { MUSCLE_REGIONS, MUSCLE_REGION_LABELS, type FrameResult, type MuscleRegion } from '../core';

export interface LegendProps {
  activeMuscles: FrameResult['activeMuscles'];
  faultRegions?: readonly MuscleRegion[];
  showGhostLegend?: boolean;
}

/**
 * Leyenda dinámica de "Músculos activos" en turquesa (`#0D9488`, acuerdo Puerta F0 y RF-EST-06)
 * y regiones afectadas en rojo (`#DC2626`) cuando se inspecciona un error técnico.
 */
export function Legend({ activeMuscles, faultRegions = [], showGhostLegend = false }: LegendProps) {
  const entries = MUSCLE_REGIONS.map((region) => {
    const pair = activeMuscles[region];
    const level = pair ? Math.max(pair.left, pair.right) : 0;
    return { region, label: MUSCLE_REGION_LABELS[region], level };
  })
    .filter((item) => item.level > 0.02)
    .sort((a, b) => b.level - a.level);

  const faultSet = new Set<MuscleRegion>(faultRegions);

  return (
    <Card accent="teal" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-navy text-sm font-extrabold">🔥 Músculos activos</h2>
        <div className="flex items-center gap-3 text-xs font-bold text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full bg-[#0D9488]"
            />
            Activación
          </span>
          {faultSet.size > 0 && (
            <span className="inline-flex items-center gap-1.5 text-red-800">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-[#DC2626]"
              />
              Zona en sobrecarga
            </span>
          )}
          {showGhostLegend && (
            <span className="inline-flex items-center gap-1.5 text-teal-900">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full border border-[#0D9488] bg-[#5EEAD4]/40"
              />
              Silueta: técnica correcta
            </span>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-muted text-xs">
          Posición de transición / reposo sin activación muscular primaria destacada.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Intensidad de músculos activos">
          {entries.map((item) => {
            const pct = Math.round(item.level * 100);
            const isFault = faultSet.has(item.region);
            return (
              <li key={item.region} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-navy font-bold">
                    {item.label}
                    {isFault ? ' (alerta técnica)' : ''}
                  </span>
                  <span className="font-mono font-bold text-slate-700">{pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      isFault ? 'bg-red-600' : 'bg-[#0D9488]'
                    }`}
                    style={{ width: `${Math.max(6, pct)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {faultSet.size > 0 && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-950">
          <strong>Zonas comprometidas en rojo:</strong>{' '}
          {[...faultSet].map((r) => MUSCLE_REGION_LABELS[r]).join(' • ')}
        </div>
      )}
    </Card>
  );
}
