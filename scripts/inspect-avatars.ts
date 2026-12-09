import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { NodeIO, type JSONDocument } from '@gltf-transform/core';
import {
  ARTICULATED_BONES,
  FINGER_NAMES,
  OPTIONAL_CRANIAL_BONES,
  SPINE_BONES,
  getFingerBones,
  type HumanBone,
} from '../src/features/motor3d/core/index';

const APP_ROOT = resolve(import.meta.dirname, '..');
const UBC_ROOT = resolve(
  APP_ROOT,
  'assets-src/avatares/quaternius-ubc/Universal Base Characters[Standard]',
);
const OUT_DIR = resolve(APP_ROOT, 'test-results/fase6/candidatos');

/**
 * Tabla de mapeo 1:1 desde el rig UE/Godot de Quaternius Universal Base Characters
 * hacia el esqueleto canónico VRM 1.0 (`HumanBone`).
 */
export const QUATERNIUS_TO_CANONICAL_BONE: Record<string, HumanBone> = {
  pelvis: 'hips',
  spine_01: 'spine',
  spine_02: 'chest',
  spine_03: 'upperChest',
  neck_01: 'neck',
  Head: 'head',

  clavicle_l: 'leftShoulder',
  upperarm_l: 'leftUpperArm',
  lowerarm_l: 'leftLowerArm',
  hand_l: 'leftHand',

  thumb_01_l: 'leftThumbMetacarpal',
  thumb_02_l: 'leftThumbProximal',
  thumb_03_l: 'leftThumbDistal',
  index_01_l: 'leftIndexProximal',
  index_02_l: 'leftIndexIntermediate',
  index_03_l: 'leftIndexDistal',
  middle_01_l: 'leftMiddleProximal',
  middle_02_l: 'leftMiddleIntermediate',
  middle_03_l: 'leftMiddleDistal',
  ring_01_l: 'leftRingProximal',
  ring_02_l: 'leftRingIntermediate',
  ring_03_l: 'leftRingDistal',
  pinky_01_l: 'leftLittleProximal',
  pinky_02_l: 'leftLittleIntermediate',
  pinky_03_l: 'leftLittleDistal',

  clavicle_r: 'rightShoulder',
  upperarm_r: 'rightUpperArm',
  lowerarm_r: 'rightLowerArm',
  hand_r: 'rightHand',

  thumb_01_r: 'rightThumbMetacarpal',
  thumb_02_r: 'rightThumbProximal',
  thumb_03_r: 'rightThumbDistal',
  index_01_r: 'rightIndexProximal',
  index_02_r: 'rightIndexIntermediate',
  index_03_r: 'rightIndexDistal',
  middle_01_r: 'rightMiddleProximal',
  middle_02_r: 'rightMiddleIntermediate',
  middle_03_r: 'rightMiddleDistal',
  ring_01_r: 'rightRingProximal',
  ring_02_r: 'rightRingIntermediate',
  ring_03_r: 'rightRingDistal',
  pinky_01_r: 'rightLittleProximal',
  pinky_02_r: 'rightLittleIntermediate',
  pinky_03_r: 'rightLittleDistal',

  thigh_l: 'leftUpperLeg',
  calf_l: 'leftLowerLeg',
  foot_l: 'leftFoot',
  ball_l: 'leftToes',

  thigh_r: 'rightUpperLeg',
  calf_r: 'rightLowerLeg',
  foot_r: 'rightFoot',
  ball_r: 'rightToes',
};

interface MeshStats {
  meshName: string;
  materialName: string;
  vertices: number;
  triangles: number;
  attributes: string[];
}

interface CandidateAudit {
  id: 'hombre' | 'mujer';
  sourceBodyFile: string;
  sourceHairFile: string;
  license: {
    spdx: string;
    url: string;
    sourceUrl: string;
    verifiedFromFile: boolean;
  };
  skeleton: {
    totalSkinJoints: number;
    mappedArticulatedCount: number;
    requiredArticulatedCount: number;
    missingArticulatedBones: HumanBone[];
    optionalCranialPresent: HumanBone[];
    leafHelperJoints: string[];
    unmappedNonLeafJoints: string[];
    spineSegments: number;
    hasClavicles: boolean;
    hasToes: boolean;
    fingersWith3PhalangesPerHand: { left: number; right: number };
    armRestAngleDegFromHorizontal: { left: number; right: number };
    isNativeTPose: boolean;
  };
  geometry: {
    bodyMeshes: MeshStats[];
    hairMeshes: MeshStats[];
    totalVerticesWithHair: number;
    totalTrianglesWithHair: number;
    withinTriangleBudget20k: boolean;
    rawBoundingBoxMeters: {
      min: [number, number, number];
      max: [number, number, number];
      heightMeters: number;
      wingspanMeters: number;
    };
  };
  notes: string[];
}

const URI_FALLBACKS: Record<string, string> = {
  'T_Hair_1_Normal_png.png': 'T_Hair_1_Normal.png',
  'T_Hair_2_Normal_png.png': 'T_Hair_2_Normal.png',
  'T_Eye_Normal_png.png': 'T_Eye_Normal.png',
};

function readGltfWithFixedUris(gltfPath: string): {
  io: NodeIO;
  tempJsonText: string;
  brokenUris: string[];
} {
  const raw = readFileSync(gltfPath, 'utf8');
  const parsed = JSON.parse(raw) as { images?: Array<{ uri?: string }> };
  const brokenUris: string[] = [];
  const dir = resolve(gltfPath, '..');

  for (const img of parsed.images ?? []) {
    if (img.uri && !existsSync(join(dir, img.uri))) {
      const fixed = URI_FALLBACKS[img.uri];
      if (fixed && existsSync(join(dir, fixed))) {
        brokenUris.push(`${img.uri} -> ${fixed}`);
        img.uri = fixed;
      }
    }
  }

  return {
    io: new NodeIO(),
    tempJsonText: JSON.stringify(parsed),
    brokenUris,
  };
}

async function auditCandidate(
  id: 'hombre' | 'mujer',
  bodyRelPath: string,
  hairRelPath: string,
): Promise<CandidateAudit> {
  const bodyPath = join(UBC_ROOT, bodyRelPath);
  const hairPath = join(UBC_ROOT, hairRelPath);
  const licensePath = join(UBC_ROOT, 'License_Standard.txt');
  const licenseText = readFileSync(licensePath, 'utf8');
  const verifiedCC0 =
    licenseText.includes('CC0 1.0 Universal') &&
    licenseText.includes('https://creativecommons.org/publicdomain/zero/1.0/');

  const { io, tempJsonText, brokenUris } = readGltfWithFixedUris(bodyPath);
  const bodyDir = resolve(bodyPath, '..');
  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  const readBytes = (p: string): Uint8Array<ArrayBuffer> => {
    const buf = readFileSync(p);
    const out = new Uint8Array(buf.byteLength);
    out.set(buf);
    return out;
  };
  const parsedBody = JSON.parse(tempJsonText) as JSONDocument['json'];
  for (const b of parsedBody.buffers ?? []) {
    if (b.uri) resources[b.uri] = readBytes(join(bodyDir, b.uri));
  }
  for (const img of parsedBody.images ?? []) {
    if (img.uri) resources[img.uri] = readBytes(join(bodyDir, img.uri));
  }

  const doc = await io.readJSON({ json: parsedBody, resources });
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  if (!skin) {
    throw new Error(`El modelo ${bodyRelPath} no contiene ningún Skin glTF.`);
  }

  const joints = skin.listJoints();
  const mappedSet = new Set<HumanBone>();
  const jointWorldPos = new Map<HumanBone, [number, number, number]>();
  const leafHelperJoints: string[] = [];
  const unmappedNonLeafJoints: string[] = [];

  for (const joint of joints) {
    const rawName = joint.getName();
    const canonical = QUATERNIUS_TO_CANONICAL_BONE[rawName];
    if (canonical) {
      mappedSet.add(canonical);
      jointWorldPos.set(canonical, joint.getWorldTranslation());
    } else if (rawName === 'root' || rawName.endsWith('_leaf_l') || rawName.endsWith('_leaf_r')) {
      leafHelperJoints.push(rawName);
    } else {
      unmappedNonLeafJoints.push(rawName);
    }
  }

  const missingArticulatedBones = ARTICULATED_BONES.filter((b) => !mappedSet.has(b));
  const optionalCranialPresent = [...OPTIONAL_CRANIAL_BONES].filter((b) => mappedSet.has(b));

  const countValidFingers = (side: 'left' | 'right'): number => {
    let ok = 0;
    for (const finger of FINGER_NAMES) {
      const trio = getFingerBones(side, finger);
      if (trio.every((b) => mappedSet.has(b))) {
        ok++;
      }
    }
    return ok;
  };

  const calcArmAngleDeg = (upper: HumanBone, hand: HumanBone): number => {
    const p0 = jointWorldPos.get(upper) ?? [0, 0, 0];
    const p1 = jointWorldPos.get(hand) ?? [0, 0, 0];
    const dx = Math.abs(p1[0] - p0[0]);
    const dy = p1[1] - p0[1];
    return Number(((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2));
  };

  const leftArmAngle = calcArmAngleDeg('leftUpperArm', 'leftHand');
  const rightArmAngle = calcArmAngleDeg('rightUpperArm', 'rightHand');

  const collectMeshStats = (
    meshes: ReturnType<typeof root.listMeshes>,
  ): {
    stats: MeshStats[];
    min: [number, number, number];
    max: [number, number, number];
  } => {
    const stats: MeshStats[] = [];
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

    for (const m of meshes) {
      for (const p of m.listPrimitives()) {
        const pos = p.getAttribute('POSITION');
        const idx = p.getIndices();
        const verts = pos?.getCount() ?? 0;
        const tris = idx ? idx.getCount() / 3 : verts / 3;
        stats.push({
          meshName: m.getName(),
          materialName: p.getMaterial()?.getName() ?? '(sin material)',
          vertices: verts,
          triangles: tris,
          attributes: p.listSemantics(),
        });
        if (pos) {
          const pMin = pos.getMin([0, 0, 0]);
          const pMax = pos.getMax([0, 0, 0]);
          for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k]!, pMin[k]!);
            max[k] = Math.max(max[k]!, pMax[k]!);
          }
        }
      }
    }
    return { stats, min, max };
  };

  const bodyGeom = collectMeshStats(root.listMeshes());
  const hairDoc = await new NodeIO().read(hairPath);
  const hairGeom = collectMeshStats(hairDoc.getRoot().listMeshes());

  const totalVerts =
    bodyGeom.stats.reduce((acc, s) => acc + s.vertices, 0) +
    hairGeom.stats.reduce((acc, s) => acc + s.vertices, 0);
  const totalTris =
    bodyGeom.stats.reduce((acc, s) => acc + s.triangles, 0) +
    hairGeom.stats.reduce((acc, s) => acc + s.triangles, 0);

  const notes: string[] = [];
  if (brokenUris.length > 0) {
    notes.push(
      `URIs con sufijo duplicado en el .gltf original corregibles en build-avatars.ts: ${brokenUris.join(', ')}`,
    );
  }
  notes.push(
    `Incluye 12 huesos hoja (*_04_leaf_* y ball_leaf_*) sin pesos de deformación útiles para medir longitud exacta de falanges distales y puntas de pie.`,
  );

  return {
    id,
    sourceBodyFile: bodyRelPath,
    sourceHairFile: hairRelPath,
    license: {
      spdx: 'CC0-1.0',
      url: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: 'https://quaternius.com/packs/universalbasecharacters.html',
      verifiedFromFile: verifiedCC0,
    },
    skeleton: {
      totalSkinJoints: joints.length,
      mappedArticulatedCount: mappedSet.size,
      requiredArticulatedCount: ARTICULATED_BONES.length,
      missingArticulatedBones,
      optionalCranialPresent,
      leafHelperJoints,
      unmappedNonLeafJoints,
      spineSegments: SPINE_BONES.filter((b) => mappedSet.has(b)).length,
      hasClavicles: mappedSet.has('leftShoulder') && mappedSet.has('rightShoulder'),
      hasToes: mappedSet.has('leftToes') && mappedSet.has('rightToes'),
      fingersWith3PhalangesPerHand: {
        left: countValidFingers('left'),
        right: countValidFingers('right'),
      },
      armRestAngleDegFromHorizontal: {
        left: leftArmAngle,
        right: rightArmAngle,
      },
      isNativeTPose: Math.abs(leftArmAngle) < 8 && Math.abs(rightArmAngle) < 8,
    },
    geometry: {
      bodyMeshes: bodyGeom.stats,
      hairMeshes: hairGeom.stats,
      totalVerticesWithHair: totalVerts,
      totalTrianglesWithHair: totalTris,
      withinTriangleBudget20k: totalTris <= 20_000,
      rawBoundingBoxMeters: {
        min: bodyGeom.min.map((v) => Number(v.toFixed(4))) as [number, number, number],
        max: bodyGeom.max.map((v) => Number(v.toFixed(4))) as [number, number, number],
        heightMeters: Number((bodyGeom.max[1] - bodyGeom.min[1]).toFixed(4)),
        wingspanMeters: Number((bodyGeom.max[0] - bodyGeom.min[0]).toFixed(4)),
      },
    },
    notes,
  };
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.gltf': 'model/gltf+json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
};

const INSPECTOR_HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0f172a;
      color: #f8fafc;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      overflow: hidden;
    }
    #stage { display: block; width: 1500px; height: 760px; }
    .hud {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: grid;
    }
    .header {
      position: fixed;
      top: 14px;
      left: 20px;
      right: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(15, 23, 42, 0.86);
      border: 1px solid rgba(13, 148, 136, 0.55);
      border-radius: 10px;
      padding: 8px 16px;
      font-size: 14px;
    }
    .header strong { color: #5eead4; font-size: 16px; }
    .labels {
      position: fixed;
      bottom: 14px;
      left: 0;
      right: 0;
      display: flex;
      justify-content: space-around;
      padding: 0 20px;
    }
    .pill {
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid #334155;
      color: #e2e8f0;
      padding: 5px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "/three/build/three.module.js",
        "three/addons/": "/three/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <canvas id="stage" width="1500" height="760"></canvas>
  <div class="header">
    <strong id="title">Inspector de Candidatos CC0</strong>
    <span id="subtitle"></span>
  </div>
  <div class="labels" id="labels"></div>
  <script type="module">
    import * as THREE from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const canvas = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(1500, 760, false);
    renderer.setScissorTest(true);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    function loadGltf(url) {
      return new Promise((res, rej) => loader.load(url, res, undefined, rej));
    }
    function loadTex(url) {
      return new Promise((res, rej) => texLoader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        res(t);
      }, undefined, rej));
    }

    function buildBaseScene() {
      const scene = new THREE.Scene();
      scene.environment = envTex;
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xffffff, 1.85);
      key.position.set(2.2, 3.4, 2.8);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x5eead4, 0.75);
      rim.position.set(-2.2, 2.2, -2.5);
      scene.add(rim);

      const grid = new THREE.GridHelper(2.4, 12, 0x0d9488, 0x334155);
      scene.add(grid);
      return scene;
    }

    async function loadCharacter({ bodyUrl, hairUrl, skinTexUrl, hairColor, xray = false }) {
      const group = new THREE.Group();
      const bodyGltf = await loadGltf(bodyUrl);
      const skinOverride = skinTexUrl ? await loadTex(skinTexUrl) : null;

      bodyGltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          if (xray) {
            obj.material = new THREE.MeshStandardMaterial({
              color: 0x94a3b8,
              transparent: true,
              opacity: 0.24,
              depthWrite: false,
              roughness: 0.7,
            });
          } else if (obj.material) {
            obj.material = obj.material.clone();
            if (skinOverride && /Superhero/i.test(obj.material.name)) {
              obj.material.map = skinOverride;
            }
            if (hairColor && /Hair/i.test(obj.material.name)) {
              obj.material.color = new THREE.Color(hairColor);
            }
            obj.material.needsUpdate = true;
          }
        }
      });
      group.add(bodyGltf.scene);

      if (hairUrl) {
        const hairGltf = await loadGltf(hairUrl);
        hairGltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            if (xray) {
              obj.material = new THREE.MeshStandardMaterial({
                color: 0x64748b,
                transparent: true,
                opacity: 0.14,
                depthWrite: false,
              });
            } else if (hairColor && obj.material) {
              obj.material = obj.material.clone();
              obj.material.color = new THREE.Color(hairColor);
              obj.material.needsUpdate = true;
            }
          }
        });
        group.add(hairGltf.scene);
      }

      bodyGltf.scene.updateMatrixWorld(true);

      if (xray) {
        const skelOverlay = new THREE.Group();
        const bones = [];
        bodyGltf.scene.traverse((o) => {
          if (o.isBone) bones.push(o);
        });

        const linePositions = [];
        const lineColors = [];
        const cSpine = new THREE.Color(0x2dd4bf);
        const cClav = new THREE.Color(0xfacc15);
        const cArm = new THREE.Color(0x38bdf8);
        const cFinger = new THREE.Color(0xf97316);
        const cLeg = new THREE.Color(0xa78bfa);

        const jointGeo = new THREE.SphereGeometry(1, 12, 10);

        for (const b of bones) {
          if (b.name === 'root') continue;
          const pWorld = new THREE.Vector3();
          b.getWorldPosition(pWorld);
          const isLeaf = b.name.includes('_leaf');
          const isFinger = /(thumb|index|middle|ring|pinky)/i.test(b.name);
          const isClav = /clavicle/i.test(b.name);
          const isArm = /(upperarm|lowerarm|hand)/i.test(b.name);
          const isLeg = /(thigh|calf|foot|ball)/i.test(b.name);

          const col = isFinger ? cFinger : isClav ? cClav : isArm ? cArm : isLeg ? cLeg : cSpine;
          const radius = isLeaf ? 0.0032 : isFinger ? 0.0052 : 0.013;

          const dot = new THREE.Mesh(
            jointGeo,
            new THREE.MeshBasicMaterial({ color: col, depthTest: false })
          );
          dot.position.copy(pWorld);
          dot.scale.setScalar(radius);
          dot.renderOrder = 10;
          skelOverlay.add(dot);

          if (b.parent && b.parent.isBone && b.parent.name !== 'root') {
            const parentWorld = new THREE.Vector3();
            b.parent.getWorldPosition(parentWorld);
            linePositions.push(parentWorld.x, parentWorld.y, parentWorld.z, pWorld.x, pWorld.y, pWorld.z);
            lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
          }
        }

        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
        lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));
        const lines = new THREE.LineSegments(
          lineGeo,
          new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, linewidth: 2 })
        );
        lines.renderOrder = 9;
        skelOverlay.add(lines);
        group.add(skelOverlay);
      }

      return { group, rootScene: bodyGltf.scene };
    }

    window.renderSheet = async function renderSheet(spec) {
      document.getElementById('title').textContent = spec.title;
      document.getElementById('subtitle').textContent = spec.subtitle;
      const labelsEl = document.getElementById('labels');
      labelsEl.innerHTML = '';
      for (const panel of spec.panels) {
        const span = document.createElement('span');
        span.className = 'pill';
        span.textContent = panel.label;
        labelsEl.appendChild(span);
      }

      const W = 1500;
      const H = 760;
      renderer.setViewport(0, 0, W, H);
      renderer.setScissor(0, 0, W, H);
      renderer.setClearColor(0x0f172a, 1);
      renderer.clear();

      const count = spec.panels.length;
      const panelW = Math.floor(W / count);

      for (let i = 0; i < count; i++) {
        const p = spec.panels[i];
        const scene = buildBaseScene();
        const { group, rootScene } = await loadCharacter(p.character);
        scene.add(group);

        let target = new THREE.Vector3(...(p.target || [0, 0.92, 0]));
        let camPos = new THREE.Vector3(...(p.camPos || [0, 1.05, 2.55]));

        if (p.focusBone) {
          let found = null;
          rootScene.traverse((o) => {
            if (o.isBone && o.name === p.focusBone) found = o;
          });
          if (found) {
            found.getWorldPosition(target);
            camPos = target.clone().add(new THREE.Vector3(...p.focusOffset));
          }
        }

        const cam = new THREE.PerspectiveCamera(p.fov || 36, panelW / H, 0.02, 20);
        cam.position.copy(camPos);
        cam.lookAt(target);

        const x = i * panelW;
        renderer.setViewport(x, 0, panelW, H);
        renderer.setScissor(x, 0, panelW, H);
        renderer.setClearColor(i % 2 === 0 ? 0x0f172a : 0x131f35, 1);
        renderer.clear();
        renderer.render(scene, cam);
      }
      return true;
    };
  </script>
</body>
</html>`;

function startLocalAssetServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);

      if (pathname === '/' || pathname === '/inspector.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(INSPECTOR_HTML);
        return;
      }

      let diskPath: string | null = null;
      if (pathname.startsWith('/three/')) {
        diskPath = join(APP_ROOT, 'node_modules/three', pathname.slice('/three/'.length));
      } else if (pathname.startsWith('/ubc/')) {
        diskPath = join(UBC_ROOT, pathname.slice('/ubc/'.length));
        if (!existsSync(diskPath)) {
          const base = pathname.split('/').pop() ?? '';
          const fallback = URI_FALLBACKS[base];
          if (fallback) {
            diskPath = join(resolve(diskPath, '..'), fallback);
          }
        }
      }

      if (!diskPath) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const safePath = normalize(diskPath);
      if (!existsSync(safePath) || !statSync(safePath).isFile()) {
        res.writeHead(404);
        res.end(`Missing: ${pathname}`);
        return;
      }

      const ext = extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(readFileSync(safePath));
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolvePromise({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
  });
}

async function renderInspectionScreenshots(): Promise<string[]> {
  mkdirSync(OUT_DIR, { recursive: true });
  const srv = await startLocalAssetServer();
  const saved: string[] = [];

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 760 } });
    await page.goto(`${srv.url}/inspector.html`, { waitUntil: 'networkidle' });

    const maleBody = '/ubc/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf';
    const femaleBody = '/ubc/Base Characters/Godot - UE/Superhero_Female_FullBody.gltf';
    const maleLightTex = '/ubc/Base Characters/Textures/T_Superhero_Male_Ligh.png';
    const femaleLightTex = '/ubc/Base Characters/Textures/T_Superhero_Female_Light_BaseColor.png';
    const hairParted =
      '/ubc/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf';
    const hairBuzzed = '/ubc/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buzzed.gltf';
    const hairBuns = '/ubc/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf';
    const hairLong = '/ubc/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Long.gltf';

    const sheets = [
      {
        file: '01-hombre-aspecto.png',
        title: 'Candidato CC0 (a) — Quaternius Universal Base Characters · HOMBRE (T-pose nativa)',
        subtitle: 'Superhero_Male_FullBody + Hair_SimpleParted · 15 619 triángulos · CC0 1.0',
        panels: [
          {
            label: 'Vista Frontal (+Z)',
            character: {
              bodyUrl: maleBody,
              hairUrl: hairParted,
              skinTexUrl: maleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [0, 0.96, 3.65],
            target: [0, 0.92, 0],
          },
          {
            label: 'Vista 3/4 Isométrica',
            character: {
              bodyUrl: maleBody,
              hairUrl: hairParted,
              skinTexUrl: maleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [2.25, 1.32, 2.75],
            target: [0, 0.92, 0],
          },
          {
            label: 'Vista Lateral (+X Izq.)',
            character: {
              bodyUrl: maleBody,
              hairUrl: hairParted,
              skinTexUrl: maleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [3.35, 0.96, 0.0],
            target: [0, 0.92, 0],
          },
        ],
      },
      {
        file: '02-mujer-aspecto.png',
        title: 'Candidato CC0 (a) — Quaternius Universal Base Characters · MUJER (T-pose nativa)',
        subtitle: 'Superhero_Female_FullBody + Hair_Buns · 18 344 triángulos · CC0 1.0',
        panels: [
          {
            label: 'Vista Frontal (+Z)',
            character: {
              bodyUrl: femaleBody,
              hairUrl: hairBuns,
              skinTexUrl: femaleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [0, 0.94, 3.55],
            target: [0, 0.9, 0],
          },
          {
            label: 'Vista 3/4 Isométrica',
            character: {
              bodyUrl: femaleBody,
              hairUrl: hairBuns,
              skinTexUrl: femaleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [2.18, 1.28, 2.68],
            target: [0, 0.9, 0],
          },
          {
            label: 'Vista Lateral (+X Izq.)',
            character: {
              bodyUrl: femaleBody,
              hairUrl: hairBuns,
              skinTexUrl: femaleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [3.25, 0.94, 0.0],
            target: [0, 0.9, 0],
          },
        ],
      },
      {
        file: '03-hombre-esqueleto.png',
        title:
          'Auditoría de Esqueleto — HOMBRE (52/52 huesos articulados VRM 1.0 + 30 falanges + pies)',
        subtitle:
          'Turquesa: columna (3) · Amarillo: clavículas · Azul: brazos · Naranja: 15 falanges/mano · Violeta: piernas/dedos pie',
        panels: [
          {
            label: 'Esqueleto Completo (T-pose)',
            character: { bodyUrl: maleBody, hairUrl: hairParted, xray: true },
            camPos: [0, 0.96, 3.65],
            target: [0, 0.92, 0],
          },
          {
            label: 'Mano Izquierda (5 dedos × 3 falanges + pulgar)',
            character: { bodyUrl: maleBody, xray: true },
            focusBone: 'middle_01_l',
            focusOffset: [-0.02, 0.42, 0.34],
            fov: 32,
          },
          {
            label: 'Pie y Dedos Izquierdos (foot_l + ball_l)',
            character: { bodyUrl: maleBody, xray: true },
            focusBone: 'ball_l',
            focusOffset: [0.46, 0.22, 0.38],
            fov: 32,
          },
        ],
      },
      {
        file: '04-mujer-esqueleto.png',
        title:
          'Auditoría de Esqueleto — MUJER (52/52 huesos articulados VRM 1.0 + 30 falanges + pies)',
        subtitle: 'Mismo esqueleto canónico que Hombre · Retarget compartido 1:1',
        panels: [
          {
            label: 'Esqueleto Completo (T-pose)',
            character: { bodyUrl: femaleBody, hairUrl: hairBuns, xray: true },
            camPos: [0, 0.94, 3.55],
            target: [0, 0.9, 0],
          },
          {
            label: 'Mano Izquierda (5 dedos × 3 falanges + pulgar)',
            character: { bodyUrl: femaleBody, xray: true },
            focusBone: 'middle_01_l',
            focusOffset: [-0.02, 0.38, 0.31],
            fov: 32,
          },
          {
            label: 'Pie y Dedos Izquierdos (foot_l + ball_l)',
            character: { bodyUrl: femaleBody, xray: true },
            focusBone: 'ball_l',
            focusOffset: [0.44, 0.21, 0.36],
            fov: 32,
          },
        ],
      },
      {
        file: '05-variantes-peinado-piel.png',
        title: 'Variantes CC0 incluidas en Universal Base Characters (tono de piel y peinado)',
        subtitle:
          'Nota: en T6.2/T6.4 se aplicará la ropa deportiva estilizada por zonas (_ZONE: camiseta, short, medias, zapatillas)',
        panels: [
          {
            label: 'Hombre · Parted (Piel clara)',
            character: {
              bodyUrl: maleBody,
              hairUrl: hairParted,
              skinTexUrl: maleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [0.35, 1.38, 1.65],
            target: [0, 1.34, 0],
          },
          {
            label: 'Hombre · Buzzed (Piel morena)',
            character: { bodyUrl: maleBody, hairUrl: hairBuzzed, hairColor: '#1e1b18' },
            camPos: [0.35, 1.38, 1.65],
            target: [0, 1.34, 0],
          },
          {
            label: 'Mujer · Moño Buns (Piel clara)',
            character: {
              bodyUrl: femaleBody,
              hairUrl: hairBuns,
              skinTexUrl: femaleLightTex,
              hairColor: '#2c221e',
            },
            camPos: [0.34, 1.33, 1.6],
            target: [0, 1.29, 0],
          },
          {
            label: 'Mujer · Pelo Largo (Piel morena)',
            character: { bodyUrl: femaleBody, hairUrl: hairLong, hairColor: '#231b17' },
            camPos: [0.34, 1.33, 1.6],
            target: [0, 1.29, 0],
          },
        ],
      },
    ];

    for (const sheet of sheets) {
      await page.evaluate(async (s) => {
        // @ts-expect-error helper definido en el navegador de inspección
        await window.renderSheet(s);
      }, sheet);
      const outPath = join(OUT_DIR, sheet.file);
      await page.screenshot({ path: outPath });
      saved.push(outPath);
    }
  } finally {
    await browser.close();
    await srv.close();
  }

  return saved;
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const hombre = await auditCandidate(
    'hombre',
    'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf',
    'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf',
  );
  const mujer = await auditCandidate(
    'mujer',
    'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf',
    'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf',
  );

  const screenshots = await renderInspectionScreenshots();
  const report = {
    generatedAt: new Date().toISOString(),
    candidatePack: 'Quaternius — Universal Base Characters (Standard, CC0 1.0)',
    candidates: { hombre, mujer },
    screenshots,
  };

  const reportPath = join(OUT_DIR, 'informe-candidatos.json');
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.info('=== INFORME DE AUDITORÍA T6.1 ===');
  console.info(JSON.stringify({ hombre, mujer }, null, 2));
  console.info('Capturas generadas:', screenshots);
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isDirectExecution) {
  await main();
}
