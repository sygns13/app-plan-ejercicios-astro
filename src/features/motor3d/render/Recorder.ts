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

const RECORDING_QUALITY = new Quality('medium');
import type { AvatarId, ExerciseId, FrameResult, TempoSpec } from '../core';
import {
  computeRecordingFramePlan,
  renderCompositeFrameToCanvas,
  type RecordingDurationMode,
  type SceneCaptureHandle,
} from './FrameRenderer';

export type RecordingFormat = 'webm' | 'mp4';
export type RecordingEngine = 'mediabunny' | 'mediarecorder';

export interface FormatSupportInfo {
  supported: boolean;
  engine: RecordingEngine | null;
  codec: VideoCodec | string | null;
}

export interface RecordingCapabilities {
  webCodecsAvailable: boolean;
  webm: FormatSupportInfo;
  mp4: FormatSupportInfo;
}

export interface RecordingProgress {
  frameIndex: number;
  totalFrames: number;
  percent: number;
}

export interface RecordClipOptions {
  exerciseId: ExerciseId;
  avatarId: AvatarId;
  title: string;
  subtitle?: string;
  tempo: TempoSpec;
  format: RecordingFormat;
  durationMode: RecordingDurationMode;
  reps?: number;
  seconds?: number;
  fps?: number;
  speed?: number;
  includeAngles: boolean;
  faultTitle?: string;
  captureHandle: SceneCaptureHandle;
  /** Avanza el reloj/escena al tiempo `timeSec` (escala 1.0×) y devuelve el `FrameResult` + etiqueta del contador. */
  stepSceneToTime: (
    timeSec: number,
    frameIndex: number,
  ) => { frame: FrameResult; counterText: string } | null;
  onProgress?: (progress: RecordingProgress) => void;
  signal?: AbortSignal;
}

export interface RecordedClipResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  format: RecordingFormat;
  engine: RecordingEngine;
  codec: string;
  bytes: number;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Construye el nombre de archivo exigido por `RF-AVZ-05`:
 * `<id>_<avatar>_<AAAAMMDD-HHmm>.<ext>`.
 */
export function buildRecordingFilename(
  exerciseId: ExerciseId,
  avatarId: AvatarId,
  ext: RecordingFormat,
  now: Date = new Date(),
): string {
  const yyyy = now.getFullYear();
  const mm = pad2(now.getMonth() + 1);
  const dd = pad2(now.getDate());
  const hh = pad2(now.getHours());
  const min = pad2(now.getMinutes());
  return `${exerciseId}_${avatarId}_${yyyy}${mm}${dd}-${hh}${min}.${ext}`;
}

export function ensureEvenDimension(px: number, fallback = 640): number {
  const safe = Number.isFinite(px) && px >= 160 ? Math.floor(px) : fallback;
  return safe % 2 === 0 ? safe : safe - 1;
}

function pickMediaRecorderMime(format: RecordingFormat): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  const candidates =
    format === 'mp4'
      ? ['video/mp4;codecs=avc1.42E01E', 'video/mp4']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

/**
 * Consulta la API de soporte de `mediabunny` (`getFirstEncodableVideoCodec`) y el respaldo
 * `MediaRecorder` para reportar disponibilidad real de `.webm` (siempre) y `.mp4` (H.264 si el
 * navegador puede codificarlo) (`RF-AVZ-05`, `design.md` §5.14).
 */
export async function probeRecordingCapabilities(
  width = 800,
  height = 500,
  fps = 30,
): Promise<RecordingCapabilities> {
  const w = ensureEvenDimension(width, 800);
  const h = ensureEvenDimension(height, 500);
  const webCodecsAvailable = typeof VideoEncoder !== 'undefined';

  let webm: FormatSupportInfo = { supported: false, engine: null, codec: null };
  let mp4: FormatSupportInfo = { supported: false, engine: null, codec: null };

  if (webCodecsAvailable) {
    try {
      const webmCodec = await getFirstEncodableVideoCodec(['vp9', 'vp8'], {
        width: w,
        height: h,
        frameRate: fps,
        quality: RECORDING_QUALITY,
      });
      if (webmCodec) {
        webm = { supported: true, engine: 'mediabunny', codec: webmCodec };
      }
    } catch {
      // Continuar a respaldo MediaRecorder
    }

    try {
      const mp4Codec = await getFirstEncodableVideoCodec(['avc'], {
        width: w,
        height: h,
        frameRate: fps,
        quality: RECORDING_QUALITY,
      });
      if (mp4Codec) {
        mp4 = { supported: true, engine: 'mediabunny', codec: mp4Codec };
      }
    } catch {
      // Continuar a respaldo MediaRecorder
    }
  }

  if (!webm.supported) {
    const fallbackMime = pickMediaRecorderMime('webm');
    if (fallbackMime) {
      webm = { supported: true, engine: 'mediarecorder', codec: fallbackMime };
    }
  }

  if (!mp4.supported) {
    const fallbackMime = pickMediaRecorderMime('mp4');
    if (fallbackMime) {
      mp4 = { supported: true, engine: 'mediarecorder', codec: fallbackMime };
    }
  }

  return { webCodecsAvailable, webm, mp4 };
}

function createCompositeCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const width = ensureEvenDimension(sourceCanvas.clientWidth || sourceCanvas.width, 800);
  const height = ensureEvenDimension(sourceCanvas.clientHeight || sourceCanvas.height, 480);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function yieldToBrowser(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function recordWithMediabunny(
  options: RecordClipOptions,
  compositeCanvas: HTMLCanvasElement,
  codec: VideoCodec,
): Promise<RecordedClipResult> {
  const plan = computeRecordingFramePlan(options.tempo, {
    durationMode: options.durationMode,
    ...(options.reps !== undefined ? { reps: options.reps } : {}),
    ...(options.seconds !== undefined ? { seconds: options.seconds } : {}),
    fps: options.fps ?? 30,
    speed: options.speed ?? 1,
  });

  const target = new BufferTarget();
  const formatImpl =
    options.format === 'mp4'
      ? new Mp4OutputFormat({ fastStart: 'in-memory' })
      : new WebMOutputFormat();

  const output = new Output({ format: formatImpl, target });
  const source = new CanvasSource(compositeCanvas, {
    codec,
    quality: RECORDING_QUALITY,
    keyFrameInterval: 2,
  });

  output.addVideoTrack(source, { frameRate: plan.fps });
  await output.start();

  try {
    for (let i = 0; i < plan.totalFrames; i++) {
      if (options.signal?.aborted) {
        await output.cancel();
        throw new DOMException('Grabación cancelada por el usuario.', 'AbortError');
      }

      const videoTimeSec = i * plan.frameDurationSec;
      const clockTimeSec = videoTimeSec * plan.speed;
      const stepped = options.stepSceneToTime(clockTimeSec, i);
      if (!stepped) {
        throw new Error('No se pudo evaluar el cuadro 3D durante la grabación.');
      }

      renderCompositeFrameToCanvas({
        captureHandle: options.captureHandle,
        targetCanvas: compositeCanvas,
        frame: stepped.frame,
        title: options.title,
        ...(options.subtitle ? { subtitle: options.subtitle } : {}),
        counterText: stepped.counterText,
        ...(options.faultTitle ? { faultTitle: options.faultTitle } : {}),
        includeAngles: options.includeAngles,
      });

      await source.add(videoTimeSec, plan.frameDurationSec);

      options.onProgress?.({
        frameIndex: i + 1,
        totalFrames: plan.totalFrames,
        percent: Math.round(((i + 1) / plan.totalFrames) * 100),
      });

      // Ceder el hilo cada 4 cuadros para mantener fluido el indicador de progreso y permitir cancelar
      if (i % 4 === 3) {
        await yieldToBrowser();
      }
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
    throw new Error('El codificador devolvió un archivo de video vacío.');
  }

  const mimeType = await output
    .getMimeType()
    .catch(() => (options.format === 'mp4' ? 'video/mp4' : 'video/webm'));
  const blob = new Blob([buffer], { type: mimeType });
  const filename = buildRecordingFilename(options.exerciseId, options.avatarId, options.format);

  return {
    blob,
    filename,
    mimeType,
    format: options.format,
    engine: 'mediabunny',
    codec,
    bytes: blob.size,
    width: compositeCanvas.width,
    height: compositeCanvas.height,
    fps: plan.fps,
    totalFrames: plan.totalFrames,
    durationSec: plan.totalDurationSec,
  };
}

async function recordWithMediaRecorderFallback(
  options: RecordClipOptions,
  compositeCanvas: HTMLCanvasElement,
  mimeType: string,
): Promise<RecordedClipResult> {
  const plan = computeRecordingFramePlan(options.tempo, {
    durationMode: options.durationMode,
    ...(options.reps !== undefined ? { reps: options.reps } : {}),
    ...(options.seconds !== undefined ? { seconds: options.seconds } : {}),
    fps: options.fps ?? 30,
    speed: options.speed ?? 1,
  });

  const stream = compositeCanvas.captureStream(plan.fps);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2_500_000,
  });

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };
    recorder.onerror = () => {
      reject(new Error('Error durante la grabación con MediaRecorder.'));
    };
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start(100);
  const frameIntervalMs = Math.round(1000 / plan.fps);

  try {
    for (let i = 0; i < plan.totalFrames; i++) {
      if (options.signal?.aborted) {
        recorder.stop();
        throw new DOMException('Grabación cancelada por el usuario.', 'AbortError');
      }

      const clockTimeSec = i * plan.frameDurationSec * plan.speed;
      const stepped = options.stepSceneToTime(clockTimeSec, i);
      if (stepped) {
        renderCompositeFrameToCanvas({
          captureHandle: options.captureHandle,
          targetCanvas: compositeCanvas,
          frame: stepped.frame,
          title: options.title,
          ...(options.subtitle ? { subtitle: options.subtitle } : {}),
          counterText: stepped.counterText,
          ...(options.faultTitle ? { faultTitle: options.faultTitle } : {}),
          includeAngles: options.includeAngles,
        });
      }

      options.onProgress?.({
        frameIndex: i + 1,
        totalFrames: plan.totalFrames,
        percent: Math.round(((i + 1) / plan.totalFrames) * 100),
      });

      await new Promise<void>((r) => setTimeout(r, frameIntervalMs));
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  const blob = await donePromise;
  const filename = buildRecordingFilename(options.exerciseId, options.avatarId, options.format);
  return {
    blob,
    filename,
    mimeType,
    format: options.format,
    engine: 'mediarecorder',
    codec: mimeType,
    bytes: blob.size,
    width: compositeCanvas.width,
    height: compositeCanvas.height,
    fps: plan.fps,
    totalFrames: plan.totalFrames,
    durationSec: plan.totalDurationSec,
  };
}

/**
 * Graba un clip de video con superposiciones incrustadas (`RF-AVZ-05`, `design.md` §5.14):
 * - Motor primario: `mediabunny` (WebCodecs) cuadro a cuadro determinista.
 * - Respaldo automático: `MediaRecorder` si WebCodecs no soporta el formato solicitado.
 */
export async function recordStudioClip(options: RecordClipOptions): Promise<RecordedClipResult> {
  const compositeCanvas = createCompositeCanvas(options.captureHandle.gl.domElement);
  const caps = await probeRecordingCapabilities(
    compositeCanvas.width,
    compositeCanvas.height,
    options.fps ?? 30,
  );
  const info = options.format === 'mp4' ? caps.mp4 : caps.webm;

  if (!info.supported || !info.engine || !info.codec) {
    throw new Error(
      options.format === 'mp4'
        ? 'Este navegador no soporta codificación MP4 (H.264). Selecciona WebM.'
        : 'Este navegador no soporta grabación de video (ni WebCodecs ni MediaRecorder).',
    );
  }

  if (info.engine === 'mediabunny') {
    return recordWithMediabunny(options, compositeCanvas, info.codec as VideoCodec);
  }

  return recordWithMediaRecorderFallback(options, compositeCanvas, String(info.codec));
}

export function triggerBlobDownload(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return url;
}
