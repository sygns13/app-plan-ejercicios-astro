import { defineConfig } from 'drizzle-kit';
import { loadLocalEnv } from './src/lib/db/loadEnv';

loadLocalEnv();

export default defineConfig({
  dialect: 'mysql',
  schema: './src/lib/db/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'mysql://root:123456@localhost:3307/bd_plan_hibrido',
  },
});
