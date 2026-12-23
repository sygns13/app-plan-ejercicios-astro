import mdx from '@astrojs/mdx';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { AstroPWAIntegration } from '@vite-pwa/astro';
import { defineConfig, envField } from 'astro/config';

/**
 * En Astro 7 con `output: 'static'` + `@astrojs/node`, los archivos cliente se escriben en
 * `build.client` (`dist/client/`), pero `@vite-pwa/astro@2.0.5` solo consulta `build.client`
 * cuando `output === 'server'`. Este envoltorio redirige `outDir` → `build.client` al plugin PWA.
 */
function createAstroNodePwaIntegration(options) {
  const baseIntegration = AstroPWAIntegration(options);
  const originalSetup = baseIntegration.hooks['astro:config:setup'];
  return {
    ...baseIntegration,
    hooks: {
      ...baseIntegration.hooks,
      'astro:config:setup': async (params) => {
        const effectiveConfig =
          params.config.adapter && params.config.build?.client
            ? { ...params.config, outDir: params.config.build.client }
            : params.config;
        if (originalSetup) {
          await originalSetup({ ...params, config: effectiveConfig });
        }
      },
    },
  };
}

export default defineConfig({
  output: 'static',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [
    react(),
    mdx(),
    createAstroNodePwaIntegration({
      strategies: 'generateSW',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifestFilename: 'manifest.webmanifest',
      filename: 'sw.js',
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      devOptions: {
        enabled: false,
      },
      manifest: {
        name: 'Plan Híbrido 12 Semanas — Fuerza + Running 3D',
        short_name: 'Plan Híbrido 3D',
        description:
          'Guía interactiva responsive de entrenamiento híbrido (fuerza en casa + running 3000m/costa) con simulaciones 3D y plan nutricional peruano.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0F172A',
        theme_color: '#0F172A',
        orientation: 'portrait-primary',
        lang: 'es',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      generateSW: {
        globPatterns: [
          '_astro/**/*.{css,svg,webp,png,woff2}',
          'index.html',
          'sin-conexion/index.html',
          'nutricion/index.html',
          'ejercicios/index.html',
          'guia/*/index.html',
        ],
        globIgnores: ['models/**', 'previews/**', '**/dev/**'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/sin-conexion',
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/_actions\//,
          /^\/dev\//,
          /^\/(calendario|progreso|perfil|cuenta)(\/|\?|$)/,
          /^\/ejercicios\/.+/,
          /^\/comparar(\/|\?|$)/,
        ],
        runtimeCaching: [
          {
            // APIs, Astro Actions y herramientas dev siempre a red (D14)
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/_actions/') ||
              url.pathname.startsWith('/dev/'),
            handler: 'NetworkOnly',
          },
          {
            // Rutas personales SSR siempre a red; sin conexión devuelven /sin-conexion (D14 + RF-PWA-02)
            urlPattern: ({ url, request }) =>
              request.mode === 'navigate' &&
              /^\/(calendario|progreso|perfil|cuenta)(\/|$)/.test(url.pathname),
            handler: 'NetworkOnly',
            options: {
              plugins: [
                {
                  handlerDidError: async () => {
                    const fallback =
                      (await caches.match('/sin-conexion', { ignoreSearch: true })) ??
                      (await caches.match('/sin-conexion/index.html', { ignoreSearch: true }));
                    return fallback ?? Response.error();
                  },
                },
              ],
            },
          },
          {
            // Bundles inmutables JS/CSS de Astro en CacheFirst bajo demanda (evita precachear Three.js en /)
            urlPattern: ({ url }) => url.pathname.startsWith('/_astro/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'plan-hibrido-astro-assets-v1',
              cacheableResponse: {
                statuses: [0, 200],
              },
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
          {
            // Avatares 3D (.glb) y previsualizaciones de video/póster en CacheFirst con soporte Range
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/models/') || url.pathname.startsWith('/previews/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'plan-hibrido-media-v1',
              rangeRequests: true,
              cacheableResponse: {
                statuses: [0, 200],
              },
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
          {
            // Páginas prerenderizadas de contenido con StaleWhileRevalidate + fallback offline
            urlPattern: ({ url, request }) =>
              request.mode === 'navigate' &&
              (url.pathname === '/' ||
                /^\/(guia|ejercicios|comparar|nutricion)(\/|$)/.test(url.pathname)),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'plan-hibrido-pages-v1',
              cacheableResponse: {
                statuses: [0, 200],
              },
              plugins: [
                {
                  handlerDidError: async () => {
                    const fallback =
                      (await caches.match('/sin-conexion', { ignoreSearch: true })) ??
                      (await caches.match('/sin-conexion/index.html', { ignoreSearch: true }));
                    return fallback ?? Response.error();
                  },
                },
              ],
            },
          },
        ],
      },
    }),
  ],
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
