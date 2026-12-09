import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2/promise';
import { loadLocalEnv } from '../src/lib/db/loadEnv';

loadLocalEnv();

async function migrateTarget(url: string, label: string): Promise<void> {
  const connection = await mysql.createConnection({
    uri: url,
    multipleStatements: true,
  });

  try {
    const db = drizzle(connection);
    const migrationsFolder = resolve(process.cwd(), 'drizzle');
    await migrate(db, { migrationsFolder });
    const dbName = new URL(url).pathname.replace(/^\/+/, '');
    console.info(`[db:migrate] Migraciones aplicadas en ${label} (${dbName})`);
  } finally {
    await connection.end();
  }
}

async function main(): Promise<void> {
  const onlyTest = process.argv.includes('--test');
  const devUrl = process.env.DATABASE_URL;
  const testUrl = process.env.DATABASE_URL_TEST;

  if (onlyTest) {
    if (!testUrl) {
      throw new Error('Falta DATABASE_URL_TEST en .env o en el entorno');
    }
    await migrateTarget(testUrl, 'DATABASE_URL_TEST');
    return;
  }

  if (!devUrl) {
    throw new Error('Falta DATABASE_URL en .env o en el entorno');
  }
  await migrateTarget(devUrl, 'DATABASE_URL');

  if (testUrl && testUrl !== devUrl) {
    await migrateTarget(testUrl, 'DATABASE_URL_TEST');
  }
}

await main();
