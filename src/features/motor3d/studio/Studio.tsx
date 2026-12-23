import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Pill } from '@/components/ui';
import type { PhaseNumber } from '@/data/plan/cargas';
import type { VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import type { ExerciseStudioContent } from '@/features/ejercicios/schema';
import {
  TempoClock,
  getTempoDurationSec,
  getTempoMarkNormalized,
  resolveExerciseDefinition,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type MeasuredAngle,
} from '../core';
import { AngleArcs } from '../render/AngleArcs';
import { AvatarModel } from '../render/AvatarModel';
import {
  CAMERA_PRESET_LABELS,
  cycleCameraPreset,
  type CameraPresetId,
} from '../render/cameraPresets';
import { EquipmentModel } from '../render/EquipmentModel';
import type { RecordingDurationMode, SceneCaptureHandle } from '../render/FrameRenderer';
import { GhostAvatar } from '../render/GhostAvatar';
import { drawStudioOverlay2D, type ProjectedAngleLabel } from '../render/OverlayCanvas';
import { PropModel } from '../render/PropModel';
import type { FpsStats } from '../render/Quality';
import {
  recordStudioClip,
  triggerBlobDownload,
  type RecordedClipResult,
  type RecordingFormat,
  type RecordingProgress,
} from '../render/Recorder';
import { Stage } from '../render/Stage';
import { Controls } from './Controls';
import { attachMotor3DTestBridge } from './devBridge';
import { InfoPanel } from './InfoPanel';
import { Legend } from './Legend';
import { RecordModal } from './RecordModal';
import {
  RepCounterController,
  resolvePrescriptionTarget,
  type RepCounterState,
} from './repCounter';
import { resolveStudioShortcut } from './shortcuts';
import { VoiceCoach, type AudioFeedbackMode } from './voice';

export interface StudioProps {
  definition: ExerciseDefinition;
  content: ExerciseStudioContent;
  avatarId: AvatarId;
  onAvatarChange: (avatar: AvatarId) => void;
  speed?: VelocidadPreferida;
  onSpeedChange?: (speed: VelocidadPreferida) => void;
  voiceEnabled?: boolean;
  onVoiceEnabledChange?: (enabled: boolean) => void;
  initialVariantId?: string;
  initialPhase?: PhaseNumber;
  devToolsEnabled?: boolean;
  preserveDrawingBuffer?: boolean;
}

interface UiFrameSnapshot {
  phase: string;
  phaseLabel: string;
  phaseColor: string;
  activeMuscles: FrameResult['activeMuscles'];
  angles: MeasuredAngle[];
}

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Estudio 3D interactivo completo (`RF-EST-01…09`, `design.md` §5.10):
 * integra visor WebGL2, HUD de fase con color, controles de línea de tiempo y paso por cuadro,
 * 5 presets de cámara, selector de avatar/variante, leyenda muscular, ángulos, errores y atajos.
 */
export default function Studio({
  definition,
  content,
  avatarId,
  onAvatarChange,
  speed: controlledSpeed,
  onSpeedChange,
  voiceEnabled: controlledVoiceEnabled,
  onVoiceEnabledChange,
  initialVariantId,
  initialPhase = 1,
  devToolsEnabled = false,
  preserveDrawingBuffer = false,
}: StudioProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => detectReducedMotion());
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !detectReducedMotion());
  const [uncontrolledSpeed, setUncontrolledSpeed] = useState<VelocidadPreferida>(1);
  const speed = controlledSpeed ?? uncontrolledSpeed;
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('iso');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);
  const [selectedPhase, setSelectedPhase] = useState<PhaseNumber>(initialPhase);
  const [activeFaultId, setActiveFaultId] = useState<string | null>(null);
  const [showGhostSilhouette, setShowGhostSilhouette] = useState(true);
  const [ghostReady, setGhostReady] = useState(false);
  const [showAngles, setShowAngles] = useState(false);
  const [preferredActiveAudioMode, setPreferredActiveAudioMode] = useState<'voz' | 'pitido'>('voz');
  const [uncontrolledVoiceEnabled, setUncontrolledVoiceEnabled] = useState(true);
  const voiceEnabled = controlledVoiceEnabled ?? uncontrolledVoiceEnabled;
  const audioMode: AudioFeedbackMode = voiceEnabled ? preferredActiveAudioMode : 'silencio';
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordWithAngles, setRecordWithAngles] = useState(false);
  const [recordProgress, setRecordProgress] = useState<RecordingProgress | null>(null);
  const [recordResult, setRecordResult] = useState<RecordedClipResult | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [avatarReady, setAvatarReady] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const variantOptions = useMemo(() => {
    if (!definition.variants) return [];
    const textMap = new Map((content.variantes ?? []).map((v) => [v.id, v.nombre]));
    return Object.keys(definition.variants).map((id) => ({
      id,
      label: textMap.get(id) ?? id.replace(/_/g, ' '),
    }));
  }, [content.variantes, definition.variants]);

  const [variantId, setVariantId] = useState<string | undefined>(() => {
    if (initialVariantId && definition.variants?.[initialVariantId]) {
      return initialVariantId;
    }
    return variantOptions[0]?.id;
  });

  // Sincronización bidireccional fase ↔ alcance para `rodillo_abdominal` (requirements.md §9)
  const handleSelectPhase = useCallback(
    (nextPhase: PhaseNumber) => {
      setSelectedPhase(nextPhase);
      if (definition.id === 'rodillo_abdominal' && definition.variants) {
        const phaseVariantMap: Record<PhaseNumber, string> = {
          1: 'f1_parcial',
          2: 'f2_75',
          3: 'f3_completo',
        };
        const mapped = phaseVariantMap[nextPhase];
        if (mapped && definition.variants[mapped]) {
          setVariantId(mapped);
        }
      }
    },
    [definition.id, definition.variants],
  );

  const handleSelectVariant = useCallback(
    (nextVariantId: string) => {
      setVariantId(nextVariantId);
      if (definition.id === 'rodillo_abdominal') {
        const variantPhaseMap: Record<string, PhaseNumber> = {
          f1_parcial: 1,
          f2_75: 2,
          f3_completo: 3,
        };
        const mappedPhase = variantPhaseMap[nextVariantId];
        if (mappedPhase) {
          setSelectedPhase(mappedPhase);
        }
      }
    },
    [definition.id],
  );

  const resolvedDef = useMemo(
    () => resolveExerciseDefinition(definition, variantId),
    [definition, variantId],
  );

  const hasCustomTerrain = useMemo(
    () => Boolean(resolvedDef.props?.some((p) => p.type === 'terrain')),
    [resolvedDef.props],
  );

  const simulatedFaultIds = useMemo(
    () => new Set(resolvedDef.faults.map((f) => f.id)),
    [resolvedDef.faults],
  );

  const availableFaultTexts = useMemo(
    () => content.errores.filter((e) => simulatedFaultIds.has(e.id)),
    [content.errores, simulatedFaultIds],
  );

  const activeFaultSpec = useMemo(
    () => (activeFaultId ? resolvedDef.faults.find((f) => f.id === activeFaultId) : undefined),
    [activeFaultId, resolvedDef.faults],
  );

  const activeFaultText = useMemo(
    () => (activeFaultId ? content.errores.find((e) => e.id === activeFaultId) : undefined),
    [activeFaultId, content.errores],
  );

  const clockRef = useRef<TempoClock>(
    new TempoClock(resolvedDef.tempo, {
      alternateSides: resolvedDef.alternateSides,
      initialSpeed: speed,
      paused: detectReducedMotion(),
    }),
  );
  const initialPrescription = useMemo(
    () => resolvePrescriptionTarget(content, resolvedDef, selectedPhase),
    [content, resolvedDef, selectedPhase],
  );
  const counterRef = useRef<RepCounterController>(
    new RepCounterController(initialPrescription, resolvedDef.voice),
  );
  const [counterState, setCounterState] = useState<RepCounterState>(() =>
    new RepCounterController(initialPrescription, resolvedDef.voice).getState(),
  );
  const voiceCoachRef = useRef<VoiceCoach | null>(null);

  useEffect(() => {
    const coach = new VoiceCoach({
      mode: audioMode,
      metronomeEnabled,
      speed,
    });
    voiceCoachRef.current = coach;
    return () => {
      coach.dispose();
      if (voiceCoachRef.current === coach) {
        voiceCoachRef.current = null;
      }
    };
    // Inicialización única al montar; cambios posteriores se sincronizan en efectos dedicados
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    voiceCoachRef.current?.setMode(audioMode);
  }, [audioMode]);

  useEffect(() => {
    voiceCoachRef.current?.setMetronomeEnabled(metronomeEnabled);
  }, [metronomeEnabled]);

  useEffect(() => {
    voiceCoachRef.current?.setSpeed(speed);
  }, [speed]);

  // Re-inicializar contador cuando cambia la fase o la definición/variante resuelta
  useEffect(() => {
    counterRef.current = new RepCounterController(initialPrescription, resolvedDef.voice);
    setCounterState(counterRef.current.getState());
  }, [initialPrescription, resolvedDef.voice]);

  const frameRef = useRef<FrameResult | null>(null);
  const ghostFrameRef = useRef<FrameResult | null>(null);
  const projectedAnglesRef = useRef<ProjectedAngleLabel[]>([]);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const captureHandleRef = useRef<SceneCaptureHandle | null>(null);
  const recordAbortRef = useRef<AbortController | null>(null);
  const forceSyncRef = useRef<(() => FrameResult | null) | null>(null);
  const ghostForceSyncRef = useRef<(() => FrameResult | null) | null>(null);

  const redrawOverlayCanvas = useCallback((labels: readonly ProjectedAngleLabel[]) => {
    const canvas = overlayCanvasRef.current;
    const wrapper = stageWrapperRef.current;
    if (!canvas || !wrapper) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, wrapper.clientWidth);
    const cssH = Math.max(1, wrapper.clientHeight);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStudioOverlay2D(ctx, cssW, cssH, {
      includeRecordingHud: false,
      angleLabels: labels,
    });
  }, []);

  const syncSceneNow = useCallback((): FrameResult | null => {
    const f = forceSyncRef.current?.() ?? frameRef.current;
    ghostForceSyncRef.current?.();
    return f;
  }, []);
  const fpsStatsRef = useRef<FpsStats>({
    currentFps: 60,
    avgFps: 60,
    minFps: 60,
    samples: 0,
  });

  // Refs imperativos del HUD y Scrubber para fluidez a 60 fps sin re-renderizar React
  const scrubberInputRef = useRef<HTMLInputElement | null>(null);
  const scrubberPctRef = useRef<HTMLSpanElement | null>(null);
  const hudPillRef = useRef<HTMLDivElement | null>(null);
  const hudPhaseDotRef = useRef<HTMLSpanElement | null>(null);
  const hudPhaseTextRef = useRef<HTMLSpanElement | null>(null);
  const hudBarFillRef = useRef<HTMLDivElement | null>(null);

  const lastUiSyncRef = useRef<{ phaseKey: string; timestampMs: number }>({
    phaseKey: '',
    timestampMs: 0,
  });

  const [uiSnapshot, setUiSnapshot] = useState<UiFrameSnapshot>({
    phase: 'topHold',
    phaseLabel: 'CARGANDO ESTUDIO 3D…',
    phaseColor: '#0D9488',
    activeMuscles: {},
    angles: [],
  });

  // Limpiar canvas de superposición 2D al ocultar ángulos
  useEffect(() => {
    if (!showAngles) {
      projectedAnglesRef.current = [];
      redrawOverlayCanvas([]);
    }
  }, [redrawOverlayCanvas, showAngles]);

  // Suscripción a prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) {
        clockRef.current.pause();
        setIsPlaying(false);
      }
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Sincronizar velocidad del reloj imperativo cuando cambia la velocidad activa
  useEffect(() => {
    clockRef.current.setSpeed(speed);
  }, [speed]);

  // Reiniciar reloj cuando cambia el tempo o alternancia (p. ej. al cambiar de variante)
  useEffect(() => {
    const currentlyPaused = clockRef.current.isPaused();
    const currentSpeed = clockRef.current.getSpeed();
    clockRef.current = new TempoClock(resolvedDef.tempo, {
      alternateSides: resolvedDef.alternateSides,
      initialSpeed: currentSpeed,
      paused: currentlyPaused,
    });
    syncSceneNow();
  }, [resolvedDef.alternateSides, resolvedDef.tempo, syncSceneNow]);

  const handleFrameEvaluated = useCallback(
    (frame: FrameResult, _durationSec: number, deltaRealSec = 0) => {
      // Procesar contador de series/reps, cuenta regresiva sostenida y guía auditiva (RF-AVZ-03)
      if (deltaRealSec > 0 && !clockRef.current.isPaused()) {
        const counterEvents = counterRef.current.processFrame(
          frame,
          deltaRealSec,
          true,
          clockRef.current.getSpeed(),
        );
        if (counterEvents.length > 0) {
          voiceCoachRef.current?.handleEvents(counterEvents);
        }

        // En ejercicios sostenidos (planchas/estiramientos), sostener la postura respirando
        // suavemente hasta que termine la cuenta regresiva prescrita (acuerdo Puerta F8).
        if (
          resolvedDef.tempo.kind === 'hold' &&
          frame.phase === 'hold' &&
          frame.holdRemainingSec !== null &&
          frame.holdRemainingSec < 0.25 &&
          counterRef.current.shouldKeepHoldingPose()
        ) {
          const rewindSec = Math.min(
            resolvedDef.tempo.breathPeriodSec,
            Math.max(0.5, resolvedDef.tempo.holdSec - 0.5),
          );
          const nextTime = Math.max(resolvedDef.tempo.enterSec + 0.05, frame.timeSec - rewindSec);
          clockRef.current.setTime(nextTime);
        }
      }

      const pct = Math.round(frame.u * 100);
      if (scrubberInputRef.current) {
        scrubberInputRef.current.value = String(Math.round(frame.u * 1000));
        scrubberInputRef.current.setAttribute('aria-valuetext', `${pct}% — ${frame.phaseLabel}`);
      }
      if (scrubberPctRef.current) {
        scrubberPctRef.current.textContent = `${pct}%`;
      }
      if (hudPhaseTextRef.current) {
        hudPhaseTextRef.current.textContent = frame.phaseLabel;
      }
      if (hudPhaseDotRef.current) {
        hudPhaseDotRef.current.style.backgroundColor = frame.phaseColor;
      }
      if (hudPillRef.current) {
        hudPillRef.current.style.borderColor = frame.phaseColor;
      }
      if (hudBarFillRef.current) {
        hudBarFillRef.current.style.transform = `scaleX(${frame.u.toFixed(4)})`;
        hudBarFillRef.current.style.backgroundColor = frame.phaseColor;
      }

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const phaseKey = `${frame.phase}:${frame.poseA}->${frame.poseB}:${activeFaultId ?? 'ok'}`;
      const intervalMs = showAngles ? 90 : 180;
      const shouldSyncReact =
        clockRef.current.isPaused() ||
        phaseKey !== lastUiSyncRef.current.phaseKey ||
        now - lastUiSyncRef.current.timestampMs >= intervalMs;

      if (shouldSyncReact) {
        lastUiSyncRef.current = { phaseKey, timestampMs: now };
        setCounterState(counterRef.current.getState());
        setUiSnapshot({
          phase: frame.phase,
          phaseLabel: frame.phaseLabel,
          phaseColor: frame.phaseColor,
          activeMuscles: frame.activeMuscles,
          angles: frame.angles,
        });
      }
    },
    [activeFaultId, resolvedDef.tempo, showAngles],
  );

  const handleTogglePlay = useCallback(() => {
    const snap = clockRef.current.togglePause();
    setIsPlaying(!snap.paused);
    setLiveAnnouncement(snap.paused ? 'Animación en pausa' : 'Reproduciendo animación');
  }, []);

  const handleStepFrame = useCallback(
    (delta: -1 | 1) => {
      clockRef.current.pause();
      clockRef.current.stepFrame(delta, 60);
      setIsPlaying(false);
      syncSceneNow();
    },
    [syncSceneNow],
  );

  const handleSpeedChange = useCallback(
    (nextSpeed: VelocidadPreferida) => {
      clockRef.current.setSpeed(nextSpeed);
      if (controlledSpeed === undefined) {
        setUncontrolledSpeed(nextSpeed);
      }
      onSpeedChange?.(nextSpeed);
      setLiveAnnouncement(`Velocidad ${nextSpeed.toFixed(1)}x`);
    },
    [controlledSpeed, onSpeedChange],
  );

  const handleScrub = useCallback(
    (u: number) => {
      clockRef.current.pause();
      clockRef.current.scrub(u);
      setIsPlaying(false);
      syncSceneNow();
    },
    [syncSceneNow],
  );

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    setCameraPresetTrigger((c) => c + 1);
    setLiveAnnouncement(`Cámara: ${CAMERA_PRESET_LABELS[preset]}`);
  }, []);

  const handleToggleAngles = useCallback(() => {
    setShowAngles((prev) => {
      const next = !prev;
      setLiveAnnouncement(next ? 'Ángulos articulares activados' : 'Ángulos articulares ocultos');
      return next;
    });
  }, []);

  const handleAudioModeChange = useCallback(
    (nextMode: AudioFeedbackMode) => {
      if (nextMode === 'silencio') {
        if (controlledVoiceEnabled === undefined) {
          setUncontrolledVoiceEnabled(false);
        }
        onVoiceEnabledChange?.(false);
        setLiveAnnouncement('Audio silenciado');
      } else {
        setPreferredActiveAudioMode(nextMode);
        if (controlledVoiceEnabled === undefined) {
          setUncontrolledVoiceEnabled(true);
        }
        onVoiceEnabledChange?.(true);
        setLiveAnnouncement(
          nextMode === 'voz' ? 'Indicaciones de voz activadas' : 'Modo pitido activado',
        );
      }
    },
    [controlledVoiceEnabled, onVoiceEnabledChange],
  );

  const handleToggleVoiceShortcut = useCallback(() => {
    if (audioMode === 'silencio') {
      handleAudioModeChange(preferredActiveAudioMode);
    } else {
      handleAudioModeChange('silencio');
    }
  }, [audioMode, handleAudioModeChange, preferredActiveAudioMode]);

  const handleToggleMetronome = useCallback(() => {
    setMetronomeEnabled((prev) => {
      const next = !prev;
      setLiveAnnouncement(
        next ? 'Metrónomo de cadencia activado' : 'Metrónomo de cadencia desactivado',
      );
      return next;
    });
  }, []);

  const handleResetCounter = useCallback(() => {
    const nextState = counterRef.current.reset();
    setCounterState(nextState);
    clockRef.current.reset();
    syncSceneNow();
    setLiveAnnouncement('Contador reiniciado');
  }, [syncSceneNow]);

  const handleUpdateCounterTargets = useCallback(
    (next: { sets?: number; repsPerSet?: number; holdTargetSec?: number }) => {
      const nextState = counterRef.current.updateTargets(next);
      setCounterState(nextState);
    },
    [],
  );

  const executeClipRecording = useCallback(
    async (config: {
      format: RecordingFormat;
      durationMode: RecordingDurationMode;
      reps: number;
      seconds: number;
      includeAngles: boolean;
      autoDownload?: boolean;
    }): Promise<RecordedClipResult> => {
      const handle = captureHandleRef.current;
      if (!handle) {
        throw new Error('El visor 3D aún no está listo para grabar.');
      }

      const wasPlaying = !clockRef.current.isPaused();
      const prevTimeSec = clockRef.current.getSnapshot().timeSec;
      const abortCtrl = new AbortController();
      recordAbortRef.current = abortCtrl;

      clockRef.current.pause();
      setIsPlaying(false);
      setIsRecording(true);
      setRecordWithAngles(config.includeAngles);
      setRecordError(null);
      setRecordProgress({ frameIndex: 0, totalFrames: 1, percent: 0 });
      setLiveAnnouncement(`Iniciando grabación en formato ${config.format.toUpperCase()}`);

      const recCounter = new RepCounterController(initialPrescription, resolvedDef.voice);
      let prevRecTime = 0;

      // Permitir un tick de React si acabamos de encender AngleArcs para el clip
      if (config.includeAngles && !showAngles) {
        await new Promise<void>((r) => setTimeout(r, 32));
      }

      try {
        const result = await recordStudioClip({
          exerciseId: definition.id,
          avatarId,
          title: content.titulo,
          subtitle: `${avatarId === 'hombre' ? 'Hombre' : 'Mujer'} · Fase ${selectedPhase} · ${speed.toFixed(1)}×`,
          tempo: resolvedDef.tempo,
          format: config.format,
          durationMode: config.durationMode,
          reps: config.reps,
          seconds: config.seconds,
          fps: 30,
          speed,
          includeAngles: config.includeAngles,
          ...(activeFaultText ? { faultTitle: activeFaultText.titulo } : {}),
          captureHandle: handle,
          stepSceneToTime(clockTimeSec, frameIndex) {
            const dt = Math.max(0, clockTimeSec - prevRecTime);
            prevRecTime = clockTimeSec;
            clockRef.current.setTime(clockTimeSec);
            const frame = syncSceneNow();
            if (!frame) return null;
            if (frameIndex > 0) {
              recCounter.processFrame(frame, dt / Math.max(0.25, speed), true, speed);
            }
            return {
              frame,
              counterText: recCounter.getState().displayLabel,
            };
          },
          onProgress: (p) => setRecordProgress(p),
          signal: abortCtrl.signal,
        });

        setRecordResult(result);
        setLiveAnnouncement(`Grabación completada: ${result.filename}`);
        if (config.autoDownload !== false) {
          triggerBlobDownload(result.blob, result.filename);
        }
        return result;
      } catch (err: unknown) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const msg = isAbort
          ? 'Grabación cancelada.'
          : err instanceof Error
            ? err.message
            : 'No se pudo completar la grabación del clip.';
        setRecordError(msg);
        setLiveAnnouncement(msg);
        throw err;
      } finally {
        recordAbortRef.current = null;
        setIsRecording(false);
        setRecordWithAngles(false);
        clockRef.current.setTime(prevTimeSec);
        if (wasPlaying && !reducedMotion) {
          clockRef.current.play();
          setIsPlaying(true);
        }
        syncSceneNow();
      }
    },
    [
      activeFaultText,
      avatarId,
      content.titulo,
      definition.id,
      initialPrescription,
      reducedMotion,
      resolvedDef.tempo,
      resolvedDef.voice,
      selectedPhase,
      showAngles,
      speed,
      syncSceneNow,
    ],
  );

  const handleStartRecording = useCallback(
    (config: {
      format: RecordingFormat;
      durationMode: RecordingDurationMode;
      reps: number;
      seconds: number;
      includeAngles: boolean;
    }) => {
      void executeClipRecording({ ...config, autoDownload: true }).catch(() => {
        // El error ya queda reflejado en `recordError` del modal
      });
    },
    [executeClipRecording],
  );

  const handleCancelRecording = useCallback(() => {
    recordAbortRef.current?.abort();
  }, []);

  const handleSelectFault = useCallback(
    (nextFaultId: string | null) => {
      setActiveFaultId(nextFaultId);
      if (!nextFaultId) {
        setGhostReady(false);
        setLiveAnnouncement('Mostrando técnica correcta');
      } else {
        setShowGhostSilhouette(true);
        const found = content.errores.find((e) => e.id === nextFaultId);
        setLiveAnnouncement(`Viendo error común: ${found?.titulo ?? nextFaultId}`);
      }
    },
    [content.errores],
  );

  // Atajos globales de teclado del Estudio (RF-EST-09)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const action = resolveStudioShortcut({
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        ...(target?.tagName ? { targetTagName: target.tagName } : {}),
        ...(target?.isContentEditable ? { targetIsContentEditable: true } : {}),
      });
      if (!action) return;

      e.preventDefault();
      switch (action.type) {
        case 'togglePlay':
          handleTogglePlay();
          break;
        case 'stepFrame':
          handleStepFrame(action.delta);
          break;
        case 'setSpeed':
          handleSpeedChange(action.speed);
          break;
        case 'cycleCamera':
          setCameraPreset((prev) => {
            const next = cycleCameraPreset(prev);
            setCameraPresetTrigger((c) => c + 1);
            setLiveAnnouncement(`Cámara: ${CAMERA_PRESET_LABELS[next]}`);
            return next;
          });
          break;
        case 'toggleFault':
          if (availableFaultTexts.length > 0) {
            if (activeFaultId === null) {
              handleSelectFault(availableFaultTexts[0]!.id);
            } else {
              const idx = availableFaultTexts.findIndex((f) => f.id === activeFaultId);
              if (idx >= 0 && idx + 1 < availableFaultTexts.length) {
                handleSelectFault(availableFaultTexts[idx + 1]!.id);
              } else {
                handleSelectFault(null);
              }
            }
          }
          break;
        case 'toggleAngles':
          if (resolvedDef.angles.length > 0) {
            handleToggleAngles();
          }
          break;
        case 'toggleVoice':
          handleToggleVoiceShortcut();
          break;
        case 'triggerRecord':
          setRecordModalOpen(true);
          setLiveAnnouncement('Abriendo panel de grabación de clip');
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFaultId,
    availableFaultTexts,
    handleSelectFault,
    handleSpeedChange,
    handleStepFrame,
    handleToggleAngles,
    handleTogglePlay,
    handleToggleVoiceShortcut,
    resolvedDef.angles.length,
  ]);

  // Puente determinista window.__motor3d solo en dev/test (T7.5 / design.md §5.17)
  useEffect(() => {
    const enabled = Boolean(devToolsEnabled || import.meta.env.DEV);
    return attachMotor3DTestBridge(enabled, {
      setTime(u: number) {
        clockRef.current.pause();
        clockRef.current.scrub(u);
        setIsPlaying(false);
        return syncSceneNow();
      },
      setPose(poseName: string) {
        let u = 0;
        if (resolvedDef.tempo.kind === 'sequence') {
          const totalDur = getTempoDurationSec(resolvedDef.tempo);
          let segOffset = 0;
          for (const seg of resolvedDef.tempo.segments) {
            const segDur = getTempoDurationSec(seg.tempo);
            const found = seg.timeline.find((k) => k.pose === poseName);
            if (found) {
              const localU =
                typeof found.at === 'number'
                  ? found.at
                  : getTempoMarkNormalized(seg.tempo, found.at);
              u = (segOffset + (localU >= 1 ? 0.999 : localU) * segDur) / totalDur;
              break;
            }
            segOffset += segDur;
          }
        } else {
          const key = resolvedDef.timeline.find((k) => k.pose === poseName);
          u = key
            ? typeof key.at === 'number'
              ? key.at
              : getTempoMarkNormalized(resolvedDef.tempo, key.at)
            : 0;
        }
        clockRef.current.pause();
        clockRef.current.scrub(u >= 1 ? 0 : u);
        setIsPlaying(false);
        return syncSceneNow();
      },
      getAngles() {
        return frameRef.current?.angles ?? [];
      },
      getFrame() {
        return frameRef.current;
      },
      getFps() {
        return fpsStatsRef.current;
      },
      setAvatar(nextAvatar: AvatarId) {
        onAvatarChange(nextAvatar);
      },
      setVariant(nextVariantId: string) {
        if (definition.variants?.[nextVariantId]) {
          handleSelectVariant(nextVariantId);
        }
      },
      setCameraPreset(preset: CameraPresetId) {
        handleSelectCameraPreset(preset);
      },
      setFault(nextFaultId: string | null) {
        handleSelectFault(nextFaultId);
      },
      hasGhostActive() {
        return Boolean(activeFaultId && showGhostSilhouette && ghostReady);
      },
      getGhostFrame() {
        return ghostFrameRef.current;
      },
      async recordClip(opts) {
        const res = await executeClipRecording({
          format: opts.format,
          durationMode: opts.durationMode ?? 'seconds',
          reps: opts.reps ?? 1,
          seconds: opts.seconds ?? 2,
          includeAngles: opts.includeAngles ?? showAngles,
          autoDownload: false,
        });
        const buf = new Uint8Array(await res.blob.arrayBuffer());
        let binary = '';
        for (let i = 0; i < buf.length; i++) {
          binary += String.fromCharCode(buf[i]!);
        }
        return {
          filename: res.filename,
          mimeType: res.mimeType,
          bytes: res.bytes,
          engine: res.engine,
          codec: res.codec,
          totalFrames: res.totalFrames,
          base64: btoa(binary),
        };
      },
    });
  }, [
    activeFaultId,
    definition.variants,
    devToolsEnabled,
    executeClipRecording,
    ghostReady,
    handleSelectCameraPreset,
    handleSelectFault,
    handleSelectVariant,
    onAvatarChange,
    resolvedDef.tempo,
    resolvedDef.timeline,
    showAngles,
    showGhostSilhouette,
    syncSceneNow,
  ]);

  const handleReadyChange = useCallback((ready: boolean, err?: string) => {
    setAvatarReady(ready);
    setAvatarError(err ?? null);
  }, []);

  return (
    <div className="space-y-4">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Barra superior: Selector de Avatar (Hombre / Mujer) y Variante */}
      <div className="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border-[1.5px] px-4 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Selección de avatar"
        >
          <span className="text-navy text-xs font-extrabold">Avatar:</span>
          <Pill
            active={avatarId === 'hombre'}
            activeVariant="teal"
            onClick={() => onAvatarChange('hombre')}
          >
            🧍‍♂️ Hombre
          </Pill>
          <Pill
            active={avatarId === 'mujer'}
            activeVariant="teal"
            onClick={() => onAvatarChange('mujer')}
          >
            🧍‍♀️ Mujer
          </Pill>
        </div>

        {variantOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="studio-variant-select" className="text-navy text-xs font-extrabold">
              Variante:
            </label>
            <select
              id="studio-variant-select"
              value={variantId ?? ''}
              onChange={(e) => handleSelectVariant(e.currentTarget.value)}
              className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-3 py-1 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {variantOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {avatarError && (
        <Banner variant="error" title="Error al cargar el avatar 3D:">
          {avatarError}
        </Banner>
      )}

      {/* Grilla principal: Visor + Controles + Leyenda (izquierda) | InfoPanel (derecha) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3.5 lg:col-span-7 xl:col-span-8">
          {/* Contenedor del visor WebGL2 con HUD superpuesto */}
          <div
            ref={stageWrapperRef}
            className="border-border relative h-[390px] w-full overflow-hidden rounded-[var(--radius-card)] border-[1.5px] bg-slate-100 shadow-[0_4px_16px_rgba(15,23,42,0.08)] sm:h-[480px]"
          >
            <Stage
              environment={resolvedDef.environment}
              cameraSpec={resolvedDef.camera}
              cameraPreset={cameraPreset}
              cameraPresetTrigger={cameraPresetTrigger}
              hasCustomTerrain={hasCustomTerrain}
              isPlaying={isPlaying}
              reducedMotion={reducedMotion}
              preserveDrawingBuffer={preserveDrawingBuffer || devToolsEnabled || isRecording}
              fpsStatsRef={fpsStatsRef}
              captureHandleRef={captureHandleRef}
            >
              <PropModel
                {...(resolvedDef.props ? { specs: resolvedDef.props } : {})}
                frameRef={frameRef}
              />
              <AvatarModel
                avatarId={avatarId}
                definition={definition}
                {...(variantId ? { variantId } : {})}
                {...(activeFaultId ? { faultId: activeFaultId } : {})}
                clockRef={clockRef}
                frameRef={frameRef}
                forceSyncRef={forceSyncRef}
                onFrameEvaluated={handleFrameEvaluated}
                onReadyChange={handleReadyChange}
              />
              {activeFaultId !== null && showGhostSilhouette && (
                <GhostAvatar
                  avatarId={avatarId}
                  definition={definition}
                  {...(variantId ? { variantId } : {})}
                  clockRef={clockRef}
                  ghostFrameRef={ghostFrameRef}
                  forceSyncRef={ghostForceSyncRef}
                  onReadyChange={setGhostReady}
                />
              )}
              <EquipmentModel specs={resolvedDef.equipment} frameRef={frameRef} />
              <AngleArcs
                visible={showAngles || (isRecording && recordWithAngles)}
                frameRef={frameRef}
                projectedLabelsRef={projectedAnglesRef}
                onProjectedLabelsUpdated={redrawOverlayCanvas}
              />
            </Stage>

            {/* Canvas de superposición 2D para etiquetas de ángulos sobre los arcos 3D (design.md §5.11) */}
            <canvas
              ref={overlayCanvasRef}
              data-testid="studio-overlay-canvas"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {/* HUD superior izquierdo: Fase del movimiento con punto cromático (RF-EST-04) */}
            <div
              ref={hudPillRef}
              data-testid="studio-phase-hud"
              className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-full border-2 bg-slate-900/92 px-3 py-1 text-[11px] font-extrabold tracking-wide text-white shadow-md sm:text-xs"
              style={{ borderColor: uiSnapshot.phaseColor }}
            >
              <span
                ref={hudPhaseDotRef}
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: uiSnapshot.phaseColor }}
              />
              <span ref={hudPhaseTextRef} className="truncate">
                {uiSnapshot.phaseLabel}
              </span>
            </div>

            {/* Indicador de grabación activa sobre el visor (RF-AVZ-05) */}
            {isRecording && (
              <div
                data-testid="studio-recording-badge"
                role="status"
                className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-2 rounded-full border border-red-400 bg-red-900/95 px-3 py-1 text-xs font-extrabold text-white shadow-lg"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-400"
                />
                <span>REC {recordProgress ? `${recordProgress.percent}%` : '0%'}</span>
              </div>
            )}

            {/* HUD superior derecho: Ángulos articulares en vivo (verde en objetivo / rojo fuera) */}
            {showAngles && uiSnapshot.angles.length > 0 && (
              <div
                data-testid="studio-angles-hud"
                aria-label="Ángulos articulares medidos"
                className="pointer-events-none absolute top-12 right-3 space-y-1.5 rounded-xl border border-slate-700 bg-slate-900/92 p-2.5 text-xs text-white shadow-lg sm:top-3"
              >
                {uiSnapshot.angles.map((ang) => {
                  const statusClass =
                    ang.inTarget === true
                      ? 'bg-emerald-700 text-white'
                      : ang.inTarget === false
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-700 text-white';
                  return (
                    <div key={ang.id} className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-slate-100">{ang.label}:</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${statusClass}`}
                      >
                        {Math.round(ang.degrees)}°
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Alerta de modo error común superpuesta */}
            {activeFaultText && (
              <div
                data-testid="studio-fault-banner"
                className="absolute right-3 bottom-8 left-3 rounded-xl border-2 border-red-500 bg-slate-900/94 px-3.5 py-2 text-xs text-white shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-extrabold text-red-300">
                    ⚠️ Error común: {activeFaultText.titulo}
                  </strong>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={showGhostSilhouette}
                      onClick={() => setShowGhostSilhouette((prev) => !prev)}
                      className="focus-visible:outline-teal cursor-pointer rounded-full border border-teal-400/70 bg-teal-950/90 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-200 hover:bg-teal-900 focus-visible:outline-2"
                    >
                      {showGhostSilhouette ? '👻 Silueta correcta: Sí' : '👻 Silueta correcta: No'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectFault(null)}
                      className="focus-visible:outline-teal cursor-pointer rounded-full bg-red-700 px-2.5 py-0.5 text-[11px] font-extrabold text-white hover:bg-red-600 focus-visible:outline-2"
                    >
                      Volver a técnica correcta
                    </button>
                  </div>
                </div>
                <p className="mt-0.5 text-slate-200">{activeFaultText.descripcion}</p>
              </div>
            )}

            {!avatarReady && !avatarError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-100/65">
                <span className="bg-navy rounded-full px-4 py-1.5 text-xs font-extrabold text-white shadow">
                  Cargando avatar 3D…
                </span>
              </div>
            )}

            {!activeFaultText && (
              <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-slate-100">
                👆 Arrastra para rotar 360° • Rueda o pellizca para zoom
              </span>
            )}

            {/* Barra inferior de progreso cromática del ciclo (P-020) */}
            <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-1.5 bg-slate-900/20">
              <div
                ref={hudBarFillRef}
                className="h-full w-full origin-left"
                style={{
                  transform: 'scaleX(0)',
                  backgroundColor: uiSnapshot.phaseColor,
                }}
              />
            </div>
          </div>

          <Controls
            isPlaying={isPlaying}
            speed={speed}
            cameraPreset={cameraPreset}
            showAngles={showAngles}
            hasAngles={resolvedDef.angles.length > 0}
            availableFaults={availableFaultTexts}
            activeFaultId={activeFaultId}
            counterState={counterState}
            audioMode={audioMode}
            metronomeEnabled={metronomeEnabled}
            isRecording={isRecording}
            scrubberInputRef={scrubberInputRef}
            scrubberPctRef={scrubberPctRef}
            onTogglePlay={handleTogglePlay}
            onStepFrame={handleStepFrame}
            onSpeedChange={handleSpeedChange}
            onScrub={handleScrub}
            onSelectCameraPreset={handleSelectCameraPreset}
            onToggleAngles={handleToggleAngles}
            onSelectFault={handleSelectFault}
            onAudioModeChange={handleAudioModeChange}
            onToggleMetronome={handleToggleMetronome}
            onResetCounter={handleResetCounter}
            onUpdateCounterTargets={handleUpdateCounterTargets}
            onOpenRecord={() => {
              setRecordError(null);
              setRecordModalOpen(true);
            }}
          />

          <Legend
            activeMuscles={uiSnapshot.activeMuscles}
            {...(activeFaultSpec ? { faultRegions: activeFaultSpec.regions } : {})}
            showGhostLegend={Boolean(activeFaultId && showGhostSilhouette)}
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <InfoPanel
            content={content}
            selectedPhase={selectedPhase}
            onSelectPhase={handleSelectPhase}
            simulatedFaultIds={simulatedFaultIds}
            activeFaultId={activeFaultId}
            onSelectFault={handleSelectFault}
          />
        </div>
      </div>

      <RecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        exerciseTitle={content.titulo}
        defaultIncludeAngles={showAngles}
        isRecording={isRecording}
        progress={recordProgress}
        lastResult={recordResult}
        errorMessage={recordError}
        onStartRecording={handleStartRecording}
        onCancelRecording={handleCancelRecording}
      />
    </div>
  );
}
