import {
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { describe, expect, it } from 'vitest';
import { MUSCLE_CHANNEL_COUNT, getMuscleChannelIndex } from '@/features/motor3d/core';
import {
  AVATAR_SPORT_PALETTE,
  MUSCLE_ACTIVE_HEX,
  MUSCLE_FAULT_HEX,
  applyMuscleMaterialToAvatar,
  createAvatarMuscleMaterial,
  createGhostSilhouetteMaterial,
} from '@/features/motor3d/render/MuscleMaterial';

describe('T6.4 — MuscleMaterial.ts (activación turquesa, error rojo y paleta deportiva por zona)', () => {
  it('inicializa 36 canales uniformes, paleta por zona y colores oficiales #0D9488 / #DC2626', () => {
    const { material, uniforms } = createAvatarMuscleMaterial({ avatarId: 'mujer' });

    expect(material).toBeInstanceOf(MeshStandardMaterial);
    expect(uniforms.uActivation.value).toHaveLength(MUSCLE_CHANNEL_COUNT);
    expect(uniforms.uFault.value).toHaveLength(MUSCLE_CHANNEL_COUNT);
    expect(uniforms.uZoneColors.value).toHaveLength(7);
    expect(`#${uniforms.uActiveColor.value.getHexString().toUpperCase()}`).toBe(MUSCLE_ACTIVE_HEX);
    expect(`#${uniforms.uFaultColor.value.getHexString().toUpperCase()}`).toBe(MUSCLE_FAULT_HEX);
    expect(AVATAR_SPORT_PALETTE.hombre.short).toBe('#0F172A');
    expect(AVATAR_SPORT_PALETTE.mujer.short).toBe('#0F172A');

    // Simular hook onBeforeCompile de Three.js y verificar que inyecta atributos y uniforms sin errores
    const mockShader = {
      uniforms: {},
      vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
      fragmentShader:
        '#include <common>\nvoid main() {\n#include <map_fragment>\n#include <emissivemap_fragment>\n}',
    } as unknown as WebGLProgramParametersWithUniforms;

    material.onBeforeCompile(mockShader, null as never);

    expect(mockShader.vertexShader).toContain('attribute float _region;');
    expect(mockShader.vertexShader).toContain('attribute float _region_w;');
    expect(mockShader.vertexShader).toContain('attribute float _zone;');
    expect(mockShader.vertexShader).toContain(
      `uniform float uActivation[${MUSCLE_CHANNEL_COUNT}];`,
    );
    expect(mockShader.fragmentShader).toContain('uActiveColor');
    expect(mockShader.fragmentShader).toContain('uFaultColor');
    expect(mockShader.uniforms.uActivation).toBe(uniforms.uActivation);
    expect(mockShader.uniforms.uFault).toBe(uniforms.uFault);
  });

  it('actualiza canales desde FrameResult, clampa a [0, 1] y construye silueta fantasma translúcida', () => {
    const root = new Group();
    const meshA = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ name: 'Body' }));
    const meshB = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ name: 'Hair' }));
    root.add(meshA, meshB);

    const controller = applyMuscleMaterialToAvatar(root, { avatarId: 'hombre' });
    expect(controller.materials).toHaveLength(2);

    const quadLeft = getMuscleChannelIndex('cuadriceps', 'left');
    const lumbarRight = getMuscleChannelIndex('lumbar', 'right');

    const activation = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
    const fault = new Array<number>(MUSCLE_CHANNEL_COUNT).fill(0);
    activation[quadLeft] = 0.92;
    fault[lumbarRight] = 1.4; // debe clamparse a 1.0

    controller.updateFromFrame({
      muscleActivation: activation,
      faultActivation: fault,
      timeSec: 1.75,
    });

    const shared = controller.instances[0]!.uniforms;
    expect(shared.uActivation.value[quadLeft]).toBeCloseTo(0.92, 5);
    expect(shared.uFault.value[lumbarRight]).toBeCloseTo(1.0, 5);
    expect(shared.uTime.value).toBeCloseTo(1.75, 5);

    controller.reset();
    expect(shared.uActivation.value[quadLeft]).toBe(0);
    expect(shared.uFault.value[lumbarRight]).toBe(0);
    expect(shared.uTime.value).toBe(0);

    const ghost = createGhostSilhouetteMaterial();
    expect(ghost.transparent).toBe(true);
    expect(ghost.opacity).toBeCloseTo(0.25, 5);
    expect(ghost.depthWrite).toBe(false);

    controller.dispose();
    ghost.dispose();
  });
});
