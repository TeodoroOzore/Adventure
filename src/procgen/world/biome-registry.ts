import { EXTREME_AND_ARCANE_BIOMES } from './biome-catalog-extreme-and-arcane.js';
import { TEMPERATE_AND_WILD_BIOMES } from './biome-catalog-temperate-and-wild.js';
import type { BiomeDefinition, BiomeId, ClimateId } from './biome-types.js';

export const BIOME_LIST: readonly BiomeDefinition[] = [
  ...TEMPERATE_AND_WILD_BIOMES,
  ...EXTREME_AND_ARCANE_BIOMES,
];

export const BIOME_CATALOG: Readonly<Record<BiomeId, BiomeDefinition>> = Object.fromEntries(
  BIOME_LIST.map((biome) => [biome.id, biome]),
) as Readonly<Record<BiomeId, BiomeDefinition>>;

export function getBiomeDefinition(biomeId: BiomeId): BiomeDefinition {
  return BIOME_CATALOG[biomeId];
}

export function areBiomesCompatibleNeighbors(first: BiomeId, second: BiomeId): boolean {
  if (first === second) {
    return true;
  }
  const a = BIOME_CATALOG[first];
  const b = BIOME_CATALOG[second];
  return a.compatibleNeighbors.includes(second) || b.compatibleNeighbors.includes(first);
}

export function isClimateValidForBiome(biomeId: BiomeId, climateId: ClimateId): boolean {
  return BIOME_CATALOG[biomeId].validClimates.includes(climateId);
}
