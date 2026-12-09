import type { BiomeId } from '../world/biome-types.js';
import type { LocationKindId } from '../world/location-types.js';

export const SITUATION_ARCHETYPE_IDS = [
  'POLITICAL_INTRIGUE',
  'CONSPIRACY',
  'MERCANTILE_STRUGGLE',
  'DUNGEON_DELVE',
  'TREASURE_HUNT',
  'WAR_FRONT',
  'HOLY_WAR',
  'INVASION_RESISTANCE',
  'NECROMANCER_THREAT',
  'DARK_ENTITIES',
  'DEFEAT_FACTION',
  'DEFEND_FACTION',
  'RELIGIOUS_WAR',
  'NOBLE_CONFLICT',
  'MAKE_A_NAME',
  'WILDERNESS_SURVIVAL',
  'HERO_PATH',
  'VENGEANCE_PATH',
  'VILLAIN_PATH',
  'ANTIHERO_PATH',
  'TRAGEDY',
  'DEMONIC_INVASION',
  'RACIAL_WAR',
  'WAR_OF_NATIONS',
  'FOUND_COMMUNITY',
  'BALANCED_FRONTIER',
] as const;

export type SituationArchetypeId = (typeof SITUATION_ARCHETYPE_IDS)[number];

export interface SituationArchetypeDefinition {
  readonly id: SituationArchetypeId;
  readonly preferredStartLocations: readonly LocationKindId[];
  readonly preferredStartBiomes: readonly BiomeId[];
  readonly tags: readonly string[];
  readonly weightMultipliersByTag: Readonly<Record<string, number>>;
}

export const SITUATION_ARCHETYPE_LIST: readonly SituationArchetypeDefinition[] = [
  {
    id: 'POLITICAL_INTRIGUE',
    preferredStartLocations: ['MEGACITY', 'METROPOLIS', 'HIGH_CITY', 'CASTLE'],
    preferredStartBiomes: ['PLAINS', 'COAST', 'RIVERS'],
    tags: ['intrigue', 'political', 'urban'],
    weightMultipliersByTag: { intrigue: 1.8, urban: 1.5, social: 1.4 },
  },
  {
    id: 'CONSPIRACY',
    preferredStartLocations: ['METROPOLIS', 'LOW_CITY', 'SEWERS', 'ORDER_HALL'],
    preferredStartBiomes: ['PLAINS', 'COAST', 'RIVERS', 'HILLS'],
    tags: ['intrigue', 'secrets', 'underworld'],
    weightMultipliersByTag: { intrigue: 1.7, underworld: 1.6, secrets: 1.8 },
  },
  {
    id: 'MERCANTILE_STRUGGLE',
    preferredStartLocations: ['PORT_CITY', 'MARKET', 'CARAVAN', 'OASIS_CITY'],
    preferredStartBiomes: ['COAST', 'RIVERS', 'DESERT', 'PLAINS'],
    tags: ['trade', 'mercantile', 'political'],
    weightMultipliersByTag: { trade: 1.9, maritime: 1.4, intrigue: 1.3 },
  },
  {
    id: 'DUNGEON_DELVE',
    preferredStartLocations: ['OUTPOST', 'RUINS', 'DUNGEON', 'MINE'],
    preferredStartBiomes: ['HILLS', 'MOUNTAIN', 'CAVE', 'UNDERDARK_DEPTHS'],
    tags: ['dungeon', 'exploration', 'traps'],
    weightMultipliersByTag: { underground: 1.8, exploration: 1.7, traps: 1.6 },
  },
  {
    id: 'TREASURE_HUNT',
    preferredStartLocations: ['PORT_CITY', 'TAVERN', 'RUINS', 'SHIP_GRAVEYARD'],
    preferredStartBiomes: ['COAST', 'ISLAND', 'JUNGLE', 'DESERT'],
    tags: ['exploration', 'relics', 'salvage'],
    weightMultipliersByTag: { exploration: 1.8, relics: 1.8, salvage: 1.5 },
  },
  {
    id: 'WAR_FRONT',
    preferredStartLocations: ['FORTRESS', 'FORT', 'WAR_ZONE', 'OUTPOST'],
    preferredStartBiomes: ['PLAINS', 'HILLS', 'MOORLAND', 'MOUNTAIN'],
    tags: ['war', 'military', 'siege'],
    weightMultipliersByTag: { war: 1.9, military: 1.7, siege: 1.5 },
  },
  {
    id: 'HOLY_WAR',
    preferredStartLocations: ['CATHEDRAL', 'CITADEL', 'TEMPLE', 'FORTRESS'],
    preferredStartBiomes: ['PLAINS', 'HILLS', 'DESERT', 'MOUNTAIN'],
    tags: ['war', 'religion', 'fanaticism'],
    weightMultipliersByTag: { religion: 1.9, war: 1.6, military: 1.4 },
  },
  {
    id: 'INVASION_RESISTANCE',
    preferredStartLocations: ['BORDER_PASS', 'VILLAGE', 'FORT', 'OUTPOST'],
    preferredStartBiomes: ['FOREST', 'HILLS', 'PLAINS', 'MOUNTAIN'],
    tags: ['war', 'resistance', 'guerrilla'],
    weightMultipliersByTag: { war: 1.7, stealth: 1.5, frontier: 1.6 },
  },
  {
    id: 'NECROMANCER_THREAT',
    preferredStartLocations: ['CEMETERY', 'CRYPT', 'TOWN', 'RUINS'],
    preferredStartBiomes: ['DEAD_LANDS', 'MOORLAND', 'SWAMP', 'ETERNAL_MIDNIGHT'],
    tags: ['undead', 'necromancy', 'dark'],
    weightMultipliersByTag: { undead: 2.0, burial: 1.7, dark: 1.5 },
  },
  {
    id: 'DARK_ENTITIES',
    preferredStartLocations: ['MONOLITH', 'MYSTIC_TOWER', 'ABANDONED_CITY', 'RUINS'],
    preferredStartBiomes: ['ETERNAL_MIDNIGHT', 'ARCANE_FIELDS', 'UNDERDARK_DEPTHS', 'PUTRID_LANDS'],
    tags: ['eldritch', 'dark', 'arcane'],
    weightMultipliersByTag: { arcane: 1.7, dark: 1.8, extreme_danger: 1.5 },
  },
  {
    id: 'DEFEAT_FACTION',
    preferredStartLocations: ['LOW_CITY', 'ORDER_HALL', 'OUTPOST', 'CITADEL'],
    preferredStartBiomes: ['PLAINS', 'COAST', 'HILLS', 'FOREST'],
    tags: ['faction', 'sabotage', 'conflict'],
    weightMultipliersByTag: { faction: 1.8, sabotage_target: 1.6, military: 1.4 },
  },
  {
    id: 'DEFEND_FACTION',
    preferredStartLocations: ['KEEP', 'ORDER_HALL', 'TOWN', 'FORT'],
    preferredStartBiomes: ['PLAINS', 'HILLS', 'FOREST', 'RIVERS'],
    tags: ['faction', 'defense', 'loyalty'],
    weightMultipliersByTag: { faction: 1.8, military: 1.5, social: 1.3 },
  },
  {
    id: 'RELIGIOUS_WAR',
    preferredStartLocations: ['CATHEDRAL', 'TEMPLE', 'CITY', 'BORDER_PASS'],
    preferredStartBiomes: ['PLAINS', 'HILLS', 'COAST', 'DESERT'],
    tags: ['religion', 'war', 'intrigue'],
    weightMultipliersByTag: { religion: 1.9, war: 1.5, intrigue: 1.4 },
  },
  {
    id: 'NOBLE_CONFLICT',
    preferredStartLocations: ['MEGACITY', 'CASTLE', 'HIGH_CITY', 'JOUSTING_FIELD'],
    preferredStartBiomes: ['PLAINS', 'HILLS', 'COAST', 'RIVERS'],
    tags: ['noble', 'intrigue', 'war'],
    weightMultipliersByTag: { noble: 2.0, intrigue: 1.7, military: 1.3 },
  },
  {
    id: 'MAKE_A_NAME',
    preferredStartLocations: ['TOWN', 'TAVERN', 'ORDER_HALL', 'FAIRGROUND'],
    preferredStartBiomes: ['PLAINS', 'FOREST', 'COAST', 'RIVERS'],
    tags: ['reputation', 'contracts', 'ambition'],
    weightMultipliersByTag: { contracts: 1.7, social: 1.5, exploration: 1.4 },
  },
  {
    id: 'WILDERNESS_SURVIVAL',
    preferredStartLocations: ['OUTPOST', 'NOMAD_CAMP', 'CLEARING', 'GROTTO'],
    preferredStartBiomes: ['TUNDRA', 'ETERNAL_WINTER', 'DESERT', 'JUNGLE', 'SWAMP'],
    tags: ['survival', 'scarcity', 'wild'],
    weightMultipliersByTag: { survival: 2.0, cold: 1.4, arid: 1.4, disease: 1.4 },
  },
  {
    id: 'HERO_PATH',
    preferredStartLocations: ['VILLAGE', 'TOWN', 'ORDER_HALL', 'TEMPLE'],
    preferredStartBiomes: ['PLAINS', 'FOREST', 'HILLS', 'RIVERS'],
    tags: ['heroic', 'crisis', 'sacrifice'],
    weightMultipliersByTag: { contracts: 1.5, danger: 1.5, social: 1.4 },
  },
  {
    id: 'VENGEANCE_PATH',
    preferredStartLocations: ['ABANDONED_FIELD', 'TAVERN', 'LOW_CITY', 'CROSSROADS'],
    preferredStartBiomes: ['MOORLAND', 'DEAD_LANDS', 'FOREST', 'HILLS'],
    tags: ['vengeance', 'hunt', 'dark'],
    weightMultipliersByTag: { underworld: 1.5, ambush: 1.5, intrigue: 1.4 },
  },
  {
    id: 'VILLAIN_PATH',
    preferredStartLocations: ['LOW_CITY', 'GAMBLING_HOUSE', 'COVE', 'KEEP'],
    preferredStartBiomes: ['COAST', 'SWAMP', 'PLAINS', 'DEAD_LANDS'],
    tags: ['ruthless', 'underworld', 'ambition'],
    weightMultipliersByTag: { underworld: 1.9, intrigue: 1.5, smuggling: 1.6 },
  },
  {
    id: 'ANTIHERO_PATH',
    preferredStartLocations: ['TAVERN', 'PORT_CITY', 'BORDER_PASS', 'LOW_CITY'],
    preferredStartBiomes: ['COAST', 'MOORLAND', 'PLAINS', 'FOREST'],
    tags: ['pragmatic', 'grey_morality', 'contracts'],
    weightMultipliersByTag: { underworld: 1.4, contracts: 1.6, intrigue: 1.4 },
  },
  {
    id: 'TRAGEDY',
    preferredStartLocations: ['VILLAGE', 'ABANDONED_CITY', 'BATTLEFIELD', 'CEMETERY'],
    preferredStartBiomes: ['MOORLAND', 'DEAD_LANDS', 'PUTRID_LANDS', 'ETERNAL_WINTER'],
    tags: ['tragic', 'sacrifice', 'loss'],
    weightMultipliersByTag: { desolate: 1.7, disease: 1.5, war: 1.4 },
  },
  {
    id: 'DEMONIC_INVASION',
    preferredStartLocations: ['CITADEL', 'RUINS', 'WAR_ZONE', 'MONOLITH'],
    preferredStartBiomes: ['VOLCANIC_LANDS', 'DEAD_LANDS', 'STORM_LANDS', 'ARCANE_FIELDS'],
    tags: ['demonic', 'war', 'apocalyptic'],
    weightMultipliersByTag: { war: 1.8, fire: 1.6, arcane: 1.6 },
  },
  {
    id: 'RACIAL_WAR',
    preferredStartLocations: ['BORDER_PASS', 'FORTRESS', 'TREE_CITY', 'UNDERGROUND_CITY'],
    preferredStartBiomes: ['DEEP_FOREST', 'MOUNTAIN', 'PLAINS', 'CAVE'],
    tags: ['war', 'ancestry_tension', 'frontier'],
    weightMultipliersByTag: { war: 1.8, frontier: 1.6, military: 1.5 },
  },
  {
    id: 'WAR_OF_NATIONS',
    preferredStartLocations: ['METROPOLIS', 'CITADEL', 'BORDER_PASS', 'BATTLEFIELD'],
    preferredStartBiomes: ['PLAINS', 'RIVERS', 'HILLS', 'COAST'],
    tags: ['war', 'geopolitics', 'siege'],
    weightMultipliersByTag: { war: 2.0, siege: 1.7, noble: 1.5 },
  },
  {
    id: 'FOUND_COMMUNITY',
    preferredStartLocations: ['SETTLEMENT', 'HAMLET', 'OUTPOST', 'FARMLAND'],
    preferredStartBiomes: ['PLAINS', 'FOREST', 'RIVERS', 'COAST', 'HILLS'],
    tags: ['settlement_building', 'frontier', 'survival'],
    weightMultipliersByTag: { rural: 1.8, supplies: 1.7, frontier: 1.6 },
  },
  {
    id: 'BALANCED_FRONTIER',
    preferredStartLocations: ['TOWN', 'CROSSROADS', 'PORT_CITY', 'OUTPOST'],
    preferredStartBiomes: ['PLAINS', 'FOREST', 'HILLS', 'COAST', 'RIVERS'],
    tags: ['balanced', 'frontier', 'contracts'],
    weightMultipliersByTag: { contracts: 1.3, exploration: 1.3, intrigue: 1.2 },
  },
];

export const SITUATION_ARCHETYPE_CATALOG: Readonly<
  Record<SituationArchetypeId, SituationArchetypeDefinition>
> = Object.fromEntries(SITUATION_ARCHETYPE_LIST.map((arch) => [arch.id, arch])) as Readonly<
  Record<SituationArchetypeId, SituationArchetypeDefinition>
>;

export function getSituationArchetypeDefinition(
  id: SituationArchetypeId,
): SituationArchetypeDefinition {
  return SITUATION_ARCHETYPE_CATALOG[id];
}
