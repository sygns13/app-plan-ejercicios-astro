import { describe, expect, it } from 'vitest';
import {
  calculateCurrentPlanWeek,
  getDateForPlanSession,
  getMondayIso,
  getSuggestedCycleForWeek,
} from '@/features/calendario/week';

describe('calendario/week.ts (design §6.1 / RF-CAL-03)', () => {
  it('obtiene el lunes de cualquier día de la semana (lunes a domingo)', () => {
    // 2026-12-07 es lunes; 2026-12-13 es domingo
    expect(getMondayIso('2026-12-07')).toBe('2026-12-07');
    expect(getMondayIso('2026-12-08')).toBe('2026-12-07');
    expect(getMondayIso('2026-12-10')).toBe('2026-12-07');
    expect(getMondayIso('2026-12-13')).toBe('2026-12-07');
    expect(getMondayIso('2026-12-14')).toBe('2026-12-14');
    expect(getMondayIso('fecha-invalida')).toBeNull();
  });

  it('sin fechaInicioPlan devuelve semana 1, fase 1, ciclo A y isPersonalized=false', () => {
    const res = calculateCurrentPlanWeek(
      { fechaInicioPlan: null, fechaPrimerViaje: null },
      '2027-02-01',
    );
    expect(res).toEqual({
      week: 1,
      phase: 1,
      suggestedCycle: 'A',
      isPersonalized: false,
    });
  });

  it('calcula semana actual y fase derivada haciendo clamp a [1, 12]', () => {
    const profile = {
      fechaInicioPlan: '2026-12-09', // miércoles de la semana del lunes 2026-12-07
      fechaPrimerViaje: null,
    };

    // Antes del inicio → clamp a 1
    expect(calculateCurrentPlanWeek(profile, '2026-11-30')).toEqual({
      week: 1,
      phase: 1,
      suggestedCycle: 'A',
      isPersonalized: true,
    });

    // Semana 1 (lunes 2026-12-07 .. domingo 2026-12-13)
    expect(calculateCurrentPlanWeek(profile, '2026-12-07').week).toBe(1);
    expect(calculateCurrentPlanWeek(profile, '2026-12-13').week).toBe(1);

    // Semana 2 (lunes 2026-12-14)
    expect(calculateCurrentPlanWeek(profile, '2026-12-14')).toMatchObject({
      week: 2,
      phase: 1,
      suggestedCycle: 'A',
    });

    // Semana 5 (lunes 2027-01-04) → Fase 2
    expect(calculateCurrentPlanWeek(profile, '2027-01-06')).toMatchObject({
      week: 5,
      phase: 2,
      suggestedCycle: 'A',
    });

    // Semana 9 (lunes 2027-02-01) → Fase 3
    expect(calculateCurrentPlanWeek(profile, '2027-02-03')).toMatchObject({
      week: 9,
      phase: 3,
      suggestedCycle: 'A',
    });

    // Después de semana 12 → clamp a 12
    expect(calculateCurrentPlanWeek(profile, '2027-05-01')).toMatchObject({
      week: 12,
      phase: 3,
      suggestedCycle: 'A',
    });
  });

  it('alterna A/B según fechaPrimerViaje: d < 0 → A; d >= 0 par → B; impar → A', () => {
    const profile = {
      fechaInicioPlan: '2026-12-07', // lunes Sem 1
      fechaPrimerViaje: '2027-01-13', // miércoles de Sem 6 (lunes 2027-01-11)
    };

    // Sem 1–5 (antes del primer viaje): A
    expect(getSuggestedCycleForWeek(1, profile)).toBe('A');
    expect(getSuggestedCycleForWeek(4, profile)).toBe('A');
    expect(getSuggestedCycleForWeek(5, profile)).toBe('A');

    // Sem 6 (d = 0, par): B
    expect(getSuggestedCycleForWeek(6, profile)).toBe('B');
    // Sem 7 (d = 1, impar): A
    expect(getSuggestedCycleForWeek(7, profile)).toBe('A');
    // Sem 8 (d = 2, par): B
    expect(getSuggestedCycleForWeek(8, profile)).toBe('B');
    // Sem 9 (d = 3, impar): A
    expect(getSuggestedCycleForWeek(9, profile)).toBe('A');
    // Sem 10 (d = 4, par): B
    expect(getSuggestedCycleForWeek(10, profile)).toBe('B');
    // Sem 11 (d = 5, impar): A
    expect(getSuggestedCycleForWeek(11, profile)).toBe('A');
    // Sem 12 (d = 6, par): B
    expect(getSuggestedCycleForWeek(12, profile)).toBe('B');

    // En la fecha del primer viaje (Sem 6), calculateCurrentPlanWeek devuelve Sem 6 + B
    expect(calculateCurrentPlanWeek(profile, '2027-01-13')).toEqual({
      week: 6,
      phase: 2,
      suggestedCycle: 'B',
      isPersonalized: true,
    });
  });

  it('calcula la fecha exacta de una sesión a partir de fechaInicioPlan', () => {
    expect(getDateForPlanSession('2026-12-09', 1, 'lun')).toBe('2026-12-07');
    expect(getDateForPlanSession('2026-12-09', 1, 'mie')).toBe('2026-12-09');
    expect(getDateForPlanSession('2026-12-09', 1, 'sab')).toBe('2026-12-12');
    expect(getDateForPlanSession('2026-12-09', 6, 'mie')).toBe('2027-01-13');
    expect(getDateForPlanSession(null, 1, 'lun')).toBeNull();
  });
});
