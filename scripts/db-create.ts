import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';

const SAFE_DB_NAME = /^[a-zA-Z0-9_]+$/;

function loadLocalEnv(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

interface ParsedMysqlTarget {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function parseMysqlUrl(rawUrl: string, envName: string): ParsedMysqlTarget {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`${envName} no es una URL válida`);
  }

  if (parsed.protocol !== 'mysql:') {
    throw new Error(`${envName} debe usar protocolo mysql://`);
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!database || !SAFE_DB_NAME.test(database)) {
    throw new Error(`${envName} contiene un nombre de base de datos inválido: "${database}"`);
  }

  return {
    host: parsed.hostname || '127.0.0.1',
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
  };
}

async function ensureDatabase(target: ParsedMysqlTarget): Promise<void> {
  const connection = await mysql.createConnection({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${target.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
    );
    console.info(
      `[db:create] Base de datos lista: ${target.database} (${target.host}:${target.port}, utf8mb4_0900_ai_ci)`,
    );
  } finally {
    await connection.end();
  }
}

async function main(): Promise<void> {
  loadLocalEnv();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Falta la variable DATABASE_URL en .env o en el entorno');
  }

  const targets: ParsedMysqlTarget[] = [parseMysqlUrl(databaseUrl, 'DATABASE_URL')];

  const databaseUrlTest = process.env.DATABASE_URL_TEST;
  if (databaseUrlTest) {
    const testTarget = parseMysqlUrl(databaseUrlTest, 'DATABASE_URL_TEST');
    if (testTarget.database !== targets[0]?.database) {
      targets.push(testTarget);
    }
  }

  for (const target of targets) {
    await ensureDatabase(target);
  }
}

await main();
