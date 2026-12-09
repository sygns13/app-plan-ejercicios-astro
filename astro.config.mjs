import mdx from '@astrojs/mdx';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
  output: 'static',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [react(), mdx()],
  security: {
    checkOrigin: true,
  },
  env: {
    schema: {
      DATABASE_URL: envField.string({
        context: 'server',
        access: 'secret',
      }),
      DATABASE_URL_TEST: envField.string({
        context: 'server',
        access: 'secret',
        optional: true,
      }),
      BETTER_AUTH_SECRET: envField.string({
        context: 'server',
        access: 'secret',
      }),
      BETTER_AUTH_URL: envField.string({
        context: 'server',
        access: 'public',
        default: 'http://localhost:4321',
      }),
      DEV_TOOLS: envField.boolean({
        context: 'server',
        access: 'public',
        default: false,
      }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
