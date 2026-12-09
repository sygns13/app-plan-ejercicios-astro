import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import rawHombre from '../src/features/motor3d/skeletons/hombre.json';
import rawMujer from '../src/features/motor3d/skeletons/mujer.json';
import {
  MUSCLE_CHANNEL_COUNT,
  clavicle,
  elbow,
  forearm,
  composeBoneEuler,
  getMuscleChannelIndex,
  shoulder,
  solveExerciseFrame,
  spine,
  wrist,
  type AvatarId,
  type ExerciseDefinition,
  type FrameResult,
  type PoseKey,
  type SkeletonDefinition,
} from '../src/features/motor3d/core/index';

const APP_ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = resolve(APP_ROOT, 'test-results/fase6/puerta');

const SKELETONS: Record<AvatarId, SkeletonDefinition> = {
  hombre: rawHombre as unknown as SkeletonDefinition,
  mujer: rawMujer as unknown as SkeletonDefinition,
};

interface PanelRenderPayload {
  label: string;
  avatarId: AvatarId;
  rootPosition: [number, number, number];
  boneWorldQuaternions: FrameResult['boneWorldQuaternions'];
  muscleActivation: number[];
  faultActivation: number[];
  timeSec: number;
  camPos: [number, number, number];
  target: [number, number, number];
  fov?: number;
  focusBone?: string;
  focusOffset?: [number, number, number];
  showFloorShadow?: boolean;
}

interface SheetSpec {
  file: string;
  title: string;
  subtitle: string;
  panels: PanelRenderPayload[];
}

function buildStaticFrame(
  avatarId: AvatarId,
  pose: PoseKey,
  ik: ExerciseDefinition['ik'] = [],
  activeChannels: Array<{ ch: number; level: number }> = [],
  faultChannels: Array<{ ch: number; level: number }> = [],
): FrameResult {
  const skeleton = SKELETONS[avatarId];
  const def: ExerciseDefinition = {
    id: 'sentadilla_copa',
    category: 'pierna',
    contexts: ['F'],
    environment: 'casa',
    equipment: [],
    tempo: {
      kind: 'reps',
      eccentric: 2,
      bottomHold: 1,
      concentric: 1,
      topHold: 1,
      startAt: 'top',
    },
    poses: { unica: pose },
    timeline: [
      { at: 'start', pose: 'unica' },
      { at: 'end', pose: 'unica' },
    ],
    ik,
    muscles: [],
    angles: [],
    faults: [],
    camera: { default: { position: [0, 1, 3], target: [0, 0.9, 0] } },
    checks: [],
    secondaryMotion: { breathing: false },
  };

  const frame = solveExerciseFrame(def, skeleton, { timeSec: 0 });
  const act = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
  const flt = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
  for (const a of activeChannels) act[a.ch] = a.level;
  for (const f of faultChannels) flt[f.ch] = f.level;
  frame.muscleActivation = act;
  frame.faultActivation = flt;
  return frame;
}

function channelsBothSides(
  regions: Array<[Parameters<typeof getMuscleChannelIndex>[0], number]>,
): Array<{ ch: number; level: number }> {
  const out: Array<{ ch: number; level: number }> = [];
  for (const [reg, level] of regions) {
    out.push({ ch: getMuscleChannelIndex(reg, 'left'), level });
    out.push({ ch: getMuscleChannelIndex(reg, 'right'), level });
  }
  return out;
}

function buildAllSheets(): SheetSpec[] {
  // 1) T-pose identidad ({})
  const tHombre = buildStaticFrame('hombre', {});
  const tMujer = buildStaticFrame('mujer', {});

  // 2) Sentadilla con IK de pies plantados y resaltado turquesa en cuádriceps/glúteos/abdomen
  const squatMuscles = channelsBothSides([
    ['cuadriceps', 0.95],
    ['gluteos', 0.9],
    ['isquios', 0.55],
    ['abdomen', 0.6],
  ]);

  const buildSquatFor = (avatarId: AvatarId, withFault = false): FrameResult => {
    const sk = SKELETONS[avatarId];
    const footX = Math.abs(sk.bones.leftUpperLeg!.localOffset[0]) * 1.45;
    const ankleRestY =
      sk.hipHeight +
      sk.bones.leftUpperLeg!.localOffset[1] +
      sk.bones.leftLowerLeg!.localOffset[1] +
      sk.bones.leftFoot!.localOffset[1];

    const squatPose: PoseKey = {
      root: { position: [0, 0.63, -0.15] },
      bones: {
        ...spine({ flex: withFault ? 38 : 22 }),
        leftUpperArm: shoulder('left', { flex: 82, abd: 10 }),
        rightUpperArm: shoulder('right', { flex: 82, abd: 10 }),
        leftLowerArm: elbow('left', 18),
        rightLowerArm: elbow('right', 18),
      },
      hands: { left: 'relajada', right: 'relajada' },
      gaze: 'forward',
    };

    const ik: ExerciseDefinition['ik'] = [
      {
        chain: 'leftLeg',
        target: { kind: 'world', position: [footX, ankleRestY, 0.03] },
        pole: [footX * (withFault ? 0.35 : 1.75), 0.5, 0.85],
        alignEnd: 'ground',
      },
      {
        chain: 'rightLeg',
        target: { kind: 'world', position: [-footX, ankleRestY, 0.03] },
        pole: [-footX * (withFault ? 0.35 : 1.75), 0.5, 0.85],
        alignEnd: 'ground',
      },
    ];

    const faults = withFault
      ? channelsBothSides([
          ['cuadriceps', 0.95],
          ['aductores', 0.9],
          ['lumbar', 1.0],
        ])
      : [];

    return buildStaticFrame(avatarId, squatPose, ik, withFault ? [] : squatMuscles, faults);
  };

  const sqHombre = buildSquatFor('hombre', false);
  const sqMujer = buildSquatFor('mujer', false);

  // 3) Brazos arriba (abducción completa 172° + elevación escapular + activación deltoides/trapecio)
  const overheadPose: PoseKey = {
    root: { position: [0, 1, 0] },
    bones: {
      leftShoulder: clavicle('left', { elev: 14 }),
      rightShoulder: clavicle('right', { elev: 14 }),
      leftUpperArm: shoulder('left', { abd: 172, flex: 8, rot: 15 }),
      rightUpperArm: shoulder('right', { abd: 172, flex: 8, rot: 15 }),
      leftLowerArm: elbow('left', 6),
      rightLowerArm: elbow('right', 6),
    },
    hands: { left: 'plana', right: 'plana' },
    gaze: 'forward',
  };
  const overheadMuscles = channelsBothSides([
    ['deltoideLateral', 0.95],
    ['deltoideAnterior', 0.85],
    ['trapecioRomboides', 0.8],
    ['abdomen', 0.45],
  ]);
  const ohHombre = buildStaticFrame('hombre', overheadPose, [], overheadMuscles);
  const ohMujer = buildStaticFrame('mujer', overheadPose, [], overheadMuscles);

  // 4) Puño cerrado (mano izquierda) y mano abierta (mano derecha) en T-pose horizontal
  // En T-pose los dedos apuntan a ±X y la palma mira a -Y; al supinar antebrazo (-90°),
  // la palma y los 5 dedos miran directamente hacia la cámara frontal (+Z) sin escorzo.
  const handsShowcasePose: PoseKey = {
    root: { position: [0, 1, 0] },
    bones: {
      leftUpperArm: shoulder('left', { abd: 82, flex: 12 }),
      rightUpperArm: shoulder('right', { abd: 82, flex: 12 }),
      leftLowerArm: composeBoneEuler(elbow('left', 14), forearm('left', -82)),
      rightLowerArm: composeBoneEuler(elbow('right', 10), forearm('right', -85)),
      leftHand: wrist('left', { flex: 0 }),
      rightHand: wrist('right', { flex: 0 }),
    },
    hands: {
      left: 'puno_relajado',
      right: 'plana',
    },
  };
  const hnHombre = buildStaticFrame('hombre', handsShowcasePose);
  const hnMujer = buildStaticFrame('mujer', handsShowcasePose);

  // 5) Demostración dedicada de T6.4 MuscleMaterial (activación turquesa anterior/posterior + error rojo)
  const sqHombreFault = buildSquatFor('hombre', true);
  const sqMujerFault = buildSquatFor('mujer', true);
  const posteriorActive = buildStaticFrame(
    'hombre',
    overheadPose,
    [],
    channelsBothSides([
      ['dorsales', 0.95],
      ['trapecioRomboides', 0.9],
      ['gluteos', 0.85],
      ['isquios', 0.85],
      ['gemelos', 0.9],
    ]),
  );

  const toPanel = (
    label: string,
    avatarId: AvatarId,
    f: FrameResult,
    camPos: [number, number, number],
    target: [number, number, number],
    extra: Partial<PanelRenderPayload> = {},
  ): PanelRenderPayload => ({
    label,
    avatarId,
    rootPosition: f.rootPosition,
    boneWorldQuaternions: f.boneWorldQuaternions,
    muscleActivation: f.muscleActivation,
    faultActivation: f.faultActivation,
    timeSec: 0.28,
    camPos,
    target,
    ...extra,
  });

  return [
    {
      file: 'puerta-f6-01-tpose.png',
      title:
        'Puerta F6 · Pose Base — T-Pose (Retarget Identidad rig.ts + Vestimenta Deportiva _ZONE)',
      subtitle: 'avatar-hombre.glb (1.72 m · 449 kB) y avatar-mujer.glb (1.62 m · 524 kB) ≤ 2.5 MB',
      panels: [
        toPanel('Hombre (1.72 m) · Frontal', 'hombre', tHombre, [0, 0.92, 3.45], [0, 0.88, 0]),
        toPanel('Hombre · 3/4 Lateral', 'hombre', tHombre, [2.15, 1.22, 2.55], [0, 0.88, 0]),
        toPanel('Mujer (1.62 m) · Frontal', 'mujer', tMujer, [0, 0.88, 3.35], [0, 0.83, 0]),
        toPanel('Mujer · 3/4 Lateral', 'mujer', tMujer, [2.05, 1.16, 2.45], [0, 0.83, 0]),
      ],
    },
    {
      file: 'puerta-f6-02-sentadilla.png',
      title: 'Puerta F6 · Pose de Prueba 1 — Sentadilla (IK Plantar + Resaltado Muscular #0D9488)',
      subtitle:
        'Mismo código de pose e IK aplicado a Hombre y Mujer · Cuádriceps, glúteos y core activos',
      panels: [
        toPanel('Hombre · Sentadilla Frontal', 'hombre', sqHombre, [0, 0.78, 2.85], [0, 0.68, 0]),
        toPanel(
          'Hombre · Sentadilla Lateral',
          'hombre',
          sqHombre,
          [2.65, 0.78, 0.15],
          [0, 0.68, -0.05],
        ),
        toPanel('Mujer · Sentadilla Frontal', 'mujer', sqMujer, [0, 0.74, 2.75], [0, 0.64, 0]),
        toPanel(
          'Mujer · Sentadilla Lateral',
          'mujer',
          sqMujer,
          [2.55, 0.74, 0.15],
          [0, 0.64, -0.05],
        ),
      ],
    },
    {
      file: 'puerta-f6-03-brazos-arriba.png',
      title: 'Puerta F6 · Pose de Prueba 2 — Brazos Arriba (172° Abducción + Elevación Escapular)',
      subtitle: 'Activación muscular turquesa (#0D9488) en deltoides y trapecio en ambos avatares',
      panels: [
        toPanel(
          'Hombre · Brazos Arriba Frontal',
          'hombre',
          ohHombre,
          [0, 1.12, 3.85],
          [0, 1.06, 0],
        ),
        toPanel('Hombre · Brazos Arriba 3/4', 'hombre', ohHombre, [2.25, 1.32, 2.95], [0, 1.06, 0]),
        toPanel('Mujer · Brazos Arriba Frontal', 'mujer', ohMujer, [0, 1.06, 3.7], [0, 1.0, 0]),
        toPanel('Mujer · Brazos Arriba 3/4', 'mujer', ohMujer, [2.15, 1.26, 2.85], [0, 1.0, 0]),
      ],
    },
    {
      file: 'puerta-f6-04-manos-puno-abierta.png',
      title:
        'Puerta F6 · Pose de Prueba 3 — Puño Cerrado vs. Mano Abierta (30 Falanges Articuladas)',
      subtitle: '5 dedos × 3 falanges por mano (pulgar incluido) en Hombre y Mujer',
      panels: [
        toPanel('Hombre · Puño Cerrado (Izq.)', 'hombre', hnHombre, [0, 1, 1], [0, 1, 0], {
          focusBone: 'leftMiddleProximal',
          focusOffset: [-0.03, 0.05, 0.58],
          fov: 28,
        }),
        toPanel('Hombre · Mano Abierta (Der.)', 'hombre', hnHombre, [0, 1, 1], [0, 1, 0], {
          focusBone: 'rightMiddleProximal',
          focusOffset: [-0.04, 0.03, 0.72],
          fov: 28,
        }),
        toPanel('Mujer · Puño Cerrado (Izq.)', 'mujer', hnMujer, [0, 1, 1], [0, 1, 0], {
          focusBone: 'leftMiddleProximal',
          focusOffset: [-0.03, 0.05, 0.54],
          fov: 28,
        }),
        toPanel('Mujer · Mano Abierta (Der.)', 'mujer', hnMujer, [0, 1, 1], [0, 1, 0], {
          focusBone: 'rightMiddleProximal',
          focusOffset: [-0.04, 0.03, 0.66],
          fov: 28,
        }),
      ],
    },
    {
      file: 'puerta-f6-05-material-muscular-error.png',
      title:
        'Verificación T6.4 · MuscleMaterial.ts — Cadena Posterior (#0D9488) y Modo Error (#DC2626)',
      subtitle:
        'Shader GLSL por vértice/fragmento (_region, _region_w, _zone, uActivation[36], uFault[36])',
      panels: [
        toPanel(
          'Hombre · Cadena Posterior (#0D9488)',
          'hombre',
          posteriorActive,
          [0.35, 1.08, -3.55],
          [0, 0.98, 0],
        ),
        toPanel(
          'Hombre · Error Valgo/Lumbar (#DC2626)',
          'hombre',
          sqHombreFault,
          [1.45, 0.92, 2.35],
          [0, 0.68, 0],
        ),
        toPanel(
          'Mujer · Sentadilla Correcta (#0D9488)',
          'mujer',
          sqMujer,
          [1.38, 0.88, 2.25],
          [0, 0.64, 0],
        ),
        toPanel(
          'Mujer · Error Valgo/Lumbar (#DC2626)',
          'mujer',
          sqMujerFault,
          [1.38, 0.88, 2.25],
          [0, 0.64, 0],
        ),
      ],
    },
  ];
}

async function bundleBrowserRendererJs(): Promise<string> {
  const entryCode = `
    import * as THREE from 'three';
    import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
    import { MeshoptDecoder } from 'meshoptimizer';
    import { applyCanonicalKinematicsToRig, bindNormalizedRig } from './src/features/motor3d/core/skeleton/rig';
    import { applyMuscleMaterialToAvatar } from './src/features/motor3d/render/MuscleMaterial';

    const canvas = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(1600, 800, false);
    renderer.setScissorTest(true);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.AgXToneMapping ?? THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    function loadGlb(url) {
      return new Promise((res, rej) => loader.load(url, res, undefined, rej));
    }

    function buildStudioScene() {
      const scene = new THREE.Scene();
      scene.environment = envTex;

      const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.95);
      scene.add(hemi);

      const dir = new THREE.DirectionalLight(0xffffff, 1.9);
      dir.position.set(2.2, 3.8, 2.8);
      dir.castShadow = true;
      dir.shadow.mapSize.set(2048, 2048);
      dir.shadow.camera.near = 0.5;
      dir.shadow.camera.far = 12;
      const d = 1.8;
      dir.shadow.camera.left = -d;
      dir.shadow.camera.right = d;
      dir.shadow.camera.top = d;
      dir.shadow.camera.bottom = -d;
      dir.shadow.bias = -0.0005;
      scene.add(dir);

      const fill = new THREE.DirectionalLight(0xe2e8f0, 0.65);
      fill.position.set(-2.4, 2.0, -2.0);
      scene.add(fill);

      // Piso claro tipo "casa" (design.md §5.10) + colchoneta deportiva sutil
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9, metalness: 0.0 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.008, 1.75),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.02 })
      );
      mat.position.set(0, 0.004, 0);
      mat.receiveShadow = true;
      scene.add(mat);

      return scene;
    }

    window.renderPuertaSheet = async function renderPuertaSheet(sheet) {
      document.getElementById('title').textContent = sheet.title;
      document.getElementById('subtitle').textContent = sheet.subtitle;
      const labelsEl = document.getElementById('labels');
      labelsEl.innerHTML = '';
      for (const p of sheet.panels) {
        const span = document.createElement('span');
        span.className = 'pill';
        span.textContent = p.label;
        labelsEl.appendChild(span);
      }

      const W = 1600;
      const H = 800;
      const count = sheet.panels.length;
      const panelW = Math.floor(W / count);

      for (let i = 0; i < count; i++) {
        const p = sheet.panels[i];
        const scene = buildStudioScene();
        const gltf = await loadGlb('/models/avatar-' + p.avatarId + '.glb');

        gltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            obj.frustumCulled = false;
          }
        });

        const matCtrl = applyMuscleMaterialToAvatar(gltf.scene, { avatarId: p.avatarId });
        const rigBinding = bindNormalizedRig(gltf.scene);

        applyCanonicalKinematicsToRig(rigBinding, p.rootPosition, p.boneWorldQuaternions);
        matCtrl.setChannels(p.muscleActivation, p.faultActivation, p.timeSec);
        gltf.scene.updateMatrixWorld(true);
        scene.add(gltf.scene);

        let target = new THREE.Vector3(...p.target);
        let camPos = new THREE.Vector3(...p.camPos);

        if (p.focusBone && rigBinding.bones[p.focusBone]) {
          rigBinding.bones[p.focusBone].node.getWorldPosition(target);
          camPos = target.clone().add(new THREE.Vector3(...(p.focusOffset || [0, 0.1, 0.35])));
        }

        const cam = new THREE.PerspectiveCamera(p.fov || 34, panelW / H, 0.03, 25);
        cam.position.copy(camPos);
        cam.lookAt(target);

        const x = i * panelW;
        renderer.setViewport(x, 0, panelW, H);
        renderer.setScissor(x, 0, panelW, H);
        renderer.setClearColor(i % 2 === 0 ? 0xf8fafc : 0xf1f5f9, 1);
        renderer.clear();
        renderer.render(scene, cam);

        matCtrl.dispose();
      }
      return true;
    };

    window.__ready = true;
  `;

  const result = await build({
    stdin: {
      contents: entryCode,
      resolveDir: APP_ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    write: false,
  });

  return result.outputFiles[0]!.text;
}

function buildHtmlShell(): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #f8fafc;
      color: #0f172a;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      overflow: hidden;
    }
    #stage { display: block; width: 1600px; height: 800px; }
    .header {
      position: fixed;
      top: 12px;
      left: 18px;
      right: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(15, 23, 42, 0.93);
      color: #f8fafc;
      border-bottom: 3px solid #0d9488;
      border-radius: 10px;
      padding: 8px 16px;
      font-size: 13px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
    }
    .header strong { color: #5eead4; font-size: 15px; }
    .labels {
      position: fixed;
      bottom: 12px;
      left: 0;
      right: 0;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      justify-items: center;
    }
    .pill {
      background: rgba(15, 23, 42, 0.9);
      color: #f8fafc;
      padding: 5px 14px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <canvas id="stage" width="1600" height="800"></canvas>
  <div class="header">
    <strong id="title"></strong>
    <span id="subtitle"></span>
  </div>
  <div class="labels" id="labels"></div>
  <script type="module" src="/bundle.js"></script>
</body>
</html>`;
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  const bundledJs = await bundleBrowserRendererJs();
  const htmlShell = buildHtmlShell();
  const sheets = buildAllSheets();

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);

    if (pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlShell);
      return;
    }
    if (pathname === '/bundle.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(bundledJs);
      return;
    }
    if (pathname.startsWith('/models/')) {
      const safe = normalize(join(APP_ROOT, 'public', pathname));
      if (existsSync(safe) && statSync(safe).isFile()) {
        const ext = extname(safe).toLowerCase();
        const mime = ext === '.glb' ? 'model/gltf-binary' : 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
        res.end(readFileSync(safe));
        return;
      }
    }

    res.writeHead(404);
    res.end('Not found');
  });

  const baseUrl = await new Promise<string>((resUrl) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resUrl(`http://127.0.0.1:${port}`);
    });
  });

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 800 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') pageErrors.push(msg.text());
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean((window as unknown as { __ready?: boolean }).__ready));

    for (const sheet of sheets) {
      await page.evaluate(async (s) => {
        const w = window as unknown as { renderPuertaSheet: (arg: unknown) => Promise<boolean> };
        await w.renderPuertaSheet(s);
      }, sheet);

      if (pageErrors.length > 0) {
        throw new Error(`Errores WebGL/consola durante ${sheet.file}: ${pageErrors.join(' | ')}`);
      }

      const outPath = join(OUT_DIR, sheet.file);
      await page.screenshot({ path: outPath });
      console.info(`Captura generada: ${outPath}`);
    }
  } finally {
    await browser.close();
    await new Promise<void>((resClose) => server.close(() => resClose()));
  }
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isDirectExecution) {
  await main();
}
