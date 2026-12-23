import { MeshoptDecoder } from 'meshoptimizer';
import { Mesh, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedObject } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AvatarId, SkeletonDefinition } from '../core';
import rawHombre from '../skeletons/hombre.json';
import rawMujer from '../skeletons/mujer.json';

const SKELETON_BY_AVATAR: Record<AvatarId, SkeletonDefinition> = {
  hombre: rawHombre as unknown as SkeletonDefinition,
  mujer: rawMujer as unknown as SkeletonDefinition,
};

const gltfCache = new Map<AvatarId, Promise<GLTF>>();
let configuredLoaderPromise: Promise<GLTFLoader> | null = null;

async function getConfiguredLoader(): Promise<GLTFLoader> {
  if (!configuredLoaderPromise) {
    configuredLoaderPromise = MeshoptDecoder.ready.then(() => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      return loader;
    });
  }
  return configuredLoaderPromise;
}

export function getAvatarModelUrl(avatarId: AvatarId): string {
  return `/models/avatar-${avatarId}.glb`;
}

export function getSkeletonDefinition(avatarId: AvatarId): SkeletonDefinition {
  return SKELETON_BY_AVATAR[avatarId];
}

function fetchBaseGltf(avatarId: AvatarId): Promise<GLTF> {
  const existing = gltfCache.get(avatarId);
  if (existing) return existing;

  const promise = getConfiguredLoader().then(
    (loader) =>
      new Promise<GLTF>((resolve, reject) => {
        loader.load(getAvatarModelUrl(avatarId), resolve, undefined, reject);
      }),
  );

  promise.catch(() => {
    gltfCache.delete(avatarId);
  });

  gltfCache.set(avatarId, promise);
  return promise;
}

/**
 * Precarga en segundo plano el archivo `.glb` del avatar indicado (`design.md` §5.16).
 */
export function preloadAvatarModel(avatarId: AvatarId): void {
  if (typeof window === 'undefined') return;
  void fetchBaseGltf(avatarId).catch(() => {
    // Silenciar errores de precarga especulativa; el montaje real los reportará si ocurren
  });
}

export interface LoadedAvatarInstance {
  avatarId: AvatarId;
  root: Object3D;
  skeleton: SkeletonDefinition;
}

/**
 * Carga (o reutiliza de caché) el modelo `.glb` comprimido con meshopt y devuelve una
 * instancia clonada independiente lista para enlazar con `bindNormalizedRig` y `MuscleMaterial`.
 */
export async function loadAvatarInstance(avatarId: AvatarId): Promise<LoadedAvatarInstance> {
  const gltf = await fetchBaseGltf(avatarId);
  const root = cloneSkinnedObject(gltf.scene);

  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // Evitar recortes de SkinnedMesh durante sentadillas profundas o inclinaciones
      obj.frustumCulled = false;
    }
  });

  return {
    avatarId,
    root,
    skeleton: SKELETON_BY_AVATAR[avatarId],
  };
}
