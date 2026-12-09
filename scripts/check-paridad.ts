import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface GuidePair {
  slug: string;
  legacyFile: string;
}

interface ApprovedException {
  legacyFile: string;
  from: string;
  to: string;
  reason: string;
}

const APP_ROOT = resolve(import.meta.dirname, '..');
const WORKSPACE_ROOT = resolve(APP_ROOT, '..');

const GUIDE_PAIRS: readonly GuidePair[] = [
  { slug: '01-plan-12-semanas', legacyFile: '01_plan_12_semanas.md' },
  { slug: '02-rutinas-fuerza-y-ejercicios', legacyFile: '02_rutinas_fuerza_y_ejercicios.md' },
  { slug: '03-plan-running-y-montana', legacyFile: '03_plan_running_y_montana.md' },
  {
    slug: '04-calentamiento-movilidad-y-viaje',
    legacyFile: '04_calentamiento_movilidad_y_viaje.md',
  },
  {
    slug: '05-nutricion-recuperacion-validacion',
    legacyFile: '05_guia_nutricion_recuperacion_y_validacion.md',
  },
];

const APPROVED_EXCEPTIONS: readonly ApprovedException[] = [
  {
    legacyFile: '02_rutinas_fuerza_y_ejercicios.md',
    from: 'Sin peso / 4 kg → 8-12 kg',
    to: '0-4 kg → 8-12 kg',
    reason: 'Acuerdo Puerta F0: fuente única numérica para elevacion_talones en cargas.ts',
  },
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)));
}

function normalizeCommon(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLegacyMarkdown(
  markdown: string,
  legacyFile: string,
): {
  text: string;
  appliedExceptions: ApprovedException[];
} {
  let content = markdown.replace(/\r\n/g, '\n');
  const appliedExceptions: ApprovedException[] = [];

  for (const exc of APPROVED_EXCEPTIONS) {
    if (exc.legacyFile === legacyFile && content.includes(exc.from)) {
      content = content.replace(exc.from, exc.to);
      appliedExceptions.push(exc);
    }
  }

  const cleaned = content
    // Eliminar imágenes markdown (se verifican por separado en integridad)
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    // Conservar solo texto visible de enlaces [texto](url)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Eliminar líneas separadoras de tablas markdown
    .replace(/^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/gm, ' ')
    // Eliminar reglas horizontales
    .replace(/^\s*---\s*$/gm, ' ')
    // Eliminar checkboxes GFM y viñetas/números de lista al inicio de línea (antes de quitar # para conservar "### 1. ...")
    .replace(/^\s*-\s+\[\s\]\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    // Eliminar encabezados #
    .replace(/^\s*#{1,6}\s+/gm, '')
    // Eliminar prefijo de citas >
    .replace(/^\s*>\s?/gm, '')
    // Separadores de celdas solo en filas de tabla (preserva "|" literal en listas y prosa)
    .replace(/^\s*\|(.+)\|\s*$/gm, (_, row: string) => row.replace(/\|/g, ' '))
    // Quitar énfasis markdown (soporta cursiva anidada dentro de negrita) y backticks
    .replace(/\*\*/g, '')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');

  return {
    text: normalizeCommon(cleaned),
    appliedExceptions,
  };
}

function extractArticleTextFromHtml(html: string): string {
  const articleMatch = html.match(/<article[^>]*data-guia-slug="[^"]+"[^>]*>([\s\S]*?)<\/article>/);
  if (!articleMatch?.[1]) {
    throw new Error('No se encontró <article data-guia-slug="..."> en el HTML compilado.');
  }

  const body = articleMatch[1]
    // Quitar <figure> de ilustraciones (no tienen texto en el .md legacy)
    .replace(/<figure[\s\S]*?<\/figure>/g, ' ')
    // Quitar scripts/styles si hubiera
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    // Separar etiquetas de bloque/celda con espacio; etiquetas inline (strong, em, a, span, code) sin espacio
    .replace(
      /<\/?(?:p|div|li|ul|ol|tr|td|th|thead|tbody|table|h[1-6]|blockquote|br|hr|section|article)\b[^>]*>/gi,
      ' ',
    )
    .replace(/<[^>]+>/g, '');

  return normalizeCommon(decodeHtmlEntities(body));
}

function findFirstDiff(
  expected: string,
  actual: string,
): {
  index: number;
  expectedSnippet: string;
  actualSnippet: string;
} | null {
  const expectedWords = expected.split(' ').filter(Boolean);
  const actualWords = actual.split(' ').filter(Boolean);
  const len = Math.max(expectedWords.length, actualWords.length);

  for (let i = 0; i < len; i++) {
    if (expectedWords[i] !== actualWords[i]) {
      const start = Math.max(0, i - 6);
      const end = i + 8;
      return {
        index: i,
        expectedSnippet: expectedWords.slice(start, end).join(' '),
        actualSnippet: actualWords.slice(start, end).join(' '),
      };
    }
  }
  return null;
}

function verifyLegacyHashes(): { checked: number; mismatches: string[] } {
  const paridadPath = resolve(WORKSPACE_ROOT, 'specs/paridad.md');
  const paridadContent = readFileSync(paridadPath, 'utf8');
  const hashRowRegex = /^\|\s*`([^`]+)`\s*\|\s*(\d+)\s*\|\s*`([A-F0-9]{64})`\s*\|$/gm;

  let checked = 0;
  const mismatches: string[] = [];

  for (const match of paridadContent.matchAll(hashRowRegex)) {
    const relPath = match[1]!;
    const expectedHash = match[3]!;
    const fullPath = resolve(WORKSPACE_ROOT, relPath);
    checked++;

    if (!existsSync(fullPath)) {
      mismatches.push(`FALTA archivo legacy: ${relPath}`);
      continue;
    }

    const actualHash = createHash('sha256')
      .update(readFileSync(fullPath))
      .digest('hex')
      .toUpperCase();
    if (actualHash !== expectedHash) {
      mismatches.push(
        `HASH MODIFICADO en ${relPath}: esperado ${expectedHash}, actual ${actualHash}`,
      );
    }
  }

  return { checked, mismatches };
}

function main() {
  console.info('=== Verificación de paridad de guías MDX vs legacy 01–05 ===');
  let hasErrors = false;

  for (const pair of GUIDE_PAIRS) {
    const legacyPath = resolve(WORKSPACE_ROOT, pair.legacyFile);
    const builtHtmlPath = resolve(APP_ROOT, 'dist/client/guia', pair.slug, 'index.html');

    if (!existsSync(builtHtmlPath)) {
      console.error(`❌ Falta HTML compilado: ${builtHtmlPath}. Ejecuta primero "npm run build".`);
      hasErrors = true;
      continue;
    }

    const legacyRaw = readFileSync(legacyPath, 'utf8');
    const htmlRaw = readFileSync(builtHtmlPath, 'utf8');

    const { text: legacyNorm, appliedExceptions } = normalizeLegacyMarkdown(
      legacyRaw,
      pair.legacyFile,
    );
    const renderedNorm = extractArticleTextFromHtml(htmlRaw);

    const diff = findFirstDiff(legacyNorm, renderedNorm);
    if (diff) {
      hasErrors = true;
      console.error(`❌ Diferencia en ${pair.slug} (palabra #${diff.index}):`);
      console.error(`   Legacy: ${diff.expectedSnippet}`);
      console.error(`   Render: ${diff.actualSnippet}`);
    } else {
      console.info(
        `✅ ${pair.slug} ↔ ${pair.legacyFile}: 100% paridad textual (${renderedNorm.split(' ').length} palabras)`,
      );
      for (const exc of appliedExceptions) {
        console.info(`   ↳ Excepción aprobada: "${exc.from}" → "${exc.to}" (${exc.reason})`);
      }
    }
  }

  console.info('\n=== Verificación de integridad SHA-256 del legacy (RNF-12) ===');
  const hashCheck = verifyLegacyHashes();
  if (hashCheck.checked === 0) {
    console.error('❌ No se encontraron hashes en specs/paridad.md.');
    hasErrors = true;
  } else if (hashCheck.mismatches.length > 0) {
    hasErrors = true;
    for (const msg of hashCheck.mismatches) {
      console.error(`❌ ${msg}`);
    }
  } else {
    console.info(`✅ ${hashCheck.checked} archivos legacy 100% intactos (SHA-256 idéntico).`);
  }

  if (hasErrors) {
    process.exit(1);
  }
}

main();
