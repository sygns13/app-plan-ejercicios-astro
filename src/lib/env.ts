import {
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  DATABASE_URL,
  DATABASE_URL_TEST,
  DEV_TOOLS,
} from 'astro:env/server';

function resolveRuntimeDevTools(): boolean {
  const runtimeRaw = typeof process !== 'undefined' ? process.env.DEV_TOOLS : undefined;
  if (runtimeRaw !== undefined) {
    return runtimeRaw.trim().toLowerCase() === 'true';
  }
  return DEV_TOOLS;
}

export const serverEnv = {
  databaseUrl: DATABASE_URL,
  databaseUrlTest: DATABASE_URL_TEST,
  betterAuthSecret: BETTER_AUTH_SECRET,
  betterAuthUrl: BETTER_AUTH_URL,
  get devTools(): boolean {
    return resolveRuntimeDevTools();
  },
} as const;
