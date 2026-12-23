import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from './db/client';
import { loadLocalEnv } from './db/loadEnv';
import * as schema from './db/schema/index';

loadLocalEnv();

const baseURL = process.env.BETTER_AUTH_URL || 'http://localhost:4321';
const secret = process.env.BETTER_AUTH_SECRET;

export const auth = betterAuth({
  baseURL,
  secret,
  trustedOrigins: ['http://localhost:4321', 'http://127.0.0.1:4321'],
  database: drizzleAdapter(db, {
    provider: 'mysql',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      console.info('[DEV] reset', user.email, url);
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/get-session': false,
      '/sign-in/email': {
        window: 60,
        max: 5,
      },
      '/sign-up/email': {
        window: 60,
        max: 20,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (createdUser) => {
          await db
            .insert(schema.perfilAtleta)
            .values({ usuarioId: createdUser.id })
            .onDuplicateKeyUpdate({ set: { usuarioId: createdUser.id } });
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session.session;
export type AuthUser = typeof auth.$Infer.Session.user;
