/**
 * Hybrid Biome Model contracts.
 * Biomes live on geographic graph nodes and expose climates, hazards, advantages,
 * unique resources, travel modifiers, and coherent neighboring biomes.
 */

export const CLIMATE_IDS = [
  'TEMPERATE',
  'RAINY',
  'FOGGY',
  'STORMY',
  'ARID_HEAT',
  'SCORCHING',
  'HUMID_TROPICAL',
  'FREEZING',
  'BLIZZARD',
  'ASHFALL',
  'TOXIC_MIASMA',
  'ARCANE_FLUX',
  'SUBTERRANEAN_STILL',
  'ABYSSAL_CURRENT',
  'PERPETUAL_NIGHT',
] as const;

export type ClimateId = (typeof CLIMATE_IDS)[number];

export const BIOME_CATEGORIES = [
  'TEMPERATE_WILD',
  'AQUATIC',
  'SUBTERRANEAN',
  'ARID_AND_COLD',
  'HOSTILE_CORRUPTED',
  'ARCANE_EXOTIC',
] as const;

export type BiomeCategory = (typeof BIOME_CATEGORIES)[number];

export const BIOME_IDS = [
  'FOREST',
  'DEEP_FOREST',
  'JUNGLE',
  'TROPICAL_ZONE',
  'PLAINS',
  'HILLS',
  'MOUNTAIN',
  'HIGH_PEAKS',
  'CLIFFS',
  'SWAMP',
  'MOORLAND',
  'COAST',
  'ISLAND',
  'RIVERS',
  'HIGH_SEAS',
  'CAVE',
  'UNDERDARK_DEPTHS',
  'UNDERWATER_FOREST',
  'PETRIFIED_FOREST',
  'DESERT',
  'SALT_FLATS',
  'SNOW_DESERT',
  'TUNDRA',
  'ETERNAL_WINTER',
  'ICE_CAVES',
  'DEAD_LANDS',
  'PUTRID_LANDS',
  'TOXIC_FIELDS',
  'ACID_LAKE',
  'VOLCANIC_LANDS',
  'STORM_LANDS',
  'ETERNAL_MIDNIGHT',
  'ARCANE_FIELDS',
  'CRYSTAL_FIELDS',
  'GIANT_MUSHROOM_FOREST',
  'SKY_ISLAND',
] as const;

export type BiomeId = (typeof BIOME_IDS)[number];

export interface BiomeDefinition {
  readonly id: BiomeId;
  readonly category: BiomeCategory;
  readonly baseDanger: number;
  readonly travelTimeMultiplier: number;
  readonly rationCostMultiplier: number;
  readonly validClimates: readonly ClimateId[];
  readonly hazards: readonly string[];
  readonly advantages: readonly string[];
  readonly uniqueResources: readonly string[];
  readonly compatibleNeighbors: readonly BiomeId[];
  readonly tags: readonly string[];
}
