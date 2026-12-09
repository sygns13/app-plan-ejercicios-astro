import { describe, expect, it } from 'vitest';
import {
  DELOAD_BOXES,
  DELOAD_BY_WEEK,
  EXERCISE_CATALOG,
  EXERCISE_IDS,
  LOADS_BY_EXERCISE,
  MACRO_CARDS,
  PERUVIAN_MENU_ROWS,
  PHASE_LIST,
  PHASE_META,
  RUNNING_WEEKS,
  SESSION_DAY_IDS,
  SUPPLEMENT_BOXES,
  WEEKS,
  WEEK_NUMBERS,
  formatLoadRange,
  getExerciseUrl,
  getLoad,
  getPhaseForWeek,
  getRunningWeek,
  getSesiones,
  isDeloadWeek,
  isExerciseId,
} from '@/data/plan';

describe('data/plan — integridad de fuentes únicas (T2.1)', () => {
  it('define exactamente los 38 ejercicios canónicos en orden 1..38 sin duplicados', () => {
    expect(EXERCISE_IDS).toHaveLength(38);
    expect(EXERCISE_CATALOG).toHaveLength(38);
    expect(new Set(EXERCISE_IDS).size).toBe(38);

    EXERCISE_CATALOG.forEach((item, idx) => {
      expect(item.order).toBe(idx + 1);
      expect(item.id).toBe(EXERCISE_IDS[idx]);
      expect(isExerciseId(item.id)).toBe(true);
      expect(getExerciseUrl(item.id)).toBe(`/ejercicios/${item.id}`);
    });

    expect(isExerciseId('ejercicio_inexistente')).toBe(false);
  });

  it('cargas.ts cubre los 38 ejercicios en fases 1, 2 y 3 respetando acuerdos Puerta F0/F1', () => {
    for (const id of EXERCISE_IDS) {
      expect(getLoad(id, 1).length).toBeGreaterThan(0);
      expect(getLoad(id, 2).length).toBeGreaterThan(0);
      expect(getLoad(id, 3).length).toBeGreaterThan(0);
    }

    // Acuerdo Puerta F0: elevacion_talones numérico
    expect(LOADS_BY_EXERCISE.elevacion_talones).toEqual({
      1: '0-4 kg',
      2: '5-8 kg',
      3: '8-12 kg',
    });

    // Acuerdo Puerta F1: remo_barra_supino propio
    expect(LOADS_BY_EXERCISE.remo_barra_supino).toEqual({
      1: '16-20 kg total',
      2: '26-36 kg total',
      3: '26-36 kg total',
    });

    // Formateo de rangos
    expect(formatLoadRange('sentadilla_copa', 1, 3)).toBe('10-12 kg → 16-20+ kg');
    expect(formatLoadRange('peso_muerto_rumano', 1, 3, { compactUnit: 'suffix' })).toBe(
      '20-25 kg → 32-45 kg total',
    );
    expect(formatLoadRange('curl_barra_z', 1, 3, { compactUnit: 'full' })).toBe(
      '12-16 → 20-26 kg total',
    );
    expect(formatLoadRange('plancha_frontal', 1, 3)).toBe('Peso corporal');
  });

  it('semanas.ts deriva fases 1–3 y marca semanas 4, 8 y 12 como deload', () => {
    expect(WEEKS).toHaveLength(12);
    expect(PHASE_LIST).toHaveLength(3);

    for (const week of WEEK_NUMBERS) {
      const expectedPhase = week <= 4 ? 1 : week <= 8 ? 2 : 3;
      expect(getPhaseForWeek(week)).toBe(expectedPhase);
      expect(isDeloadWeek(week)).toBe(week === 4 || week === 8 || week === 12);
    }

    expect(Object.keys(DELOAD_BY_WEEK).map(Number)).toEqual([4, 8, 12]);
  });

  it('sesiones.ts genera 6 tarjetas (lun–sab) para cada combinación semana × A/B', () => {
    for (const week of WEEK_NUMBERS) {
      for (const cycle of ['A', 'B'] as const) {
        const sesiones = getSesiones(week, cycle);
        expect(sesiones).toHaveLength(6);
        expect(sesiones.map((s) => s.id)).toEqual(SESSION_DAY_IDS);

        const mie = sesiones.find((s) => s.id === 'mie')!;
        const jue = sesiones.find((s) => s.id === 'jue')!;
        if (cycle === 'B') {
          expect(mie.type).toBe('coast-day');
          expect(jue.type).toBe('coast-day');
        } else {
          expect(mie.type).toBe('run-day');
          expect(jue.type).toBe('rest-day');
        }
      }
    }

    // Viernes enlaza los 4 ejercicios nuevos + plancha_frontal
    const f1A = getSesiones(1, 'A');
    const vie = f1A.find((s) => s.id === 'vie')!;
    const vieText = vie.items.join(' ');
    expect(vieText).toContain('[[peso_muerto_rumano_mancuernas|');
    expect(vieText).toContain('[[split_squat|');
    expect(vieText).toContain('[[remo_barra_supino|');
    expect(vieText).toContain('[[curl_martillo|');
    expect(vieText).toContain('[[plancha_frontal|');

    // Jueves Sem B Fase 1 enlaza gato_camello y sentadilla_aire
    const f1B = getSesiones(1, 'B');
    const jueB = f1B.find((s) => s.id === 'jue')!;
    expect(jueB.items.join(' ')).toContain('[[gato_camello|');
    expect(jueB.items.join(' ')).toContain('[[sentadilla_aire|');

    // PHASE_META tiene textos literales no vacíos
    expect(PHASE_META[1].summary).toContain('Fase 1 (Sem 1-4)');
    expect(PHASE_META[2].summary).toContain('Fase 2 (Sem 5-8)');
    expect(PHASE_META[3].summary).toContain('Fase 3 (Sem 9-12)');
  });

  it('running.ts cubre 12 semanas y nutricion.ts incluye 8 filas (con Domingo)', () => {
    expect(RUNNING_WEEKS).toHaveLength(12);
    expect(getRunningWeek(11).saturday).toContain('+400 m D+');

    expect(MACRO_CARDS).toHaveLength(4);
    expect(PERUVIAN_MENU_ROWS).toHaveLength(8);
    expect(PERUVIAN_MENU_ROWS[7]?.dayLabel).toBe('Domingo');
    expect(SUPPLEMENT_BOXES).toHaveLength(2);
    expect(DELOAD_BOXES).toHaveLength(2);
  });
});
