import { resolve } from 'node:path';
import { NodeIO, type Node as GltfNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Bone, Group, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import rawHombre from '@/features/motor3d/skeletons/hombre.json';
import rawMujer from '@/features/motor3d/skeletons/mujer.json';
import {
  ARTICULATED_BONES,
  applyFrameToRig,
  applyPoseKeyToRig,
  bindNormalizedRig,
  distanceVec3,
  extractSkeletonFromBinding,
  hip,
  knee,
  quatAngleDeg,
  resetRigToRestPose,
  shoulder,
  solveExerciseFrame,
  spine,
  type ExerciseDefinition,
  type HumanBone,
  type Quat,
  type SkeletonDefinition,
  type Vec3,
} from '@/features/motor3d/core';

const APP_ROOT = resolve(import.meta.dirname, '../..');
const HOMBRE = rawHombre as unknown as SkeletonDefinition;
const MUJER = rawMujer as unknown as SkeletonDefinition;

function toQuatTuple(q: Quaternion): Quat {
  return [q.x, q.y, q.z, q.w];
}

function toVec3Tuple(v: Vector3): Vec3 {
  return [v.x, v.y, v.z];
}

/**
 * Reconstruye la jerarquía real `THREE.Object3D` / `THREE.Bone` desde el `.glb` en entorno Node
 * (sin requerir `ImageLoader` / DOM de navegador).
 */
async function loadGlbBoneHierarchyInNode(avatarId: 'hombre' | 'mujer'): Promise<Group> {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  const glbPath = resolve(APP_ROOT, `public/models/avatar-${avatarId}.glb`);
  const doc = await io.read(glbPath);
  const root = doc.getRoot();
  const jointSet = new Set<GltfNode>(root.listSkins()[0]?.listJoints() ?? []);

  const buildThreeTree = (gNode: GltfNode): Object3D => {
    const obj: Object3D = jointSet.has(gNode) ? new Bone() : new Object3D();
    obj.name = gNode.getName();
    const t = gNode.getTranslation();
    const r = gNode.getRotation();
    const s = gNode.getScale();
    obj.position.set(t[0], t[1], t[2]);
    obj.quaternion.set(r[0], r[1], r[2], r[3]);
    obj.scale.set(s[0], s[1], s[2]);
    for (const child of gNode.listChildren()) {
      obj.add(buildThreeTree(child));
    }
    return obj;
  };

  const container = new Group();
  container.name = `Avatar_${avatarId}`;
  for (const sceneChild of root.listScenes()[0]!.listChildren()) {
    container.add(buildThreeTree(sceneChild));
  }
  container.updateMatrixWorld(true);
  return container;
}

describe('T6.3 — Retarget al marco normalizado (rig.ts) en ambos avatares', () => {
  it('la pose identidad reproduce exactamente la T-pose de reposo (< 0.01° y < 0.1 mm) en Hombre y Mujer', async () => {
    for (const [avatarId, skeleton] of [
      ['hombre', HOMBRE],
      ['mujer', MUJER],
    ] as const) {
      const avatarRoot = await loadGlbBoneHierarchyInNode(avatarId);
      const binding = bindNormalizedRig(avatarRoot);

      expect(binding.mappedBones).toHaveLength(ARTICULATED_BONES.length);

      // Capturar estado mundial y local exacto antes de animar
      const initialLocalQuats = new Map<HumanBone, Quat>();
      const initialWorldPos = new Map<HumanBone, Vec3>();
      const tmpPos = new Vector3();

      for (const bone of ARTICULATED_BONES) {
        const b = binding.bones[bone]!;
        expect(b, `[${avatarId}] Falta binding para ${bone}`).toBeDefined();
        initialLocalQuats.set(bone, toQuatTuple(b.node.quaternion));
        b.node.getWorldPosition(tmpPos);
        initialWorldPos.set(bone, toVec3Tuple(tmpPos));
      }

      // 1) Perturbar el rig con una pose compleja y luego aplicar PoseKey identidad `{}`
      applyPoseKeyToRig(binding, skeleton, {
        root: { position: [0, 0.72, -0.1] },
        bones: {
          ...spine({ flex: 25, rot: 12 }),
          leftUpperArm: shoulder('left', { flex: 75, abd: 30 }),
          rightUpperArm: shoulder('right', { flex: 120, abd: 140 }),
          leftUpperLeg: hip('left', { flex: 80, abd: 15 }),
          leftLowerLeg: knee('left', 95),
        },
        hands: { left: 'puno_relajado', right: 'plana' },
      });

      // 2) Aplicar la pose identidad `{}`
      const fkIdentity = applyPoseKeyToRig(binding, skeleton, {});

      for (const bone of ARTICULATED_BONES) {
        const b = binding.bones[bone]!;
        const qAfter = toQuatTuple(b.node.quaternion);
        const qBefore = initialLocalQuats.get(bone)!;
        expect(
          quatAngleDeg(qAfter, qBefore),
          `[${avatarId}] Rotación local de ${bone} difiere de T-pose`,
        ).toBeLessThan(0.01);

        b.node.getWorldPosition(tmpPos);
        const posAfter = toVec3Tuple(tmpPos);
        const posBefore = initialWorldPos.get(bone)!;
        expect(
          distanceVec3(posAfter, posBefore),
          `[${avatarId}] Posición mundial de ${bone} difiere de T-pose`,
        ).toBeLessThan(0.0001);

        // Además coincide con la FK canónica del solver al sub-milímetro
        expect(distanceVec3(posAfter, fkIdentity.worldPositions[bone])).toBeLessThan(0.0002);
      }
    }
  });

  it('retargetea sentadilla, brazos arriba y manos (puño / abierta) con coincidencia sub-milimétrica respecto al solver en ambos avatares', async () => {
    const testExercise: ExerciseDefinition = {
      id: 'sentadilla_aire',
      category: 'pierna',
      contexts: ['CF'],
      environment: 'casa',
      equipment: [],
      tempo: {
        kind: 'reps',
        eccentric: 1.5,
        bottomHold: 0.5,
        concentric: 1.0,
        topHold: 0.5,
        startAt: 'top',
      },
      poses: {
        arriba: {
          root: { position: [0, 1, 0] },
          bones: {
            leftUpperArm: shoulder('left', { abd: 170, flex: 10 }),
            rightUpperArm: shoulder('right', { abd: 170, flex: 10 }),
          },
          hands: { left: 'puno_relajado', right: 'plana' },
        },
        sentadilla: {
          root: { position: [0, 0.62, -0.14] },
          bones: {
            ...spine({ flex: 20 }),
            leftUpperArm: shoulder('left', { flex: 85, abd: 10 }),
            rightUpperArm: shoulder('right', { flex: 85, abd: 10 }),
            leftUpperLeg: hip('left', { flex: 95, abd: 12 }),
            rightUpperLeg: hip('right', { flex: 95, abd: 12 }),
            leftLowerLeg: knee('left', 100),
            rightLowerLeg: knee('right', 100),
          },
          hands: { left: 'puno_relajado', right: 'plana' },
        },
      },
      timeline: [
        { at: 'start', pose: 'arriba', ease: 'smooth' },
        { at: 'eccentricEnd', pose: 'sentadilla', ease: 'linear' },
        { at: 'bottomHoldEnd', pose: 'sentadilla', ease: 'smooth' },
        { at: 'concentricEnd', pose: 'arriba', ease: 'linear' },
      ],
      ik: [],
      muscles: [],
      angles: [],
      faults: [],
      camera: { default: { position: [1.8, 1.2, 2.2], target: [0, 0.9, 0] } },
      checks: [],
    };

    for (const [avatarId, skeleton] of [
      ['hombre', HOMBRE],
      ['mujer', MUJER],
    ] as const) {
      const avatarRoot = await loadGlbBoneHierarchyInNode(avatarId);
      // Desplazar y rotar el contenedor raíz en la escena (como en /comparar) para probar invariancia espacial
      avatarRoot.position.set(1.25, 0, -0.5);
      avatarRoot.rotation.y = Math.PI / 6;
      avatarRoot.updateMatrixWorld(true);

      const binding = bindNormalizedRig(avatarRoot);
      const invContainer = avatarRoot.matrixWorld.clone().invert();
      const tmpWorld = new Vector3();

      // Evaluar brazos arriba (t = 0) y sentadilla profunda (t = 1.6 s)
      const frameOverhead = solveExerciseFrame(testExercise, skeleton, { timeSec: 0 });
      applyFrameToRig(binding, frameOverhead);

      for (const bone of ARTICULATED_BONES) {
        binding.bones[bone]!.node.getWorldPosition(tmpWorld);
        tmpWorld.applyMatrix4(invContainer);
        expect(
          distanceVec3(toVec3Tuple(tmpWorld), frameOverhead.boneWorldPositions[bone]),
          `[${avatarId}] Desajuste espacial en ${bone} (brazos arriba)`,
        ).toBeLessThan(0.0005);
      }
      // Con brazos arriba (~170° abd), las muñecas superan la altura de la cabeza en ambos avatares
      expect(frameOverhead.boneWorldPositions.leftHand[1]).toBeGreaterThan(
        frameOverhead.boneWorldPositions.head[1],
      );
      expect(frameOverhead.boneWorldPositions.rightHand[1]).toBeGreaterThan(
        frameOverhead.boneWorldPositions.head[1],
      );

      // Mano izquierda en puño cerrado vs mano derecha abierta: la yema distal izquierda queda mucho más cerca de la muñeca
      const leftDistalToWrist = distanceVec3(
        frameOverhead.boneWorldPositions.leftMiddleDistal,
        frameOverhead.boneWorldPositions.leftHand,
      );
      const rightDistalToWrist = distanceVec3(
        frameOverhead.boneWorldPositions.rightMiddleDistal,
        frameOverhead.boneWorldPositions.rightHand,
      );
      expect(leftDistalToWrist).toBeLessThan(rightDistalToWrist * 0.78);

      const frameSquat = solveExerciseFrame(testExercise, skeleton, { timeSec: 1.6 });
      applyFrameToRig(binding, frameSquat);

      for (const bone of ARTICULATED_BONES) {
        binding.bones[bone]!.node.getWorldPosition(tmpWorld);
        tmpWorld.applyMatrix4(invContainer);
        expect(
          distanceVec3(toVec3Tuple(tmpWorld), frameSquat.boneWorldPositions[bone]),
          `[${avatarId}] Desajuste espacial en ${bone} (sentadilla)`,
        ).toBeLessThan(0.0005);
      }

      // Verificar extracción de esqueleto y restauración de reposo
      resetRigToRestPose(binding);
      const extracted = extractSkeletonFromBinding(avatarId, binding, skeleton.heightMeters);
      expect(extracted.hipHeight).toBeCloseTo(skeleton.hipHeight, 4);
      expect(Object.keys(extracted.bones)).toHaveLength(ARTICULATED_BONES.length);
    }
  });
});
