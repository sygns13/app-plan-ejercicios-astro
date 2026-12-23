import { AdaptiveDpr, PerformanceMonitor, type PerformanceMonitorApi } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

export type QualityTier = 'high' | 'medium' | 'low';

export interface FpsStats {
  currentFps: number;
  avgFps: number;
  minFps: number;
  samples: number;
}

export interface QualitySettings {
  tier: QualityTier;
  shadowMapSize: 2048 | 1024;
  contactShadowsEnabled: boolean;
}

const DEFAULT_QUALITY: QualitySettings = {
  tier: 'high',
  shadowMapSize: 2048,
  contactShadowsEnabled: true,
};

const QualityContext = createContext<QualitySettings>(DEFAULT_QUALITY);

export function useQualitySettings(): QualitySettings {
  return useContext(QualityContext);
}

export interface QualityProps {
  /** Si el bucle de animación está reproduciéndose activamente (para medir FPS reales). */
  isPlaying?: boolean;
  /** Callback para ajustar el DPR dinámico del `<Canvas>` contenedor ([1, 2] en escritorio). */
  onDprChange?: (nextDpr: number) => void;
  /** Ref opcional donde se escribe continuamente la telemetría de FPS sin re-renderizar React. */
  fpsStatsRef?: RefObject<FpsStats>;
  /** Callback opcional invocado a baja frecuencia (~2 Hz) con las estadísticas de FPS. */
  onFpsUpdate?: (stats: FpsStats) => void;
  children: ReactNode;
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768;
}

function FpsSampler({
  isPlaying,
  fpsStatsRef,
  onFpsUpdate,
}: {
  isPlaying: boolean;
  fpsStatsRef?: RefObject<FpsStats>;
  onFpsUpdate?: (stats: FpsStats) => void;
}) {
  const frameDeltasRef = useRef<number[]>([]);
  const notifyElapsedRef = useRef(0);

  useFrame((_state, delta) => {
    if (!isPlaying || delta <= 0.0005 || delta > 0.25) {
      return;
    }

    const buffer = frameDeltasRef.current;
    buffer.push(delta);
    if (buffer.length > 120) {
      buffer.shift();
    }

    let sumDelta = 0;
    let maxDelta = 0;
    for (let i = 0; i < buffer.length; i++) {
      const d = buffer[i]!;
      sumDelta += d;
      if (d > maxDelta) maxDelta = d;
    }

    const currentFps = Math.round((1 / delta) * 10) / 10;
    const avgFps = sumDelta > 0 ? Math.round((buffer.length / sumDelta) * 10) / 10 : currentFps;
    const minFps = maxDelta > 0 ? Math.round((1 / maxDelta) * 10) / 10 : currentFps;

    const stats: FpsStats = {
      currentFps,
      avgFps,
      minFps,
      samples: buffer.length,
    };

    if (fpsStatsRef) {
      fpsStatsRef.current = stats;
    }

    if (onFpsUpdate) {
      notifyElapsedRef.current += delta;
      if (notifyElapsedRef.current >= 0.5) {
        notifyElapsedRef.current = 0;
        onFpsUpdate(stats);
      }
    }
  });

  return null;
}

/**
 * Gestor de calidad adaptativa del Estudio 3D (`design.md` §5.16, `RNF-01`).
 * Degrada DPR (1.0–2.0) y sombras (2048 escritorio / 1024 móvil o caída de FPS)
 * para sostener ≥ 55 fps en escritorio y ≥ 30 fps en móvil.
 */
export function Quality({
  isPlaying = true,
  onDprChange,
  fpsStatsRef,
  onFpsUpdate,
  children,
}: QualityProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileViewport());
  const [tier, setTier] = useState<QualityTier>(() => (detectMobileViewport() ? 'medium' : 'high'));

  useEffect(() => {
    const handleResize = () => {
      const mobile = detectMobileViewport();
      setIsMobile(mobile);
      setTier((prev) => {
        if (mobile && prev === 'high') return 'medium';
        return prev;
      });
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const maxDpr = useMemo(() => {
    if (typeof window === 'undefined') return 2;
    const nativeDpr = window.devicePixelRatio || 1;
    return Math.min(2, Math.max(1, isMobile ? Math.min(1.5, nativeDpr) : nativeDpr));
  }, [isMobile]);

  const handlePerfChange = (api: PerformanceMonitorApi) => {
    const nextDpr = Number((1 + (maxDpr - 1) * api.factor).toFixed(2));
    onDprChange?.(nextDpr);
    if (api.factor < 0.35) {
      setTier('low');
    } else if (api.factor < 0.7 || isMobile) {
      setTier('medium');
    } else {
      setTier('high');
    }
  };

  const handleFallback = () => {
    setTier('low');
    onDprChange?.(1);
  };

  const settings = useMemo<QualitySettings>(
    () => ({
      tier,
      shadowMapSize: tier === 'high' && !isMobile ? 2048 : 1024,
      contactShadowsEnabled: tier !== 'low',
    }),
    [tier, isMobile],
  );

  return (
    <QualityContext.Provider value={settings}>
      <PerformanceMonitor onChange={handlePerfChange} onFallback={handleFallback} flipflops={3}>
        <AdaptiveDpr pixelated={false} />
        <FpsSampler
          isPlaying={isPlaying}
          {...(fpsStatsRef ? { fpsStatsRef } : {})}
          {...(onFpsUpdate ? { onFpsUpdate } : {})}
        />
        {children}
      </PerformanceMonitor>
    </QualityContext.Provider>
  );
}
