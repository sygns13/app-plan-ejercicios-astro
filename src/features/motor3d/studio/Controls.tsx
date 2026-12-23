import { useState, type RefObject } from 'react';
import { Pill } from '@/components/ui';
import { ALLOWED_SPEEDS, type VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import type { ExerciseFaultText } from '@/features/ejercicios/schema';
import {
  CAMERA_PRESET_LABELS,
  CAMERA_PRESET_ORDER,
  type CameraPresetId,
} from '../render/cameraPresets';
import type { RepCounterState } from './repCounter';
import { STUDIO_SHORTCUTS_HELP } from './shortcuts';
import type { AudioFeedbackMode } from './voice';

export interface StudioControlsProps {
  isPlaying: boolean;
  speed: VelocidadPreferida;
  cameraPreset: CameraPresetId;
  showAngles: boolean;
  hasAngles: boolean;
  availableFaults: readonly ExerciseFaultText[];
  activeFaultId: string | null;
  counterState: RepCounterState;
  audioMode: AudioFeedbackMode;
  metronomeEnabled: boolean;
  isRecording?: boolean;
  scrubberInputRef: RefObject<HTMLInputElement | null>;
  scrubberPctRef: RefObject<HTMLSpanElement | null>;
  onTogglePlay: () => void;
  onStepFrame: (delta: -1 | 1) => void;
  onSpeedChange: (speed: VelocidadPreferida) => void;
  onScrub: (u: number) => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onToggleAngles: () => void;
  onSelectFault: (faultId: string | null) => void;
  onAudioModeChange: (mode: AudioFeedbackMode) => void;
  onToggleMetronome: () => void;
  onResetCounter: () => void;
  onUpdateCounterTargets: (next: {
    sets?: number;
    repsPerSet?: number;
    holdTargetSec?: number;
  }) => void;
  onOpenRecord?: () => void;
}

/**
 * Barra de tiempo, controles de reproducción, presets de cámara, conmutadores técnicos
 * y referencia accesible de atajos de teclado del Estudio 3D (`RF-EST-02`, `RF-EST-03`, `RF-EST-09`).
 */
export function Controls({
  isPlaying,
  speed,
  cameraPreset,
  showAngles,
  hasAngles,
  availableFaults,
  activeFaultId,
  counterState,
  audioMode,
  metronomeEnabled,
  isRecording = false,
  scrubberInputRef,
  scrubberPctRef,
  onTogglePlay,
  onStepFrame,
  onSpeedChange,
  onScrub,
  onSelectCameraPreset,
  onToggleAngles,
  onSelectFault,
  onAudioModeChange,
  onToggleMetronome,
  onResetCounter,
  onUpdateCounterTargets,
  onOpenRecord,
}: StudioControlsProps) {
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [editingTargets, setEditingTargets] = useState(false);

  const handleToggleFault = () => {
    if (availableFaults.length === 0) return;
    if (activeFaultId) {
      onSelectFault(null);
    } else {
      onSelectFault(availableFaults[0]!.id);
    }
  };

  return (
    <div className="bg-card border-border space-y-3 rounded-[var(--radius-card)] border-[1.5px] p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
      {/* Barra de tiempo (Scrubber) con porcentaje */}
      <div className="flex items-center gap-3">
        <label htmlFor="studio-scrubber" className="text-navy text-xs font-extrabold">
          Ciclo:
        </label>
        <input
          ref={scrubberInputRef}
          id="studio-scrubber"
          type="range"
          min={0}
          max={1000}
          step={1}
          defaultValue={0}
          aria-label="Posición del ciclo de movimiento"
          onChange={(e) => onScrub(Number(e.currentTarget.value) / 1000)}
          className="accent-teal-dark focus-visible:outline-teal-dark h-2 flex-1 cursor-pointer rounded-lg bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2"
        />
        <span
          ref={scrubberPctRef}
          data-testid="studio-scrubber-pct"
          className="text-navy min-w-10 text-right font-mono text-xs font-extrabold"
        >
          0%
        </span>
      </div>

      {/* Fila 1: Reproducción, cuadro a cuadro y velocidad */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Controles de reproducción y avance por cuadro"
        >
          <Pill active={isPlaying} activeVariant="teal" onClick={onTogglePlay}>
            {isPlaying ? '⏸ Pausa' : '▶ Reproducir'}
          </Pill>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Retroceder 1 cuadro (←)"
            className="bg-card text-navy border-border hover:border-teal-dark hover:bg-teal-light/40 focus-visible:outline-teal-dark inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full border-[1.5px] px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            ⏮ -1 cuadro
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Avanzar 1 cuadro (→)"
            className="bg-card text-navy border-border hover:border-teal-dark hover:bg-teal-light/40 focus-visible:outline-teal-dark inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full border-[1.5px] px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            +1 cuadro ⏭
          </button>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Velocidad de reproducción"
        >
          <span className="text-muted mr-0.5 text-xs font-bold">Velocidad:</span>
          {ALLOWED_SPEEDS.map((spd) => (
            <Pill
              key={spd}
              active={speed === spd}
              activeVariant="teal"
              onClick={() => onSpeedChange(spd)}
            >
              {spd.toFixed(1)}×
            </Pill>
          ))}
        </div>
      </div>

      {/* Fila 2: Presets de cámara 360° */}
      <div
        className="border-border flex flex-wrap items-center gap-1.5 border-t pt-2.5"
        role="group"
        aria-label="Vistas de cámara"
      >
        <span className="text-muted mr-1 text-xs font-bold">Cámara:</span>
        {CAMERA_PRESET_ORDER.map((preset) => (
          <Pill
            key={preset}
            active={cameraPreset === preset}
            activeVariant={preset === 'auto' ? 'coral' : 'teal'}
            onClick={() => onSelectCameraPreset(preset)}
          >
            {preset === 'auto' ? '🔄 Giro 360°' : CAMERA_PRESET_LABELS[preset]}
          </Pill>
        ))}
      </div>

      {/* Fila 3: Herramientas de análisis técnico + Atajos */}
      <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableFaults.length > 0 && (
            <Pill active={activeFaultId !== null} activeVariant="coral" onClick={handleToggleFault}>
              {activeFaultId ? '✓ Viendo error común' : '⚠️ Ver error común'}
            </Pill>
          )}

          {activeFaultId !== null && availableFaults.length > 1 && (
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <span className="sr-only">Seleccionar error común</span>
              <select
                value={activeFaultId}
                onChange={(e) => onSelectFault(e.currentTarget.value)}
                aria-label="Seleccionar error común"
                className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {availableFaults.map((fault) => (
                  <option key={fault.id} value={fault.id}>
                    {fault.titulo}
                  </option>
                ))}
              </select>
            </label>
          )}

          {hasAngles && (
            <Pill active={showAngles} activeVariant="teal" onClick={onToggleAngles}>
              📐 Ángulos
            </Pill>
          )}

          {onOpenRecord && (
            <Pill active={isRecording} activeVariant="coral" onClick={onOpenRecord}>
              {isRecording ? '⏺ Grabando…' : '🎥 Grabar clip'}
            </Pill>
          )}
        </div>

        <button
          type="button"
          aria-expanded={showShortcuts}
          aria-controls="studio-shortcuts-panel"
          onClick={() => setShowShortcuts((prev) => !prev)}
          className="text-teal-dark hover:text-navy focus-visible:outline-teal-dark min-h-9 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          ⌨️ {showShortcuts ? 'Ocultar atajos' : 'Atajos de teclado'}
        </button>
      </div>

      {/* Fila 4: Conteo de series/repeticiones (o cuenta regresiva/cadencia) y guía de voz/pitido (RF-AVZ-03) */}
      <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="studio-counter-badge"
            className="bg-navy inline-flex min-h-9 items-center rounded-full px-3 py-1 font-mono text-xs font-extrabold text-white"
          >
            {counterState.displayLabel}
          </span>

          <button
            type="button"
            onClick={onResetCounter}
            className="bg-card text-navy border-border hover:border-teal-dark hover:bg-teal-light/40 focus-visible:outline-teal-dark inline-flex min-h-8 cursor-pointer items-center rounded-full border px-2.5 py-1 text-[11px] font-bold focus-visible:outline-2"
          >
            ↺ Reiniciar
          </button>

          {counterState.mode !== 'cycle' && (
            <button
              type="button"
              aria-expanded={editingTargets}
              onClick={() => setEditingTargets((prev) => !prev)}
              className="text-teal-dark hover:text-navy focus-visible:outline-teal-dark min-h-8 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold underline underline-offset-2 focus-visible:outline-2"
            >
              {editingTargets ? 'Cerrar meta' : 'Editar meta'}
            </button>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Guía auditiva y voz"
        >
          <span className="text-muted mr-0.5 text-xs font-bold">Audio:</span>
          <Pill
            active={audioMode === 'voz'}
            activeVariant="teal"
            onClick={() => onAudioModeChange('voz')}
          >
            🔊 Voz
          </Pill>
          <Pill
            active={audioMode === 'pitido'}
            activeVariant="teal"
            onClick={() => onAudioModeChange('pitido')}
          >
            🔔 Pitido
          </Pill>
          <Pill
            active={audioMode === 'silencio'}
            activeVariant="coral"
            onClick={() => onAudioModeChange('silencio')}
          >
            🔇 Silencio
          </Pill>
          {counterState.cadenceSpm !== null && (
            <Pill active={metronomeEnabled} activeVariant="coral" onClick={onToggleMetronome}>
              🥁 Metrónomo ({counterState.cadenceSpm} ppm)
            </Pill>
          )}
        </div>
      </div>

      {editingTargets && counterState.mode !== 'cycle' && (
        <div className="border-border flex flex-wrap items-center gap-3 rounded-xl border bg-slate-50 px-3 py-2 text-xs">
          <label className="text-navy inline-flex items-center gap-1.5 font-bold">
            Series:
            <input
              type="number"
              min={1}
              max={20}
              value={counterState.totalSets}
              onChange={(e) =>
                onUpdateCounterTargets({ sets: Number.parseInt(e.currentTarget.value, 10) || 1 })
              }
              className="border-border text-navy w-16 rounded-lg border bg-white px-2 py-1 font-mono font-bold"
            />
          </label>
          {counterState.mode === 'hold' ? (
            <label className="text-navy inline-flex items-center gap-1.5 font-bold">
              Segundos por serie:
              <input
                type="number"
                min={5}
                max={300}
                step={5}
                value={counterState.holdTargetSec}
                onChange={(e) =>
                  onUpdateCounterTargets({
                    holdTargetSec: Number.parseInt(e.currentTarget.value, 10) || 30,
                  })
                }
                className="border-border text-navy w-20 rounded-lg border bg-white px-2 py-1 font-mono font-bold"
              />
            </label>
          ) : (
            <label className="text-navy inline-flex items-center gap-1.5 font-bold">
              Reps por serie:
              <input
                type="number"
                min={1}
                max={100}
                value={counterState.totalReps}
                onChange={(e) =>
                  onUpdateCounterTargets({
                    repsPerSet: Number.parseInt(e.currentTarget.value, 10) || 10,
                  })
                }
                className="border-border text-navy w-16 rounded-lg border bg-white px-2 py-1 font-mono font-bold"
              />
            </label>
          )}
        </div>
      )}

      {showShortcuts && (
        <div
          id="studio-shortcuts-panel"
          className="border-border grid gap-2 rounded-xl border bg-slate-50 p-3 text-xs sm:grid-cols-2 lg:grid-cols-4"
        >
          {STUDIO_SHORTCUTS_HELP.map((item) => (
            <div key={item.keys} className="flex items-center justify-between gap-2">
              <kbd className="border-border text-navy rounded border bg-white px-1.5 py-0.5 font-mono text-[11px] font-extrabold shadow-2xs">
                {item.keys}
              </kbd>
              <span className="text-slate-700">{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
