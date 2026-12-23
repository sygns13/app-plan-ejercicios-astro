import { useEffect, useState } from 'react';
import { Button, Modal, Pill } from '@/components/ui';
import type { RecordingDurationMode } from '../render/FrameRenderer';
import {
  probeRecordingCapabilities,
  triggerBlobDownload,
  type RecordedClipResult,
  type RecordingCapabilities,
  type RecordingFormat,
  type RecordingProgress,
} from '../render/Recorder';

export interface RecordModalProps {
  open: boolean;
  onClose: () => void;
  exerciseTitle: string;
  defaultIncludeAngles: boolean;
  isRecording: boolean;
  progress: RecordingProgress | null;
  lastResult: RecordedClipResult | null;
  errorMessage: string | null;
  onStartRecording: (config: {
    format: RecordingFormat;
    durationMode: RecordingDurationMode;
    reps: number;
    seconds: number;
    includeAngles: boolean;
  }) => void;
  onCancelRecording: () => void;
}

/**
 * Modal accesible para configurar y monitorear la grabación determinista de clips
 * `.webm` y `.mp4` con superposiciones incrustadas (`RF-AVZ-05`, `design.md` §5.14).
 */
export function RecordModal({
  open,
  onClose,
  exerciseTitle,
  defaultIncludeAngles,
  isRecording,
  progress,
  lastResult,
  errorMessage,
  onStartRecording,
  onCancelRecording,
}: RecordModalProps) {
  const [capabilities, setCapabilities] = useState<RecordingCapabilities | null>(null);
  const [format, setFormat] = useState<RecordingFormat>('webm');
  const [durationMode, setDurationMode] = useState<RecordingDurationMode>('reps');
  const [reps, setReps] = useState<number>(3);
  const [seconds, setSeconds] = useState<number>(6);
  const [includeAnglesOverride, setIncludeAnglesOverride] = useState<boolean | null>(null);
  const includeAngles = includeAnglesOverride ?? defaultIncludeAngles;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void probeRecordingCapabilities().then((caps) => {
      if (cancelled) return;
      setCapabilities(caps);
      if (!caps.mp4.supported && format === 'mp4') {
        setFormat('webm');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [format, open]);

  const mp4Supported = Boolean(capabilities?.mp4.supported);

  return (
    <Modal
      open={open}
      onClose={isRecording ? () => {} : onClose}
      title="🎥 Grabar clip del ejercicio"
    >
      <div className="space-y-4 text-xs text-slate-800" data-testid="record-modal-body">
        <p className="text-muted leading-relaxed">
          Genera un video de <strong className="text-navy">{exerciseTitle}</strong> con el título,
          fase del movimiento, contador{includeAngles ? ' y ángulos articulares' : ''} incrustados
          en la imagen.
        </p>

        {/* Formato */}
        <div className="space-y-1.5">
          <span className="text-navy block font-extrabold">Formato de salida:</span>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Formato de video"
          >
            <Pill
              active={format === 'webm'}
              activeVariant="teal"
              disabled={isRecording}
              onClick={() => setFormat('webm')}
            >
              .webm (siempre disponible)
            </Pill>
            <Pill
              active={format === 'mp4'}
              activeVariant="teal"
              disabled={isRecording || !mp4Supported}
              onClick={() => {
                if (mp4Supported) setFormat('mp4');
              }}
            >
              .mp4 (H.264){mp4Supported ? '' : ' — no soportado aquí'}
            </Pill>
          </div>
          {capabilities && !mp4Supported && (
            <p className="text-muted text-[11px]">
              Este navegador no expone codificador H.264 en WebCodecs; usa <code>.webm</code>{' '}
              (VP9/VP8).
            </p>
          )}
        </div>

        {/* Duración: N repeticiones o N segundos */}
        <div className="space-y-2">
          <span className="text-navy block font-extrabold">Duración del clip:</span>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Modo de duración"
          >
            <Pill
              active={durationMode === 'reps'}
              activeVariant="teal"
              disabled={isRecording}
              onClick={() => setDurationMode('reps')}
            >
              Por repeticiones
            </Pill>
            <Pill
              active={durationMode === 'seconds'}
              activeVariant="teal"
              disabled={isRecording}
              onClick={() => setDurationMode('seconds')}
            >
              Por segundos
            </Pill>
          </div>

          {durationMode === 'reps' ? (
            <label className="text-navy flex items-center gap-2 font-bold">
              Repeticiones / ciclos:
              <input
                type="number"
                min={1}
                max={10}
                disabled={isRecording}
                value={reps}
                onChange={(e) =>
                  setReps(Math.max(1, Math.min(10, Number(e.currentTarget.value) || 1)))
                }
                className="border-border text-navy w-20 rounded-lg border bg-white px-2.5 py-1 font-mono font-bold"
              />
            </label>
          ) : (
            <label className="text-navy flex items-center gap-2 font-bold">
              Segundos:
              <input
                type="number"
                min={1}
                max={30}
                disabled={isRecording}
                value={seconds}
                onChange={(e) =>
                  setSeconds(Math.max(1, Math.min(30, Number(e.currentTarget.value) || 2)))
                }
                className="border-border text-navy w-20 rounded-lg border bg-white px-2.5 py-1 font-mono font-bold"
              />
            </label>
          )}
        </div>

        {/* Superposición de ángulos */}
        <label className="text-navy flex cursor-pointer items-center gap-2 font-bold">
          <input
            type="checkbox"
            disabled={isRecording}
            checked={includeAngles}
            onChange={(e) => setIncludeAnglesOverride(e.currentTarget.checked)}
            className="accent-teal-dark h-4 w-4 rounded"
          />
          Incluir arcos y ángulos articulares en el video
        </label>

        {/* Estado en curso */}
        {isRecording && (
          <div
            role="status"
            data-testid="record-progress-status"
            className="border-teal bg-teal-light/40 space-y-2 rounded-xl border p-3"
          >
            <div className="flex items-center justify-between font-extrabold text-teal-950">
              <span>⏺ Grabando clip determinista…</span>
              <span className="font-mono">
                {progress
                  ? `${progress.frameIndex}/${progress.totalFrames} (${progress.percent}%)`
                  : '0%'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="bg-teal-dark h-full transition-all duration-100"
                style={{ width: `${progress?.percent ?? 0}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 font-bold text-red-900"
          >
            {errorMessage}
          </div>
        )}

        {/* Resultado completado */}
        {lastResult && !isRecording && (
          <div
            data-testid="record-complete-summary"
            className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-emerald-950"
          >
            <p className="font-extrabold">
              ✅ Clip listo: <code>{lastResult.filename}</code>
            </p>
            <p className="text-[11px] font-semibold">
              {(lastResult.bytes / 1024).toFixed(1)} kB · {lastResult.width}×{lastResult.height} ·{' '}
              {lastResult.fps} fps · {lastResult.totalFrames} cuadros ({lastResult.engine} /{' '}
              {lastResult.codec})
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => triggerBlobDownload(lastResult.blob, lastResult.filename)}
            >
              ⬇ Descargar nuevamente
            </Button>
          </div>
        )}

        {/* Acciones */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {isRecording ? (
            <Button type="button" variant="danger" onClick={onCancelRecording}>
              Cancelar grabación
            </Button>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cerrar
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  onStartRecording({
                    format,
                    durationMode,
                    reps,
                    seconds,
                    includeAngles,
                  })
                }
              >
                ⏺ Iniciar grabación ({format.toUpperCase()})
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
