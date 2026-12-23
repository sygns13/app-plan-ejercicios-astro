import { LevaPanel, folder, useControls, useCreateStore } from 'leva';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Pill } from '@/components/ui';
import { listRegisteredExercises } from '@/features/ejercicios/definitionsIndex';
import {
  TempoClock,
  getTempoMarkNormalized,
  resolveExerciseDefinition,
  validateExerciseBiomechanics,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type HandPoseId,
} from '../core';
import { AvatarModel } from '../render/AvatarModel';
import { getSkeletonDefinition } from '../render/avatarLoader';
import {
  CAMERA_PRESET_LABELS,
  CAMERA_PRESET_ORDER,
  type CameraPresetId,
} from '../render/cameraPresets';
import { EquipmentModel } from '../render/EquipmentModel';
import { PropModel } from '../render/PropModel';
import type { FpsStats } from '../render/Quality';
import { Stage } from '../render/Stage';
import { attachMotor3DTestBridge } from '../studio/devBridge';
import { PoseLabDebugOverlay } from './PoseLabDebugOverlay';
import {
  ZERO_ANATOMICAL_DELTAS,
  applyAnatomicalDeltasToPose,
  createFallbackSandboxExercise,
  serializePoseKeyToTs,
  type AnatomicalDeltaParams,
} from './poseLabUtils';

interface CapturePair {
  frontalUrl: string;
  lateralUrl: string;
  label: string;
}

const HAND_POSE_OPTIONS: readonly HandPoseId[] = [
  'relajada',
  'puno_relajado',
  'plana',
  'agarre_cilindro',
  'copa',
  'apoyo_muslo',
  'antebrazo',
] as const;

/**
 * Laboratorio interactivo de poses y validación biomecánica (`/dev/pose-lab`, `design.md` §5.17).
 * Solo disponible cuando `DEV_TOOLS=true`.
 */
export default function PoseLab() {
  const registered = useMemo(() => listRegisteredExercises(), []);
  const fallbackExercise = useMemo(() => createFallbackSandboxExercise(), []);
  const allDefinitions = useMemo(
    () => (registered.length > 0 ? registered : [fallbackExercise]),
    [fallbackExercise, registered],
  );

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(allDefinitions[0]!.id);
  const [avatarId, setAvatarId] = useState<AvatarId>('hombre');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('iso');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);
  const [mode, setMode] = useState<'pose' | 'cycle'>('pose');
  const [showAxes, setShowAxes] = useState(true);
  const [showIkTargets, setShowIkTargets] = useState(true);
  const [showContacts, setShowContacts] = useState(true);
  const [overrideHands, setOverrideHands] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [captures, setCaptures] = useState<CapturePair | null>(null);
  const [debugFrame, setDebugFrame] = useState<FrameResult | null>(null);

  const baseDefinition: ExerciseDefinition = useMemo(
    () => allDefinitions.find((d) => d.id === selectedExerciseId) ?? allDefinitions[0]!,
    [allDefinitions, selectedExerciseId],
  );

  const variantKeys = useMemo(
    () => (baseDefinition.variants ? Object.keys(baseDefinition.variants) : []),
    [baseDefinition.variants],
  );
  const [variantId, setVariantId] = useState<string | undefined>(undefined);

  const resolvedBase = useMemo(
    () => resolveExerciseDefinition(baseDefinition, variantId),
    [baseDefinition, variantId],
  );

  const poseNames = useMemo(() => Object.keys(resolvedBase.poses), [resolvedBase.poses]);
  const [selectedPoseName, setSelectedPoseName] = useState<string>(() => poseNames[0] ?? 'inicio');
  const activePoseName = poseNames.includes(selectedPoseName)
    ? selectedPoseName
    : (poseNames[0] ?? 'inicio');

  const levaStore = useCreateStore();
  const rawLevaValues = useControls(
    {
      'Raíz y Tronco': folder({
        rootDx: { value: 0, min: -0.45, max: 0.45, step: 0.005, label: 'Hips ΔX (H)' },
        rootDy: { value: 0, min: -0.55, max: 0.35, step: 0.005, label: 'Hips ΔY (H)' },
        rootDz: { value: 0, min: -0.45, max: 0.45, step: 0.005, label: 'Hips ΔZ (H)' },
        pelvisPitch: { value: 0, min: -40, max: 40, step: 0.5, label: 'Pelvis Pitch (°)' },
        pelvisYaw: { value: 0, min: -40, max: 40, step: 0.5, label: 'Pelvis Yaw (°)' },
        spineFlex: { value: 0, min: -30, max: 55, step: 0.5, label: 'Columna Flex (°)' },
        spineLat: { value: 0, min: -25, max: 25, step: 0.5, label: 'Columna Lat (°)' },
        spineRot: { value: 0, min: -40, max: 40, step: 0.5, label: 'Columna Rot (°)' },
        neckFlex: { value: 0, min: -35, max: 35, step: 0.5, label: 'Cuello Flex (°)' },
      }),
      'Brazos y Manos': folder({
        shFlex: { value: 0, min: -45, max: 160, step: 1, label: 'Hombro ΔFlex (°)' },
        shAbd: { value: 0, min: -90, max: 90, step: 1, label: 'Hombro ΔAbd (°)' },
        shRot: { value: 0, min: -70, max: 70, step: 1, label: 'Hombro ΔRot (°)' },
        elbowFlex: { value: 0, min: -90, max: 140, step: 1, label: 'Codo ΔFlex (°)' },
        forearmPron: { value: 0, min: -85, max: 80, step: 1, label: 'Antebrazo ΔPron (°)' },
        wristFlex: { value: 0, min: -60, max: 60, step: 1, label: 'Muñeca ΔFlex (°)' },
        handPose: { options: [...HAND_POSE_OPTIONS], value: 'relajada', label: 'Manos' },
      }),
      'Piernas y Pies': folder({
        hipFlex: { value: 0, min: -30, max: 120, step: 1, label: 'Cadera ΔFlex (°)' },
        hipAbd: { value: 0, min: -25, max: 45, step: 1, label: 'Cadera ΔAbd (°)' },
        hipRot: { value: 0, min: -40, max: 45, step: 1, label: 'Cadera ΔRot (°)' },
        kneeFlex: { value: 0, min: -40, max: 140, step: 1, label: 'Rodilla ΔFlex (°)' },
        ankleDorsi: { value: 0, min: -40, max: 25, step: 1, label: 'Tobillo ΔDorsi (°)' },
      }),
    },
    { store: levaStore },
  );

  const editedPose = useMemo(() => {
    const deltas: AnatomicalDeltaParams = {
      rootDx: rawLevaValues.rootDx,
      rootDy: rawLevaValues.rootDy,
      rootDz: rawLevaValues.rootDz,
      pelvisPitch: rawLevaValues.pelvisPitch,
      pelvisYaw: rawLevaValues.pelvisYaw,
      spineFlex: rawLevaValues.spineFlex,
      spineLat: rawLevaValues.spineLat,
      spineRot: rawLevaValues.spineRot,
      neckFlex: rawLevaValues.neckFlex,
      shFlex: rawLevaValues.shFlex,
      shAbd: rawLevaValues.shAbd,
      shRot: rawLevaValues.shRot,
      elbowFlex: rawLevaValues.elbowFlex,
      forearmPron: rawLevaValues.forearmPron,
      wristFlex: rawLevaValues.wristFlex,
      hipFlex: rawLevaValues.hipFlex,
      hipAbd: rawLevaValues.hipAbd,
      hipRot: rawLevaValues.hipRot,
      kneeFlex: rawLevaValues.kneeFlex,
      ankleDorsi: rawLevaValues.ankleDorsi,
      handPose: rawLevaValues.handPose as HandPoseId,
    };
    const basePose = resolvedBase.poses[activePoseName] ?? {};
    return applyAnatomicalDeltasToPose(basePose, deltas, overrideHands);
  }, [activePoseName, overrideHands, rawLevaValues, resolvedBase.poses]);

  const liveDefinition: ExerciseDefinition = useMemo(
    () => ({
      ...resolvedBase,
      poses: {
        ...resolvedBase.poses,
        [activePoseName]: editedPose,
      },
    }),
    [activePoseName, editedPose, resolvedBase],
  );

  const serializedTs = useMemo(
    () => serializePoseKeyToTs(activePoseName, editedPose),
    [activePoseName, editedPose],
  );

  const biomechReport = useMemo(() => {
    const sk = getSkeletonDefinition(avatarId);
    return validateExerciseBiomechanics(liveDefinition, sk, { minFramesPerCycle: 120 });
  }, [avatarId, liveDefinition]);

  const clockRef = useRef<TempoClock>(
    new TempoClock(liveDefinition.tempo, {
      alternateSides: liveDefinition.alternateSides,
      paused: true,
    }),
  );
  const frameRef = useRef<FrameResult | null>(null);
  const forceSyncRef = useRef<(() => FrameResult | null) | null>(null);
  const fpsStatsRef = useRef<FpsStats>({ currentFps: 60, avgFps: 60, minFps: 60, samples: 0 });
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);

  const resolvePoseU = useCallback(
    (poseName: string) => {
      const key = liveDefinition.timeline.find((k) => k.pose === poseName);
      if (!key) return 0;
      const u =
        typeof key.at === 'number' ? key.at : getTempoMarkNormalized(liveDefinition.tempo, key.at);
      return u >= 1 ? 0 : u;
    },
    [liveDefinition.tempo, liveDefinition.timeline],
  );

  // Sincronizar reloj según el modo (pose estática vs ciclo continuo)
  useEffect(() => {
    clockRef.current = new TempoClock(liveDefinition.tempo, {
      alternateSides: liveDefinition.alternateSides,
      paused: mode === 'pose',
    });
    if (mode === 'pose') {
      clockRef.current.scrub(resolvePoseU(activePoseName));
    }
    forceSyncRef.current?.();
  }, [activePoseName, liveDefinition.alternateSides, liveDefinition.tempo, mode, resolvePoseU]);

  const handleFrameEvaluated = useCallback((frame: FrameResult) => {
    setDebugFrame(frame);
  }, []);

  const handleResetSliders = () => {
    levaStore.set(
      {
        rootDx: ZERO_ANATOMICAL_DELTAS.rootDx,
        rootDy: ZERO_ANATOMICAL_DELTAS.rootDy,
        rootDz: ZERO_ANATOMICAL_DELTAS.rootDz,
        pelvisPitch: ZERO_ANATOMICAL_DELTAS.pelvisPitch,
        pelvisYaw: ZERO_ANATOMICAL_DELTAS.pelvisYaw,
        spineFlex: ZERO_ANATOMICAL_DELTAS.spineFlex,
        spineLat: ZERO_ANATOMICAL_DELTAS.spineLat,
        spineRot: ZERO_ANATOMICAL_DELTAS.spineRot,
        neckFlex: ZERO_ANATOMICAL_DELTAS.neckFlex,
        shFlex: ZERO_ANATOMICAL_DELTAS.shFlex,
        shAbd: ZERO_ANATOMICAL_DELTAS.shAbd,
        shRot: ZERO_ANATOMICAL_DELTAS.shRot,
        elbowFlex: ZERO_ANATOMICAL_DELTAS.elbowFlex,
        forearmPron: ZERO_ANATOMICAL_DELTAS.forearmPron,
        wristFlex: ZERO_ANATOMICAL_DELTAS.wristFlex,
        hipFlex: ZERO_ANATOMICAL_DELTAS.hipFlex,
        hipAbd: ZERO_ANATOMICAL_DELTAS.hipAbd,
        hipRot: ZERO_ANATOMICAL_DELTAS.hipRot,
        kneeFlex: ZERO_ANATOMICAL_DELTAS.kneeFlex,
        ankleDorsi: ZERO_ANATOMICAL_DELTAS.ankleDorsi,
        handPose: ZERO_ANATOMICAL_DELTAS.handPose,
      },
      false,
    );
    setOverrideHands(false);
  };

  const handleCopyTs = async () => {
    try {
      await navigator.clipboard.writeText(serializedTs);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 1800);
    } catch {
      setCopiedFeedback(false);
    }
  };

  const handleCaptureFrontAndSide = async () => {
    const waitFrames = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    const readCanvasPng = (): string => {
      const canvas = stageWrapperRef.current?.querySelector('canvas');
      return canvas ? canvas.toDataURL('image/png') : '';
    };

    setCameraPreset('frontal');
    setCameraPresetTrigger((c) => c + 1);
    await waitFrames(120);
    const frontalUrl = readCanvasPng();

    setCameraPreset('lateral');
    setCameraPresetTrigger((c) => c + 1);
    await waitFrames(120);
    const lateralUrl = readCanvasPng();

    if (frontalUrl && lateralUrl) {
      setCaptures({
        frontalUrl,
        lateralUrl,
        label: `${liveDefinition.id}_${avatarId}_${activePoseName}`,
      });
    }
  };

  // Puente window.__motor3d en Pose Lab
  useEffect(() => {
    return attachMotor3DTestBridge(true, {
      setTime(u: number) {
        setMode('pose');
        clockRef.current.pause();
        clockRef.current.scrub(u);
        return forceSyncRef.current?.() ?? frameRef.current;
      },
      setPose(poseName: string) {
        setMode('pose');
        setSelectedPoseName(poseName);
        clockRef.current.pause();
        clockRef.current.scrub(resolvePoseU(poseName));
        return forceSyncRef.current?.() ?? frameRef.current;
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
      setAvatar(next: AvatarId) {
        setAvatarId(next);
      },
      setCameraPreset(preset: CameraPresetId) {
        setCameraPreset(preset);
        setCameraPresetTrigger((c) => c + 1);
      },
    });
  }, [resolvePoseU]);

  const hasCustomTerrain = Boolean(liveDefinition.props?.some((p) => p.type === 'terrain'));

  return (
    <div className="space-y-4" data-testid="pose-lab-root">
      {/* Barra superior de selección */}
      <Card accent="navy" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <span>Ejercicio:</span>
              <select
                value={selectedExerciseId}
                onChange={(e) => {
                  setSelectedExerciseId(e.currentTarget.value);
                  setVariantId(undefined);
                }}
                aria-label="Ejercicio en Pose Lab"
                className="border-border bg-card text-navy min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold"
              >
                {allDefinitions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id}
                  </option>
                ))}
              </select>
            </label>

            {variantKeys.length > 0 && (
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <span>Variante:</span>
                <select
                  value={variantId ?? ''}
                  onChange={(e) => setVariantId(e.currentTarget.value || undefined)}
                  className="border-border bg-card text-navy min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold"
                >
                  <option value="">Base</option>
                  {variantKeys.map((vk) => (
                    <option key={vk} value={vk}>
                      {vk}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <span>Pose clave:</span>
              <select
                value={activePoseName}
                onChange={(e) => {
                  setMode('pose');
                  setSelectedPoseName(e.currentTarget.value);
                }}
                aria-label="Pose clave activa"
                className="border-border bg-card text-navy min-h-9 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold"
              >
                {poseNames.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <Pill
              active={mode === 'cycle'}
              activeVariant="teal"
              onClick={() => setMode((m) => (m === 'pose' ? 'cycle' : 'pose'))}
            >
              {mode === 'cycle' ? '⏸ Pausar en pose' : '▶ Ver ciclo completo'}
            </Pill>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Pill
              active={avatarId === 'hombre'}
              activeVariant="teal"
              onClick={() => setAvatarId('hombre')}
            >
              Hombre
            </Pill>
            <Pill
              active={avatarId === 'mujer'}
              activeVariant="teal"
              onClick={() => setAvatarId('mujer')}
            >
              Mujer
            </Pill>
          </div>
        </div>

        <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {CAMERA_PRESET_ORDER.map((preset) => (
              <Pill
                key={preset}
                active={cameraPreset === preset}
                activeVariant="teal"
                onClick={() => {
                  setCameraPreset(preset);
                  setCameraPresetTrigger((c) => c + 1);
                }}
              >
                {CAMERA_PRESET_LABELS[preset]}
              </Pill>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Pill active={showAxes} activeVariant="teal" onClick={() => setShowAxes((v) => !v)}>
              Ejes
            </Pill>
            <Pill
              active={showIkTargets}
              activeVariant="teal"
              onClick={() => setShowIkTargets((v) => !v)}
            >
              Objetivos IK
            </Pill>
            <Pill
              active={showContacts}
              activeVariant="teal"
              onClick={() => setShowContacts((v) => !v)}
            >
              Contactos
            </Pill>
            <Pill
              active={overrideHands}
              activeVariant="coral"
              onClick={() => setOverrideHands((v) => !v)}
            >
              Sobrescribir manos
            </Pill>
          </div>
        </div>
      </Card>

      {/* Visor 3D + Panel Leva */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div
            ref={stageWrapperRef}
            className="border-border relative h-[470px] w-full overflow-hidden rounded-[var(--radius-card)] border-[1.5px] bg-slate-100"
          >
            <Stage
              environment={liveDefinition.environment}
              cameraSpec={liveDefinition.camera}
              cameraPreset={cameraPreset}
              cameraPresetTrigger={cameraPresetTrigger}
              hasCustomTerrain={hasCustomTerrain}
              isPlaying={mode === 'cycle'}
              reducedMotion={true}
              preserveDrawingBuffer={true}
              fpsStatsRef={fpsStatsRef}
            >
              <PropModel
                {...(liveDefinition.props ? { specs: liveDefinition.props } : {})}
                frameRef={frameRef}
              />
              <AvatarModel
                avatarId={avatarId}
                definition={liveDefinition}
                definitionOverride={liveDefinition}
                clockRef={clockRef}
                frameRef={frameRef}
                forceSyncRef={forceSyncRef}
                onFrameEvaluated={handleFrameEvaluated}
              />
              <EquipmentModel specs={liveDefinition.equipment} frameRef={frameRef} />
              <PoseLabDebugOverlay
                frame={debugFrame}
                showAxes={showAxes}
                showIkTargets={showIkTargets}
                showContacts={showContacts}
              />
            </Stage>
          </div>

          {/* Validación biomecánica en vivo */}
          <Card
            accent={biomechReport.passed ? 'teal' : 'coral'}
            className="space-y-2"
            data-testid="pose-lab-checks-panel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-navy text-sm font-extrabold">
                {biomechReport.passed
                  ? `✅ Validación biomecánica en verde (${biomechReport.sampleCount} cuadros · ${liveDefinition.checks.length} checks)`
                  : `❌ ${biomechReport.failures.length} violaciones detectadas (${avatarId})`}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetSliders}
                  className="border-border text-navy hover:border-teal-dark min-h-8 cursor-pointer rounded-full border bg-white px-3 py-1 text-xs font-extrabold"
                >
                  Restaurar sliders a 0
                </button>
                <button
                  type="button"
                  onClick={() => void handleCaptureFrontAndSide()}
                  className="bg-navy hover:bg-teal-dark min-h-8 cursor-pointer rounded-full px-3 py-1 text-xs font-extrabold text-white"
                >
                  📸 Capturas frontal + lateral
                </button>
              </div>
            </div>

            {debugFrame && debugFrame.angles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1 text-xs">
                {debugFrame.angles.map((a) => (
                  <span
                    key={a.id}
                    className={`rounded-full px-2.5 py-0.5 font-mono font-bold ${
                      a.inTarget === false ? 'bg-red-100 text-red-900' : 'bg-teal-50 text-teal-950'
                    }`}
                  >
                    {a.label}: {a.degrees.toFixed(1)}°
                  </span>
                ))}
              </div>
            )}

            {!biomechReport.passed && (
              <ul className="space-y-1 rounded-lg bg-red-50 p-2.5 text-xs text-red-950">
                {biomechReport.failures.slice(0, 8).map((f, idx) => (
                  <li key={`${f.kind}-${idx}`}>
                    <strong>[{f.kind}]</strong> {f.message}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {captures && (
            <Card className="space-y-3">
              <h2 className="text-navy text-sm font-extrabold">
                Capturas generadas ({captures.label})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <img
                    src={captures.frontalUrl}
                    alt={`Captura frontal de ${captures.label}`}
                    className="border-border w-full rounded-lg border"
                  />
                  <a
                    href={captures.frontalUrl}
                    download={`${captures.label}_frontal.png`}
                    className="text-teal-dark inline-block text-xs font-extrabold underline"
                  >
                    Descargar frontal PNG
                  </a>
                </div>
                <div className="space-y-1.5">
                  <img
                    src={captures.lateralUrl}
                    alt={`Captura lateral de ${captures.label}`}
                    className="border-border w-full rounded-lg border"
                  />
                  <a
                    href={captures.lateralUrl}
                    download={`${captures.label}_lateral.png`}
                    className="text-teal-dark inline-block text-xs font-extrabold underline"
                  >
                    Descargar lateral PNG
                  </a>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Columna derecha: Sliders Leva + Serializador TypeScript */}
        <div className="space-y-4 lg:col-span-4">
          <div className="border-border overflow-hidden rounded-[var(--radius-card)] border-[1.5px] bg-slate-900 p-1">
            <LevaPanel
              store={levaStore}
              fill
              flat
              titleBar={{ title: 'Ajuste Anatómico (PoseKey)', drag: false, filter: false }}
            />
          </div>

          <Card className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-navy text-sm font-extrabold">Código TypeScript (PoseKey)</h2>
              <button
                type="button"
                onClick={() => void handleCopyTs()}
                className="bg-teal-dark hover:bg-navy min-h-8 cursor-pointer rounded-full px-3 py-1 text-xs font-extrabold text-white"
              >
                {copiedFeedback ? '✓ Copiado' : 'Copiar como TS'}
              </button>
            </div>
            <pre
              data-testid="pose-lab-ts-output"
              className="max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100"
            >
              {serializedTs}
            </pre>
          </Card>
        </div>
      </div>
    </div>
  );
}
