import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CSV_HEADERS,
  CSV_MAX_BYTES,
  CSV_MAX_ROWS,
  CSV_UTF8_BOM,
  parseRegistrosCsv,
  serializeRegistrosCsv,
} from '@/features/progreso/csv';
import type { RegistroInput } from '@/features/progreso/registroSchema';

describe('progreso/csv.ts (RF-REG-04, RF-REG-05, RF-REG-06)', () => {
  it('importa sin errores el archivo legacy 06_registro_progreso.csv (18 filas)', () => {
    const legacyPath = resolve(import.meta.dirname, '../../../06_registro_progreso.csv');
    const legacyContent = readFileSync(legacyPath, 'utf-8');

    const result = parseRegistrosCsv(legacyContent);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.totalRows).toBe(18);
    expect(result.validRows).toBe(18);

    // Fila 1: Lunes Sem 1 Fase 1
    expect(result.rows[0]?.data).toEqual({
      semanaNum: 1,
      fase: 1,
      ciclo: 'A',
      fecha: null,
      dia: 'lun',
      tipoSesion: 'Fuerza 1 - Pierna y Core',
      lugarAltitud: 'Casa (3000m)',
      duracionMin: 50,
      rpe: 7,
      pesoCorporalKg: 78,
      cinturaCm: null,
      detalle: 'Sentadilla Copa / RDL / Zancadas / Puente / Gemelos / Rodillo',
      cargaPrincipal: 'Ref: Copa 10-12kg | RDL 20-25kg | Zanc 5kg c/u',
      dolorArticular: 0,
      notas: 'Inicio del plan - ajustar peso a RPE 7',
    });

    // Fila 7 (índice 6, línea 8 del legacy): Domingo Descanso Total con duracionMin = 0 y coma extra vacía normalizada
    expect(result.rows[6]?.data).toMatchObject({
      semanaNum: 1,
      fase: 1,
      ciclo: 'A',
      dia: 'dom',
      tipoSesion: 'Descanso Total',
      duracionMin: 0,
      rpe: null,
      detalle: 'Sueno y recuperacion',
      dolorArticular: 0,
    });

    // Fila 15 (índice 14): Semana 6 Fase 2 Semana B Costa Miercoles
    expect(result.rows[14]?.data).toMatchObject({
      semanaNum: 6,
      fase: 2,
      ciclo: 'B',
      dia: 'mie',
      tipoSesion: 'Running 1 - Costa',
      lugarAltitud: 'Costa (0m)',
    });

    // Fila 18 (índice 17): Semana 11 Fase 3 Sabado Montaña
    expect(result.rows[17]?.data).toMatchObject({
      semanaNum: 11,
      fase: 3,
      ciclo: 'A',
      dia: 'sab',
      tipoSesion: 'Running 2 - META MONTANA',
      duracionMin: 70,
      rpe: 8,
    });
  });

  it('exportar → importar produce datos idénticos (ida y vuelta RFC 4180 + BOM + literales legacy)', () => {
    const sample: RegistroInput[] = [
      {
        semanaNum: 1,
        fase: 1,
        ciclo: 'A',
        fecha: '2026-12-09',
        dia: 'mie',
        tipoSesion: 'Running 1 - CaCo',
        lugarAltitud: 'Calle Sierra (3000m)',
        duracionMin: 24,
        rpe: 6.5,
        pesoCorporalKg: 77.45,
        cinturaCm: 84.5,
        detalle: '6x(2m trote, 2m caminar) con "buena cadencia"',
        cargaPrincipal: null,
        dolorArticular: 1,
        notas: 'Línea 1: buenas sensaciones\nLínea 2: viento frío, hidratación OK',
      },
      {
        semanaNum: 6,
        fase: 2,
        ciclo: 'B',
        fecha: null,
        dia: 'sab',
        tipoSesion: 'Running 2 - Montaña Base',
        lugarAltitud: 'Montaña (3000m+)',
        duracionMin: 45,
        rpe: 7.5,
        pesoCorporalKg: null,
        cinturaCm: null,
        detalle: null,
        cargaPrincipal: 'Ref: Copa 14-16kg | RDL 26-34kg',
        dolorArticular: 0,
        notas: null,
      },
      {
        semanaNum: 12,
        fase: 3,
        ciclo: 'B',
        fecha: '2027-02-28',
        dia: 'dom',
        tipoSesion: 'Descanso Total',
        lugarAltitud: 'Casa (3000m)',
        duracionMin: 0,
        rpe: null,
        pesoCorporalKg: 75,
        cinturaCm: 81,
        detalle: 'Cierre de ciclo',
        cargaPrincipal: null,
        dolorArticular: 0,
        notas: 'Listo para evaluación',
      },
    ];

    const exported = serializeRegistrosCsv(sample);

    // Verifica UTF-8 BOM, cabecera exacta y literales legacy sin tilde
    expect(exported.startsWith(CSV_UTF8_BOM)).toBe(true);
    const firstLine = exported.slice(1).split('\r\n')[0];
    expect(firstLine).toBe(CSV_HEADERS.join(','));
    expect(exported).toContain(',Fase 1,Semana A (Sierra),2026-12-09,Miercoles,');
    expect(exported).toContain(',Fase 2,Semana B (Viaje Costa),,Sabado,');
    expect(exported).toContain(',Fase 3,Semana B (Viaje Costa),2027-02-28,Domingo,');

    const reimported = parseRegistrosCsv(exported);
    expect(reimported.ok).toBe(true);
    expect(reimported.errors).toEqual([]);
    expect(reimported.rows.map((r) => r.data)).toEqual(sample);
  });

  it('rechaza cabeceras inválidas, rangos fuera de límite, fases incoherentes y límites de tamaño/filas', () => {
    // Cabecera incorrecta
    const badHeader = parseRegistrosCsv('Semana,Fase\n1,Fase 1\n');
    expect(badHeader.ok).toBe(false);
    expect(badHeader.errors[0]?.message).toContain('cabecera CSV');

    // Incoherencia Semana 5 con Fase 1 + RPE fuera de rango + dolor 15
    const badRows = [
      CSV_HEADERS.join(','),
      '5,Fase 1,Semana A (Sierra),2027-01-05,Lunes,Fuerza 1,Casa,50,11.5,20,30,Detalle,,15,',
    ].join('\n');
    const badResult = parseRegistrosCsv(badRows);
    expect(badResult.ok).toBe(false);
    expect(badResult.validRows).toBe(0);
    expect(badResult.errors.length).toBeGreaterThanOrEqual(4);
    expect(badResult.errors.every((e) => e.rowNumber === 2)).toBe(true);

    // Límite de 1 MB
    const oversize = parseRegistrosCsv(CSV_HEADERS.join(',') + '\n', CSV_MAX_BYTES + 1);
    expect(oversize.ok).toBe(false);
    expect(oversize.errors[0]?.message).toContain('1 MB');

    // Límite de 2000 filas
    const validLine = '1,Fase 1,Semana A (Sierra),,Lunes,Fuerza 1,Casa,50,7,,,,,0,';
    const tooManyRows = [CSV_HEADERS.join(','), ...Array(CSV_MAX_ROWS + 1).fill(validLine)].join(
      '\n',
    );
    const limitResult = parseRegistrosCsv(tooManyRows);
    expect(limitResult.ok).toBe(false);
    expect(limitResult.errors[0]?.message).toContain('2000');

    // Comillas sin cerrar
    const unclosed = parseRegistrosCsv(`${CSV_HEADERS.join(',')}\n1,Fase 1,"sin cerrar`);
    expect(unclosed.ok).toBe(false);
    expect(unclosed.errors[0]?.message).toContain('comillas sin cerrar');

    // Fila con 16 columnas reales (no el caso legacy de 4 vacías en 8..11) se rechaza
    const extraCol = parseRegistrosCsv(
      `${CSV_HEADERS.join(',')}\n1,Fase 1,Semana A (Sierra),,Lunes,Fuerza 1,Casa,50,7,78,85,Detalle,Carga,0,Nota,ColumnaExtra`,
    );
    expect(extraCol.ok).toBe(false);
    expect(extraCol.errors[0]?.message).toContain('15 columnas');
  });
});
