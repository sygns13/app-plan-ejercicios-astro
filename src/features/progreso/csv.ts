import type { CicloTipo, DiaRegistro } from '@/lib/db/schema/dominio';
import { registroInputSchema, type RegistroInput } from './registroSchema';

export const CSV_MAX_BYTES = 1_048_576; // 1 MB (RF-REG-05)
export const CSV_MAX_ROWS = 2000; // 2000 filas (RF-REG-05)

export const CSV_UTF8_BOM = '\uFEFF';

export const CSV_HEADERS = [
  'Semana',
  'Fase',
  'Ciclo_Ubicacion',
  'Fecha',
  'Dia',
  'Tipo_Sesion',
  'Lugar_Altitud',
  'Duracion_min',
  'RPE_1_10',
  'Peso_Corporal_kg',
  'Cintura_cm',
  'Detalle_Ejercicios_o_Running',
  'Carga_Principal_kg',
  'Dolor_Articular_0_10',
  'Notas_y_Sensaciones',
] as const;

export const FASE_TO_CSV: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Fase 1',
  2: 'Fase 2',
  3: 'Fase 3',
};

export const CSV_TO_FASE: Readonly<Record<string, 1 | 2 | 3>> = {
  'Fase 1': 1,
  'Fase 2': 2,
  'Fase 3': 3,
};

export const CICLO_TO_CSV: Readonly<Record<CicloTipo, string>> = {
  A: 'Semana A (Sierra)',
  B: 'Semana B (Viaje Costa)',
};

export const CSV_TO_CICLO: Readonly<Record<string, CicloTipo>> = {
  'Semana A (Sierra)': 'A',
  'Semana B (Viaje Costa)': 'B',
};

export const DIA_TO_CSV: Readonly<Record<DiaRegistro, string>> = {
  lun: 'Lunes',
  mar: 'Martes',
  mie: 'Miercoles',
  jue: 'Jueves',
  vie: 'Viernes',
  sab: 'Sabado',
  dom: 'Domingo',
};

const CSV_TO_DIA: Readonly<Record<string, DiaRegistro>> = {
  Lunes: 'lun',
  Martes: 'mar',
  Miercoles: 'mie',
  Miércoles: 'mie',
  Jueves: 'jue',
  Viernes: 'vie',
  Sabado: 'sab',
  Sábado: 'sab',
  Domingo: 'dom',
};

export interface CsvRowError {
  rowNumber: number;
  field?: string;
  message: string;
}

export interface ParsedCsvRow {
  rowNumber: number;
  data: RegistroInput;
}

export interface CsvParseResult {
  ok: boolean;
  totalRows: number;
  validRows: number;
  errors: CsvRowError[];
  rows: ParsedCsvRow[];
}

export function stripBom(text: string): string {
  return text.startsWith(CSV_UTF8_BOM) ? text.slice(1) : text;
}

/**
 * Parser estricto RFC 4180: soporta comillas dobles escapadas (""), comas,
 * saltos de línea dentro de campos entrecomillados y finales CRLF / LF.
 */
export function parseRfc4180(rawText: string): { rows: string[][]; error: string | null } {
  const text = stripBom(rawText);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldJustClosedQuote = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;

    if (inQuotes) {
      if (ch === '"') {
        const next = text[i + 1];
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          fieldJustClosedQuote = true;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (fieldJustClosedQuote) {
      if (ch === ',') {
        currentRow.push(field);
        field = '';
        fieldJustClosedQuote = false;
        continue;
      }
      if (ch === '\r') {
        if (text[i + 1] === '\n') {
          i += 1;
        }
        currentRow.push(field);
        rows.push(currentRow);
        currentRow = [];
        field = '';
        fieldJustClosedQuote = false;
        continue;
      }
      if (ch === '\n') {
        currentRow.push(field);
        rows.push(currentRow);
        currentRow = [];
        field = '';
        fieldJustClosedQuote = false;
        continue;
      }
      return {
        rows: [],
        error: 'Formato CSV inválido: caracteres inesperados después de comillas de cierre.',
      };
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }

    if (ch === ',') {
      currentRow.push(field);
      field = '';
      continue;
    }

    if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = '';
      continue;
    }

    if (ch === '\n') {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = '';
      continue;
    }

    field += ch;
  }

  if (inQuotes) {
    return {
      rows: [],
      error: 'Formato CSV inválido: comillas sin cerrar al final del archivo.',
    };
  }

  if (field.length > 0 || currentRow.length > 0 || fieldJustClosedQuote) {
    currentRow.push(field);
    rows.push(currentRow);
  }

  // Ignorar líneas finales totalmente vacías
  while (rows.length > 0) {
    const last = rows[rows.length - 1]!;
    if (last.length === 1 && last[0] === '') {
      rows.pop();
    } else {
      break;
    }
  }

  return { rows, error: null };
}

export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatOptionalNumeric(value: number | null): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value);
}

/**
 * Serializa registros al formato CSV exacto del legacy (RF-REG-04 / design §7),
 * con BOM UTF-8, cabecera exacta y literales legacy (`Fase 1`, `Semana A (Sierra)`, `Miercoles`, etc.).
 */
export function serializeRegistrosCsv(records: readonly RegistroInput[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const record of records) {
    const faseKey = record.fase as 1 | 2 | 3;
    const cells = [
      String(record.semanaNum),
      FASE_TO_CSV[faseKey],
      CICLO_TO_CSV[record.ciclo],
      record.fecha ?? '',
      DIA_TO_CSV[record.dia],
      record.tipoSesion,
      record.lugarAltitud ?? '',
      formatOptionalNumeric(record.duracionMin),
      formatOptionalNumeric(record.rpe),
      formatOptionalNumeric(record.pesoCorporalKg),
      formatOptionalNumeric(record.cinturaCm),
      record.detalle ?? '',
      record.cargaPrincipal ?? '',
      formatOptionalNumeric(record.dolorArticular),
      record.notas ?? '',
    ];
    lines.push(cells.map(escapeCsvField).join(','));
  }

  return `${CSV_UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

/**
 * Parsea y valida un archivo CSV de progreso contra la cabecera legacy, límites
 * (≤ 1 MB, ≤ 2000 filas) y esquema de validación de cada fila (RF-REG-05).
 */
export function parseRegistrosCsv(csvText: string, byteSize?: number): CsvParseResult {
  const actualBytes = byteSize ?? new TextEncoder().encode(csvText).byteLength;
  if (actualBytes === 0 || csvText.trim().length === 0) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errors: [{ rowNumber: 1, message: 'El archivo CSV está vacío.' }],
      rows: [],
    };
  }

  if (actualBytes > CSV_MAX_BYTES) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errors: [{ rowNumber: 1, message: 'El archivo supera el límite máximo de 1 MB.' }],
      rows: [],
    };
  }

  const parsed = parseRfc4180(csvText);
  if (parsed.error) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errors: [{ rowNumber: 1, message: parsed.error }],
      rows: [],
    };
  }

  if (parsed.rows.length === 0) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errors: [{ rowNumber: 1, message: 'El archivo CSV no contiene cabecera ni datos.' }],
      rows: [],
    };
  }

  const headerRow = parsed.rows[0]!.map((cell) => cell.trim());
  const headerMatches =
    headerRow.length === CSV_HEADERS.length &&
    CSV_HEADERS.every((expected, idx) => headerRow[idx] === expected);

  if (!headerMatches) {
    return {
      ok: false,
      totalRows: Math.max(0, parsed.rows.length - 1),
      validRows: 0,
      errors: [
        {
          rowNumber: 1,
          message: `La cabecera CSV no coincide con la plantilla oficial. Se esperaban ${CSV_HEADERS.length} columnas: ${CSV_HEADERS.join(',')}.`,
        },
      ],
      rows: [],
    };
  }

  const dataRows = parsed.rows.slice(1);
  if (dataRows.length === 0) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errors: [
        { rowNumber: 2, message: 'El archivo CSV no tiene filas de registros para importar.' },
      ],
      rows: [],
    };
  }

  if (dataRows.length > CSV_MAX_ROWS) {
    return {
      ok: false,
      totalRows: dataRows.length,
      validRows: 0,
      errors: [
        {
          rowNumber: 1,
          message: `El archivo contiene ${dataRows.length} filas y supera el límite máximo de ${CSV_MAX_ROWS} filas.`,
        },
      ],
      rows: [],
    };
  }

  const errors: CsvRowError[] = [];
  const validRows: ParsedCsvRow[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const rowNumber = i + 2;
    let cols = dataRows[i]!;

    // Compatibilidad con la fila 8 del archivo legacy 06_registro_progreso.csv (RNF-12 + RF-REG-05),
    // que contiene una coma vacía adicional entre Duracion_min y Detalle (16 celdas con índices 8..11 vacíos).
    if (
      cols.length === CSV_HEADERS.length + 1 &&
      cols[8]!.trim() === '' &&
      cols[9]!.trim() === '' &&
      cols[10]!.trim() === '' &&
      cols[11]!.trim() === ''
    ) {
      cols = [...cols.slice(0, 11), ...cols.slice(12)];
    }

    if (cols.length !== CSV_HEADERS.length) {
      errors.push({
        rowNumber,
        message: `Se esperaban ${CSV_HEADERS.length} columnas y se encontraron ${cols.length}.`,
      });
      continue;
    }

    const [
      semanaRaw,
      faseRaw,
      cicloRaw,
      fechaRaw,
      diaRaw,
      tipoSesionRaw,
      lugarAltitudRaw,
      duracionRaw,
      rpeRaw,
      pesoRaw,
      cinturaRaw,
      detalleRaw,
      cargaRaw,
      dolorRaw,
      notasRaw,
    ] = cols;

    const rowErrorsBefore = errors.length;

    const faseMapped = CSV_TO_FASE[faseRaw!.trim()];
    if (faseMapped === undefined) {
      errors.push({
        rowNumber,
        field: 'Fase',
        message: `Valor inválido en Fase: "${faseRaw}". Usa "Fase 1", "Fase 2" o "Fase 3".`,
      });
    }

    const cicloMapped = CSV_TO_CICLO[cicloRaw!.trim()];
    if (cicloMapped === undefined) {
      errors.push({
        rowNumber,
        field: 'Ciclo_Ubicacion',
        message: `Valor inválido en Ciclo_Ubicacion: "${cicloRaw}". Usa "Semana A (Sierra)" o "Semana B (Viaje Costa)".`,
      });
    }

    const diaMapped = CSV_TO_DIA[diaRaw!.trim()];
    if (diaMapped === undefined) {
      errors.push({
        rowNumber,
        field: 'Dia',
        message: `Valor inválido en Dia: "${diaRaw}". Usa Lunes, Martes, Miercoles, Jueves, Viernes, Sabado o Domingo.`,
      });
    }

    if (errors.length > rowErrorsBefore) {
      continue;
    }

    const candidate = {
      semanaNum: semanaRaw!.trim(),
      fase: faseMapped!,
      ciclo: cicloMapped!,
      fecha: fechaRaw!.trim() || null,
      dia: diaMapped!,
      tipoSesion: tipoSesionRaw!.trim(),
      lugarAltitud: lugarAltitudRaw!.trim() || null,
      duracionMin: duracionRaw!.trim() || null,
      rpe: rpeRaw!.trim() || null,
      pesoCorporalKg: pesoRaw!.trim() || null,
      cinturaCm: cinturaRaw!.trim() || null,
      detalle: detalleRaw!.trim() || null,
      cargaPrincipal: cargaRaw!.trim() || null,
      dolorArticular: dolorRaw!.trim() || null,
      notas: notasRaw!.trim() || null,
    };

    const result = registroInputSchema.safeParse(candidate);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({
          rowNumber,
          field: issue.path.length > 0 ? String(issue.path[0]) : undefined,
          message: issue.message,
        });
      }
      continue;
    }

    validRows.push({
      rowNumber,
      data: result.data,
    });
  }

  return {
    ok: errors.length === 0 && validRows.length > 0,
    totalRows: dataRows.length,
    validRows: validRows.length,
    errors,
    rows: validRows,
  };
}
