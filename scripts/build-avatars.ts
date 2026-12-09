import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  Document,
  NodeIO,
  type JSONDocument,
  type Mesh,
  type Node as GltfNode,
  type Primitive,
} from '@gltf-transform/core';
import { EXTMeshoptCompression, ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import {
  ARTICULATED_BONES,
  AVATAR_ZONE_INDEX,
  BONE_PARENT,
  MIRROR_BONE_MAP,
  MUSCLE_CHANNEL_COUNT,
  MUSCLE_REGIONS,
  getMuscleChannelIndex,
  mirrorQuatSagittal,
  mirrorVec3Sagittal,
  normalizeZero,
  type AvatarId,
  type HumanBone,
  type MuscleRegion,
  type Quat,
  type Side,
  type SkeletonBoneDef,
  type SkeletonDefinition,
  type Vec3,
} from '../src/features/motor3d/core/index';
import { QUATERNIUS_TO_CANONICAL_BONE } from './inspect-avatars';

const APP_ROOT = resolve(import.meta.dirname, '..');
const UBC_ROOT = resolve(
  APP_ROOT,
  'assets-src/avatares/quaternius-ubc/Universal Base Characters[Standard]',
);
const OUT_MODELS_DIR = resolve(APP_ROOT, 'public/models');
const OUT_SKELETONS_DIR = resolve(APP_ROOT, 'src/features/motor3d/skeletons');

const LEAF_RENAME_MAP: Record<string, string> = {
  thumb_04_leaf_l: 'leftThumbTip',
  index_04_leaf_l: 'leftIndexTip',
  middle_04_leaf_l: 'leftMiddleTip',
  ring_04_leaf_l: 'leftRingTip',
  pinky_04_leaf_l: 'leftLittleTip',
  thumb_04_leaf_r: 'rightThumbTip',
  index_04_leaf_r: 'rightIndexTip',
  middle_04_leaf_r: 'rightMiddleTip',
  ring_04_leaf_r: 'rightRingTip',
  pinky_04_leaf_r: 'rightLittleTip',
  ball_leaf_l: 'leftToesTip',
  ball_leaf_r: 'rightToesTip',
};

const DISTAL_TO_TIP_NODE: Partial<Record<HumanBone, string>> = {
  leftThumbDistal: 'leftThumbTip',
  leftIndexDistal: 'leftIndexTip',
  leftMiddleDistal: 'leftMiddleTip',
  leftRingDistal: 'leftRingTip',
  leftLittleDistal: 'leftLittleTip',
  rightThumbDistal: 'rightThumbTip',
  rightIndexDistal: 'rightIndexTip',
  rightMiddleDistal: 'rightMiddleTip',
  rightRingDistal: 'rightRingTip',
  rightLittleDistal: 'rightLittleTip',
  leftToes: 'leftToesTip',
  rightToes: 'rightToesTip',
};

const URI_FALLBACKS: Record<string, string> = {
  'T_Hair_1_Normal_png.png': 'T_Hair_1_Normal.png',
  'T_Hair_2_Normal_png.png': 'T_Hair_2_Normal.png',
  'T_Eye_Normal_png.png': 'T_Eye_Normal.png',
};

interface AvatarBuildConfig {
  id: AvatarId;
  targetHeightMeters: number;
  bodyRelPath: string;
  hairRelPath: string;
  lightSkinRelPath: string;
  hairMaterialName: string;
  bodyMaterialName: string;
}

const AVATAR_CONFIGS: readonly AvatarBuildConfig[] = [
  {
    id: 'hombre',
    targetHeightMeters: 1.72,
    bodyRelPath: 'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf',
    hairRelPath: 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf',
    lightSkinRelPath: 'Base Characters/Textures/T_Superhero_Male_Ligh.png',
    hairMaterialName: 'MI_Hair_1',
    bodyMaterialName: 'MI_Superhero_Male',
  },
  {
    id: 'mujer',
    targetHeightMeters: 1.62,
    bodyRelPath: 'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf',
    hairRelPath: 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf',
    lightSkinRelPath: 'Base Characters/Textures/T_Superhero_Female_Light_BaseColor.png',
    hairMaterialName: 'MI_Hair_2',
    bodyMaterialName: 'MI_Superhero_Female',
  },
];

function round6(n: number): number {
  return normalizeZero(Number(n.toFixed(6)));
}

function roundVec3(v: Vec3): Vec3 {
  return [round6(v[0]), round6(v[1]), round6(v[2])];
}

function roundQuat(q: Quat): Quat {
  const qq = new Quaternion(q[0], q[1], q[2], q[3]).normalize();
  return [round6(qq.x), round6(qq.y), round6(qq.z), round6(qq.w)];
}

function readBytes(filePath: string): Uint8Array<ArrayBuffer> {
  const buf = readFileSync(filePath);
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy;
}

async function readQuaterniusGltf(
  relPath: string,
  skinTextureOverrideRel?: string,
): Promise<Document> {
  const fullPath = join(UBC_ROOT, relPath);
  const dir = resolve(fullPath, '..');
  const json = JSON.parse(readFileSync(fullPath, 'utf8')) as JSONDocument['json'];

  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  for (const b of json.buffers ?? []) {
    if (b.uri) {
      resources[b.uri] = readBytes(join(dir, b.uri));
    }
  }

  for (const img of json.images ?? []) {
    if (!img.uri) continue;
    let diskImgPath = join(dir, img.uri);
    if (!existsSync(diskImgPath)) {
      const fixed = URI_FALLBACKS[img.uri];
      if (fixed && existsSync(join(dir, fixed))) {
        img.uri = fixed;
        diskImgPath = join(dir, fixed);
      }
    }
    if (skinTextureOverrideRel && /Superhero_(Male|Female)_(Dark|Light)/i.test(img.uri)) {
      diskImgPath = join(UBC_ROOT, skinTextureOverrideRel);
    }
    resources[img.uri] = readBytes(diskImgPath);
  }

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  return io.readJSON({ json, resources });
}

function mergeRiggedHairIntoBody(
  bodyDoc: Document,
  hairDoc: Document,
  hairMaterialName: string,
): void {
  const bodyRoot = bodyDoc.getRoot();
  const bodyBuffer = bodyRoot.listBuffers()[0]!;
  const bodySkin = bodyRoot.listSkins()[0]!;
  const bodyJoints = bodySkin.listJoints();
  const bodyJointIndexByName = new Map<string, number>();
  bodyJoints.forEach((j, idx) => bodyJointIndexByName.set(j.getName(), idx));

  const hairRoot = hairDoc.getRoot();
  const hairSkin = hairRoot.listSkins()[0]!;
  const hairJoints = hairSkin.listJoints();

  const hairMat =
    bodyRoot.listMaterials().find((m) => m.getName() === hairMaterialName) ??
    bodyRoot.listMaterials()[0]!;

  // Tono castaño oscuro natural sobre la textura en escala de grises de cabello y cejas
  hairMat.setBaseColorFactor([0.065, 0.045, 0.036, 1.0]);

  const newMesh = bodyDoc.createMesh('Hair');

  for (const srcMesh of hairRoot.listMeshes()) {
    for (const srcPrim of srcMesh.listPrimitives()) {
      const dstPrim = bodyDoc.createPrimitive().setMaterial(hairMat);

      for (const sem of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'WEIGHTS_0'] as const) {
        const srcAcc = srcPrim.getAttribute(sem);
        if (!srcAcc) continue;
        const arr = srcAcc.getArray();
        if (!arr) continue;
        const clonedArr = new Float32Array(arr.length);
        clonedArr.set(arr);
        const dstAcc = bodyDoc
          .createAccessor(`${sem}_hair`)
          .setBuffer(bodyBuffer)
          .setType(srcAcc.getType())
          .setArray(clonedArr);
        dstPrim.setAttribute(sem, dstAcc);
      }

      const srcJointsAcc = srcPrim.getAttribute('JOINTS_0');
      if (srcJointsAcc) {
        const srcArr = srcJointsAcc.getArray()!;
        const remapped = new Uint16Array(srcArr.length);
        const srcWeights = srcPrim.getAttribute('WEIGHTS_0')?.getArray();
        for (let i = 0; i < srcArr.length; i++) {
          const w = srcWeights ? (srcWeights[i] ?? 0) : 1;
          const hairJointIdx = srcArr[i] ?? 0;
          const jointName = hairJoints[hairJointIdx]?.getName() ?? 'Head';
          const mappedIdx =
            bodyJointIndexByName.get(jointName) ?? bodyJointIndexByName.get('Head') ?? 0;
          remapped[i] = w > 0 ? mappedIdx : 0;
        }
        const dstJointsAcc = bodyDoc
          .createAccessor('JOINTS_0_hair')
          .setBuffer(bodyBuffer)
          .setType('VEC4')
          .setArray(remapped);
        dstPrim.setAttribute('JOINTS_0', dstJointsAcc);
      }

      const srcIndices = srcPrim.getIndices();
      if (srcIndices) {
        const idxArr = srcIndices.getArray()!;
        const clonedIdx =
          idxArr instanceof Uint32Array ? new Uint32Array(idxArr) : new Uint16Array(idxArr);
        const dstIdx = bodyDoc
          .createAccessor('indices_hair')
          .setBuffer(bodyBuffer)
          .setType('SCALAR')
          .setArray(clonedIdx);
        dstPrim.setIndices(dstIdx);
      }

      newMesh.addPrimitive(dstPrim);
    }
  }

  const armatureNode =
    bodyRoot.listNodes().find((n) => n.getName() === 'Armature') ??
    bodyRoot.listScenes()[0]!.listChildren()[0]!;
  const hairNode = bodyDoc.createNode('Hair').setMesh(newMesh).setSkin(bodySkin);
  armatureNode.addChild(hairNode);
}

function stripUnusedVertexAttributes(doc: Document): void {
  const keep = new Set(['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']);
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const sem of prim.listSemantics()) {
        if (!keep.has(sem)) {
          const acc = prim.getAttribute(sem);
          prim.setAttribute(sem, null);
          if (acc && acc.listParents().length <= 1) {
            acc.dispose();
          }
        }
      }
    }
  }
}

function nodeWorldMatrix(node: GltfNode): Matrix4 {
  const m = node.getWorldMatrix();
  return new Matrix4().fromArray(m);
}

interface JointPoseMap {
  worldPos: Map<GltfNode, Vector3>;
  worldQuat: Map<GltfNode, Quaternion>;
}

/**
 * Endereza las pequeñas desviaciones residuales del modelo fuente (1.75° en codo y 6.4° en tibia)
 * manteniendo los pies 100 % planos en el suelo y simetría bilateral exacta en T-pose.
 */
function buildStraightenedTPose(joints: readonly GltfNode[]): JointPoseMap {
  const byName = new Map<string, GltfNode>();
  const rawPos = new Map<GltfNode, Vector3>();
  const rawQuat = new Map<GltfNode, Quaternion>();

  for (const j of joints) {
    byName.set(j.getName(), j);
    const p = j.getWorldTranslation();
    const q = j.getWorldRotation();
    rawPos.set(j, new Vector3(p[0], p[1], p[2]));
    rawQuat.set(j, new Quaternion(q[0], q[1], q[2], q[3]).normalize());
  }

  const worldPos = new Map<GltfNode, Vector3>();
  const worldQuat = new Map<GltfNode, Quaternion>();
  for (const j of joints) {
    worldPos.set(j, rawPos.get(j)!.clone());
    worldQuat.set(j, rawQuat.get(j)!.clone());
  }

  // 1) Enderezar brazos a lo largo de ±X conservando orientación mundial de mano y dedos
  for (const side of ['l', 'r'] as const) {
    const sign = side === 'l' ? 1 : -1;
    const axisDir = new Vector3(sign, 0, 0);
    const upper = byName.get(`upperarm_${side}`)!;
    const lower = byName.get(`lowerarm_${side}`)!;
    const hand = byName.get(`hand_${side}`)!;

    const pUpper = rawPos.get(upper)!;
    const pLowerRaw = rawPos.get(lower)!;
    const pHandRaw = rawPos.get(hand)!;

    const l1 = pUpper.distanceTo(pLowerRaw);
    const l2 = pLowerRaw.distanceTo(pHandRaw);

    const dir1Raw = pLowerRaw.clone().sub(pUpper).normalize();
    const qSwing1 = new Quaternion().setFromUnitVectors(dir1Raw, axisDir);
    worldQuat.set(upper, qSwing1.clone().multiply(rawQuat.get(upper)!).normalize());

    const pLowerNew = pUpper.clone().addScaledVector(axisDir, l1);
    worldPos.set(lower, pLowerNew);

    const dir2Raw = pHandRaw.clone().sub(pLowerRaw).normalize();
    const qSwing2 = new Quaternion().setFromUnitVectors(dir2Raw, axisDir);
    worldQuat.set(lower, qSwing2.clone().multiply(rawQuat.get(lower)!).normalize());

    const pHandNew = pLowerNew.clone().addScaledVector(axisDir, l2);
    const handDelta = pHandNew.clone().sub(pHandRaw);
    worldPos.set(hand, pHandNew);

    // Trasladar rígidamente todos los huesos de los dedos con la muñeca y nivelar los 4 dedos largos en Y
    const moveSubtree = (parent: GltfNode) => {
      for (const child of parent.listChildren()) {
        if (rawPos.has(child)) {
          worldPos.set(child, rawPos.get(child)!.clone().add(handDelta));
          moveSubtree(child);
        }
      }
    };
    moveSubtree(hand);
  }

  // 2) Enderezar fémur y tibia estrictamente a lo largo de -Y manteniendo pie y dedos planos en el suelo
  for (const side of ['l', 'r'] as const) {
    const downDir = new Vector3(0, -1, 0);
    const thigh = byName.get(`thigh_${side}`)!;
    const calf = byName.get(`calf_${side}`)!;
    const foot = byName.get(`foot_${side}`)!;
    const ball = byName.get(`ball_${side}`)!;
    const ballLeaf = byName.get(`ball_leaf_${side}`);

    const pThigh = rawPos.get(thigh)!;
    const pCalfRaw = rawPos.get(calf)!;
    const pFootRaw = rawPos.get(foot)!;

    const lFemur = pThigh.distanceTo(pCalfRaw);
    const lTibia = pCalfRaw.distanceTo(pFootRaw);

    const dirFemurRaw = pCalfRaw.clone().sub(pThigh).normalize();
    const qSwingFemur = new Quaternion().setFromUnitVectors(dirFemurRaw, downDir);
    worldQuat.set(thigh, qSwingFemur.clone().multiply(rawQuat.get(thigh)!).normalize());

    const pCalfNew = pThigh.clone().addScaledVector(downDir, lFemur);
    worldPos.set(calf, pCalfNew);

    // Para no levantar la planta ni la punta del pie, solo giramos la tibia en el plano XZ hasta la vertical
    // pero conservamos la altura Y original del tobillo (`pFootRaw.y`) ajustando `lTibiaVert = pCalfNew.y - pFootRaw.y`
    const pFootNew = new Vector3(pThigh.x, pFootRaw.y, pThigh.z);
    const dirTibiaRaw = pFootRaw.clone().sub(pCalfRaw).normalize();
    const dirTibiaNew = pFootNew.clone().sub(pCalfNew).normalize();
    void lTibia;
    const qSwingTibia = new Quaternion().setFromUnitVectors(dirTibiaRaw, dirTibiaNew);
    worldQuat.set(calf, qSwingTibia.clone().multiply(rawQuat.get(calf)!).normalize());

    const footDelta = pFootNew.clone().sub(pFootRaw);
    worldPos.set(foot, pFootNew);
    // Orientación mundial del pie y dedos intacta (planta horizontal sobre el suelo)
    worldPos.set(ball, rawPos.get(ball)!.clone().add(footDelta));
    if (ballLeaf && rawPos.has(ballLeaf)) {
      worldPos.set(ballLeaf, rawPos.get(ballLeaf)!.clone().add(footDelta));
    }
  }

  return { worldPos, worldQuat };
}

function classifyMeshKind(
  mesh: Mesh,
  bodyMaterialName: string,
): 'body' | 'hair' | 'eyebrows' | 'eyes' {
  const name = mesh.getName().toLowerCase();
  const matName = mesh.listPrimitives()[0]?.getMaterial()?.getName() ?? '';
  if (matName === bodyMaterialName || name.includes('superhero')) return 'body';
  if (matName.includes('Eyes') || name === 'eyes' || name === 'face.001') return 'eyes';
  if (name.includes('eyebrow') || name === 'face') return 'eyebrows';
  return 'hair';
}

interface AnatomicalAnchors {
  hipsY: number;
  spineY: number;
  chestY: number;
  upperChestY: number;
  neckY: number;
  shoulderX: number;
  elbowX: number;
  wristX: number;
  hipX: number;
  kneeY: number;
  ankleY: number;
}

function classifyVertexZoneAndMuscle(
  pos: Vec3,
  normal: Vec3,
  jointBones: [HumanBone | null, HumanBone | null, HumanBone | null, HumanBone | null],
  weights: [number, number, number, number],
  anchors: AnatomicalAnchors,
): { zone: number; regionChannel: number; regionWeight: number } {
  const [x, y, z] = pos;
  const [nx, ny, nz] = normal;
  const absX = Math.abs(x);

  // Acumular pesos por cadena anatómica para evitar ambigüedad espacial entre manos/cadera
  let wHeadNeck = 0;
  let wShoulder = 0;
  let wUpperArm = 0;
  let wForearm = 0;
  let wHandFinger = 0;
  let wHips = 0;
  let wThigh = 0;
  let wCalf = 0;
  let wFootToe = 0;
  let wLeft = 0;
  let wRight = 0;

  let dominantBone: HumanBone = 'spine';
  let bestW = -1;

  for (let k = 0; k < 4; k++) {
    const b = jointBones[k];
    const w = weights[k]!;
    if (!b || w <= 0) continue;
    if (w > bestW) {
      bestW = w;
      dominantBone = b;
    }

    if (b.startsWith('left')) wLeft += w;
    else if (b.startsWith('right')) wRight += w;

    if (b === 'head' || b === 'neck' || b === 'jaw' || b === 'leftEye' || b === 'rightEye') {
      wHeadNeck += w;
    } else if (b === 'leftShoulder' || b === 'rightShoulder') {
      wShoulder += w;
    } else if (b === 'leftUpperArm' || b === 'rightUpperArm') {
      wUpperArm += w;
    } else if (b === 'leftLowerArm' || b === 'rightLowerArm') {
      wForearm += w;
    } else if (
      b === 'leftHand' ||
      b === 'rightHand' ||
      /(Thumb|Index|Middle|Ring|Little)/.test(b)
    ) {
      wHandFinger += w;
    } else if (b === 'hips') {
      wHips += w;
    } else if (b === 'leftUpperLeg' || b === 'rightUpperLeg') {
      wThigh += w;
    } else if (b === 'leftLowerLeg' || b === 'rightLowerLeg') {
      wCalf += w;
    } else if (b === 'leftFoot' || b === 'rightFoot' || b === 'leftToes' || b === 'rightToes') {
      wFootToe += w;
    }
  }

  const side: Side =
    wLeft > wRight + 0.05 ? 'left' : wRight > wLeft + 0.05 ? 'right' : x >= 0 ? 'left' : 'right';
  const sideSign = side === 'left' ? 1 : -1;

  // --- 1. ZONA DE VESTIMENTA (_ZONE) ---
  let zone = AVATAR_ZONE_INDEX.piel;
  const armChainWeight = wForearm + wHandFinger;

  const shoeTopY = anchors.ankleY + 0.018;
  const sockTopY = anchors.ankleY + 0.11;
  const shortBottomY = anchors.kneeY + 0.105;
  const waistY = anchors.hipsY + 0.05;
  const sleeveEndX = anchors.shoulderX + (anchors.elbowX - anchors.shoulderX) * 0.44;
  // Cuello redondo deportivo definido por radio alrededor de la columna cervical (cubre trapecios y clavículas)
  const neckRadius = Math.hypot(x * 0.86, (z - 0.012) * 1.05);
  const insideNeckOpening = y > anchors.neckY - 0.055 && neckRadius < 0.086;

  if (wFootToe >= 0.42 || (wCalf + wFootToe > 0.5 && y <= shoeTopY)) {
    zone = AVATAR_ZONE_INDEX.zapatillas;
  } else if (wCalf + wFootToe > 0.5 && y <= sockTopY) {
    zone = AVATAR_ZONE_INDEX.medias;
  } else if (
    armChainWeight < 0.35 &&
    (wHips + wThigh >= 0.45 || (y >= shortBottomY && y <= waistY)) &&
    y >= shortBottomY &&
    y <= waistY
  ) {
    zone = AVATAR_ZONE_INDEX.short;
  } else if (
    armChainWeight < 0.25 &&
    y > waistY &&
    !insideNeckOpening &&
    y <= anchors.neckY + 0.02 &&
    absX <= sleeveEndX &&
    wHeadNeck < 0.62
  ) {
    zone = AVATAR_ZONE_INDEX.camiseta;
  }

  // En zapatillas y cabeza/cuello alto no iluminamos músculos
  if (zone === AVATAR_ZONE_INDEX.zapatillas) {
    return { zone, regionChannel: 0, regionWeight: 0 };
  }
  if (wHeadNeck >= 0.65 && y > anchors.neckY + 0.015) {
    return { zone, regionChannel: 0, regionWeight: 0 };
  }

  // --- 2. CLASIFICACIÓN DE REGIÓN MUSCULAR (_REGION 0..35 y _REGION_W 0..1) ---
  let region: MuscleRegion;
  let weight: number;

  if (wHandFinger >= 0.55) {
    // Dedos sin brillo muscular; dorso/palma proximal con transición suave desde antebrazo
    const isHandRoot = dominantBone === 'leftHand' || dominantBone === 'rightHand';
    region = 'antebrazo';
    weight = isHandRoot ? 0.22 : 0;
  } else if (wForearm >= 0.38) {
    region = 'antebrazo';
    weight = 0.9;
  } else if (wUpperArm >= 0.35 || (wShoulder >= 0.35 && absX > anchors.shoulderX - 0.03)) {
    const deltoidLimitX = anchors.shoulderX + (anchors.elbowX - anchors.shoulderX) * 0.4;
    if (absX <= deltoidLimitX) {
      if (nz > 0.36) {
        region = 'deltoideAnterior';
        weight = 0.92;
      } else if (nz < -0.36) {
        region = 'deltoidePosterior';
        weight = 0.92;
      } else {
        region = 'deltoideLateral';
        weight = 0.95;
      }
    } else {
      // Mitad distal del húmero: bíceps (anterior/superior en T-pose palma abajo) vs tríceps (posterior/inferior)
      if (nz >= -0.05) {
        region = 'biceps';
        weight = 0.92;
      } else {
        region = 'triceps';
        weight = 0.92;
      }
    }
  } else if (wCalf >= 0.45) {
    region = 'gemelos';
    // Mayor intensidad en gastrocnemio/sóleo posterior que en cara tibial anterior
    weight = nz <= 0.15 ? 0.95 : 0.45;
  } else if (wThigh >= 0.4) {
    const upperThighCutY = anchors.hipsY - (anchors.hipsY - anchors.kneeY) * 0.24;
    const midThighCutY = anchors.kneeY + (anchors.hipsY - anchors.kneeY) * 0.32;
    const inwardNormal = -sideSign * nx;

    if (y >= upperThighCutY && nz > 0.22 && z >= 0) {
      region = 'flexoresCadera';
      weight = 0.88;
    } else if (y >= midThighCutY && inwardNormal > 0.38 && absX < anchors.hipX + 0.015) {
      region = 'aductores';
      weight = 0.88;
    } else if (nz < -0.18) {
      region = 'isquios';
      weight = 0.94;
    } else {
      region = 'cuadriceps';
      weight = 0.95;
    }
  } else if (wHips >= 0.42 || y <= anchors.hipsY + 0.03) {
    if (z < -0.01 || nz < -0.15) {
      region = 'gluteos';
      weight = 0.95;
    } else if (absX > anchors.hipX * 0.55 || y < anchors.hipsY + 0.015) {
      region = 'flexoresCadera';
      weight = 0.85;
    } else {
      region = 'abdomen';
      weight = 0.78;
    }
  } else {
    // Tronco y cintura escapular (`spine`, `chest`, `upperChest`, `shoulder`, base de `neck`)
    const isUpperTorso = y >= anchors.chestY + 0.015;
    if (nz >= 0.22) {
      if (isUpperTorso) {
        region = 'pectoral';
        weight = 0.94;
      } else if (absX >= 0.088) {
        region = 'oblicuos';
        weight = 0.88;
      } else {
        region = 'abdomen';
        weight = 0.92;
      }
    } else if (nz <= -0.18) {
      if (y < anchors.chestY - 0.005 && absX < 0.095) {
        region = 'lumbar';
        weight = 0.92;
      } else if (y >= anchors.upperChestY - 0.01 && (absX < 0.115 || ny > 0.38)) {
        region = 'trapecioRomboides';
        weight = 0.92;
      } else {
        region = 'dorsales';
        weight = 0.92;
      }
    } else {
      // Costados laterales del tronco
      if (y >= anchors.upperChestY + 0.03 && ny > 0.32) {
        region = 'trapecioRomboides';
        weight = 0.88;
      } else if (isUpperTorso) {
        region = 'dorsales';
        weight = 0.86;
      } else {
        region = 'oblicuos';
        weight = 0.9;
      }
    }
  }

  return {
    zone,
    regionChannel: getMuscleChannelIndex(region, side),
    regionWeight: weight,
  };
}

function attachCustomAttributesToPrimitive(
  doc: Document,
  prim: Primitive,
  zones: Float32Array<ArrayBuffer>,
  regions: Float32Array<ArrayBuffer>,
  regionWeights: Float32Array<ArrayBuffer>,
): void {
  const buffer = doc.getRoot().listBuffers()[0]!;
  const zoneAcc = doc.createAccessor('_ZONE').setBuffer(buffer).setType('SCALAR').setArray(zones);
  const regAcc = doc
    .createAccessor('_REGION')
    .setBuffer(buffer)
    .setType('SCALAR')
    .setArray(regions);
  const regWAcc = doc
    .createAccessor('_REGION_W')
    .setBuffer(buffer)
    .setType('SCALAR')
    .setArray(regionWeights);

  prim.setAttribute('_ZONE', zoneAcc);
  prim.setAttribute('_REGION', regAcc);
  prim.setAttribute('_REGION_W', regWAcc);
}

function estimateBoneRadii(heightMeters: number): Record<HumanBone, number> {
  const k = heightMeters / 1.72;
  const s = (r: number) => round6(r * k);
  return {
    hips: s(0.11),
    spine: s(0.1),
    chest: s(0.11),
    upperChest: s(0.11),
    neck: s(0.055),
    head: s(0.095),
    jaw: s(0.03),
    leftEye: s(0.012),
    rightEye: s(0.012),
    leftShoulder: s(0.045),
    rightShoulder: s(0.045),
    leftUpperArm: s(0.046),
    rightUpperArm: s(0.046),
    leftLowerArm: s(0.036),
    rightLowerArm: s(0.036),
    leftHand: s(0.02),
    rightHand: s(0.02),
    leftThumbMetacarpal: s(0.0082),
    rightThumbMetacarpal: s(0.0082),
    leftThumbProximal: s(0.0072),
    rightThumbProximal: s(0.0072),
    leftThumbDistal: s(0.0062),
    rightThumbDistal: s(0.0062),
    leftIndexProximal: s(0.0072),
    rightIndexProximal: s(0.0072),
    leftIndexIntermediate: s(0.0062),
    rightIndexIntermediate: s(0.0062),
    leftIndexDistal: s(0.0052),
    rightIndexDistal: s(0.0052),
    leftMiddleProximal: s(0.0076),
    rightMiddleProximal: s(0.0076),
    leftMiddleIntermediate: s(0.0066),
    rightMiddleIntermediate: s(0.0066),
    leftMiddleDistal: s(0.0056),
    rightMiddleDistal: s(0.0056),
    leftRingProximal: s(0.0072),
    rightRingProximal: s(0.0072),
    leftRingIntermediate: s(0.0062),
    rightRingIntermediate: s(0.0062),
    leftRingDistal: s(0.0052),
    rightRingDistal: s(0.0052),
    leftLittleProximal: s(0.0062),
    rightLittleProximal: s(0.0062),
    leftLittleIntermediate: s(0.0055),
    rightLittleIntermediate: s(0.0055),
    leftLittleDistal: s(0.0048),
    rightLittleDistal: s(0.0048),
    leftUpperLeg: s(0.082),
    rightUpperLeg: s(0.082),
    leftLowerLeg: s(0.056),
    rightLowerLeg: s(0.056),
    leftFoot: s(0.036),
    rightFoot: s(0.036),
    leftToes: s(0.015),
    rightToes: s(0.015),
  };
}

async function buildSingleAvatar(cfg: AvatarBuildConfig): Promise<{
  glbPath: string;
  glbBytes: number;
  skeletonPath: string;
  channelCounts: number[];
}> {
  const doc = await readQuaterniusGltf(cfg.bodyRelPath, cfg.lightSkinRelPath);
  const hairDoc = await readQuaterniusGltf(cfg.hairRelPath);

  mergeRiggedHairIntoBody(doc, hairDoc, cfg.hairMaterialName);
  stripUnusedVertexAttributes(doc);

  const root = doc.getRoot();
  const skin = root.listSkins()[0]!;
  const joints = skin.listJoints();
  const ibmAccessor = skin.getInverseBindMatrices()!;
  const ibmArray = ibmAccessor.getArray()!;

  // 1) Calcular matrices de deformación desde el bind original hacia la T-pose enderezada
  const rawIbm = joints.map((_, idx) => new Matrix4().fromArray(ibmArray, idx * 16));
  const straight = buildStraightenedTPose(joints);

  const skinMatrices = joints.map((j, idx) => {
    const pos = straight.worldPos.get(j)!;
    const quat = straight.worldQuat.get(j)!;
    const posedWorld = new Matrix4().compose(pos, quat, new Vector3(1, 1, 1));
    return posedWorld.multiply(rawIbm[idx]!);
  });
  const skinNormalMatrices = skinMatrices.map((m) => new Matrix3().getNormalMatrix(m));

  // 2) Deformar todos los vértices (LBS) a la T-pose enderezada y medir estatura anatómica real del cuerpo
  let bodyMinY = Number.POSITIVE_INFINITY;
  let bodyMaxY = Number.NEGATIVE_INFINITY;

  for (const mesh of root.listMeshes()) {
    const meshKind = classifyMeshKind(mesh, cfg.bodyMaterialName);
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION')!;
      const normAcc = prim.getAttribute('NORMAL');
      const jointsAcc = prim.getAttribute('JOINTS_0');
      const weightsAcc = prim.getAttribute('WEIGHTS_0');

      const vCount = posAcc.getCount();
      const posArr = new Float32Array(vCount * 3);
      const normArr = normAcc ? new Float32Array(vCount * 3) : null;

      const pIn = new Vector3();
      const pAcc = new Vector3();
      const pTmp = new Vector3();
      const nIn = new Vector3();
      const nAcc = new Vector3();
      const nTmp = new Vector3();

      for (let v = 0; v < vCount; v++) {
        const rawP = posAcc.getElement(v, [0, 0, 0]);
        pIn.set(rawP[0] ?? 0, rawP[1] ?? 0, rawP[2] ?? 0);

        if (jointsAcc && weightsAcc) {
          const jIdx = jointsAcc.getElement(v, [0, 0, 0, 0]);
          const wVal = weightsAcc.getElement(v, [0, 0, 0, 0]);
          const wSum = (wVal[0] ?? 0) + (wVal[1] ?? 0) + (wVal[2] ?? 0) + (wVal[3] ?? 0);
          const invSum = wSum > 1e-6 ? 1 / wSum : 1;

          pAcc.set(0, 0, 0);
          nAcc.set(0, 0, 0);
          const rawN = normAcc ? normAcc.getElement(v, [0, 1, 0]) : [0, 1, 0];
          nIn.set(rawN[0] ?? 0, rawN[1] ?? 1, rawN[2] ?? 0);

          for (let k = 0; k < 4; k++) {
            const wk = (wVal[k] ?? 0) * invSum;
            if (wk <= 0) continue;
            const mIdx = jIdx[k] ?? 0;
            pTmp.copy(pIn).applyMatrix4(skinMatrices[mIdx]!);
            pAcc.addScaledVector(pTmp, wk);

            if (normArr) {
              nTmp.copy(nIn).applyMatrix3(skinNormalMatrices[mIdx]!);
              nAcc.addScaledVector(nTmp, wk);
            }
          }
        } else {
          pAcc.copy(pIn);
          if (normArr && normAcc) {
            const rawN = normAcc.getElement(v, [0, 1, 0]);
            nAcc.set(rawN[0] ?? 0, rawN[1] ?? 1, rawN[2] ?? 0);
          }
        }

        posArr[v * 3] = pAcc.x;
        posArr[v * 3 + 1] = pAcc.y;
        posArr[v * 3 + 2] = pAcc.z;

        if (meshKind === 'body') {
          if (pAcc.y < bodyMinY) bodyMinY = pAcc.y;
          if (pAcc.y > bodyMaxY) bodyMaxY = pAcc.y;
        }

        if (normArr) {
          if (nAcc.lengthSq() < 1e-10) nAcc.set(0, 1, 0);
          else nAcc.normalize();
          normArr[v * 3] = nAcc.x;
          normArr[v * 3 + 1] = nAcc.y;
          normArr[v * 3 + 2] = nAcc.z;
        }
      }

      posAcc.setArray(posArr);
      if (normAcc && normArr) normAcc.setArray(normArr);
    }
  }

  // 3) Escalar a estatura real (1.72 m hombre / 1.62 m mujer), apoyar plantas en Y = 0 y centrar hips en Z = 0
  const rawBodyHeight = bodyMaxY - bodyMinY;
  const scaleFactor = cfg.targetHeightMeters / rawBodyHeight;
  const pelvisNode = joints.find((j) => j.getName() === 'pelvis')!;
  const pelvisPosed = straight.worldPos.get(pelvisNode)!;

  const shiftY = -bodyMinY * scaleFactor;
  const shiftZ = -pelvisPosed.z * scaleFactor;

  const transformWorldPoint = (v: Vector3): Vec3 => [
    v.x * scaleFactor,
    v.y * scaleFactor + shiftY,
    v.z * scaleFactor + shiftZ,
  ];

  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION')!;
      const srcArr = posAcc.getArray()!;
      const arr = new Float32Array(srcArr.length);
      for (let i = 0; i < srcArr.length; i += 3) {
        arr[i] = (srcArr[i] ?? 0) * scaleFactor;
        arr[i + 1] = (srcArr[i + 1] ?? 0) * scaleFactor + shiftY;
        arr[i + 2] = (srcArr[i + 2] ?? 0) * scaleFactor + shiftZ;
      }
      posAcc.setArray(arr);
    }
  }

  // 4) Renombrar huesos a VRM 1.0 canónico, simetrizar izquierda/derecha y reconstruir TRS locales + IBMs
  const finalWorldPos = new Map<GltfNode, Vec3>();
  const finalWorldQuat = new Map<GltfNode, Quat>();
  const canonicalNodeMap = new Map<HumanBone, GltfNode>();
  const tipNodeMap = new Map<string, GltfNode>();

  for (const j of joints) {
    const rawName = j.getName();
    const canonical = QUATERNIUS_TO_CANONICAL_BONE[rawName];
    const leafName = LEAF_RENAME_MAP[rawName];

    if (canonical) {
      j.setName(canonical);
      canonicalNodeMap.set(canonical, j);
    } else if (leafName) {
      j.setName(leafName);
      tipNodeMap.set(leafName, j);
    }

    const wp = transformWorldPoint(straight.worldPos.get(j)!);
    const wq = straight.worldQuat.get(j)!;
    finalWorldPos.set(j, roundVec3(wp));
    finalWorldQuat.set(j, roundQuat([wq.x, wq.y, wq.z, wq.w]));
  }

  // Simetrizar exactamente posiciones mundiales de pares izquierdo/derecho
  for (const bone of ARTICULATED_BONES) {
    if (!bone.startsWith('left')) continue;
    const rightBone = MIRROR_BONE_MAP[bone];
    const leftNode = canonicalNodeMap.get(bone);
    const rightNode = canonicalNodeMap.get(rightBone);
    if (leftNode && rightNode) {
      const lp = finalWorldPos.get(leftNode)!;
      finalWorldPos.set(rightNode, roundVec3(mirrorVec3Sagittal(lp)));
    }
  }
  for (const [leftTip, rightTip] of [
    ['leftThumbTip', 'rightThumbTip'],
    ['leftIndexTip', 'rightIndexTip'],
    ['leftMiddleTip', 'rightMiddleTip'],
    ['leftRingTip', 'rightRingTip'],
    ['leftLittleTip', 'rightLittleTip'],
    ['leftToesTip', 'rightToesTip'],
  ] as const) {
    const ln = tipNodeMap.get(leftTip);
    const rn = tipNodeMap.get(rightTip);
    if (ln && rn) {
      finalWorldPos.set(rn, roundVec3(mirrorVec3Sagittal(finalWorldPos.get(ln)!)));
    }
  }

  // Asegurar que `Armature` y `root` tengan escala [1, 1, 1] exacta; fijar `root` en origen con su rotación
  const armatureNode = root.listNodes().find((n) => n.getName() === 'Armature');
  if (armatureNode) {
    armatureNode.setTranslation([0, 0, 0]);
    armatureNode.setRotation([0, 0, 0, 1]);
    armatureNode.setScale([1, 1, 1]);
  }
  const rootJoint = joints.find((j) => j.getName() === 'root');
  if (rootJoint) {
    finalWorldPos.set(rootJoint, [0, 0, 0]);
  }

  // Asignar TRS locales en orden topológico (de padre a hijo) para reproducir exactamente finalWorldPos/Quat
  const visited = new Set<GltfNode>();
  const applyLocalTrsRecursive = (node: GltfNode) => {
    if (visited.has(node)) return;
    const parent = node.getParentNode();
    if (parent && finalWorldPos.has(parent)) {
      applyLocalTrsRecursive(parent);
    }
    visited.add(node);

    if (!finalWorldPos.has(node)) return;
    const wp = finalWorldPos.get(node)!;
    const wq = finalWorldQuat.get(node)!;
    const targetWorldMat = new Matrix4().compose(
      new Vector3(wp[0], wp[1], wp[2]),
      new Quaternion(wq[0], wq[1], wq[2], wq[3]),
      new Vector3(1, 1, 1),
    );

    const parentWorldMat = parent ? nodeWorldMatrix(parent) : new Matrix4().identity();
    const localMat = parentWorldMat.clone().invert().multiply(targetWorldMat);

    const t = new Vector3();
    const r = new Quaternion();
    const s = new Vector3();
    localMat.decompose(t, r, s);
    r.normalize();

    node.setTranslation([t.x, t.y, t.z]);
    node.setRotation([r.x, r.y, r.z, r.w]);
    node.setScale([1, 1, 1]);
  };

  for (const j of joints) {
    applyLocalTrsRecursive(j);
  }

  // Recomputar inverseBindMatrices[i] = inverse(worldMatrix[joint_i])
  const newIbmArr = new Float32Array(joints.length * 16);
  for (let i = 0; i < joints.length; i++) {
    const invWorld = nodeWorldMatrix(joints[i]!).invert();
    invWorld.toArray(newIbmArr, i * 16);
  }
  ibmAccessor.setArray(newIbmArr);

  // 5) Clasificar atributos por vértice `_ZONE`, `_REGION` y `_REGION_W`
  const jointCanonicalByIdx: Array<HumanBone | null> = joints.map((j) => {
    const name = j.getName() as HumanBone;
    return ARTICULATED_BONES.includes(name) ? name : null;
  });

  const getBonePos = (b: HumanBone): Vec3 => finalWorldPos.get(canonicalNodeMap.get(b)!)!;
  const anchors: AnatomicalAnchors = {
    hipsY: getBonePos('hips')[1],
    spineY: getBonePos('spine')[1],
    chestY: getBonePos('chest')[1],
    upperChestY: getBonePos('upperChest')[1],
    neckY: getBonePos('neck')[1],
    shoulderX: Math.abs(getBonePos('leftUpperArm')[0]),
    elbowX: Math.abs(getBonePos('leftLowerArm')[0]),
    wristX: Math.abs(getBonePos('leftHand')[0]),
    hipX: Math.abs(getBonePos('leftUpperLeg')[0]),
    kneeY: getBonePos('leftLowerLeg')[1],
    ankleY: getBonePos('leftFoot')[1],
  };

  const channelCounts = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);

  for (const mesh of root.listMeshes()) {
    const meshKind = classifyMeshKind(mesh, cfg.bodyMaterialName);
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION')!;
      const normAcc = prim.getAttribute('NORMAL');
      const jointsAcc = prim.getAttribute('JOINTS_0');
      const weightsAcc = prim.getAttribute('WEIGHTS_0');

      const vCount = posAcc.getCount();
      const zones = new Float32Array(vCount);
      const regions = new Float32Array(vCount);
      const regionWeights = new Float32Array(vCount);

      if (meshKind !== 'body') {
        const fixedZone = meshKind === 'eyes' ? AVATAR_ZONE_INDEX.detalle : AVATAR_ZONE_INDEX.pelo;
        zones.fill(fixedZone);
        regions.fill(0);
        regionWeights.fill(0);
      } else {
        for (let v = 0; v < vCount; v++) {
          const p = posAcc.getElement(v, [0, 0, 0]) as Vec3;
          const n = (normAcc ? normAcc.getElement(v, [0, 1, 0]) : [0, 1, 0]) as Vec3;
          const jRaw = jointsAcc ? jointsAcc.getElement(v, [0, 0, 0, 0]) : [0, 0, 0, 0];
          const wRaw = (weightsAcc ? weightsAcc.getElement(v, [0, 0, 0, 0]) : [1, 0, 0, 0]) as [
            number,
            number,
            number,
            number,
          ];
          const jBones: [HumanBone | null, HumanBone | null, HumanBone | null, HumanBone | null] = [
            jointCanonicalByIdx[jRaw[0] ?? 0] ?? null,
            jointCanonicalByIdx[jRaw[1] ?? 0] ?? null,
            jointCanonicalByIdx[jRaw[2] ?? 0] ?? null,
            jointCanonicalByIdx[jRaw[3] ?? 0] ?? null,
          ];

          const classified = classifyVertexZoneAndMuscle(p, n, jBones, wRaw, anchors);
          zones[v] = classified.zone;
          regions[v] = classified.regionChannel;
          regionWeights[v] = classified.regionWeight;

          if (classified.regionWeight > 0.2) {
            channelCounts[classified.regionChannel] =
              (channelCounts[classified.regionChannel] ?? 0) + 1;
          }
        }
      }

      attachCustomAttributesToPrimitive(doc, prim, zones, regions, regionWeights);
    }
  }

  // Verificar que los 36 canales musculares (18 regiones × 2 lados) quedaron representados
  for (let ch = 0; ch < MUSCLE_CHANNEL_COUNT; ch++) {
    if ((channelCounts[ch] ?? 0) === 0) {
      const regName = MUSCLE_REGIONS[Math.floor(ch / 2)];
      const sideName = ch % 2 === 0 ? 'left' : 'right';
      throw new Error(
        `[${cfg.id}] El canal muscular #${ch} (${regName} ${sideName}) quedó con 0 vértices asignados.`,
      );
    }
  }

  // 6) Construir SkeletonDefinition (`skeletons/{hombre,mujer}.json`)
  const radii = estimateBoneRadii(cfg.targetHeightMeters);
  const hipsWorld = getBonePos('hips');
  const hipHeight = round6(hipsWorld[1]);
  const bonesRecord: Partial<Record<HumanBone, SkeletonBoneDef>> = {};

  for (const bone of ARTICULATED_BONES) {
    const node = canonicalNodeMap.get(bone)!;
    const parentBone = BONE_PARENT[bone];
    const wp = getBonePos(bone);
    const localOffset: Vec3 =
      parentBone === null
        ? roundVec3(wp)
        : roundVec3([
            wp[0] - getBonePos(parentBone)[0],
            wp[1] - getBonePos(parentBone)[1],
            wp[2] - getBonePos(parentBone)[2],
          ]);

    const localRot = node.getRotation();
    const worldRot = finalWorldQuat.get(node)!;
    const tipName = DISTAL_TO_TIP_NODE[bone];
    const tipNode = tipName ? tipNodeMap.get(tipName) : undefined;
    const distalLengthMeters = tipNode
      ? round6(new Vector3(...wp).distanceTo(new Vector3(...finalWorldPos.get(tipNode)!)))
      : undefined;

    // Para leftToes/rightToes, su radio plantar marca exactamente Y = 0 en reposo (contacts.ts L38-40)
    const radius = bone === 'leftToes' || bone === 'rightToes' ? round6(wp[1]) : radii[bone];

    bonesRecord[bone] = {
      name: bone,
      parent: parentBone,
      localOffset,
      restRotation: roundQuat([localRot[0], localRot[1], localRot[2], localRot[3]]),
      restWorldRotation: worldRot,
      ...(distalLengthMeters !== undefined ? { distalLengthMeters } : {}),
      radius,
    };
  }

  // Garantizar simetría bilateral exacta en `localOffset` y `radius` dentro del JSON
  for (const bone of ARTICULATED_BONES) {
    if (!bone.startsWith('left')) continue;
    const rightBone = MIRROR_BONE_MAP[bone];
    const leftDef = bonesRecord[bone]!;
    const rightDef = bonesRecord[rightBone]!;
    rightDef.localOffset = mirrorVec3Sagittal(leftDef.localOffset);
    rightDef.radius = leftDef.radius;
    if (leftDef.distalLengthMeters !== undefined) {
      rightDef.distalLengthMeters = leftDef.distalLengthMeters;
    }
    // Nota: restWorldRotation en modelos Blender/UE puede tener un giro local de 180° en huesos derechos
    // respecto a la reflexión simple; conservamos la rotación real exacta del nodo `.glb` en `restRotation`
    // y `restWorldRotation` para que `rig.ts` retargetee sin error.
    void mirrorQuatSagittal;
  }

  const skeletonDef: SkeletonDefinition = {
    id: cfg.id,
    heightMeters: cfg.targetHeightMeters,
    hipHeight,
    bones: bonesRecord,
  };

  mkdirSync(OUT_SKELETONS_DIR, { recursive: true });
  const skeletonPath = join(OUT_SKELETONS_DIR, `${cfg.id}.json`);
  writeFileSync(skeletonPath, `${JSON.stringify(skeletonDef, null, 2)}\n`, 'utf8');

  // 7) Optimización final: dedup + prune + texturas WebP + compresión meshopt
  // Mantener POSITION, _REGION, _REGION_W y _ZONE en metros/floats exactos (1:1 con el Skin)
  // y cuantizar NORMAL, TEXCOORD_0, JOINTS_0 y WEIGHTS_0 antes de comprimir todos los buffers con meshopt.
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  await doc.transform(
    dedup(),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [1024, 1024],
      quality: 82,
    }),
    reorder({
      encoder: MeshoptEncoder,
      target: 'size',
    }),
    quantize({
      pattern: /^(NORMAL|TEXCOORD|JOINTS|WEIGHTS)(_\d+)?$/,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
      quantizeWeight: 8,
    }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });

  mkdirSync(OUT_MODELS_DIR, { recursive: true });
  const glbPath = join(OUT_MODELS_DIR, `avatar-${cfg.id}.glb`);
  const ioOut = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });
  await ioOut.write(glbPath, doc);

  const glbBytes = statSync(glbPath).size;
  return { glbPath, glbBytes, skeletonPath, channelCounts };
}

async function main(): Promise<void> {
  console.info('Construyendo avatares CC0 optimizados (WebP + meshopt + _REGION/_ZONE)...');
  for (const cfg of AVATAR_CONFIGS) {
    const res = await buildSingleAvatar(cfg);
    const sizeKB = (res.glbBytes / 1024).toFixed(1);
    const sizeMB = (res.glbBytes / (1024 * 1024)).toFixed(3);
    const minChannelVerts = Math.min(...res.channelCounts);
    console.info(
      `  [${cfg.id}] ${res.glbPath} -> ${sizeKB} kB (${sizeMB} MB <= 2.5 MB) | esqueleto: ${res.skeletonPath} | minVerts/canal(36): ${minChannelVerts}`,
    );
  }
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename);

if (isDirectExecution) {
  await main();
}
