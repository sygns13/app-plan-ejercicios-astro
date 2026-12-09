import {
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  DATABASE_URL,
  DATABASE_URL_TEST,
  DEV_TOOLS,
} from 'astro:env/server';

export const serverEnv = {
  databaseUrl: DATABASE_URL,
  databaseUrlTest: DATABASE_URL_TEST,
  betterAuthSecret: BETTER_AUTH_SECRET,
  betterAuthUrl: BETTER_AUTH_URL,
  devTools: DEV_TOOLS,
} as const;
