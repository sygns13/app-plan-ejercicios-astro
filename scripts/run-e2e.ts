import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { loadLocalEnv } from '../src/lib/db/loadEnv';

loadLocalEnv();

const HOST = '127.0.0.1';
const PORT = '4321';
const BASE_URL = `http://${HOST}:${PORT}`;

async function waitForServer(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // El servidor aún está iniciando
    }
    await delay(200);
  }
  throw new Error(`El servidor no respondió en ${url} tras ${timeoutMs} ms`);
}

async function main(): Promise<void> {
  const databaseUrlForE2E = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

  const server = spawn(process.execPath, ['./dist/server/entry.mjs'], {
    env: {
      ...process.env,
      HOST,
      PORT,
      BETTER_AUTH_URL: BASE_URL,
      ...(databaseUrlForE2E ? { DATABASE_URL: databaseUrlForE2E } : {}),
    },
    stdio: 'pipe',
  });

  server.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(chunk);
  });

  try {
    await waitForServer(BASE_URL, 20_000);

    const extraArgs = process.argv.slice(2);
    const pwBin = './node_modules/@playwright/test/cli.js';
    const exitCode = await new Promise<number>((resolve, reject) => {
      const child = spawn(process.execPath, [pwBin, 'test', ...extraArgs], {
        env: { ...process.env, PW_EXTERNAL_SERVER: '1' },
        stdio: 'inherit',
      });
      child.on('error', reject);
      child.on('close', (code) => resolve(code ?? 1));
    });

    process.exitCode = exitCode;
  } finally {
    server.kill();
  }
}

await main();
