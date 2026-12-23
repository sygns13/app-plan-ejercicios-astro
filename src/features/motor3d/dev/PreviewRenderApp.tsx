import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isExerciseId, type ExerciseId } from '@/data/plan/enlaces';
import {
  getExerciseDefinition,
  listRegisteredExercises,
} from '@/features/ejercicios/definitionsIndex';
import {
  TempoClock,
  getTempoDurationSec,
  resolveExerciseDefinition,
  type AvatarId,
  type FrameResult,
} from '../core';
import { AvatarModel } from '../render/AvatarModel';
import { EquipmentModel } from '../render/EquipmentModel';
import {
  encodePreviewBundle,
  type EncodedPreviewBundle,
  type SceneCaptureHandle,
} from '../render/FrameRenderer';
import {
  PREVIEW_DEFAULT_FPS,
  PREVIEW_DEFAULT_HEIGHT,
  PREVIEW_DEFAULT_WIDTH,
} from '../render/previewSpecs';
import { PropModel } from '../render/PropModel';
import { Stage } from '../render/Stage';

export interface PreviewRenderRequest {
  exerciseId: ExerciseId;
  variantId?: string;
  avatarId: AvatarId;
  width: number;
  height: number;
  fps: number;
}

export interface PreviewRendererBridge {
  isReady: () => boolean;
  getCurrentConfig: () => PreviewRenderRequest;
  configure: (next: Partial<PreviewRenderRequest>) => Promise<void>;
  renderCurrent: (formats?: readonly ('webm' | 'mp4')[]) => Promise<EncodedPreviewBundle>;
}

function readInitialRequestFromUrl(): PreviewRenderRequest {
  const fallbackId: ExerciseId = listRegisteredExercises()[0]?.id ?? 'sentadilla_copa';
  if (typeof window === 'undefined') {
    return {
      exerciseId: fallbackId,
      avatarId: 'hombre',
      width: PREVIEW_DEFAULT_WIDTH,
      height: PREVIEW_DEFAULT_HEIGHT,
      fps: PREVIEW_DEFAULT_FPS,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const rawEx = params.get('ex')?.trim() ?? '';
  const exerciseId: ExerciseId = isExerciseId(rawEx) ? rawEx : fallbackId;
  const rawVar = params.get('variante')?.trim();
  const rawAvatar = params.get('avatar')?.trim();
  const avatarId: AvatarId = rawAvatar === 'mujer' ? 'mujer' : 'hombre';
  const rawW = Number(params.get('w'));
  const rawH = Number(params.get('h'));
  const rawFps = Number(params.get('fps'));

  const width =
    Number.isFinite(rawW) && rawW >= 160 && rawW <= 1920 ? Math.round(rawW) : PREVIEW_DEFAULT_WIDTH;
  const height =
    Number.isFinite(rawH) && rawH >= 120 && rawH <= 1080
      ? Math.round(rawH)
      : PREVIEW_DEFAULT_HEIGHT;
  const fps =
    Number.isFinite(rawFps) && rawFps >= 15 && rawFps <= 60
      ? Math.round(rawFps)
      : PREVIEW_DEFAULT_FPS;

  return {
    exerciseId,
    ...(rawVar ? { variantId: rawVar } : {}),
    avatarId,
    width,
    height,
    fps,
  };
}

function waitAnimationFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });
}

/**
 * Aplicación headless/interactiva de `/dev/render` (`design.md` §5.15):
 * renderiza cualquier `ejercicio × variante × avatar` a resolución exacta y expone
 * `window.__previewRenderer` para que `scripts/render-previews.ts` codifique 1 ciclo en bucle
 * perfecto (`.webm`, `.mp4`) y el póster representativo (`.webp`).
 */
export default function PreviewRenderApp() {
  const [config, setConfig] = useState<PreviewRenderRequest>(() => readInitialRequestFromUrl());
  const [avatarReady, setAvatarReady] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [cameraTrigger, setCameraTrigger] = useState(0);

  const definition = useMemo(
    () => getExerciseDefinition(config.exerciseId) ?? listRegisteredExercises()[0]!,
    [config.exerciseId],
  );

  const effectiveVariantId = useMemo(() => {
    if (!definition.variants) return undefined;
    if (config.variantId && definition.variants[config.variantId]) {
      return config.variantId;
    }
    return Object.keys(definition.variants)[0];
  }, [config.variantId, definition.variants]);

  const resolvedDef = useMemo(
    () => resolveExerciseDefinition(definition, effectiveVariantId),
    [definition, effectiveVariantId],
  );

  const clockRef = useRef<TempoClock>(
    new TempoClock(resolvedDef.tempo, {
      alternateSides: Boolean(resolvedDef.alternateSides),
      initialSpeed: 1,
      paused: true,
    }),
  );
  const frameRef = useRef<FrameResult | null>(null);
  const forceSyncRef = useRef<(() => FrameResult | null) | null>(null);
  const captureHandleRef = useRef<SceneCaptureHandle | null>(null);
  const readyRef = useRef(false);
  const configRef = useRef(config);
  const pendingConfigureResolveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  // Reiniciar reloj en pausa cuando cambia ejercicio o variante
  useEffect(() => {
    const nextClock = new TempoClock(resolvedDef.tempo, {
      alternateSides: Boolean(resolvedDef.alternateSides),
      initialSpeed: 1,
      paused: true,
    });
    nextClock.scrub(0);
    clockRef.current = nextClock;
  }, [resolvedDef]);

  const handleReadyChange = useCallback((ready: boolean, err?: string) => {
    readyRef.current = ready;
    setAvatarReady(ready);
    setAvatarError(err ?? null);
  }, []);

  // Notificar cuando una reconfiguración en caliente terminó de montarse y sincronizar el rig
  useEffect(() => {
    if (!avatarReady || !captureHandleRef.current) return;
    const resolver = pendingConfigureResolveRef.current;
    if (!resolver) return;

    let cancelled = false;
    void waitAnimationFrames(3).then(() => {
      if (cancelled) return;
      forceSyncRef.current?.();
      captureHandleRef.current?.renderDeterministicFrame();
      pendingConfigureResolveRef.current = null;
      resolver();
    });

    return () => {
      cancelled = true;
    };
  }, [
    avatarReady,
    config.avatarId,
    config.exerciseId,
    config.variantId,
    config.width,
    config.height,
    cameraTrigger,
  ]);

  const stepSceneToTime = useCallback(
    (timeSec: number): FrameResult | null => {
      const clock = clockRef.current;
      const cycleDur = Math.max(0.001, getTempoDurationSec(resolvedDef.tempo));
      const repIndex = Math.floor(timeSec / cycleDur);
      const u = (((timeSec % cycleDur) + cycleDur) % cycleDur) / cycleDur;
      const side: 'left' | 'right' =
        resolvedDef.alternateSides && repIndex % 2 === 1 ? 'right' : 'left';

      clock.pause();
      clock.setSpeed(1);
      clock.scrub(u);
      // Ajustar lado en caso de que el ciclo alterne lados en múltiples ciclos
      if (side === 'right' && clock.getSnapshot().side !== 'right') {
        clock.reset();
        clock.play();
        clock.tick(cycleDur + u * cycleDur);
        clock.pause();
      }
      return forceSyncRef.current?.() ?? frameRef.current;
    },
    [resolvedDef.alternateSides, resolvedDef.tempo],
  );

  useEffect(() => {
    const bridge: PreviewRendererBridge = {
      isReady: () =>
        readyRef.current && Boolean(captureHandleRef.current) && Boolean(frameRef.current),
      getCurrentConfig: () => ({ ...configRef.current }),
      configure: (next) =>
        new Promise<void>((resolve) => {
          const prev = configRef.current;
          const merged: PreviewRenderRequest = {
            exerciseId: next.exerciseId ?? prev.exerciseId,
            avatarId: next.avatarId ?? prev.avatarId,
            width: next.width ?? prev.width,
            height: next.height ?? prev.height,
            fps: next.fps ?? prev.fps,
            ...(next.variantId ? { variantId: next.variantId } : {}),
          };

          const unchanged =
            merged.exerciseId === prev.exerciseId &&
            merged.variantId === prev.variantId &&
            merged.avatarId === prev.avatarId &&
            merged.width === prev.width &&
            merged.height === prev.height &&
            merged.fps === prev.fps;

          if (unchanged && readyRef.current && captureHandleRef.current) {
            void waitAnimationFrames(2).then(() => {
              forceSyncRef.current?.();
              captureHandleRef.current?.renderDeterministicFrame();
              resolve();
            });
            return;
          }

          pendingConfigureResolveRef.current = resolve;
          setCameraTrigger((prev) => prev + 1);
          setConfig(merged);
        }),
      renderCurrent: async (formats) => {
        const handle = captureHandleRef.current;
        if (!handle) {
          throw new Error('StageCaptureBridge no inicializado en /dev/render.');
        }
        // Asegurar cámara asentada antes de codificar
        forceSyncRef.current?.();
        handle.renderDeterministicFrame();
        await waitAnimationFrames(2);

        return encodePreviewBundle({
          captureHandle: handle,
          definition,
          ...(effectiveVariantId ? { variantId: effectiveVariantId } : {}),
          width: configRef.current.width,
          height: configRef.current.height,
          fps: configRef.current.fps,
          ...(formats ? { formats } : {}),
          stepSceneToTime,
        });
      },
    };

    const win = window as unknown as { __previewRenderer?: PreviewRendererBridge };
    win.__previewRenderer = bridge;
    return () => {
      delete win.__previewRenderer;
    };
  }, [definition, effectiveVariantId, stepSceneToTime]);

  const hasCustomTerrain = Boolean(resolvedDef.props?.some((p) => p.type === 'terrain'));

  return (
    <div
      className="flex min-h-screen flex-col items-start bg-slate-950 p-0 text-white"
      data-testid="dev-render-root"
      data-ready={avatarReady && !avatarError ? 'true' : 'false'}
      data-exercise={config.exerciseId}
      data-variant={effectiveVariantId ?? ''}
      data-avatar={config.avatarId}
    >
      <div
        style={{ width: `${config.width}px`, height: `${config.height}px` }}
        className="relative overflow-hidden bg-slate-900"
      >
        <Stage
          environment={resolvedDef.environment}
          cameraSpec={resolvedDef.camera}
          cameraPreset="iso"
          cameraPresetTrigger={cameraTrigger}
          hasCustomTerrain={hasCustomTerrain}
          isPlaying={false}
          reducedMotion={true}
          preserveDrawingBuffer={true}
          captureHandleRef={captureHandleRef}
          fixedDpr={1}
          className="h-full w-full"
        >
          <AvatarModel
            avatarId={config.avatarId}
            definition={definition}
            {...(effectiveVariantId ? { variantId: effectiveVariantId } : {})}
            clockRef={clockRef}
            frameRef={frameRef}
            forceSyncRef={forceSyncRef}
            onReadyChange={handleReadyChange}
          />
          <EquipmentModel specs={resolvedDef.equipment} frameRef={frameRef} />
          <PropModel specs={resolvedDef.props} frameRef={frameRef} />
        </Stage>
      </div>

      {avatarError && (
        <p className="p-3 font-mono text-xs text-red-300" role="alert">
          Error en /dev/render: {avatarError}
        </p>
      )}
    </div>
  );
}
