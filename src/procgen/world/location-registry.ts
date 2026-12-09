import type { BiomeId } from './biome-types.js';
import { FORTIFICATION_AND_DUNGEON_LOCATIONS } from './location-catalog-fortifications-and-dungeons.js';
import { SETTLEMENT_AND_URBAN_LOCATIONS } from './location-catalog-settlements-and-urban.js';
import { WILD_ROUTE_AND_MYSTIC_LOCATIONS } from './location-catalog-wild-routes-and-mystic.js';
import type { LocationKindDefinition, LocationKindId } from './location-types.js';

export const LOCATION_KIND_LIST: readonly LocationKindDefinition[] = [
  ...SETTLEMENT_AND_URBAN_LOCATIONS,
  ...FORTIFICATION_AND_DUNGEON_LOCATIONS,
  ...WILD_ROUTE_AND_MYSTIC_LOCATIONS,
];

export const LOCATION_KIND_CATALOG: Readonly<Record<LocationKindId, LocationKindDefinition>> =
  Object.fromEntries(LOCATION_KIND_LIST.map((loc) => [loc.id, loc])) as Readonly<
    Record<LocationKindId, LocationKindDefinition>
  >;

export function getLocationKindDefinition(kindId: LocationKindId): LocationKindDefinition {
  return LOCATION_KIND_CATALOG[kindId];
}

export function isLocationAllowedInBiome(kindId: LocationKindId, biomeId: BiomeId): boolean {
  const def = LOCATION_KIND_CATALOG[kindId];
  if (def.allowedHostBiomes === 'ANY') {
    return true;
  }
  return def.allowedHostBiomes.includes(biomeId);
}

export function getAllowedLocationKindsForBiome(biomeId: BiomeId): readonly LocationKindId[] {
  return LOCATION_KIND_LIST.filter((loc) => isLocationAllowedInBiome(loc.id, biomeId)).map(
    (loc) => loc.id,
  );
}
