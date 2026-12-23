import type { RepCounterEvent } from './repCounter';

export type AudioFeedbackMode = 'voz' | 'pitido' | 'silencio';

/**
 * Cadena exacta de prioridad de idiomas en español (`RF-AVZ-03`):
 * `es-PE → es-419 → es-US → es-MX → es-ES → cualquier es`.
 */
export const VOICE_LANG_PRIORITY = ['es-PE', 'es-419', 'es-US', 'es-MX', 'es-ES'] as const;

export interface SpeechVoiceLike {
  lang: string;
  name: string;
  default?: boolean;
}

export interface SpeechSynthLike {
  speaking: boolean;
  pending?: boolean;
  getVoices: () => readonly SpeechVoiceLike[];
  speak: (utterance: SpeechSynthesisUtterance) => void;
  cancel: () => void;
}

function normalizeLangTag(lang: string): string {
  return lang.trim().replace(/_/g, '-').toLowerCase();
}

/**
 * Selecciona la mejor voz en español disponible respetando estrictamente
 * la prioridad `es-PE → es-419 → es-US → es-MX → es-ES → cualquier es` (`RF-AVZ-03`).
 */
export function selectSpanishVoice<T extends SpeechVoiceLike>(voices: readonly T[]): T | null {
  if (voices.length === 0) return null;

  for (const preferred of VOICE_LANG_PRIORITY) {
    const prefNorm = normalizeLangTag(preferred);
    const exact = voices.find((v) => normalizeLangTag(v.lang) === prefNorm);
    if (exact) return exact;
  }

  const anySpanish = voices.find((v) => {
    const norm = normalizeLangTag(v.lang);
    return norm === 'es' || norm.startsWith('es-');
  });
  return anySpanish ?? null;
}

export type BeepToneKind =
  | 'eccentric'
  | 'pause'
  | 'concentric'
  | 'rep'
  | 'set'
  | 'countdown'
  | 'metronomeLeft'
  | 'metronomeRight';

const BEEP_PROFILES: Record<BeepToneKind, { freqHz: number; durationSec: number; gain: number }> = {
  eccentric: { freqHz: 440, durationSec: 0.07, gain: 0.12 },
  pause: { freqHz: 554, durationSec: 0.06, gain: 0.11 },
  concentric: { freqHz: 659, durationSec: 0.08, gain: 0.14 },
  rep: { freqHz: 784, durationSec: 0.1, gain: 0.16 },
  set: { freqHz: 880, durationSec: 0.18, gain: 0.18 },
  countdown: { freqHz: 698, durationSec: 0.075, gain: 0.15 },
  metronomeLeft: { freqHz: 920, durationSec: 0.028, gain: 0.15 },
  metronomeRight: { freqHz: 720, durationSec: 0.028, gain: 0.13 },
};

export interface VoiceCoachOptions {
  mode?: AudioFeedbackMode;
  metronomeEnabled?: boolean;
  speed?: number;
  synth?: SpeechSynthLike | null;
  nowFn?: () => number;
}

/**
 * Motor de guía auditiva del Estudio 3D (`RF-AVZ-03`, `design.md` §5.12):
 * - Web Speech API con selección prioritaria de voz en español y cola de 1 sin solapamiento a 1.5×.
 * - Pitidos sintetizados con WebAudio (sin archivos externos, `RNF-14`).
 * - Metrónomo opcional de cadencia para running.
 */
export class VoiceCoach {
  private mode: AudioFeedbackMode;
  private metronomeEnabled: boolean;
  private speed: number;
  private synth: SpeechSynthLike | null;
  private nowFn: () => number;
  private audioCtx: AudioContext | null = null;
  private lastSpokenAtMs = -Infinity;
  private spokenLog: string[] = [];

  constructor(options: VoiceCoachOptions = {}) {
    this.mode = options.mode ?? 'voz';
    this.metronomeEnabled = Boolean(options.metronomeEnabled);
    this.speed = options.speed ?? 1;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.synth =
      options.synth !== undefined
        ? options.synth
        : typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : null;
  }

  setMode(mode: AudioFeedbackMode): void {
    this.mode = mode;
    if (mode === 'silencio') {
      this.stopAll();
    }
  }

  getMode(): AudioFeedbackMode {
    return this.mode;
  }

  setMetronomeEnabled(enabled: boolean): void {
    this.metronomeEnabled = enabled;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  stopAll(): void {
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // Ignorar en entornos sin síntesis activa
      }
    }
  }

  dispose(): void {
    this.stopAll();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  getSpokenHistory(): readonly string[] {
    return this.spokenLog;
  }

  /**
   * Habla una indicación evitando estrictamente solapamientos a 1.5× (`RF-AVZ-03`, `design.md` §5.12):
   * si el sintetizador ya está hablando (o en ventana mínima de enfriamiento), descarta el cue
   * secundario para que la voz nunca se acumule ni se pise.
   */
  speak(text: string, priority: 'normal' | 'high' = 'normal'): boolean {
    const clean = text.trim();
    if (!clean || this.mode !== 'voz' || !this.synth) return false;
    if (typeof SpeechSynthesisUtterance === 'undefined') {
      // Entorno Node/test sin constructor DOM: respetar política anti-solapamiento para pruebas
      const now = this.nowFn();
      const minGapMs = this.speed >= 1.5 ? 700 : 500;
      if (this.synth.speaking) return false;
      if (priority === 'normal' && now - this.lastSpokenAtMs < minGapMs) return false;
      this.lastSpokenAtMs = now;
      this.spokenLog.push(clean);
      return true;
    }

    const now = this.nowFn();
    const minGapMs = this.speed >= 1.5 ? 700 : 500;

    if (this.synth.speaking || this.synth.pending) {
      // Cola de 1 mensaje: si está ocupado, descartar el siguiente (design.md §5.12)
      return false;
    }
    if (priority === 'normal' && now - this.lastSpokenAtMs < minGapMs) {
      return false;
    }

    const utterance = new SpeechSynthesisUtterance(clean);
    const chosen = selectSpanishVoice(this.synth.getVoices());
    if (chosen) {
      utterance.voice = chosen as SpeechSynthesisVoice;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = 'es-PE';
    }
    utterance.rate = this.speed >= 1.5 ? 1.18 : 1.0;
    utterance.pitch = 1.0;

    try {
      this.synth.speak(utterance);
      this.lastSpokenAtMs = now;
      this.spokenLog.push(clean);
      return true;
    } catch {
      return false;
    }
  }

  playBeep(kind: BeepToneKind): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }

      const profile = BEEP_PROFILES[kind];
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = kind.startsWith('metronome') ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(profile.freqHz, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(profile.gain, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + profile.durationSec);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + profile.durationSec + 0.01);
      return true;
    } catch {
      return false;
    }
  }

  handleEvents(events: readonly RepCounterEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'stepBeat') {
        if (this.metronomeEnabled && this.mode !== 'silencio') {
          this.playBeep(ev.foot === 'left' ? 'metronomeLeft' : 'metronomeRight');
        }
        continue;
      }

      if (this.mode === 'silencio') continue;

      if (this.mode === 'pitido') {
        switch (ev.kind) {
          case 'tempoCue':
            this.playBeep(
              ev.event === 'eccentricEnd'
                ? 'pause'
                : ev.event === 'concentricStart'
                  ? 'concentric'
                  : 'eccentric',
            );
            break;
          case 'repComplete':
            this.playBeep('rep');
            break;
          case 'setComplete':
          case 'workoutComplete':
            this.playBeep('set');
            break;
          case 'holdTick':
            this.playBeep('countdown');
            break;
        }
        continue;
      }

      // Modo voz (Web Speech API)
      switch (ev.kind) {
        case 'workoutComplete':
          this.speak(`¡Excelente! Completaste las ${ev.totalSets} series.`, 'high');
          break;
        case 'setComplete':
          this.speak(`Serie ${ev.completedSet} de ${ev.totalSets} completada.`, 'high');
          break;
        case 'repComplete':
          this.speak(`Repetición ${ev.rep}`, 'high');
          break;
        case 'holdTick':
          this.speak(
            ev.secondsLeft <= 5 ? `${ev.secondsLeft}` : `${ev.secondsLeft} segundos`,
            'high',
          );
          break;
        case 'tempoCue':
          this.speak(ev.text, 'normal');
          break;
      }
    }
  }
}
