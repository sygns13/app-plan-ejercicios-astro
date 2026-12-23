import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const APP_ROOT = resolve(import.meta.dirname, '..');
const ICONS_DIR = resolve(APP_ROOT, 'public/icons');
const FAVICON_SVG_PATH = resolve(ICONS_DIR, 'favicon.svg');

const MASKABLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0F172A" />
  <g transform="translate(56, 56) scale(2.083333)">
    <path d="M30 138 L78 60 L108 105 L132 72 L162 138 Z" fill="#0D9488" />
    <circle cx="144" cy="48" r="16" fill="#EA580C" />
  </g>
</svg>`;

async function main(): Promise<void> {
  mkdirSync(ICONS_DIR, { recursive: true });
  const svgBuffer = readFileSync(FAVICON_SVG_PATH);

  await sharp(svgBuffer)
    .resize(192, 192)
    .png({ compressionLevel: 9 })
    .toFile(resolve(ICONS_DIR, 'icon-192.png'));

  await sharp(svgBuffer)
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(resolve(ICONS_DIR, 'icon-512.png'));

  await sharp(Buffer.from(MASKABLE_SVG, 'utf8'))
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(resolve(ICONS_DIR, 'icon-maskable-512.png'));

  console.info(
    '[pwa:icons] Generados icon-192.png, icon-512.png e icon-maskable-512.png en public/icons/',
  );
}

void main();
