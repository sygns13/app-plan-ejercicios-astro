import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  getFirstEncodableVideoCodec,
  type VideoCodec,
} from 'mediabunny';
import { useThree } from '@react-three/fiber';
import { useEffect, type RefObject } from 'react';
import type { Camera, Scene, WebGLRenderer } from 'three';
import {
  buildAngleArcGeometries,
  getTempoDurationSec,
  type ExerciseDefinition,
  type FrameResult,
  type TempoSpec,
} from '../core';
import { projectAngleArcsToViewport } from './AngleArcs';
import { drawStudioOverlay2D } from './OverlayCanvas';
import {
  PREVIEW_DEFAULT_FPS,
  PREVIEW_DEFAULT_HEIGHT,
  PREVIEW_DEFAULT_WIDTH,
  PREVIEW_MAX_BYTES,
  computePreviewFramePlan,
} from './previewSpecs';

export interface SceneCaptureHandle {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  /** Ejecuta todos los hooks `useFrame` y renderiza el cuadro WebGL de forma síncrona. */
  renderDeterministicFrame: () => void;
}

/**
 * Puente liviano dentro de `<Canvas>` que expone el renderer, escena, cámara y `advance`
 * para el renderizado determinista cuadro a cuadro (`FrameRenderer` en T9.5 y `/dev/render` en T10.1).
 */
export function StageCaptureBridge({
  captureHandleRef,
}: {
  captureHandleRef?: RefObject<SceneCaptureHandle | null>;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const advance = useThree((s) => s.advance);

  useEffect(() => {
    if (!captureHandleRef) return;
    captureHandleRef.current = {
      gl,
      scene,
      camera,
      renderDeterministicFrame() {
        advance(performance.now());
        gl.render(scene, camera);
      },
    };
    return () => {
      captureHandleRef.current = null;
    };
  }, [advance, camera, captureHandleRef, gl, scene]);

  return null;
}

export type RecordingDurationMode = 'reps' | 'seconds';

export interface RecordingFramePlanOptions {
  durationMode: RecordingDurationMode;
  reps?: number;
  seconds?: number;
  fps?: number;
  speed?: number;
}

export interface RecordingFramePlan {
  fps: number;
  speed: number;
  cycleDurationSec: number;
  totalDurationSec: number;
  totalFrames: number;
  frameDurationSec: number;
}

/**
 * Calcula de forma determinista el número exacto de cuadros y la duración total de un clip
 * según `N` repeticiones (por defecto `3`) o `N` segundos (`RF-AVZ-05`, `design.md` §5.14).
 */
export function computeRecordingFramePlan(
  tempo: TempoSpec,
  options: RecordingFramePlanOptions,
): RecordingFramePlan {
  const fps = Math.max(15, Math.min(60, Math.round(options.fps ?? 30)));
  const speed = Math.max(0.25, Math.min(3, options.speed ?? 1));
  const cycleDurationSec = getTempoDurationSec(tempo);

  let totalDurationSec: number;
  if (options.durationMode === 'reps') {
    const reps = Math.max(1, Math.min(12, Math.round(options.reps ?? 3)));
    totalDurationSec = (cycleDurationSec * reps) / speed;
  } else {
    totalDurationSec = Math.max(1, Math.min(60, options.seconds ?? 6));
  }

  const totalFrames = Math.max(2, Math.round(totalDurationSec * fps));
  return {
    fps,
    speed,
    cycleDurationSec,
    totalDurationSec: totalFrames / fps,
    totalFrames,
    frameDurationSec: 1 / fps,
  };
}

export interface CompositeFrameParams {
  captureHandle: SceneCaptureHandle;
  targetCanvas: HTMLCanvasElement;
  frame: FrameResult;
  title: string;
  subtitle?: string;
  counterText?: string;
  faultTitle?: string;
  includeAngles: boolean;
}

/**
 * Renderiza síncronamente la escena WebGL y compone en `targetCanvas` la imagen 3D junto con
 * la superposición 2D incrustada (título, fase con color, contador, ángulos y aviso de error).
 */
export function renderCompositeFrameToCanvas(params: CompositeFrameParams): void {
  const {
    captureHandle,
    targetCanvas,
    frame,
    title,
    subtitle,
    counterText,
    faultTitle,
    includeAngles,
  } = params;

  captureHandle.renderDeterministicFrame();

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo obtener contexto 2D para componer el cuadro de video.');
  }

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(captureHandle.gl.domElement, 0, 0, w, h);

  const angleLabels = includeAngles
    ? projectAngleArcsToViewport(buildAngleArcGeometries(frame), captureHandle.camera)
    : [];

  drawStudioOverlay2D(
    ctx,
    w,
    h,
    {
      includeRecordingHud: true,
      title,
      ...(subtitle ? { subtitle } : {}),
      phaseLabel: frame.phaseLabel,
      phaseColor: frame.phaseColor,
      cycleProgress: frame.u,
      ...(counterText ? { counterText } : {}),
      ...(faultTitle ? { faultTitle } : {}),
      angleLabels,
    },
    false,
  );
}

/**
 * Renderiza síncronamente un cuadro 3D limpio (sin superposiciones HUD) sobre `targetCanvas`
 * para el modo previsualización del Atlas (`/dev/render`, `design.md` §5.15).
 */
export function renderPreviewFrameToCanvas(
  captureHandle: SceneCaptureHandle,
  targetCanvas: HTMLCanvasElement,
): void {
  captureHandle.renderDeterministicFrame();

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo obtener contexto 2D para el cuadro de previsualización.');
  }

  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  ctx.drawImage(captureHandle.gl.domElement, 0, 0, targetCanvas.width, targetCanvas.height);
}

export interface EncodedVideoPayload {
  base64: string;
  bytes: number;
  codec: string;
  bitrateBps: number;
}

export interface EncodedPreviewBundle {
  posterPngBase64: string;
  webm: EncodedVideoPayload;
  mp4?: EncodedVideoPayload;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
  posterU: number;
}

export interface EncodePreviewBundleOptions {
  captureHandle: SceneCaptureHandle;
  definition: ExerciseDefinition;
  variantId?: string;
  width?: number;
  height?: number;
  fps?: number;
  formats?: readonly ('webm' | 'mp4')[];
  stepSceneToTime: (timeSec: number) => FrameResult | null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function ensureEvenPx(value: number, fallback: number): number {
  const safe = Number.isFinite(value) && value >= 120 ? Math.floor(value) : fallback;
  return safe % 2 === 0 ? safe : safe - 1;
}

async function encodeSinglePreviewFormat(params: {
  format: 'webm' | 'mp4';
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  frameDurationSec: number;
  bitrateBps: number;
  captureHandle: SceneCaptureHandle;
  targetCanvas: HTMLCanvasElement;
  stepSceneToTime: (timeSec: number) => FrameResult | null;
}): Promise<EncodedVideoPayload | null> {
  if (typeof VideoEncoder === 'undefined') {
    return null;
  }

  const codecCandidates: VideoCodec[] = params.format === 'mp4' ? ['avc'] : ['vp9', 'vp8'];
  const quality = new Quality({ bitrate: params.bitrateBps, bitrateMode: 'variable' });
  const codec = await getFirstEncodableVideoCodec(codecCandidates, {
    width: params.width,
    height: params.height,
    frameRate: params.fps,
    quality,
  });

  if (!codec) {
    return null;
  }

  const target = new BufferTarget();
  const outputFormat =
    params.format === 'mp4'
      ? new Mp4OutputFormat({ fastStart: 'in-memory' })
      : new WebMOutputFormat();

  const output = new Output({ format: outputFormat, target });
  const source = new CanvasSource(params.targetCanvas, {
    codec,
    quality,
    keyFrameInterval: Math.max(2, Math.ceil(params.totalFrames / params.fps)),
  });

  output.addVideoTrack(source, { frameRate: params.fps });
  await output.start();

  try {
    for (let i = 0; i < params.totalFrames; i++) {
      const timeSec = i * params.frameDurationSec;
      params.stepSceneToTime(timeSec);
      renderPreviewFrameToCanvas(params.captureHandle, params.targetCanvas);
      await source.add(timeSec, params.frameDurationSec);
    }

    source.close();
    await output.finalize();
  } catch (err) {
    if (output.state === 'started') {
      await output.cancel().catch(() => {});
    }
    throw err;
  }

  const buffer = target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    throw new Error(`El codificador devolvió un buffer vacío para formato ${params.format}.`);
  }

  return {
    base64: arrayBufferToBase64(buffer),
    bytes: buffer.byteLength,
    codec,
    bitrateBps: params.bitrateBps,
  };
}

/**
 * Codifica de forma determinista el bucle perfecto de previsualización (`.webm` siempre y `.mp4`
 * cuando el navegador soporta H.264) junto con el póster PNG en la pose más representativa.
 * Ajusta automáticamente el bitrate si algún archivo supera `PREVIEW_MAX_BYTES` (`400 kB`).
 */
export async function encodePreviewBundle(
  options: EncodePreviewBundleOptions,
): Promise<EncodedPreviewBundle> {
  const width = ensureEvenPx(options.width ?? PREVIEW_DEFAULT_WIDTH, PREVIEW_DEFAULT_WIDTH);
  const height = ensureEvenPx(options.height ?? PREVIEW_DEFAULT_HEIGHT, PREVIEW_DEFAULT_HEIGHT);
  const fps = options.fps ?? PREVIEW_DEFAULT_FPS;
  const formats = options.formats ?? (['webm', 'mp4'] as const);

  const plan = computePreviewFramePlan(options.definition, {
    ...(options.variantId ? { variantId: options.variantId } : {}),
    fps,
    maxBytes: PREVIEW_MAX_BYTES,
  });

  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = width;
  targetCanvas.height = height;

  // 1. Póster estático en la pose más representativa del ejercicio
  const posterTimeSec = plan.posterU * plan.cycleDurationSec;
  options.stepSceneToTime(posterTimeSec);
  renderPreviewFrameToCanvas(options.captureHandle, targetCanvas);
  const posterDataUrl = targetCanvas.toDataURL('image/png');
  const posterPngBase64 = posterDataUrl.replace(/^data:image\/png;base64,/, '');

  const encodePairSinglePass = async (
    webmBitrate: number,
    mp4Bitrate: number,
    wantWebm: boolean,
    wantMp4: boolean,
  ): Promise<{ webm: EncodedVideoPayload | null; mp4: EncodedVideoPayload | null }> => {
    if (typeof VideoEncoder === 'undefined') {
      return { webm: null, mp4: null };
    }

    const webmQuality = new Quality({ bitrate: webmBitrate, bitrateMode: 'variable' });
    const mp4Quality = new Quality({ bitrate: mp4Bitrate, bitrateMode: 'variable' });

    const [webmCodec, mp4Codec] = await Promise.all([
      wantWebm
        ? getFirstEncodableVideoCodec(['vp9', 'vp8'], {
            width,
            height,
            frameRate: plan.fps,
            quality: webmQuality,
          })
        : Promise.resolve(null),
      wantMp4
        ? getFirstEncodableVideoCodec(['avc'], {
            width,
            height,
            frameRate: plan.fps,
            quality: mp4Quality,
          })
        : Promise.resolve(null),
    ]);

    const keyFrameInterval = Math.max(2, Math.ceil(plan.totalFrames / plan.fps));

    const webmTarget = webmCodec ? new BufferTarget() : null;
    const webmOutput = webmTarget
      ? new Output({ format: new WebMOutputFormat(), target: webmTarget })
      : null;
    const webmSource = webmCodec
      ? new CanvasSource(targetCanvas, {
          codec: webmCodec,
          quality: webmQuality,
          keyFrameInterval,
        })
      : null;

    const mp4Target = mp4Codec ? new BufferTarget() : null;
    const mp4Output = mp4Target
      ? new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: mp4Target })
      : null;
    const mp4Source = mp4Codec
      ? new CanvasSource(targetCanvas, {
          codec: mp4Codec,
          quality: mp4Quality,
          keyFrameInterval,
        })
      : null;

    if (webmOutput && webmSource) webmOutput.addVideoTrack(webmSource, { frameRate: plan.fps });
    if (mp4Output && mp4Source) mp4Output.addVideoTrack(mp4Source, { frameRate: plan.fps });

    await Promise.all([
      webmOutput ? webmOutput.start() : Promise.resolve(),
      mp4Output ? mp4Output.start() : Promise.resolve(),
    ]);

    try {
      for (let i = 0; i < plan.totalFrames; i++) {
        const timeSec = i * plan.frameDurationSec;
        options.stepSceneToTime(timeSec);
        renderPreviewFrameToCanvas(options.captureHandle, targetCanvas);
        await Promise.all([
          webmSource ? webmSource.add(timeSec, plan.frameDurationSec) : Promise.resolve(),
          mp4Source ? mp4Source.add(timeSec, plan.frameDurationSec) : Promise.resolve(),
        ]);
      }

      webmSource?.close();
      mp4Source?.close();

      await Promise.all([
        webmOutput ? webmOutput.finalize() : Promise.resolve(),
        mp4Output ? mp4Output.finalize() : Promise.resolve(),
      ]);
    } catch (err) {
      if (webmOutput?.state === 'started') await webmOutput.cancel().catch(() => {});
      if (mp4Output?.state === 'started') await mp4Output.cancel().catch(() => {});
      throw err;
    }

    const webmBuf = webmTarget?.buffer;
    const mp4Buf = mp4Target?.buffer;

    return {
      webm:
        webmCodec && webmBuf && webmBuf.byteLength > 0
          ? {
              base64: arrayBufferToBase64(webmBuf),
              bytes: webmBuf.byteLength,
              codec: webmCodec,
              bitrateBps: webmBitrate,
            }
          : null,
      mp4:
        mp4Codec && mp4Buf && mp4Buf.byteLength > 0
          ? {
              base64: arrayBufferToBase64(mp4Buf),
              bytes: mp4Buf.byteLength,
              codec: mp4Codec,
              bitrateBps: mp4Bitrate,
            }
          : null,
    };
  };

  const retrySingleFormatUnderBudget = async (
    format: 'webm' | 'mp4',
    initial: EncodedVideoPayload,
  ): Promise<EncodedVideoPayload> => {
    let current = initial;
    for (let attempt = 0; attempt < 3 && current.bytes > PREVIEW_MAX_BYTES; attempt++) {
      const ratio = (PREVIEW_MAX_BYTES * 0.78) / current.bytes;
      const nextBitrate = Math.max(55_000, Math.floor(current.bitrateBps * Math.min(0.75, ratio)));
      const reencoded = await encodeSinglePreviewFormat({
        format,
        width,
        height,
        fps: plan.fps,
        totalFrames: plan.totalFrames,
        frameDurationSec: plan.frameDurationSec,
        bitrateBps: nextBitrate,
        captureHandle: options.captureHandle,
        targetCanvas,
        stepSceneToTime: options.stepSceneToTime,
      });
      if (!reencoded) break;
      current = reencoded;
    }
    if (current.bytes > PREVIEW_MAX_BYTES) {
      throw new Error(
        `La previsualización ${options.definition.id} (${format}) excedió el límite de ${PREVIEW_MAX_BYTES} bytes (${current.bytes}).`,
      );
    }
    return current;
  };

  // Pase único renderizando WebGL una sola vez para WebM y MP4 en paralelo
  const firstPass = await encodePairSinglePass(
    plan.targetBitrateBps,
    plan.targetBitrateBps,
    formats.includes('webm'),
    formats.includes('mp4'),
  );

  if (!firstPass.webm) {
    throw new Error('No se pudo codificar la previsualización WebM (WebCodecs no disponible).');
  }

  const webm =
    firstPass.webm.bytes <= PREVIEW_MAX_BYTES
      ? firstPass.webm
      : await retrySingleFormatUnderBudget('webm', firstPass.webm);

  const mp4 =
    firstPass.mp4 === null
      ? null
      : firstPass.mp4.bytes <= PREVIEW_MAX_BYTES
        ? firstPass.mp4
        : await retrySingleFormatUnderBudget('mp4', firstPass.mp4);

  return {
    posterPngBase64,
    webm,
    ...(mp4 ? { mp4 } : {}),
    width,
    height,
    fps: plan.fps,
    totalFrames: plan.totalFrames,
    durationSec: plan.totalDurationSec,
    posterU: plan.posterU,
  };
}
