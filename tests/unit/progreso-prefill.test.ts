import { describe, expect, it } from 'vitest';
import { getLoad } from '@/data/plan';
import {
  buildCalendarRegisterUrl,
  buildSessionPrefill,
  parsePrefillQueryParams,
} from '@/features/progreso/prefill';

describe('progreso/prefill.ts (RF-CAL-08 / RF-CON-03)', () => {
  it('genera y valida parámetros URL de precarga del calendario', () => {
    const url = buildCalendarRegisterUrl(6, 'B', 'mie');
    expect(url).toBe('/progreso/nuevo?semana=6&ciclo=B&dia=mie');

    const params = new URL(url, 'http://localhost:4321').searchParams;
    expect(parsePrefillQueryParams(params)).toEqual({
      semana: 6,
      ciclo: 'B',
      dia: 'mie',
    });

    // Rechaza valores inválidos
    expect(parsePrefillQueryParams(new URLSearchParams('semana=13&ciclo=A&dia=lun'))).toBeNull();
    expect(parsePrefillQueryParams(new URLSearchParams('semana=1&ciclo=C&dia=lun'))).toBeNull();
    expect(parsePrefillQueryParams(new URLSearchParams('semana=1&ciclo=A&dia=dom'))).toBeNull();
  });

  it('precarga sesión de fuerza leyendo cargas de la fuente única cargas.ts y fecha desde fechaInicioPlan', () => {
    const res = buildSessionPrefill({
      semana: 5,
      ciclo: 'A',
      dia: 'lun',
      fechaInicioPlan: '2026-12-07',
    });

    expect(res.initialValues).toMatchObject({
      semanaNum: 5,
      fase: 2,
      ciclo: 'A',
      dia: 'lun',
      fecha: '2027-01-04',
      tipoSesion: 'Fuerza 1: Tren Inferior + Core',
      lugarAltitud: 'Casa • 3000 m',
    });
    expect(res.initialValues.detalle).toContain('Sentadilla Copa');
    expect(res.initialValues.detalle).not.toContain('[[');
    expect(res.initialValues.cargaPrincipal).toContain(getLoad('sentadilla_copa', 2));
    expect(res.initialValues.cargaPrincipal).toContain(getLoad('peso_muerto_rumano', 2));
  });

  it('precarga sesión de running en Costa (Semana B) con detalle semanal de Doc 03', () => {
    const res = buildSessionPrefill({
      semana: 6,
      ciclo: 'B',
      dia: 'mie',
      fechaInicioPlan: null,
    });

    expect(res.initialValues).toMatchObject({
      semanaNum: 6,
      fase: 2,
      ciclo: 'B',
      dia: 'mie',
      fecha: null,
      tipoSesion: 'Running 1 (Nivel del Mar)',
      lugarAltitud: 'Viaje Costa • 0 m',
    });
    expect(res.initialValues.detalle).toContain('Sem 6');
    expect(res.initialValues.detalle).toContain('Costa (0 m)');
    expect(res.initialValues.cargaPrincipal).toContain(getLoad('running_plano', 2));
  });

  it('precarga Viernes con las cargas de los 4 ejercicios aprobados en Puerta F0/F1', () => {
    const res = buildSessionPrefill({
      semana: 9,
      ciclo: 'A',
      dia: 'vie',
    });

    expect(res.initialValues.fase).toBe(3);
    expect(res.initialValues.cargaPrincipal).toContain(getLoad('peso_muerto_rumano_mancuernas', 3));
    expect(res.initialValues.cargaPrincipal).toContain(getLoad('remo_barra_supino', 3));
  });
});
