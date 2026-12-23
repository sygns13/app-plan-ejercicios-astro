import { Card, Pill } from '@/components/ui';
import type { PhaseNumber } from '@/data/plan/cargas';
import { CONTEXT_LABELS, type ExerciseStudioContent } from '@/features/ejercicios/schema';

export interface InfoPanelProps {
  content: ExerciseStudioContent;
  selectedPhase: PhaseNumber;
  onSelectPhase: (phase: PhaseNumber) => void;
  simulatedFaultIds?: ReadonlySet<string>;
  activeFaultId?: string | null;
  onSelectFault?: (faultId: string | null) => void;
}

const PHASES: readonly PhaseNumber[] = [1, 2, 3] as const;

/**
 * Panel lateral de información técnica del Estudio 3D (`RF-EST-05`, `RF-CON-03`, `P-016`):
 * muestra cargas desde fuente única `cargas.ts`, indicación clave (cue), consejos técnicos,
 * músculos trabajados, errores comunes y prescripciones según contexto.
 */
export function InfoPanel({
  content,
  selectedPhase,
  onSelectPhase,
  simulatedFaultIds,
  activeFaultId = null,
  onSelectFault,
}: InfoPanelProps) {
  const activeLoad = content.cargas[selectedPhase];
  const progressionText =
    content.cargas[1] === content.cargas[3]
      ? content.cargas[1]
      : `F1: ${content.cargas[1]} → F3: ${content.cargas[3]}`;

  return (
    <div className="space-y-3.5" aria-label="Ficha técnica del ejercicio">
      {/* 1. Carga sugerida por fase (fuente única cargas.ts) */}
      <Card accent="navy" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-navy text-sm font-extrabold">⚙️ Carga sugerida</h2>
          <div className="flex items-center gap-1" role="group" aria-label="Fase de referencia">
            {PHASES.map((p) => (
              <Pill
                key={p}
                active={selectedPhase === p}
                activeVariant="teal"
                onClick={() => onSelectPhase(p)}
                className="min-h-8 px-2.5 py-1 text-xs"
              >
                F{p}
              </Pill>
            ))}
          </div>
        </div>
        <p className="text-navy text-base font-extrabold" data-testid="studio-active-load">
          Fase {selectedPhase}: <span className="text-teal-dark">{activeLoad}</span>
        </p>
        <p className="text-muted text-xs font-semibold">Progresión del plan: {progressionText}</p>
      </Card>

      {/* 2. Indicación clave (cue) + descripción */}
      <Card accent="teal" className="space-y-2">
        <h2 className="text-navy text-sm font-extrabold">🎯 Ejecución clave</h2>
        <p className="text-navy text-sm leading-snug font-bold">{content.cue}</p>
        {content.descripcion && (
          <p className="text-muted text-xs leading-relaxed">{content.descripcion}</p>
        )}
      </Card>

      {/* 3. Claves técnicas (consejos) */}
      <Card className="space-y-2">
        <h2 className="text-navy text-sm font-extrabold">✅ Claves técnicas</h2>
        <ul className="space-y-1.5 text-xs text-slate-800">
          {content.consejos.map((tip) => (
            <li key={tip} className="flex items-start gap-2">
              <span aria-hidden="true" className="text-teal-dark font-extrabold">
                •
              </span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </Card>

      {/* 4. Músculos trabajados y equipo */}
      <Card className="space-y-2">
        <h2 className="text-navy text-sm font-extrabold">💪 Músculos y equipo</h2>
        <p className="text-xs font-bold text-slate-800">{content.musculos}</p>
        <p className="text-muted text-xs">Equipo requerido: {content.equipo}</p>
      </Card>

      {/* 5. Errores comunes */}
      {content.errores.length > 0 && (
        <Card accent="coral" className="space-y-2.5">
          <h2 className="text-navy text-sm font-extrabold">⚠️ Errores comunes a evitar</h2>
          <ul className="space-y-2.5">
            {content.errores.map((err) => {
              const canSimulate = Boolean(simulatedFaultIds?.has(err.id) && onSelectFault);
              const isSelected = activeFaultId === err.id;
              return (
                <li
                  key={err.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    isSelected ? 'border-red-400 bg-red-50/90' : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-navy font-extrabold">{err.titulo}</strong>
                    {canSimulate && (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onSelectFault?.(isSelected ? null : err.id)}
                        className={`focus-visible:outline-teal-dark min-h-8 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                          isSelected
                            ? 'bg-coral-dark text-white'
                            : 'border-coral-dark text-coral-dark hover:bg-coral-light border bg-white'
                        }`}
                      >
                        {isSelected ? 'Mostrando en 3D' : 'Ver en 3D'}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-700">{err.descripcion}</p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* 6. Prescripción según contexto */}
      <Card className="space-y-2">
        <h2 className="text-navy text-sm font-extrabold">📋 Prescripción en el plan</h2>
        <ul className="space-y-2 text-xs">
          {content.prescripciones.map((pres, index) => (
            <li key={`${pres.contexto}-${index}`} className="space-y-0.5">
              <span className="bg-navy inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white">
                {CONTEXT_LABELS[pres.contexto]}
              </span>
              <p className="pt-0.5 text-slate-800">{pres.texto}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
