import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { loadLocalEnv } from './loadEnv';
import * as schema from './schema/index';

loadLocalEnv();

function resolveDatabaseUrl(): string {
  const isVitest = Boolean(process.env.VITEST);
  const url = isVitest
    ? (process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL)
    : process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      isVitest
        ? 'Falta DATABASE_URL_TEST (o DATABASE_URL) para ejecutar las pruebas de integración'
        : 'Falta DATABASE_URL en las variables de entorno',
    );
  }
  return url;
}

export const pool = mysql.createPool({
  uri: resolveDatabaseUrl(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: ['DATE'],
});

export const db = drizzle(pool, {
  schema,
  mode: 'default',
});

export type Database = typeof db;

export async function closeDb(): Promise<void> {
  await pool.end();
}
