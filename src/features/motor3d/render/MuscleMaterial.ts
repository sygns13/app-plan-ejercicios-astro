import {
  Color,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import {
  AVATAR_ZONE_INDEX,
  MUSCLE_CHANNEL_COUNT,
  type AvatarId,
  type AvatarZoneId,
  type FrameResult,
} from '../core/index';

/** Color de resaltado muscular activo confirmado en Puerta F0 y design.md §5.8. */
export const MUSCLE_ACTIVE_HEX = '#0D9488';

/** Color de resaltado de técnica incorrecta (error/fault) según design.md §5.8. */
export const MUSCLE_FAULT_HEX = '#DC2626';

export type ZoneColorPalette = Record<AvatarZoneId, string>;

/**
 * Paleta de vestimenta deportiva estilizada por zona (`_ZONE`), alineada con los tokens
 * del proyecto (`design.md` §5.10: navy `#0F172A`, navy-soft `#1E293B`, navy-mid `#1E3A5F`).
 */
export const AVATAR_SPORT_PALETTE: Record<AvatarId, ZoneColorPalette> = {
  hombre: {
    piel: '#F2C6A8',
    camiseta: '#1E3A5F',
    short: '#0F172A',
    medias: '#E2E8F0',
    zapatillas: '#1E293B',
    pelo: '#2C221E',
    detalle: '#FFFFFF',
  },
  mujer: {
    piel: '#F2C6A8',
    camiseta: '#155E75',
    short: '#0F172A',
    medias: '#E2E8F0',
    zapatillas: '#1E293B',
    pelo: '#2C221E',
    detalle: '#FFFFFF',
  },
};

export interface MuscleShaderUniforms {
  uActivation: { value: Float32Array };
  uFault: { value: Float32Array };
  uZoneColors: { value: Color[] };
  uActiveColor: { value: Color };
  uFaultColor: { value: Color };
  uTime: { value: number };
  /** Altura total en metros (1.72 hombre, 1.62 mujer) y corte lateral de manga [heightM, sleeveEndX]. */
  uAvatarMetrics: { value: [number, number] };
}

export interface CreateMuscleMaterialOptions {
  avatarId?: AvatarId;
  palette?: Partial<ZoneColorPalette>;
  baseParameters?: MeshStandardMaterialParameters;
  activeColorHex?: string;
  faultColorHex?: string;
}

export interface MuscleMaterialInstance {
  material: MeshStandardMaterial;
  uniforms: MuscleShaderUniforms;
}

export interface AvatarMuscleMaterialController {
  materials: MeshStandardMaterial[];
  instances: MuscleMaterialInstance[];
  updateFromFrame: (
    frame: Pick<FrameResult, 'muscleActivation' | 'faultActivation' | 'timeSec'>,
    overrideTimeSec?: number,
  ) => void;
  setChannels: (
    muscleActivation?: readonly number[],
    faultActivation?: readonly number[],
    timeSec?: number,
  ) => void;
  reset: () => void;
  dispose: () => void;
}

function buildZoneColorArray(avatarId: AvatarId, custom?: Partial<ZoneColorPalette>): Color[] {
  const merged: ZoneColorPalette = {
    ...AVATAR_SPORT_PALETTE[avatarId],
    ...custom,
  };
  const colors = new Array<Color>(7);
  colors[AVATAR_ZONE_INDEX.piel] = new Color(merged.piel);
  colors[AVATAR_ZONE_INDEX.camiseta] = new Color(merged.camiseta);
  colors[AVATAR_ZONE_INDEX.short] = new Color(merged.short);
  colors[AVATAR_ZONE_INDEX.medias] = new Color(merged.medias);
  colors[AVATAR_ZONE_INDEX.zapatillas] = new Color(merged.zapatillas);
  colors[AVATAR_ZONE_INDEX.pelo] = new Color(merged.pelo);
  colors[AVATAR_ZONE_INDEX.detalle] = new Color(merged.detalle);
  return colors;
}

export function createMuscleShaderUniforms(
  options: CreateMuscleMaterialOptions = {},
): MuscleShaderUniforms {
  const avatarId = options.avatarId ?? 'hombre';
  const metrics: [number, number] = avatarId === 'mujer' ? [1.62, 0.242] : [1.72, 0.305];
  return {
    uActivation: { value: new Float32Array(MUSCLE_CHANNEL_COUNT) },
    uFault: { value: new Float32Array(MUSCLE_CHANNEL_COUNT) },
    uZoneColors: { value: buildZoneColorArray(avatarId, options.palette) },
    uActiveColor: { value: new Color(options.activeColorHex ?? MUSCLE_ACTIVE_HEX) },
    uFaultColor: { value: new Color(options.faultColorHex ?? MUSCLE_FAULT_HEX) },
    uTime: { value: 0 },
    uAvatarMetrics: { value: metrics },
  };
}

/**
 * Inyecta los uniforms y hooks GLSL de vestimenta por zonas (`_zone`), activación muscular
 * en turquesa (`uActivation[36]`) y error pulsante en rojo (`uFault[36]`) sobre un `MeshStandardMaterial`.
 *
 * Nota clave: el color de zona se resuelve por vértice en el vertex shader antes de interpolar
 * para evitar artefactos de cuantización intermedia en bordes entre camiseta/short/zapatillas y piel.
 */
export function attachMuscleShaderToMaterial(
  material: MeshStandardMaterial,
  sharedUniforms?: MuscleShaderUniforms,
  cacheKeySuffix = 'default',
): MuscleMaterialInstance {
  const uniforms = sharedUniforms ?? createMuscleShaderUniforms();

  material.customProgramCacheKey = () => `plan-hibrido-muscle-v2-${cacheKeySuffix}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uActivation = uniforms.uActivation;
    shader.uniforms.uFault = uniforms.uFault;
    shader.uniforms.uZoneColors = uniforms.uZoneColors;
    shader.uniforms.uActiveColor = uniforms.uActiveColor;
    shader.uniforms.uFaultColor = uniforms.uFaultColor;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uAvatarMetrics = uniforms.uAvatarMetrics;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float _region;
attribute float _region_w;
attribute float _zone;
uniform float uActivation[${MUSCLE_CHANNEL_COUNT}];
uniform float uFault[${MUSCLE_CHANNEL_COUNT}];
varying vec3 vMuscleRestPos;
varying float vMusclePassThroughMask;
varying float vMuscleAct;
varying float vMuscleFault;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
int mZoneIdx = clamp(int(floor(_zone + 0.5)), 0, 6);
int mRegIdx = clamp(int(floor(_region + 0.5)), 0, ${MUSCLE_CHANNEL_COUNT - 1});
float mRegWeight = clamp(_region_w, 0.0, 1.0);
vMuscleRestPos = position;
vMusclePassThroughMask = (mZoneIdx >= 5) ? 1.0 : 0.0;
vMuscleAct = clamp(uActivation[mRegIdx] * mRegWeight, 0.0, 1.0);
vMuscleFault = clamp(uFault[mRegIdx] * mRegWeight, 0.0, 1.0);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uZoneColors[7];
uniform vec3 uActiveColor;
uniform vec3 uFaultColor;
uniform float uTime;
uniform vec2 uAvatarMetrics;
varying vec3 vMuscleRestPos;
varying float vMusclePassThroughMask;
varying float vMuscleAct;
varying float vMuscleFault;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (vMusclePassThroughMask < 0.5) {
  float mH = uAvatarMetrics.x;
  float mSleeveX = uAvatarMetrics.y;
  float rx = vMuscleRestPos.x;
  float ry = vMuscleRestPos.y;
  float rz = vMuscleRestPos.z;
  float absRx = abs(rx);
  float aa = 0.003;

  float shoeTopY = 0.064 * mH;
  float sockTopY = 0.124 * mH;
  float shortBotY = 0.365 * mH;
  float waistY = 0.556 * mH;
  float neckY = 0.838 * mH;

  // Zapatillas deportivas + suela clara en los primeros 16 mm
  float mShoe = 1.0 - smoothstep(shoeTopY - aa, shoeTopY + aa, ry);
  float mSole = 1.0 - smoothstep(0.014, 0.018, ry);
  vec3 shoeCol = mix(uZoneColors[4], vec3(0.91, 0.93, 0.96), mSole * 0.88);

  // Medias deportivas con franja turquesa sutil junto al borde superior
  float mSock = smoothstep(shoeTopY - aa, shoeTopY + aa, ry) * (1.0 - smoothstep(sockTopY - aa, sockTopY + aa, ry));
  float mSockStripe = smoothstep(sockTopY - 0.022, sockTopY - 0.019, ry) * (1.0 - smoothstep(sockTopY - 0.011, sockTopY - 0.008, ry));
  vec3 sockCol = mix(uZoneColors[3], uActiveColor, mSockStripe * 0.85);

  // Short deportivo por encima de la rodilla (acotado al tronco/muslos en T-pose)
  float mTorsoLegMask = 1.0 - smoothstep(mSleeveX + 0.03, mSleeveX + 0.06, absRx);
  float mShort = mTorsoLegMask * smoothstep(shortBotY - aa, shortBotY + aa, ry) * (1.0 - smoothstep(waistY - aa, waistY + aa, ry));

  // Camiseta deportiva con cuello redondo limpio alrededor de la base cervical y mangas cortas rectas
  float neckRad = length(vec2(rx * 0.86, (rz - 0.014) * 1.05));
  float collarCut = smoothstep(neckY - 0.048, neckY - 0.042, ry) * (1.0 - smoothstep(0.050 * mH - aa, 0.050 * mH + aa, neckRad));
  float mSleeveMask = 1.0 - smoothstep(mSleeveX - aa, mSleeveX + aa, absRx);
  float mShoulderSlope = smoothstep(0.085, 0.18, absRx) * 0.055;
  float mTopCap = 1.0 - smoothstep(neckY + 0.006 + mShoulderSlope, neckY + 0.014 + mShoulderSlope, ry);
  float mShirt = mSleeveMask * mTopCap * (1.0 - collarCut) * smoothstep(waistY - aa, waistY + aa, ry);

  vec3 baseSkin = diffuseColor.rgb;
  vec3 outCol = baseSkin;
  outCol = mix(outCol, uZoneColors[1], clamp(mShirt, 0.0, 1.0));
  outCol = mix(outCol, uZoneColors[2], clamp(mShort, 0.0, 1.0));
  outCol = mix(outCol, sockCol, clamp(mSock, 0.0, 1.0));
  outCol = mix(outCol, shoeCol, clamp(mShoe, 0.0, 1.0));
  diffuseColor.rgb = outCol;
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float mFresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.0);
if (vMuscleAct > 0.001) {
  float mActMix = clamp(vMuscleAct * 0.74, 0.0, 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, uActiveColor, mActMix);
  totalEmissiveRadiance += uActiveColor * (vMuscleAct * (0.20 + 0.34 * mFresnel));
}
if (vMuscleFault > 0.001) {
  float mPulse = 0.66 + 0.34 * (0.5 + 0.5 * sin(uTime * 5.5));
  float mFaultMix = clamp(vMuscleFault * 0.84 * mPulse, 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, uFaultColor, mFaultMix);
  totalEmissiveRadiance += uFaultColor * (vMuscleFault * mPulse * (0.28 + 0.40 * mFresnel));
}`,
      );
  };

  material.needsUpdate = true;
  return { material, uniforms };
}

/**
 * Crea un `MeshStandardMaterial` nuevo configurado con el shader de resaltado muscular y zonas.
 */
export function createAvatarMuscleMaterial(
  options: CreateMuscleMaterialOptions = {},
): MuscleMaterialInstance {
  const mat = new MeshStandardMaterial({
    roughness: 0.68,
    metalness: 0.04,
    ...options.baseParameters,
  });
  const uniforms = createMuscleShaderUniforms(options);
  return attachMuscleShaderToMaterial(mat, uniforms, options.avatarId ?? 'hombre');
}

/**
 * Recorre todas las mallas de un avatar glTF cargado, clona sus materiales preservando texturas
 * (`map`, `normalMap`, `roughnessMap`) y adjunta un conjunto compartido de uniforms musculares.
 */
export function applyMuscleMaterialToAvatar(
  rootObject: Object3D,
  options: CreateMuscleMaterialOptions = {},
): AvatarMuscleMaterialController {
  const sharedUniforms = createMuscleShaderUniforms(options);
  const instances: MuscleMaterialInstance[] = [];
  const materials: MeshStandardMaterial[] = [];
  let idx = 0;

  rootObject.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const clonedMats = rawMats.map((srcMat) => {
      const stdMat =
        srcMat instanceof MeshStandardMaterial
          ? srcMat.clone()
          : new MeshStandardMaterial({ roughness: 0.7, metalness: 0.04 });
      const inst = attachMuscleShaderToMaterial(
        stdMat,
        sharedUniforms,
        `${options.avatarId ?? 'hombre'}-${idx++}`,
      );
      instances.push(inst);
      materials.push(stdMat);
      return stdMat;
    });

    obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0]!;
  });

  const copyChannelValues = (target: Float32Array, source?: readonly number[]): void => {
    target.fill(0);
    if (!source) return;
    const len = Math.min(MUSCLE_CHANNEL_COUNT, source.length);
    for (let i = 0; i < len; i++) {
      const v = source[i] ?? 0;
      target[i] = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    }
  };

  return {
    materials,
    instances,
    updateFromFrame(frame, overrideTimeSec) {
      copyChannelValues(sharedUniforms.uActivation.value, frame.muscleActivation);
      copyChannelValues(sharedUniforms.uFault.value, frame.faultActivation);
      sharedUniforms.uTime.value = overrideTimeSec ?? frame.timeSec;
    },
    setChannels(muscleActivation, faultActivation, timeSec = 0) {
      copyChannelValues(sharedUniforms.uActivation.value, muscleActivation);
      copyChannelValues(sharedUniforms.uFault.value, faultActivation);
      sharedUniforms.uTime.value = timeSec;
    },
    reset() {
      sharedUniforms.uActivation.value.fill(0);
      sharedUniforms.uFault.value.fill(0);
      sharedUniforms.uTime.value = 0;
    },
    dispose() {
      for (const m of materials) {
        m.dispose();
      }
    },
  };
}

/**
 * Crea el material translúcido para la silueta fantasma de técnica correcta en modo error (`design.md` §5.8).
 */
export function createGhostSilhouetteMaterial(
  colorHex = '#5EEAD4',
  opacity = 0.25,
): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(colorHex),
    transparent: true,
    opacity,
    depthWrite: false,
    roughness: 0.55,
    metalness: 0.0,
  });
}
