import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Pill } from '@/components/ui';
import type { ExerciseId } from '@/data/plan/enlaces';
import { ALLOWED_SPEEDS, type VelocidadPreferida } from '@/features/cuenta/perfilSchema';
import { getExerciseDefinition } from '@/features/ejercicios/definitionsIndex';
import {
  TempoClock,
  getTempoDurationSec,
  resolveExerciseDefinition,
  type AvatarId,
  type FrameResult,
} from '../core';
import {
  CAMERA_PRESET_LABELS,
  CAMERA_PRESET_ORDER,
  type CameraPresetId,
} from '../render/cameraPresets';
import { CompareStage } from '../render/CompareStage';
import { buildCompareSearchParams, parseCompareSearchParams, type CompareMode } from './compareUrl';

export interface CompareExerciseSummary {
  id: ExerciseId;
  titulo: string;
  tituloCorto: string;
  variantes: { id: string; nombre: string }[];
  errores: { id: string; titulo: string; descripcion: string }[];
}

export interface CompareStudioProps {
  exercises: readonly CompareExerciseSummary[];
  defaultAvatar: AvatarId;
  devToolsEnabled?: boolean;
}

const MODE_OPTIONS: readonly { id: CompareMode; label: string; description: string }[] = [
  {
    id: 'ejercicios',
    label: '⚖️ Dos ejercicios',
    description: 'Compara biomecánica, postura y ángulos entre dos ejercicios o variantes.',
  },
  {
    id: 'error',
    label: '⚠️ Correcto vs. Error',
    description: 'Técnica correcta a la izquierda y error común resaltado en rojo a la derecha.',
  },
  {
    id: 'avatar',
    label: '🧍 Hombre vs. Mujer',
    description: 'Mismo ejercicio en ambos avatares para observar proporciones y alineación.',
  },
];

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function CompareStudio({
  exercises,
  defaultAvatar,
  devToolsEnabled = false,
}: CompareStudioProps) {
  const initialQuery = useMemo(
    () => parseCompareSearchParams(typeof window !== 'undefined' ? window.location.search : ''),
    [],
  );

  const [mode, setMode] = useState<CompareMode>(initialQuery.mode);
  const [leftId, setLeftId] = useState<ExerciseId>(initialQuery.leftId);
  const [rightId, setRightId] = useState<ExerciseId>(initialQuery.rightId);
  const [leftVariant, setLeftVariant] = useState<string | undefined>(initialQuery.leftVariant);
  const [rightVariant, setRightVariant] = useState<string | undefined>(initialQuery.rightVariant);
  const [sharedAvatar, setSharedAvatar] = useState<AvatarId>(defaultAvatar);
  const [selectedFaultId, setSelectedFaultId] = useState<string | undefined>(undefined);

  const [syncTimeline, setSyncTimeline] = useState(true);
  const [syncCamera, setSyncCamera] = useState(true);
  const [showAngles, setShowAngles] = useState(false);

  const [reducedMotion] = useState<boolean>(() => detectReducedMotion());
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !detectReducedMotion());
  const [speed, setSpeed] = useState<VelocidadPreferida>(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('iso');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);
  const [scrubLeftPct, setScrubLeftPct] = useState(0);
  const [scrubRightPct, setScrubRightPct] = useState(0);

  const summaryMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const exercisesWithFaults = useMemo(
    () => exercises.filter((e) => e.errores.length > 0),
    [exercises],
  );

  // Garantizar en modo 'error' que el ejercicio activo tenga al menos un error simulado
  const effectiveLeftId: ExerciseId = useMemo(() => {
    if (mode !== 'error') return leftId;
    const summary = summaryMap.get(leftId);
    if (summary && summary.errores.length > 0) return leftId;
    return exercisesWithFaults[0]?.id ?? 'sentadilla_copa';
  }, [exercisesWithFaults, leftId, mode, summaryMap]);

  const effectiveRightId: ExerciseId = mode === 'ejercicios' ? rightId : effectiveLeftId;

  const leftSummary = summaryMap.get(effectiveLeftId) ?? exercises[0]!;
  const rightSummary = summaryMap.get(effectiveRightId) ?? exercises[0]!;

  const leftDef = useMemo(
    () => getExerciseDefinition(effectiveLeftId) ?? getExerciseDefinition('sentadilla_copa')!,
    [effectiveLeftId],
  );
  const rightDef = useMemo(
    () => getExerciseDefinition(effectiveRightId) ?? getExerciseDefinition('peso_muerto_rumano')!,
    [effectiveRightId],
  );

  const effectiveLeftVariant = useMemo(() => {
    if (leftVariant && leftDef.variants?.[leftVariant]) return leftVariant;
    return leftSummary.variantes[0]?.id;
  }, [leftDef.variants, leftSummary.variantes, leftVariant]);

  const effectiveRightVariant = useMemo(() => {
    if (mode !== 'ejercicios') return effectiveLeftVariant;
    if (rightVariant && rightDef.variants?.[rightVariant]) return rightVariant;
    return rightSummary.variantes[0]?.id;
  }, [effectiveLeftVariant, mode, rightDef.variants, rightSummary.variantes, rightVariant]);

  const resolvedLeft = useMemo(
    () => resolveExerciseDefinition(leftDef, effectiveLeftVariant),
    [effectiveLeftVariant, leftDef],
  );
  const resolvedRight = useMemo(
    () => resolveExerciseDefinition(rightDef, effectiveRightVariant),
    [effectiveRightVariant, rightDef],
  );

  const effectiveFaultId = useMemo(() => {
    if (mode !== 'error') return undefined;
    if (selectedFaultId && resolvedRight.faults.some((f) => f.id === selectedFaultId)) {
      return selectedFaultId;
    }
    return resolvedRight.faults[0]?.id;
  }, [mode, resolvedRight.faults, selectedFaultId]);

  const activeFaultInfo = useMemo(
    () => rightSummary.errores.find((e) => e.id === effectiveFaultId),
    [effectiveFaultId, rightSummary.errores],
  );

  // Actualizar query string sin recargar para enlaces compartibles (design.md §4)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextSearch = buildCompareSearchParams({
      mode,
      leftId: effectiveLeftId,
      ...(effectiveLeftVariant ? { leftVariant: effectiveLeftVariant } : {}),
      rightId: effectiveRightId,
      ...(effectiveRightVariant ? { rightVariant: effectiveRightVariant } : {}),
    });
    if (window.location.search !== nextSearch) {
      window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}`);
    }
  }, [effectiveLeftId, effectiveLeftVariant, effectiveRightId, effectiveRightVariant, mode]);

  const leftClockRef = useRef<TempoClock>(
    new TempoClock(resolvedLeft.tempo, {
      alternateSides: resolvedLeft.alternateSides,
      initialSpeed: speed,
      paused: !isPlaying,
    }),
  );
  const rightClockRef = useRef<TempoClock>(
    new TempoClock(resolvedRight.tempo, {
      alternateSides: resolvedRight.alternateSides,
      initialSpeed: speed,
      paused: !isPlaying,
    }),
  );

  const leftFrameRef = useRef<FrameResult | null>(null);
  const rightFrameRef = useRef<FrameResult | null>(null);
  const leftForceSyncRef = useRef<(() => FrameResult | null) | null>(null);
  const rightForceSyncRef = useRef<(() => FrameResult | null) | null>(null);

  // Reinicializar relojes al cambiar definiciones o modos
  useEffect(() => {
    leftClockRef.current = new TempoClock(resolvedLeft.tempo, {
      alternateSides: resolvedLeft.alternateSides,
      initialSpeed: speed,
      paused: !isPlaying,
    });
    rightClockRef.current = new TempoClock(resolvedRight.tempo, {
      alternateSides: resolvedRight.alternateSides,
      initialSpeed: speed,
      paused: !isPlaying,
    });
    leftForceSyncRef.current?.();
    rightForceSyncRef.current?.();
  }, [
    isPlaying,
    resolvedLeft.alternateSides,
    resolvedLeft.tempo,
    resolvedRight.alternateSides,
    resolvedRight.tempo,
    speed,
  ]);

  // Mantener sincronizada la fase normalizada u entre reloj izquierdo y derecho si syncTimeline=true
  useEffect(() => {
    if (!syncTimeline) return;
    const leftDur = getTempoDurationSec(resolvedLeft.tempo);
    const rightDur = getTempoDurationSec(resolvedRight.tempo);
    const ratio = rightDur / leftDur;
    leftClockRef.current.setSpeed(speed);
    rightClockRef.current.setSpeed(speed * ratio);
    const leftU = leftClockRef.current.getSnapshot().u;
    rightClockRef.current.scrub(leftU);
    leftForceSyncRef.current?.();
    rightForceSyncRef.current?.();
  }, [resolvedLeft.tempo, resolvedRight.tempo, speed, syncTimeline]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        leftClockRef.current.play();
        rightClockRef.current.play();
      } else {
        leftClockRef.current.pause();
        rightClockRef.current.pause();
      }
      return next;
    });
  }, []);

  const handleSpeedChange = useCallback(
    (nextSpeed: VelocidadPreferida) => {
      setSpeed(nextSpeed);
      leftClockRef.current.setSpeed(nextSpeed);
      if (syncTimeline) {
        const ratio =
          getTempoDurationSec(resolvedRight.tempo) / getTempoDurationSec(resolvedLeft.tempo);
        rightClockRef.current.setSpeed(nextSpeed * ratio);
      } else {
        rightClockRef.current.setSpeed(nextSpeed);
      }
    },
    [resolvedLeft.tempo, resolvedRight.tempo, syncTimeline],
  );

  const handleScrubBoth = useCallback((pct: number) => {
    const u = Math.max(0, Math.min(1, pct / 100));
    setIsPlaying(false);
    setScrubLeftPct(Math.round(pct));
    setScrubRightPct(Math.round(pct));
    leftClockRef.current.pause();
    rightClockRef.current.pause();
    leftClockRef.current.scrub(u);
    rightClockRef.current.scrub(u);
    leftForceSyncRef.current?.();
    rightForceSyncRef.current?.();
  }, []);

  const handleScrubSingle = useCallback((panel: 'left' | 'right', pct: number) => {
    const u = Math.max(0, Math.min(1, pct / 100));
    setIsPlaying(false);
    leftClockRef.current.pause();
    rightClockRef.current.pause();
    if (panel === 'left') {
      setScrubLeftPct(Math.round(pct));
      leftClockRef.current.scrub(u);
      leftForceSyncRef.current?.();
    } else {
      setScrubRightPct(Math.round(pct));
      rightClockRef.current.scrub(u);
      rightForceSyncRef.current?.();
    }
  }, []);

  const leftAvatar: AvatarId = mode === 'avatar' ? 'hombre' : sharedAvatar;
  const rightAvatar: AvatarId = mode === 'avatar' ? 'mujer' : sharedAvatar;

  const leftBadge =
    mode === 'error' ? '✓ Técnica correcta' : mode === 'avatar' ? '🧍‍♂️ Hombre' : 'Vista A';
  const rightBadge =
    mode === 'error'
      ? `⚠️ Error: ${activeFaultInfo?.titulo ?? 'Error común'}`
      : mode === 'avatar'
        ? '🧍‍♀️ Mujer'
        : 'Vista B';

  return (
    <div className="space-y-4" data-testid="compare-studio-root">
      {/* Selector de modo de comparación (RF-AVZ-04) */}
      <Card accent="teal" className="space-y-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Modo de comparación"
        >
          <span className="text-navy text-xs font-extrabold">Modo:</span>
          {MODE_OPTIONS.map((opt) => (
            <Pill
              key={opt.id}
              active={mode === opt.id}
              activeVariant="teal"
              onClick={() => setMode(opt.id)}
            >
              {opt.label}
            </Pill>
          ))}
        </div>
        <p className="text-muted text-xs font-semibold">
          {MODE_OPTIONS.find((m) => m.id === mode)?.description}
        </p>

        {/* Selectores dependientes del modo */}
        <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-navy flex flex-col gap-1 text-xs font-extrabold">
            {mode === 'ejercicios' ? 'Ejercicio A (izquierda)' : 'Ejercicio'}
            <select
              aria-label={mode === 'ejercicios' ? 'Ejercicio A' : 'Ejercicio a comparar'}
              value={effectiveLeftId}
              onChange={(e) => {
                setLeftId(e.currentTarget.value as ExerciseId);
                setLeftVariant(undefined);
                setSelectedFaultId(undefined);
              }}
              className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2"
            >
              {(mode === 'error' ? exercisesWithFaults : exercises).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.titulo}
                </option>
              ))}
            </select>
          </label>

          {leftSummary.variantes.length > 0 && (
            <label className="text-navy flex flex-col gap-1 text-xs font-extrabold">
              {mode === 'ejercicios' ? 'Variante A' : 'Variante'}
              <select
                value={effectiveLeftVariant ?? ''}
                onChange={(e) => setLeftVariant(e.currentTarget.value)}
                className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2"
              >
                {leftSummary.variantes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'ejercicios' && (
            <label className="text-navy flex flex-col gap-1 text-xs font-extrabold">
              Ejercicio B (derecha)
              <select
                aria-label="Ejercicio B"
                value={effectiveRightId}
                onChange={(e) => {
                  setRightId(e.currentTarget.value as ExerciseId);
                  setRightVariant(undefined);
                }}
                className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.titulo}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'ejercicios' && rightSummary.variantes.length > 0 && (
            <label className="text-navy flex flex-col gap-1 text-xs font-extrabold">
              Variante B
              <select
                value={effectiveRightVariant ?? ''}
                onChange={(e) => setRightVariant(e.currentTarget.value)}
                className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2"
              >
                {rightSummary.variantes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'error' && rightSummary.errores.length > 0 && (
            <label className="text-navy flex flex-col gap-1 text-xs font-extrabold">
              Error común a comparar
              <select
                aria-label="Error común a comparar"
                value={effectiveFaultId ?? ''}
                onChange={(e) => setSelectedFaultId(e.currentTarget.value)}
                className="border-border bg-card text-navy focus-visible:outline-teal-dark min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold focus-visible:outline-2"
              >
                {rightSummary.errores.map((err) => (
                  <option key={err.id} value={err.id}>
                    {err.titulo}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode !== 'avatar' && (
            <div className="flex flex-col gap-1">
              <span className="text-navy text-xs font-extrabold">Avatar</span>
              <div
                className="flex items-center gap-1.5"
                role="group"
                aria-label="Avatar compartido"
              >
                <Pill
                  active={sharedAvatar === 'hombre'}
                  activeVariant="teal"
                  onClick={() => setSharedAvatar('hombre')}
                >
                  Hombre
                </Pill>
                <Pill
                  active={sharedAvatar === 'mujer'}
                  activeVariant="teal"
                  onClick={() => setSharedAvatar('mujer')}
                >
                  Mujer
                </Pill>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Escenario dual con un único <Canvas> WebGL2 */}
      <CompareStage
        left={{
          badge: leftBadge,
          badgeTone: mode === 'error' ? 'teal' : 'navy',
          title: leftSummary.tituloCorto,
          definition: leftDef,
          ...(effectiveLeftVariant ? { variantId: effectiveLeftVariant } : {}),
          avatarId: leftAvatar,
          clockRef: leftClockRef,
          frameRef: leftFrameRef,
          forceSyncRef: leftForceSyncRef,
        }}
        right={{
          badge: rightBadge,
          badgeTone: mode === 'error' ? 'coral' : 'teal',
          title: rightSummary.tituloCorto,
          definition: rightDef,
          ...(effectiveRightVariant ? { variantId: effectiveRightVariant } : {}),
          avatarId: rightAvatar,
          ...(effectiveFaultId ? { faultId: effectiveFaultId, showGhost: false } : {}),
          clockRef: rightClockRef,
          frameRef: rightFrameRef,
          forceSyncRef: rightForceSyncRef,
        }}
        cameraPreset={cameraPreset}
        cameraPresetTrigger={cameraPresetTrigger}
        syncCamera={syncCamera}
        showAngles={showAngles}
        isPlaying={isPlaying}
        reducedMotion={reducedMotion}
        preserveDrawingBuffer={devToolsEnabled}
      />

      {/* Nota explicativa en modo Correcto vs Error */}
      {mode === 'error' && activeFaultInfo && (
        <Card accent="coral" className="text-xs text-slate-800">
          <strong className="text-navy font-extrabold">
            ⚠️ Qué observar en {activeFaultInfo.titulo}:
          </strong>{' '}
          {activeFaultInfo.descripcion}
        </Card>
      )}

      {/* Barra de sincronización, reproducción y cámara */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill active={isPlaying} activeVariant="teal" onClick={handleTogglePlay}>
              {isPlaying ? '⏸ Pausa' : '▶ Reproducir'}
            </Pill>
            {ALLOWED_SPEEDS.map((spd) => (
              <Pill
                key={spd}
                active={speed === spd}
                activeVariant="teal"
                onClick={() => handleSpeedChange(spd)}
              >
                {spd.toFixed(1)}×
              </Pill>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Opciones de sincronización"
          >
            <Pill
              active={syncTimeline}
              activeVariant="teal"
              onClick={() => setSyncTimeline((prev) => !prev)}
            >
              🔗 Sincronizar tiempo
            </Pill>
            <Pill
              active={syncCamera}
              activeVariant="teal"
              onClick={() => setSyncCamera((prev) => !prev)}
            >
              🎥 Sincronizar cámara
            </Pill>
            <Pill
              active={showAngles}
              activeVariant="teal"
              onClick={() => setShowAngles((prev) => !prev)}
            >
              📐 Ángulos
            </Pill>
          </div>
        </div>

        {/* Scrubber sincronizado o independiente */}
        {syncTimeline ? (
          <div className="flex items-center gap-3">
            <label htmlFor="compare-scrubber-sync" className="text-navy text-xs font-extrabold">
              Ciclo sincronizado:
            </label>
            <input
              id="compare-scrubber-sync"
              type="range"
              min={0}
              max={100}
              value={scrubLeftPct}
              onChange={(e) => handleScrubBoth(Number(e.currentTarget.value))}
              className="accent-teal-dark h-2 flex-1 cursor-pointer rounded-lg bg-slate-200"
            />
            <span className="text-navy min-w-10 text-right font-mono text-xs font-extrabold">
              {scrubLeftPct}%
            </span>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <label htmlFor="compare-scrubber-a" className="text-navy text-xs font-extrabold">
                Ciclo A:
              </label>
              <input
                id="compare-scrubber-a"
                type="range"
                min={0}
                max={100}
                value={scrubLeftPct}
                onChange={(e) => handleScrubSingle('left', Number(e.currentTarget.value))}
                className="accent-teal-dark h-2 flex-1 cursor-pointer rounded-lg bg-slate-200"
              />
              <span className="text-navy min-w-9 text-right font-mono text-xs font-extrabold">
                {scrubLeftPct}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="compare-scrubber-b" className="text-navy text-xs font-extrabold">
                Ciclo B:
              </label>
              <input
                id="compare-scrubber-b"
                type="range"
                min={0}
                max={100}
                value={scrubRightPct}
                onChange={(e) => handleScrubSingle('right', Number(e.currentTarget.value))}
                className="accent-teal-dark h-2 flex-1 cursor-pointer rounded-lg bg-slate-200"
              />
              <span className="text-navy min-w-9 text-right font-mono text-xs font-extrabold">
                {scrubRightPct}%
              </span>
            </div>
          </div>
        )}

        {/* Presets de cámara */}
        <div
          className="border-border flex flex-wrap items-center gap-1.5 border-t pt-2.5"
          role="group"
          aria-label="Presets de cámara del comparador"
        >
          <span className="text-muted mr-1 text-xs font-bold">Cámara:</span>
          {CAMERA_PRESET_ORDER.map((preset) => (
            <Pill
              key={preset}
              active={cameraPreset === preset}
              activeVariant={preset === 'auto' ? 'coral' : 'teal'}
              onClick={() => {
                setCameraPreset(preset);
                setCameraPresetTrigger((c) => c + 1);
              }}
            >
              {preset === 'auto' ? '🔄 Giro 360°' : CAMERA_PRESET_LABELS[preset]}
            </Pill>
          ))}
        </div>
      </Card>
    </div>
  );
}
