import type { BiomeId } from './biome-types.js';

export const LOCATION_CATEGORIES = [
  'SETTLEMENT',
  'URBAN_DISTRICT_OR_VENUE',
  'FORTIFICATION',
  'DUNGEON_OR_UNDERGROUND',
  'SACRED_OR_MYSTIC',
  'ROUTE_OR_BATTLEFIELD',
  'WILD_SITE_OR_LAIR',
  'MARITIME_OR_MOBILE',
] as const;

export type LocationCategory = (typeof LOCATION_CATEGORIES)[number];

export const LOCATION_SCALE_IDS = ['MICRO', 'LOCAL', 'DISTRICT', 'REGIONAL'] as const;
export type LocationScale = (typeof LOCATION_SCALE_IDS)[number];

export const LOCATION_KIND_IDS = [
  // Settlements & Urban
  'SETTLEMENT',
  'HAMLET',
  'VILLAGE',
  'TOWN',
  'CITY',
  'METROPOLIS',
  'MEGACITY',
  'ABANDONED_CITY',
  'NOMAD_CAMP',
  'OASIS_CITY',
  'COASTAL_CITY',
  'LAKE_CITY',
  'PORT_CITY',
  'UNDERGROUND_CITY',
  'TREE_CITY',
  'HIGH_CITY',
  'LOW_CITY',
  'PLAZA',
  'MARKET',
  'FAIRGROUND',
  'SHOP',
  'TAVERN',
  'INN',
  'BROTHEL',
  'GAMBLING_HOUSE',
  'ORDER_HALL',
  'GRANARY',
  'SEWERS',
  'TERRACE',
  'BALCONY',
  'BASEMENT',
  'CREW_QUARTERS',
  // Fortifications & Dungeons
  'WATCHTOWER',
  'FORT',
  'FORTRESS',
  'OUTPOST',
  'CASTLE',
  'KEEP',
  'CITADEL',
  'ARCHERY_RANGE',
  'JOUSTING_FIELD',
  'RUINS',
  'DUNGEON',
  'CRYPT',
  'OSSUARY',
  'TOMB',
  'CEMETERY',
  'MINE',
  'TUNNEL',
  'UNDERGROUND_LABYRINTH',
  'OPEN_AIR_LABYRINTH',
  'GROTTO',
  // Sacred, Mystic, Routes, Battlefields, Wild, Maritime
  'MONUMENT',
  'TEMPLE',
  'CATHEDRAL',
  'RUNIC_CIRCLE',
  'MYSTIC_CIRCLE',
  'MYSTIC_TOWER',
  'TOTEM',
  'MONOLITH',
  'TRAIL',
  'ROAD',
  'CROSSROADS',
  'BORDER_PASS',
  'MOUNTAIN_PASS',
  'WAR_ZONE',
  'NO_MANS_LAND',
  'BATTLEFIELD',
  'FIELD',
  'ABANDONED_FIELD',
  'FARMLAND',
  'CLEARING',
  'LAGOON',
  'LAIR',
  'BURROW',
  'GIANT_NEST',
  'CARAVAN',
  'COVE',
  'PORT',
  'SHIP',
  'SHIP_GRAVEYARD',
] as const;

export type LocationKindId = (typeof LOCATION_KIND_IDS)[number];

export interface LocationKindDefinition {
  readonly id: LocationKindId;
  readonly category: LocationCategory;
  readonly scale: LocationScale;
  readonly allowedHostBiomes: 'ANY' | readonly BiomeId[];
  readonly tags: readonly string[];
}
