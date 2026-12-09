import type { AvatarZoneId, MuscleRegion, Side } from '../types';

/**
 * Zonas visuales de vestimenta/anatomía almacenadas en el atributo por vértice `_ZONE` (design.md §5.2).
 */
export const AVATAR_ZONES: readonly AvatarZoneId[] = [
  'piel',
  'camiseta',
  'short',
  'medias',
  'zapatillas',
  'pelo',
  'detalle',
] as const;

export const AVATAR_ZONE_INDEX: Record<AvatarZoneId, number> = {
  piel: 0,
  camiseta: 1,
  short: 2,
  medias: 3,
  zapatillas: 4,
  pelo: 5,
  detalle: 6,
};

/**
 * Catálogo canónico de las 18 regiones musculares (design.md §5.8).
 * Índice de canal uniforme en shader (36 floats): `regionIndex * 2 + (side === 'left' ? 0 : 1)`.
 */
export const MUSCLE_REGIONS: readonly MuscleRegion[] = [
  'cuadriceps',
  'isquios',
  'gluteos',
  'gemelos',
  'aductores',
  'flexoresCadera',
  'abdomen',
  'oblicuos',
  'lumbar',
  'dorsales',
  'trapecioRomboides',
  'pectoral',
  'deltoideAnterior',
  'deltoideLateral',
  'deltoidePosterior',
  'biceps',
  'triceps',
  'antebrazo',
] as const;

export const MUSCLE_CHANNEL_COUNT = MUSCLE_REGIONS.length * 2; // 36

export const MUSCLE_REGION_LABELS: Record<MuscleRegion, string> = {
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquiotibiales',
  gluteos: 'Glúteos',
  gemelos: 'Gemelos y sóleo',
  aductores: 'Aductores',
  flexoresCadera: 'Flexores de cadera',
  abdomen: 'Abdomen',
  oblicuos: 'Oblicuos',
  lumbar: 'Lumbar / erectores',
  dorsales: 'Dorsales',
  trapecioRomboides: 'Trapecio y romboides',
  pectoral: 'Pectoral',
  deltoideAnterior: 'Deltoides anterior',
  deltoideLateral: 'Deltoides lateral',
  deltoidePosterior: 'Deltoides posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebrazo: 'Antebrazo',
};

const REGION_INDEX_MAP: Record<MuscleRegion, number> = MUSCLE_REGIONS.reduce(
  (acc, region, idx) => {
    acc[region] = idx;
    return acc;
  },
  {} as Record<MuscleRegion, number>,
);

export function getMuscleChannelIndex(region: MuscleRegion, side: Side): number {
  return REGION_INDEX_MAP[region] * 2 + (side === 'left' ? 0 : 1);
}
