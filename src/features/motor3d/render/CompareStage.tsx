import { PerspectiveCamera } from '@react-three/drei';
import { Canvas, createPortal, useFrame } from '@react-three/fiber';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { AgXToneMapping, PerspectiveCamera as ThreePerspectiveCamera, Scene } from 'three';
import {
  TempoClock,
  resolveExerciseDefinition,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type Vec3,
} from '../core';
import { AngleArcs } from './AngleArcs';
import { AvatarModel } from './AvatarModel';
import { CameraRig, type CameraRigSyncHandle } from './CameraRig';
import { clampCameraPoseToLimits, type CameraPresetId } from './cameraPresets';
import { EquipmentModel } from './EquipmentModel';
import { GhostAvatar } from './GhostAvatar';
import { drawStudioOverlay2D, type ProjectedAngleLabel } from './OverlayCanvas';
import { PropModel } from './PropModel';
import { Quality } from './Quality';
import { SceneEnvironment } from './SceneEnvironment';

export interface ComparePanelConfig {
  badge: string;
  badgeTone: 'teal' | 'coral' | 'navy';
  title: string;
  definition: ExerciseDefinition;
  variantId?: string;
  avatarId: AvatarId;
  faultId?: string;
  showGhost?: boolean;
  clockRef: RefObject<TempoClock>;
  frameRef: RefObject<FrameResult | null>;
  forceSyncRef: RefObject<(() => FrameResult | null) | null>;
}

export interface CompareStageProps {
  left: ComparePanelConfig;
  right: ComparePanelConfig;
  cameraPreset: CameraPresetId;
  cameraPresetTrigger: number;
  syncCamera: boolean;
  showAngles: boolean;
  isPlaying: boolean;
  reducedMotion: boolean;
  preserveDrawingBuffer?: boolean;
}

/**
 * Limpia el framebuffer completo con transparencia antes de renderizar cada sub-vista,
 * manteniendo transparente el espacio y los bordes redondeados entre ambos paneles.
 */
function PreViewClear() {
  useFrame(({ gl }) => {
    gl.setScissorTest(false);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, true);
  }, 1);
  return null;
}

interface ScissorViewContainerProps {
  track: RefObject<HTMLElement | null>;
  renderPriority: number;
  children: ReactNode;
}

function ScissorViewContainer({ track, renderPriority, children }: ScissorViewContainerProps) {
  useFrame((state) => {
    const el = track.current;
    if (!el) return;
    const canvasRect = state.gl.domElement.getBoundingClientRect();
    const trackRect = el.getBoundingClientRect();
    if (trackRect.width <= 0 || trackRect.height <= 0 || canvasRect.width <= 0) return;

    // Coordenadas relativas al propio canvas: 100 % invariantes al scroll de página y móvil 360px
    const left = trackRect.left - canvasRect.left;
    const bottom = canvasRect.bottom - trackRect.bottom;
    const width = trackRect.width;
    const height = trackRect.height;

    const cam = state.camera;
    if (cam instanceof ThreePerspectiveCamera) {
      const aspect = width / height;
      if (Math.abs(cam.aspect - aspect) > 1e-4) {
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }
    }

    const prevAutoClear = state.gl.autoClear;
    state.gl.autoClear = false;
    state.gl.setViewport(left, bottom, width, height);
    state.gl.setScissor(left, bottom, width, height);
    state.gl.setScissorTest(true);
    state.gl.clearDepth();
    state.gl.render(state.scene, cam);
    state.gl.setScissorTest(false);
    state.gl.autoClear = prevAutoClear;
  }, renderPriority);

  return <>{children}</>;
}

interface ScissorViewProps {
  track: RefObject<HTMLElement | null>;
  renderPriority: number;
  children: ReactNode;
}

/**
 * Sub-vista aislada dentro de un único `<Canvas>` WebGL2 (`design.md` §5.13):
 * cada instancia posee su propio `THREE.Scene` y cámara vía `createPortal`, y calcula el
 * rectángulo `viewport/scissor` en cada cuadro respecto a `gl.domElement` (inmune al scroll).
 */
function ScissorView({ track, renderPriority, children }: ScissorViewProps) {
  const [virtualScene] = useState(() => new Scene());

  return createPortal(
    <ScissorViewContainer track={track} renderPriority={renderPriority}>
      {children}
    </ScissorViewContainer>,
    virtualScene,
    {
      size: { width: 400, height: 360, top: 0, left: 0 },
    },
  );
}

interface ViewSceneContentProps {
  panel: ComparePanelConfig;
  cameraPreset: CameraPresetId;
  cameraPresetTrigger: number;
  reducedMotion: boolean;
  showAngles: boolean;
  domElement: HTMLElement | null;
  syncHandleRef: RefObject<CameraRigSyncHandle | null>;
  onCameraMove?: (pos: Vec3, target: Vec3) => void;
  onProjectedAngles: (labels: ProjectedAngleLabel[]) => void;
  onPhaseLabel: (label: string, color: string) => void;
  onReadyChange: (ready: boolean) => void;
}

function ViewSceneContent({
  panel,
  cameraPreset,
  cameraPresetTrigger,
  reducedMotion,
  showAngles,
  domElement,
  syncHandleRef,
  onCameraMove,
  onProjectedAngles,
  onPhaseLabel,
  onReadyChange,
}: ViewSceneContentProps) {
  const resolved = useMemo(
    () => resolveExerciseDefinition(panel.definition, panel.variantId),
    [panel.definition, panel.variantId],
  );
  const initialPose = useMemo(
    () => clampCameraPoseToLimits(resolved.camera.default),
    [resolved.camera],
  );
  const hasCustomTerrain = useMemo(
    () => Boolean(resolved.props?.some((p) => p.type === 'terrain')),
    [resolved.props],
  );

  const handleFrame = useCallback(
    (frame: FrameResult) => {
      onPhaseLabel(frame.phaseLabel, frame.phaseColor);
    },
    [onPhaseLabel],
  );

  const handleAvatarReady = useCallback(
    (ready: boolean) => {
      onReadyChange(ready);
    },
    [onReadyChange],
  );

  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={initialPose.fov ?? 36}
        near={0.04}
        far={30}
        position={initialPose.position}
      />
      <SceneEnvironment
        environment={resolved.environment}
        hasCustomTerrain={hasCustomTerrain}
        isAnimating={false}
      />
      <CameraRig
        cameraSpec={resolved.camera}
        preset={cameraPreset}
        presetTrigger={cameraPresetTrigger}
        reducedMotion={reducedMotion}
        domElement={domElement}
        syncHandleRef={syncHandleRef}
        {...(onCameraMove ? { onCameraMove } : {})}
      />
      <PropModel {...(resolved.props ? { specs: resolved.props } : {})} frameRef={panel.frameRef} />
      <AvatarModel
        avatarId={panel.avatarId}
        definition={panel.definition}
        {...(panel.variantId ? { variantId: panel.variantId } : {})}
        {...(panel.faultId ? { faultId: panel.faultId } : {})}
        clockRef={panel.clockRef}
        frameRef={panel.frameRef}
        forceSyncRef={panel.forceSyncRef}
        onFrameEvaluated={handleFrame}
        onReadyChange={handleAvatarReady}
      />
      {panel.faultId && panel.showGhost && (
        <GhostAvatar
          avatarId={panel.avatarId}
          definition={panel.definition}
          {...(panel.variantId ? { variantId: panel.variantId } : {})}
          clockRef={panel.clockRef}
        />
      )}
      <EquipmentModel specs={resolved.equipment} frameRef={panel.frameRef} />
      <AngleArcs
        visible={showAngles}
        frameRef={panel.frameRef}
        onProjectedLabelsUpdated={onProjectedAngles}
      />
    </>
  );
}

const BADGE_CLASSES: Record<ComparePanelConfig['badgeTone'], string> = {
  teal: 'bg-teal-dark text-white',
  coral: 'bg-coral-dark text-white',
  navy: 'bg-navy text-white',
};

/**
 * Escenario de comparación lado a lado (`RF-AVZ-04`, `design.md` §5.13):
 * utiliza **un único `<Canvas>` WebGL2** compartido entre dos vistas scissor independientes.
 * En escritorio se disponen lado a lado (`lg:grid-cols-2`) y en móvil apiladas (`grid-cols-1`).
 */
export function CompareStage({
  left,
  right,
  cameraPreset,
  cameraPresetTrigger,
  syncCamera,
  showAngles,
  isPlaying,
  reducedMotion,
  preserveDrawingBuffer = false,
}: CompareStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftTrackRef = useRef<HTMLDivElement | null>(null);
  const rightTrackRef = useRef<HTMLDivElement | null>(null);
  const leftOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const rightOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const leftCamSyncRef = useRef<CameraRigSyncHandle | null>(null);
  const rightCamSyncRef = useRef<CameraRigSyncHandle | null>(null);

  const [mountedElements, setMountedElements] = useState<{
    left: HTMLElement | null;
    right: HTMLElement | null;
  }>({ left: null, right: null });

  const [dpr, setDpr] = useState<number>(1.25);
  const [leftReady, setLeftReady] = useState(false);
  const [rightReady, setRightReady] = useState(false);
  const [leftPhase, setLeftPhase] = useState({ label: 'FASE INICIAL', color: '#0D9488' });
  const [rightPhase, setRightPhase] = useState({ label: 'FASE INICIAL', color: '#0D9488' });
  const lastPhaseSyncRef = useRef({ left: 0, right: 0 });

  useEffect(() => {
    setMountedElements({
      left: leftTrackRef.current,
      right: rightTrackRef.current,
    });
  }, []);

  const drawPanelOverlay = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      host: HTMLDivElement | null,
      labels: readonly ProjectedAngleLabel[],
    ) => {
      if (!canvas || !host) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(1, host.clientWidth);
      const cssH = Math.max(1, host.clientHeight);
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
    },
    [],
  );

  const handleLeftAngles = useCallback(
    (labels: ProjectedAngleLabel[]) => {
      drawPanelOverlay(leftOverlayRef.current, leftTrackRef.current, labels);
    },
    [drawPanelOverlay],
  );

  const handleRightAngles = useCallback(
    (labels: ProjectedAngleLabel[]) => {
      drawPanelOverlay(rightOverlayRef.current, rightTrackRef.current, labels);
    },
    [drawPanelOverlay],
  );

  useEffect(() => {
    if (!showAngles) {
      drawPanelOverlay(leftOverlayRef.current, leftTrackRef.current, []);
      drawPanelOverlay(rightOverlayRef.current, rightTrackRef.current, []);
    }
  }, [drawPanelOverlay, showAngles]);

  const handleLeftCameraMove = useCallback(
    (pos: Vec3, target: Vec3) => {
      if (!syncCamera) return;
      rightCamSyncRef.current?.setLookAtImmediate(pos, target);
    },
    [syncCamera],
  );

  const handleRightCameraMove = useCallback(
    (pos: Vec3, target: Vec3) => {
      if (!syncCamera) return;
      leftCamSyncRef.current?.setLookAtImmediate(pos, target);
    },
    [syncCamera],
  );

  const handleLeftPhaseLabel = useCallback((label: string, color: string) => {
    const now = performance.now();
    if (now - lastPhaseSyncRef.current.left >= 180) {
      lastPhaseSyncRef.current.left = now;
      setLeftPhase((prev) =>
        prev.label === label && prev.color === color ? prev : { label, color },
      );
    }
  }, []);

  const handleRightPhaseLabel = useCallback((label: string, color: string) => {
    const now = performance.now();
    if (now - lastPhaseSyncRef.current.right >= 180) {
      lastPhaseSyncRef.current.right = now;
      setRightPhase((prev) =>
        prev.label === label && prev.color === color ? prev : { label, color },
      );
    }
  }, []);

  const bothReady = leftReady && rightReady;
  const shouldAnimateContinuously = isPlaying || (cameraPreset === 'auto' && !reducedMotion);

  return (
    <div
      ref={containerRef}
      data-testid="compare-stage-root"
      data-ready={bothReady ? 'true' : 'false'}
      className="relative grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      {/* Panel A (Izquierda / Superior en móvil) */}
      <div className="border-border relative overflow-hidden rounded-[var(--radius-card)] border-[1.5px] bg-slate-100 shadow-[0_4px_14px_rgba(15,23,42,0.08)]">
        <div
          ref={leftTrackRef}
          data-testid="compare-view-left"
          className="relative h-[320px] w-full sm:h-[390px]"
        />
        <canvas
          ref={leftOverlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        />
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shadow ${BADGE_CLASSES[left.badgeTone]}`}
          >
            {left.badge}
          </span>
          <span className="rounded-full bg-slate-900/88 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
            {left.title}
          </span>
        </div>
        {!leftReady && (
          <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center bg-slate-100/50">
            <span className="bg-navy rounded-full px-3 py-1 text-xs font-extrabold text-white shadow">
              Cargando avatar…
            </span>
          </div>
        )}
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full border-2 bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow"
          style={{ borderColor: leftPhase.color }}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: leftPhase.color }}
          />
          <span>{leftPhase.label}</span>
        </div>
      </div>

      {/* Panel B (Derecha / Inferior en móvil) */}
      <div className="border-border relative overflow-hidden rounded-[var(--radius-card)] border-[1.5px] bg-slate-100 shadow-[0_4px_14px_rgba(15,23,42,0.08)]">
        <div
          ref={rightTrackRef}
          data-testid="compare-view-right"
          className="relative h-[320px] w-full sm:h-[390px]"
        />
        <canvas
          ref={rightOverlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        />
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shadow ${BADGE_CLASSES[right.badgeTone]}`}
          >
            {right.badge}
          </span>
          <span className="rounded-full bg-slate-900/88 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
            {right.title}
          </span>
        </div>
        {!rightReady && (
          <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center bg-slate-100/50">
            <span className="bg-navy rounded-full px-3 py-1 text-xs font-extrabold text-white shadow">
              Cargando avatar…
            </span>
          </div>
        )}
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full border-2 bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow"
          style={{ borderColor: rightPhase.color }}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: rightPhase.color }}
          />
          <span>{rightPhase.label}</span>
        </div>
      </div>

      {/* Único Canvas WebGL2 compartido para ambas vistas mediante scissor relativo al canvas */}
      <Canvas
        shadows="soft"
        dpr={dpr}
        eventSource={containerRef as RefObject<HTMLElement>}
        eventPrefix="client"
        frameloop={shouldAnimateContinuously ? 'always' : 'demand'}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer,
          toneMapping: AgXToneMapping,
          toneMappingExposure: 1.04,
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 5,
        }}
      >
        <Quality isPlaying={shouldAnimateContinuously} onDprChange={setDpr}>
          <PreViewClear />
          {mountedElements.left && (
            <ScissorView track={leftTrackRef} renderPriority={2}>
              <ViewSceneContent
                panel={left}
                cameraPreset={cameraPreset}
                cameraPresetTrigger={cameraPresetTrigger}
                reducedMotion={reducedMotion}
                showAngles={showAngles}
                domElement={mountedElements.left}
                syncHandleRef={leftCamSyncRef}
                onCameraMove={handleLeftCameraMove}
                onProjectedAngles={handleLeftAngles}
                onPhaseLabel={handleLeftPhaseLabel}
                onReadyChange={setLeftReady}
              />
            </ScissorView>
          )}
          {mountedElements.right && (
            <ScissorView track={rightTrackRef} renderPriority={3}>
              <ViewSceneContent
                panel={right}
                cameraPreset={cameraPreset}
                cameraPresetTrigger={cameraPresetTrigger}
                reducedMotion={reducedMotion}
                showAngles={showAngles}
                domElement={mountedElements.right}
                syncHandleRef={rightCamSyncRef}
                onCameraMove={handleRightCameraMove}
                onProjectedAngles={handleRightAngles}
                onPhaseLabel={handleRightPhaseLabel}
                onReadyChange={setRightReady}
              />
            </ScissorView>
          )}
        </Quality>
      </Canvas>
    </div>
  );
}
