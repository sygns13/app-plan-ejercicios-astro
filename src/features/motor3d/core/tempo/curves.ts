import type { EaseCurve } from '../types';
import { clampScalar } from '../skeleton/conventions';

export function applyEase(curve: EaseCurve | undefined, t: number): number {
  const u = clampScalar(t, 0, 1);
  switch (curve) {
    case 'smooth':
      return u * u * (3 - 2 * u);
    case 'easeIn':
      return u * u;
    case 'easeOut':
      return 1 - (1 - u) * (1 - u);
    case 'linear':
    default:
      return u;
  }
}

export function positiveMod(value: number, period: number): number {
  if (period <= 0) return 0;
  return ((value % period) + period) % period;
}

/**
 * Onda respiratoria continua en [0, 1]:
 * 0 al iniciar el mantenimiento, 1 en el pico de inspiración, 0 al completar el período.
 */
export function breathWave(elapsedSec: number, breathPeriodSec: number): number {
  if (breathPeriodSec <= 0 || elapsedSec <= 0) return 0;
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * elapsedSec) / breathPeriodSec);
}
