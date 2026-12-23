# Plan Híbrido 12 Semanas — Aplicación Astro + Motor 3D

Aplicación web modular en **Astro 7 + React 19 + Tailwind CSS 4 + Three.js / React Three Fiber + MySQL 8 (Drizzle ORM + Better Auth) + TypeScript 6.0** para el plan híbrido de 12 semanas (fuerza en casa, running en sierra 3000 msnm / montaña +400 m D+ / viajes a la costa, nutrición peruana, registro de progreso y **38 simulaciones 3D interactivas** con avatares Hombre y Mujer CC0).

---

## 1. Requisitos del entorno

- **Node.js:** `>= 22.23.4` (verificado con `v24.22.3` y `npm 11.x`)
- **MySQL 8:** accesible en `localhost:3307` (por defecto en desarrollo: `root` / `123456`; bases `bd_plan_hibrido` y `bd_plan_hibrido_test`)
- **Navegadores Playwright** (solo para `test:e2e`, `capturas` y `assets:previews`): Chromium, Firefox y WebKit (`npx playwright install`). Para generar también `.mp4` (H.264) en `assets:previews`, se recomienda Google Chrome o Microsoft Edge instalados en el equipo.

> **Política sin CDN (`RNF-14`):** la aplicación no realiza descargas externas en tiempo de ejecución. Tipografía del sistema, iluminación (`RoomEnvironment` PMREM), modelos `.glb`, decodificador `meshoptimizer` y previsualizaciones se sirven localmente desde el proyecto.

---

## 2. Instalación y configuración inicial (`db:setup`)

1. Instalar dependencias desde `app/`:

   ```bash
   npm install
   ```

2. Crear el archivo de variables de entorno a partir de la plantilla:

   ```bash
   cp .env.example .env
   ```

   Variables definidas en `.env.example` (validadas por `astro:env` en `src/lib/env.ts`):

   ```dotenv
   DATABASE_URL="mysql://root:123456@localhost:3307/bd_plan_hibrido"
   DATABASE_URL_TEST="mysql://root:123456@localhost:3307/bd_plan_hibrido_test"
   BETTER_AUTH_SECRET="<generar >= 32 bytes aleatorios en hex>"
   BETTER_AUTH_URL="http://localhost:4321"
   DEV_TOOLS="true"
   ```

   Para generar un secreto seguro de 32 bytes con Node:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Crear las bases de datos (`utf8mb4_0900_ai_ci`), aplicar migraciones Drizzle y cargar el usuario demo (`demo@plan.local` / `Demo12345!`):

   ```bash
   npm run db:setup
   ```

   Este comando es idempotente y ejecuta secuencialmente `db:create`, `db:migrate` y `db:seed`.

---

## 3. Desarrollo local

Iniciar el servidor de desarrollo en `http://localhost:4321`:

```bash
npm run dev
```

- **Recuperación de contraseña en desarrollo:** sin SMTP configurado, el enlace de restablecimiento se imprime en la consola del servidor con el prefijo `[DEV] reset <email> <url>`.
- **Herramientas internas de desarrollo** (activas solo si `DEV_TOOLS="true"`; devuelven `HTTP 404` cuando `DEV_TOOLS="false"`):
  - `/dev/pose-lab` — inspector de poses con sliders anatómicos (`leva`), validación biomecánica en vivo, exportador `"Copiar como TS"` y capturas frontal/lateral.
  - `/dev/render` — lienzo determinista (`FrameRenderer`) consumido por `npm run assets:previews`.
- **Service Worker (PWA):** permanece desactivado en `astro dev` para no interferir con la recarga en caliente.

---

## 4. Build y ejecución de producción

Compilar y levantar el servidor Node standalone (`dist/server/entry.mjs`) junto con el Service Worker y el manifiesto PWA (`dist/client/sw.js`, `dist/client/manifest.webmanifest`):

```bash
npm run build && npm start
```

Notas para producción:

- Establece `DEV_TOOLS="false"` en `.env` (o en las variables del entorno) para deshabilitar `/dev/pose-lab`, `/dev/render` y el puente `window.__motor3d`.
- Actualiza `BETTER_AUTH_URL` con la URL pública real si cambia el host o el puerto (`HOST` y `PORT` son respetados por `@astrojs/node`).
- El Service Worker cachea los activos estáticos, guías prerenderizadas, modelos `.glb` y previsualizaciones; las rutas con datos de usuario (`/calendario`, `/progreso*`, `/perfil`, `/cuenta/*`, `/api/*`, `/_actions/*`) operan siempre contra la red (`NetworkOnly`) y redirigen a `/sin-conexion` cuando no hay conectividad.

---

## 5. Scripts disponibles

| Script                    | Descripción                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Servidor de desarrollo Astro (`http://localhost:4321`)                                                      |
| `npm run build`           | Compila sitios prerenderizados + servidor Node standalone (`dist/server/entry.mjs`) + PWA                   |
| `npm run preview`         | Previsualiza el build de Astro en local                                                                     |
| `npm start`               | Ejecuta `node --env-file-if-exists=.env ./dist/server/entry.mjs`                                            |
| `npm run check`           | Verificación de tipos con `astro check` y TypeScript estricto (`6.0.x`)                                     |
| `npm run lint`            | Análisis estático con ESLint 10 (`typescript-eslint`, `astro`, `jsx-a11y-x`, `react-hooks`)                 |
| `npm run format`          | Formatea el proyecto con Prettier                                                                           |
| `npm run format:check`    | Comprueba formato sin modificar archivos                                                                    |
| `npm run test`            | Pruebas unitarias y biomecánicas (38 ejercicios × 2 avatares) con Vitest (`tests/unit/`)                    |
| `npm run test:coverage`   | Cobertura V8 en `src/features/motor3d/core` y `src/lib` (`unit` + `integration`, umbral `>= 80 %`)          |
| `npm run test:int`        | Pruebas de integración en MySQL sobre `bd_plan_hibrido_test` (`tests/integration/`)                         |
| `npm run test:e2e`        | Pruebas E2E y accesibilidad (`axe-core`) con Playwright en Chromium, Firefox y WebKit                       |
| `npm run verify`          | Puerta integral: `check`, `lint`, `test`, `test:int` y `build`                                              |
| `npm run capturas`        | Genera capturas frontal/lateral y láminas de los 38 ejercicios en `.capturas/` (`--lote=`, `--ejercicios=`) |
| `npm run db:create`       | Crea las bases `bd_plan_hibrido` y `bd_plan_hibrido_test` (`utf8mb4_0900_ai_ci`)                            |
| `npm run db:generate`     | Genera migraciones SQL con Drizzle Kit a partir de `src/lib/db/schema/`                                     |
| `npm run db:migrate`      | Aplica migraciones pendientes en desarrollo y pruebas                                                       |
| `npm run db:seed`         | Crea/conserva el usuario demo (`demo@plan.local` / `Demo12345!`) de forma idempotente                       |
| `npm run db:setup`        | Ejecuta `db:create`, `db:migrate` y `db:seed` en secuencia                                                  |
| `npm run db:studio`       | Abre Drizzle Studio sobre la base de desarrollo                                                             |
| `npm run auth:schema`     | Regenera `src/lib/db/schema/auth.ts` con el CLI oficial de Better Auth                                      |
| `npm run assets:avatares` | Compila `public/models/avatar-{hombre,mujer}.glb` y `src/features/motor3d/skeletons/*.json`                 |
| `npm run assets:previews` | Renderiza previsualizaciones `.webm`/`.mp4`/`.webp` y actualiza `public/previews/manifest.json`             |
| `npm run legacy:paridad`  | Valida 100 % de paridad textual de las 5 guías MDX y los 23 hashes SHA-256 del legacy                       |

---

## 6. Cómo agregar un ejercicio nuevo paso a paso

Cada ejercicio del sistema mantiene una **única fuente de verdad** validada por pruebas automáticas (`tests/unit/integridad-plan.test.ts` y `tests/unit/ejercicios-catalogo-completo.test.ts`). Sigue estos pasos en orden:

1. **Declarar el ID y metadatos en el catálogo (`src/data/plan/enlaces.ts`):**
   - Agrega el nuevo identificador en español (snake_case, p. ej. `'press_inclinado'`) a `EXERCISE_IDS`.
   - Añade su entrada en `EXERCISE_CATALOG` (`id`, `order`, `name`, `category`, `contexts`, `origin` y, si corresponde, `variants`).

2. **Definir las cargas por fase (`src/data/plan/cargas.ts`):**
   - Agrega la clave del ejercicio en `CARGAS_POR_EJERCICIO` con los rangos para fases `1`, `2` y `3`. Todas las vistas (guías, calendario, atlas, estudio y precarga de progreso) leerán de aquí.

3. **Crear la ficha de contenido Markdown (`src/content/ejercicios/<id>.md`):**
   - Usa el esquema Zod de `src/content.config.ts` (puedes tomar `src/content/ejercicios/sentadilla_copa.md` como plantilla).
   - Incluye `id`, `orden`, `titulo`, `tituloCorto`, `categoria`, `contextos`, `equipo`, `musculos`, `cue`, `consejos`, `errores` (con los mismos `id` que `faults` en la definición 3D), `prescripciones`, `origen` y, si aplica, `variantes`.

4. **Crear la definición procedural 3D y sus checks biomecánicos (`src/features/ejercicios/definiciones/<id>.ts`):**
   - Construye poses usando los ayudantes anatómicos de `src/features/motor3d/core/skeleton/anatomy.ts` (`hip`, `knee`, `ankle`, `spine`, `shoulder`, `clavicle`, `elbow`, `forearm`, `wrist`, `neck`) en el marco normalizado T-pose (**+Y arriba, +Z frente, +X izquierda del avatar**).
   - Declara `environment` (`'casa' | 'exterior'`), `equipment` / `props`, `tempo`, `poses`, `timeline`, `ik`, `muscles`, `angles`, `faults`, `variants` (opcional), `camera`, `voice` y `checks` (`BiomechCheck[]`).
   - Puedes ajustar poses en vivo abriendo `/dev/pose-lab` con `npm run dev` y usando el botón **"Copiar como TS"**.

5. **Registrar la definición (`src/features/ejercicios/definitionsIndex.ts`):**
   - Importa la nueva definición, llámala con `registerExerciseDefinition(...)` y re-expórtala.

6. **Enlazar en sesiones o guías (si forma parte del plan semanal):**
   - En `src/data/plan/sesiones.ts` usa la sintaxis segura `[[<id>|texto visible]]`.
   - En `src/content/guias/*.mdx` enlaza a `/ejercicios/<id>` y usa `<Carga id="<id>" desde={1} hasta={3} />` para las cargas.

7. **Agregar pruebas biomecánicas y de integridad (`tests/unit/`):**
   - Añade la verificación en la suite del lote correspondiente usando `assertExercisePassesBothAvatars(...)` de `tests/unit/_exerciseTestHelper.ts` (evalúa `>= 240` cuadros en `hombre` y `mujer`, límites anatómicos, suelo `<= 0.5 cm`, agarre `<= 3 mm`, continuidad y errores comunes).

8. **Generar capturas de inspección y previsualizaciones del Atlas:**

   ```bash
   npm run build
   npm run capturas -- --ejercicios=<id>
   npm run assets:previews -- --only=<id>
   ```
   - Revisa visualmente la lámina generada en `.capturas/laminas/` (vistas frontal y lateral en ambos avatares) y verifica los archivos creados en `public/previews/{hombre,mujer}/` + `public/previews/manifest.json`.

9. **Ejecutar la verificación completa:**
   ```bash
   npm run format:check
   npm run verify
   npm run test:e2e
   ```

---

## 7. Cómo regenerar avatares y previsualizaciones

### Regenerar avatares (`npm run assets:avatares`)

- **Fuentes originales:** `assets-src/avatares/quaternius-ubc/` (paquete CC0 _Universal Base Characters_, documentado en `public/models/LICENCIAS.md`).
- **Comando:**

  ```bash
  npm run assets:avatares
  ```

- **Qué produce `scripts/build-avatars.ts`:**
  1. Renombra huesos al esquema canónico **VRM 1.0 Humanoid** (`52` huesos articulados + marcadores distales), normaliza T-pose, escala antropométrica real (`1.72 m` hombre, `1.62 m` mujer) y pies apoyados en `Y = 0`.
  2. Calcula los atributos por vértice `_REGION`, `_REGION_W` (36 canales musculares) y `_ZONE` (ropa deportiva por zonas).
  3. Comprime texturas a **WebP** y geometría con **`EXT_meshopt_compression`** (sin Draco ni KTX2 externos), validando el presupuesto `<= 2.5 MB` por `.glb`.
  4. Escribe:
     - `public/models/avatar-hombre.glb` y `public/models/avatar-mujer.glb`
     - `src/features/motor3d/skeletons/hombre.json` y `src/features/motor3d/skeletons/mujer.json`
- **Post-paso obligatorio:** tras regenerar los `.glb`, ejecuta `npm run test` (para revalidar la biomecánica sobre los esqueletos actualizados) y regenera las previsualizaciones con `npm run assets:previews`, ya que `manifest.json` incluye el hash SHA-256 de ambos `.glb`.

### Regenerar previsualizaciones del Atlas (`npm run assets:previews`)

- **Requisito previo:** compilar antes con `npm run build` (el script levanta `./dist/server/entry.mjs` en modo `DEV_TOOLS=true` y renderiza vía `/dev/render` con Playwright + `mediabunny`).
- **Comandos:**

  ```bash
  # Incremental: regenera solo entradas faltantes o con hash desactualizado
  npm run assets:previews

  # Forzar regeneración completa (108 configuraciones = 54 variantes × 2 avatares)
  npm run assets:previews -- --force

  # Regenerar un subconjunto específico
  npm run assets:previews -- --only=sentadilla_copa,puente_gluteo --avatar=hombre
  ```

- **Opciones CLI soportadas:** `--force`, `--only=id1,id2`, `--avatar=hombre|mujer`, `--w=640`, `--h=480`, `--fps=30`, `--concurrency=2`.
- **Salidas y validación:**
  - Genera `.webm` (VP9), `.mp4` (H.264 cuando el navegador soporta WebCodecs `avc`) y póster `.webp` en `public/previews/<avatar>/`, respetando automáticamente el límite `<= 400 kB` por archivo (`RNF-02`).
  - Actualiza `public/previews/manifest.json` con los hashes de cada definición y `.glb`. La prueba unitaria `tests/unit/motor3d-previews-manifest.test.ts` detecta cualquier entrada faltante, corrupta, sobrepeso o desactualizada.

---

## 8. Estructura de carpetas (`app/`)

```text
app/
  astro.config.mjs         # Astro 7 (output static + @astrojs/node standalone), React, MDX, Tailwind 4, PWA, astro:env
  drizzle.config.ts        # Configuración Drizzle Kit (MySQL 8)
  eslint.config.js         # ESLint 10 flat config (typescript-eslint, astro, jsx-a11y-x, react-hooks)
  playwright.config.ts     # E2E multi-navegador (Chromium, Firefox, WebKit) + axe-core
  vitest.config.ts         # Proyectos unit e integration + cobertura V8 (motor3d/core y src/lib)
  assets-src/avatares/     # Modelos fuente CC0 originales y licencias (no servidos en producción)
  drizzle/                 # Migraciones SQL generadas
  public/
    icons/                 # Favicon SVG e íconos PWA (192, 512, maskable)
    models/                # avatar-hombre.glb, avatar-mujer.glb y LICENCIAS.md (CC0 1.0)
    previews/              # 108 configuraciones × (.webm, .mp4, .webp) + manifest.json
  scripts/                 # db-*, build-avatars, render-previews, capturas, check-paridad, run-e2e, audit-fase11
  src/
    actions/               # Astro Actions tipadas con Zod (checklist, registro, perfil, preferencias)
    assets/ilustraciones/  # 11 ilustraciones legacy optimizadas con astro:assets
    components/
      guias/               # Carga, Ilustracion, GuiaNav
      layout/              # BaseLayout, Header, Footer, MobileNav, UserBadge, UserNavAction
      ui/                  # Button, Pill, Tabs, Card, Banner, Modal, TextoEnriquecido
    content/
      ejercicios/          # 38 fichas Markdown validadas con Zod
      guias/               # 5 guías MDX con paridad 1:1 respecto al legacy
    data/plan/             # Fuente única: enlaces, cargas, fases, semanas, sesiones, running, nutricion
    features/
      calendario/          # Calendario interactivo, cálculo semana actual / ciclo A-B, checklist
      cuenta/              # Formularios auth/perfil en español y validadores
      ejercicios/          # 38 definiciones procedurales, registry, Atlas y tarjetas de previsualización
      motor3d/
        core/              # Núcleo TS puro sin React/DOM (skeleton, tempo, pose, ik, hands, limits, measure, muscles, validate, solver)
        dev/               # Pose Lab y renderizador de previsualizaciones
        equipment/         # Mancuerna, barra plana, barra Z, rodillo abdominal, colchoneta y agarres
        props/             # Pared, escalón, marco de puerta, borde de cama, toalla, terreno con pendiente
        render/            # Stage, AvatarModel, GhostAvatar, MuscleMaterial, AngleArcs, OverlayCanvas, Recorder, CompareStage, Quality
        skeletons/         # hombre.json, mujer.json, prueba.json
        studio/            # Studio, Controls, InfoPanel, Legend, RecordModal, CompareStudio, voice, repCounter, shortcuts
      nutricion/           # Pestañas interactivas de nutrición y menú peruano
      progreso/            # CRUD de registros, precarga desde calendario, parser/serializador CSV RFC 4180
    lib/                   # auth, auth-client, env, fechas, returnUrl, textoEnriquecido, db/(client, schema, queries)
    middleware.ts          # Resolución de sesión Better Auth, protección de rutas y Cache-Control: no-store
    pages/                 # Rutas públicas prerenderizadas, SSR autenticadas, /api/* y /dev/*
    styles/global.css      # Tailwind 4 (@theme con tokens legacy y estilos editoriales)
  tests/
    unit/                  # 38 suites unitarias y biomecánicas
    integration/           # Pruebas reales contra MySQL (bd_plan_hibrido_test)
    e2e/                   # Pruebas Playwright + axe-core WCAG 2.2 AA
```

---

## 9. Licencias de activos

Todos los modelos 3D (`public/models/avatar-hombre.glb` y `avatar-mujer.glb`) provienen de **Quaternius — Universal Base Characters** bajo licencia **CC0 1.0 Universal (Dominio Público)**. Consulta el detalle completo, autoría y URLs de origen en [public/models/LICENCIAS.md](./public/models/LICENCIAS.md).
