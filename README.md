# Plan Híbrido 12 Semanas — Aplicación Astro + Motor 3D

Aplicación web modular en **Astro 7 + React 19 + Tailwind CSS 4 + TypeScript 6.0** para el plan híbrido de 12 semanas (fuerza en casa + running sierra/montaña/costa + nutrición peruana + simulaciones 3D).

## Requisitos del entorno

- **Node.js:** `>= 22.23.4` (verificado con `v24.22.3`)
- **MySQL 8:** en `localhost:3307` (bases `bd_plan_hibrido` y `bd_plan_hibrido_test`)

## Instalación y configuración

1. Instalar dependencias desde `app/`:

   ```bash
   npm install
   ```

2. Copiar la plantilla de variables de entorno y completar `BETTER_AUTH_SECRET` (mínimo 32 bytes aleatorios):

   ```bash
   cp .env.example .env
   ```

3. Crear las bases de datos, aplicar migraciones y cargar el usuario demo (`demo@plan.local` / `Demo12345!`):

   ```bash
   npm run db:setup
   ```

4. Verificar que todo compila y pasa pruebas:

   ```bash
   npm run verify
   npm run test:e2e
   ```

5. Iniciar servidor de desarrollo (por defecto en `http://localhost:4321`):

   ```bash
   npm run dev
   ```

## Scripts disponibles

| Script                   | Descripción                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `npm run dev`            | Servidor de desarrollo Astro (`http://localhost:4321`)                                      |
| `npm run build`          | Compila la aplicación (estático + servidor Node standalone en `dist/server/entry.mjs`)      |
| `npm run preview`        | Previsualiza el build de producción en local                                                |
| `npm run start`          | Ejecuta el servidor Node standalone compilado cargando `.env`                               |
| `npm run check`          | Verificación de tipos con `astro check` y TypeScript estricto (`6.0.x`)                     |
| `npm run lint`           | Análisis estático con ESLint 10 (`typescript-eslint`, `astro`, `jsx-a11y-x`, `react-hooks`) |
| `npm run format`         | Formatea el proyecto con Prettier                                                           |
| `npm run format:check`   | Comprueba formato sin modificar archivos                                                    |
| `npm run db:create`      | Crea las bases `bd_plan_hibrido` y `bd_plan_hibrido_test` (`utf8mb4_0900_ai_ci`)            |
| `npm run db:generate`    | Genera migraciones SQL con Drizzle Kit a partir de `src/lib/db/schema/`                     |
| `npm run db:migrate`     | Aplica migraciones pendientes a desarrollo y pruebas                                        |
| `npm run db:seed`        | Crea/actualiza el usuario demo (`demo@plan.local` / `Demo12345!`) de forma idempotente      |
| `npm run db:setup`       | Ejecuta `db:create`, `db:migrate` y `db:seed` en secuencia                                  |
| `npm run db:studio`      | Abre Drizzle Studio sobre la base de desarrollo                                             |
| `npm run auth:schema`    | Regenera `src/lib/db/schema/auth.ts` con el CLI de Better Auth                              |
| `npm run legacy:paridad` | Comprueba paridad textual de las guías MDX y hashes SHA-256 del legacy                      |
| `npm run test`           | Pruebas unitarias con Vitest (`tests/unit/`)                                                |
| `npm run test:int`       | Pruebas de integración con Vitest (`tests/integration/`) sobre `bd_plan_hibrido_test`       |
| `npm run test:e2e`       | Pruebas E2E y accesibilidad (`axe-core`) con Playwright (Chromium, Firefox y WebKit)        |
| `npm run verify`         | Puerta completa: `check`, `lint`, `test`, `test:int` y `build`                              |

## Estructura actual (`app/`)

```text
app/
  astro.config.mjs       # Astro 7, Node standalone, React, MDX, Tailwind 4, astro:env
  eslint.config.js       # ESLint 10 flat config
  playwright.config.ts   # Pruebas E2E + capturas sobre build/preview
  vitest.config.ts       # Proyectos unit e integration
  public/icons/          # Favicon e íconos locales (sin CDN)
  src/
    components/
      layout/            # BaseLayout, Header, Footer, MobileNav
      ui/                # Button, Pill, Tabs, Card, Banner, Modal
    lib/env.ts           # Lectura tipada de astro:env/server
    pages/index.astro    # Portada inicial
    styles/global.css    # Tailwind 4 + tokens legacy
  tests/
    unit/
    integration/
    e2e/
```
