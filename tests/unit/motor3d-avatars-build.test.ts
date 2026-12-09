import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import rawHombre from '@/features/motor3d/skeletons/hombre.json';
import rawMujer from '@/features/motor3d/skeletons/mujer.json';
import {
  ARTICULATED_BONES,
  AVATAR_ZONE_INDEX,
  BONE_PARENT,
  FINGER_NAMES,
  HANDLE_DIAMETERS_METERS,
  MIRROR_BONE_MAP,
  MUSCLE_CHANNEL_COUNT,
  SPINE_BONES,
  computeForwardKinematics,
  computePalmGripLocalOffset,
  computeSkeletonContacts,
  getFingerBones,
  mirrorVec3Sagittal,
  wrapHandToLocalCylinder,
  type HumanBone,
  type SkeletonDefinition,
} from '@/features/motor3d/core';

const APP_ROOT = resolve(import.meta.dirname, '../..');
const HOMBRE = rawHombre as unknown as SkeletonDefinition;
const MUJER = rawMujer as unknown as SkeletonDefinition;

const MAX_AVATAR_BYTES = 2.5 * 1024 * 1024; // 2.5 MB (RNF-02)

describe('T6.2 — Pipeline de avatares glTF, atributos _REGION/_ZONE y esqueletos canónicos', () => {
  it('genera avatar-hombre.glb y avatar-mujer.glb <= 2.5 MB y documenta licencias CC0 en LICENCIAS.md', () => {
    const licPath = resolve(APP_ROOT, 'public/models/LICENCIAS.md');
    expect(existsSync(licPath)).toBe(true);
    const licText = readFileSync(licPath, 'utf8');
    expect(licText).toContain('CC0 1.0');
    expect(licText).toContain('https://creativecommons.org/publicdomain/zero/1.0/');
    expect(licText).toContain('avatar-hombre.glb');
    expect(licText).toContain('avatar-mujer.glb');

    for (const file of ['avatar-hombre.glb', 'avatar-mujer.glb']) {
      const glbPath = resolve(APP_ROOT, 'public/models', file);
      expect(existsSync(glbPath), `Falta ${file}`).toBe(true);
      const bytes = statSync(glbPath).size;
      expect(bytes).toBeGreaterThan(50_000);
      expect(bytes).toBeLessThanOrEqual(MAX_AVATAR_BYTES);
    }
  });

  it('usa WebP + meshopt (sin Draco ni KTX2) e incluye _REGION, _REGION_W y _ZONE con los 36 canales musculares', async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

    for (const id of ['hombre', 'mujer'] as const) {
      const glbPath = resolve(APP_ROOT, `public/models/avatar-${id}.glb`);
      const doc = await io.read(glbPath);
      const root = doc.getRoot();

      const extNames = root.listExtensionsUsed().map((e) => e.extensionName);
      expect(extNames).toContain('EXT_meshopt_compression');
      expect(extNames).not.toContain('KHR_draco_mesh_compression');
      expect(extNames).not.toContain('KHR_texture_basisu');

      for (const tex of root.listTextures()) {
        expect(tex.getMimeType()).toBe('image/webp');
      }

      const skins = root.listSkins();
      expect(skins).toHaveLength(1);
      const jointNames = new Set(skins[0]!.listJoints().map((j) => j.getName()));
      for (const bone of ARTICULATED_BONES) {
        expect(jointNames.has(bone), `[${id}] Falta hueso ${bone} en el Skin glTF`).toBe(true);
      }

      let totalTriangles = 0;
      const channelCounts = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
      const zoneCounts = new Map<number, number>();

      for (const mesh of root.listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          const idx = prim.getIndices();
          const pos = prim.getAttribute('POSITION')!;
          totalTriangles += idx ? idx.getCount() / 3 : pos.getCount() / 3;

          const regAcc = prim.getAttribute('_REGION');
          const regWAcc = prim.getAttribute('_REGION_W');
          const zoneAcc = prim.getAttribute('_ZONE');
          expect(regAcc, `[${id}] Falta atributo _REGION`).not.toBeNull();
          expect(regWAcc, `[${id}] Falta atributo _REGION_W`).not.toBeNull();
          expect(zoneAcc, `[${id}] Falta atributo _ZONE`).not.toBeNull();

          const regArr = regAcc!.getArray()!;
          const regWArr = regWAcc!.getArray()!;
          const zoneArr = zoneAcc!.getArray()!;

          for (let v = 0; v < regArr.length; v++) {
            const z = Math.round(zoneArr[v]!);
            zoneCounts.set(z, (zoneCounts.get(z) ?? 0) + 1);
            if ((regWArr[v] ?? 0) > 0.2) {
              const ch = Math.round(regArr[v]!);
              expect(ch).toBeGreaterThanOrEqual(0);
              expect(ch).toBeLessThan(MUSCLE_CHANNEL_COUNT);
              channelCounts[ch] = (channelCounts[ch] ?? 0) + 1;
            }
          }
        }
      }

      expect(totalTriangles).toBeLessThanOrEqual(20_000);

      // Todos los 36 canales musculares (18 regiones × 2 lados) deben tener vértices asignados
      for (let ch = 0; ch < MUSCLE_CHANNEL_COUNT; ch++) {
        expect(
          channelCounts[ch],
          `[${id}] El canal muscular #${ch} no tiene vértices asignados`,
        ).toBeGreaterThan(0);
      }

      // Todas las zonas deportivas y faciales deben estar presentes
      for (const zoneKey of [
        'piel',
        'camiseta',
        'short',
        'medias',
        'zapatillas',
        'pelo',
        'detalle',
      ] as const) {
        const zCode = AVATAR_ZONE_INDEX[zoneKey];
        expect(zoneCounts.get(zCode) ?? 0, `[${id}] Zona ${zoneKey} vacía`).toBeGreaterThan(0);
      }
    }
  });

  it('skeletons/hombre.json y mujer.json cumplen RF-ANI-01, RF-ANI-04 (agarre <= 3 mm) y RF-ANI-05 (suelo Y = 0)', () => {
    expect(HOMBRE.id).toBe('hombre');
    expect(HOMBRE.heightMeters).toBeCloseTo(1.72, 2);
    expect(MUJER.id).toBe('mujer');
    expect(MUJER.heightMeters).toBeCloseTo(1.62, 2);

    for (const skel of [HOMBRE, MUJER]) {
      for (const bone of ARTICULATED_BONES as readonly HumanBone[]) {
        const def = skel.bones[bone];
        expect(def, `[${skel.id}] Falta ${bone}`).toBeDefined();
        expect(def?.parent).toBe(BONE_PARENT[bone]);

        const mirrorDef = skel.bones[MIRROR_BONE_MAP[bone]]!;
        expect(mirrorDef.localOffset).toEqual(mirrorVec3Sagittal(def!.localOffset));
        expect(mirrorDef.radius).toBeCloseTo(def!.radius ?? 0, 6);
      }

      expect(SPINE_BONES.every((b) => Boolean(skel.bones[b]))).toBe(true);

      for (const side of ['left', 'right'] as const) {
        for (const finger of FINGER_NAMES) {
          const trio = getFingerBones(side, finger);
          expect(trio.every((b) => Boolean(skel.bones[b]))).toBe(true);
        }
      }

      // Contacto plantar exacto en Y = 0 en reposo
      const fk = computeForwardKinematics(skel, [0, skel.hipHeight, 0]);
      const contacts = computeSkeletonContacts(skel, fk);
      expect(contacts.contacts.leftToes.groundClearanceMeters).toBeCloseTo(0, 4);
      expect(contacts.contacts.rightToes.groundClearanceMeters).toBeCloseTo(0, 4);
      expect(contacts.minGroundClearanceMeters).toBeGreaterThanOrEqual(-0.0005);

      // Agarre cilíndrico (wrap.ts) en ambos lados y diámetros 28/30/32 mm: penetración <= 3 mm, holgura <= 5 mm
      for (const side of ['left', 'right'] as const) {
        for (const diameter of Object.values(HANDLE_DIAMETERS_METERS)) {
          const radius = diameter / 2;
          const centerLocal = computePalmGripLocalOffset(skel, side, radius);
          const wrap = wrapHandToLocalCylinder(skel, side, {
            centerLocal,
            axisLocal: [0, 0, 1],
            radius,
          });
          expect(wrap.maxPenetrationMeters).toBeLessThanOrEqual(0.003);
          expect(wrap.maxContactGapMeters).toBeLessThanOrEqual(0.005);
        }
      }
    }
  });
});
