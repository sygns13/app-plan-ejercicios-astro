import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import sharp, { type OverlayOptions } from 'sharp';
import type { ExerciseId } from '../src/data/plan/enlaces';
import {
  getExerciseDefinition,
  listRegisteredExercises,
} from '../src/features/ejercicios/definitionsIndex';
import {
  resolveExerciseDefinition,
  type AvatarId,
  type ExerciseDefinition,
} from '../src/features/motor3d/core';

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, '.capturas');
const SHEETS_DIR = resolve(OUT_DIR, 'laminas');
const PORT = 4331;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const BATCH_EXERCISES: Record<string, readonly ExerciseId[]> = {
  F7: ['sentadilla_copa'],
  T8_1: [
    'peso_muerto_rumano',
    'zancada_atras',
    'puente_gluteo',
    'elevacion_talones',
    'peso_muerto_rumano_mancuernas',
    'split_squat',
  ],
  T8_2: [
    'floor_press',
    'flexiones',
    'press_militar',
    'elevaciones_laterales',
    'remo_barra',
    'remo_un_brazo',
    'remo_barra_supino',
  ],
  T8_3: ['curl_barra_z', 'press_frances_barra_z', 'rodillo_abdominal', 'dead_bug', 'curl_martillo'],
  T8_4: ['running_plano', 'running_subida', 'running_bajada'],
  T8_5: [
    'movilidad_articular',
    'gato_camello',
    'estiramiento_mundo',
    'sentadilla_aire',
    'retraccion_escapular',
    'caminata_energica',
    'balanceo_pierna',
    'zancada_dinamica',
    'skipping_bajo',
  ],
  T8_6: [
    'estiramiento_gemelos',
    'estiramiento_psoas',
    'estiramiento_isquios',
    'estiramiento_figura4',
    'estiramiento_pectoral',
    'plancha_frontal',
    'plancha_lateral',
  ],
};

function parseArgs(): { batchLabel: string; exerciseIds: ExerciseId[] } {
  const args = process.argv.slice(2);
  let loteArg: string | undefined;
  let listArg: string | undefined;

  for (const arg of args) {
    if (arg.startsWith('--lote=')) {
      loteArg = arg.slice('--lote='.length).trim().replace('.', '_').toUpperCase();
    } else if (arg.startsWith('--ejercicios=')) {
      listArg = arg.slice('--ejercicios='.length).trim();
    }
  }

  if (listArg) {
    const ids = listArg
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean) as ExerciseId[];
    return { batchLabel: 'custom', exerciseIds: ids };
  }

  if (loteArg) {
    const ids = BATCH_EXERCISES[loteArg];
    if (!ids) {
      throw new Error(
        `Lote desconocido: '${loteArg}'. Opciones válidas: ${Object.keys(BATCH_EXERCISES).join(', ')}`,
      );
    }
    return { batchLabel: loteArg.toLowerCase(), exerciseIds: [...ids] };
  }

  const allRegistered = listRegisteredExercises().map((d) => d.id);
  return { batchLabel: 'completo', exerciseIds: allRegistered };
}

function selectKeyPoses(def: ExerciseDefinition): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const pushPose = (p: string) => {
    if (!seen.has(p) && def.poses[p]) {
      seen.add(p);
      ordered.push(p);
    }
  };

  if (def.tempo.kind === 'sequence') {
    for (const seg of def.tempo.segments) {
      // Tomar la pose máxima representativa de cada segmento (normalmente el 2.º keyframe)
      const segPoses = [...new Set(seg.timeline.map((k) => k.pose))];
      if (segPoses.length >= 2) {
        pushPose(segPoses[1]!);
      } else if (segPoses[0]) {
        pushPose(segPoses[0]);
      }
    }
    return ordered.slice(0, 3);
  }

  for (const key of def.timeline) {
    pushPose(key.pose);
  }

  if (def.tempo.kind === 'reps') {
    const startPose = def.timeline[0]?.pose;
    const peakAnchor = def.tempo.startAt === 'bottom' ? 'concentricEnd' : 'eccentricEnd';
    const peakPose =
      def.timeline.find((k) => k.at === peakAnchor)?.pose ?? ordered[ordered.length - 1];
    const result: string[] = [];
    if (startPose && def.poses[startPose]) result.push(startPose);
    if (peakPose && def.poses[peakPose] && !result.includes(peakPose)) result.push(peakPose);
    if (result.length > 0) return result;
  }

  if (def.tempo.kind === 'hold') {
    return ordered.length <= 2 ? ordered : [ordered[0]!, ordered[ordered.length - 1]!];
  }

  if (ordered.length <= 2) return ordered;
  // Para ciclos con >= 3 poses (running, caminata, círculos), elegir inicio y la pose media más expresiva
  return [ordered[0]!, ordered[Math.floor(ordered.length / 2)]!];
}

async function waitForServer(url: string, timeoutMs = 25000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Reintentar hasta que responda
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`El servidor Astro no respondió en ${url} tras ${timeoutMs} ms.`);
}

async function waitForStudioReady(page: Page): Promise<void> {
  await page.locator('[data-testid="studio-stage-container"] canvas').waitFor({
    state: 'visible',
    timeout: 25000,
  });
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __motor3d?: { getFrame: () => unknown } };
      return Boolean(w.__motor3d?.getFrame());
    },
    undefined,
    { timeout: 25000 },
  );
  await page.getByText('Cargando avatar 3D…').waitFor({ state: 'hidden', timeout: 25000 });
  await page.waitForTimeout(200);
}

interface CapturedItem {
  exerciseId: ExerciseId;
  variantId?: string;
  avatar: AvatarId;
  pose: string;
  view: 'frontal' | 'lateral';
  fileName: string;
  fullPath: string;
}

async function buildContactSheet(
  title: string,
  items: readonly CapturedItem[],
  outputPath: string,
): Promise<void> {
  if (items.length === 0) return;

  const tileW = 420;
  const tileH = 315;
  const cols = Math.min(4, items.length);
  const rows = Math.ceil(items.length / cols);
  const headerH = 44;
  const labelH = 26;
  const pad = 12;
  const totalW = pad + cols * (tileW + pad);
  const totalH = headerH + pad + rows * (tileH + labelH + pad);

  const composites: OverlayOptions[] = [];

  const escapeXml = (str: string) =>
    str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const headerSvg = Buffer.from(
    `<svg width="${totalW}" height="${headerH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#0F172A"/>
      <text x="16" y="28" fill="#F8FAFC" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="bold">${escapeXml(title)}</text>
    </svg>`,
  );
  composites.push({ input: headerSvg, top: 0, left: 0 });

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const left = pad + col * (tileW + pad);
    const top = headerH + pad + row * (tileH + labelH + pad);

    const resized = await sharp(item.fullPath)
      .resize(tileW, tileH, { fit: 'cover' })
      .png()
      .toBuffer();

    const caption = `${item.avatar.toUpperCase()} · ${item.pose} · ${item.view}`;
    const labelSvg = Buffer.from(
      `<svg width="${tileW}" height="${labelH}" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="#1E293B"/>
        <text x="10" y="17" fill="#CCFBF1" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="bold">${escapeXml(caption)}</text>
      </svg>`,
    );

    composites.push({ input: resized, top, left });
    composites.push({ input: labelSvg, top: top + tileH, left });
  }

  await sharp({
    create: {
      width: totalW,
      height: totalH,
      channels: 4,
      background: { r: 241, g: 245, b: 249, alpha: 1 },
    },
  })
    .composite(composites)
    .png({ compressionLevel: 8 })
    .toFile(outputPath);
}

async function main(): Promise<void> {
  const { batchLabel, exerciseIds } = parseArgs();
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(SHEETS_DIR, { recursive: true });

  const targets: Array<{
    exerciseId: ExerciseId;
    variantId?: string;
    def: ExerciseDefinition;
    poses: string[];
  }> = [];

  for (const id of exerciseIds) {
    const baseDef = getExerciseDefinition(id);
    if (!baseDef) {
      throw new Error(`El ejercicio '${id}' no está registrado en definitionsIndex.ts.`);
    }
    const variantKeys = baseDef.variants ? Object.keys(baseDef.variants) : [];
    if (variantKeys.length > 0) {
      for (const variantId of variantKeys) {
        const resolved = resolveExerciseDefinition(baseDef, variantId);
        targets.push({
          exerciseId: id,
          variantId,
          def: resolved,
          poses: selectKeyPoses(resolved),
        });
      }
    } else {
      targets.push({
        exerciseId: id,
        def: baseDef,
        poses: selectKeyPoses(baseDef),
      });
    }
  }

  console.info(
    `[capturas:${batchLabel}] ${targets.length} configuraciones (ejercicios × variantes) a capturar en ambos avatares…`,
  );

  const server = spawn(process.execPath, ['--env-file-if-exists=.env', './dist/server/entry.mjs'], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DEV_TOOLS: 'true',
    },
    stdio: 'ignore',
  });

  const allCaptured: CapturedItem[] = [];
  const sheetsGenerated: string[] = [];

  try {
    await waitForServer(`${BASE_URL}/`);

    const browser = await chromium.launch({
      headless: true,
      args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11'],
    });

    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      for (const target of targets) {
        const configSlug = target.variantId
          ? `${target.exerciseId}--${target.variantId}`
          : target.exerciseId;
        const configItems: CapturedItem[] = [];

        for (const avatar of ['hombre', 'mujer'] as const) {
          const params = new URLSearchParams({ avatar });
          if (target.variantId) {
            params.set('variante', target.variantId);
          }
          await page.goto(`${BASE_URL}/ejercicios/${target.exerciseId}?${params.toString()}`, {
            waitUntil: 'networkidle',
          });
          await waitForStudioReady(page);

          const stageBox = page.locator('[data-testid="studio-stage-container"]');

          for (const pose of target.poses) {
            for (const view of ['frontal', 'lateral'] as const) {
              await page.evaluate(
                ({ p, v }) => {
                  const w = window as unknown as {
                    __motor3d?: {
                      setPose: (poseName: string) => void;
                      setCameraPreset: (preset: 'frontal' | 'lateral') => void;
                    };
                  };
                  w.__motor3d?.setPose(p);
                  w.__motor3d?.setCameraPreset(v);
                },
                { p: pose, v: view },
              );
              await page.waitForTimeout(430);
              const fileName = `${configSlug}-${avatar}-${pose}-${view}.png`;
              const fullPath = resolve(OUT_DIR, fileName);
              await stageBox.screenshot({ path: fullPath });
              const item: CapturedItem = {
                exerciseId: target.exerciseId,
                ...(target.variantId ? { variantId: target.variantId } : {}),
                avatar,
                pose,
                view,
                fileName,
                fullPath,
              };
              configItems.push(item);
              allCaptured.push(item);
            }
          }
        }

        const sheetFile = `${configSlug}.png`;
        const sheetPath = resolve(SHEETS_DIR, sheetFile);
        await buildContactSheet(
          `${target.exerciseId}${target.variantId ? ` (${target.variantId})` : ''} — Hombre y Mujer (Frontal / Lateral)`,
          configItems,
          sheetPath,
        );
        sheetsGenerated.push(sheetFile);
        console.info(`✓ ${configSlug}: ${configItems.length} PNG + lámina laminas/${sheetFile}`);
      }

      if (consoleErrors.length > 0) {
        throw new Error(`Errores de consola en capturas: ${consoleErrors.join(' | ')}`);
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }

  const manifestPath = resolve(OUT_DIR, `manifest-${batchLabel}.json`);
  writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        lote: batchLabel,
        generatedAt: new Date().toISOString(),
        totalConfigs: targets.length,
        totalPngs: allCaptured.length,
        sheets: sheetsGenerated,
        files: allCaptured.map((c) => c.fileName),
      },
      null,
      2,
    ),
    'utf8',
  );

  console.info(
    `\n[capturas:${batchLabel}] Completado: ${allCaptured.length} PNG individuales y ${sheetsGenerated.length} láminas compuestas en ${OUT_DIR}`,
  );
}

await main();
