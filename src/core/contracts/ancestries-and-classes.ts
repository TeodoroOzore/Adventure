/**
 * Core contracts for racial categories, races, class archetypes, dual resources, and spell metadata.
 */

export const VISION_MODES = [
  'NORMAL',
  'LOW_LIGHT',
  'DARKVISION',
  'SUPERIOR_DARKVISION',
  'MARINE_DARKVISION',
] as const;
export type VisionMode = (typeof VISION_MODES)[number];

export const RACE_CATEGORIES = ['HUME', 'ELF', 'ORCUS', 'FERAL'] as const;
export type RaceCategoryId = (typeof RACE_CATEGORIES)[number];

export const RACE_IDS = [
  'HUMAN',
  'DWARF',
  'GOLIATH',
  'GNOME',
  'HIGH_ELF',
  'DARK_ELF',
  'SYLVAN_ELF',
  'OCEANIC_ELF',
  'ORC',
  'TROLL',
  'GOBLIN',
  'SAURIAN',
  'RATOSH',
  'GALIK',
] as const;
export type RaceId = (typeof RACE_IDS)[number];

export const CLASS_ARCHETYPES = ['MARTIAL', 'MYSTIC', 'HYBRID'] as const;
export type ClassArchetype = (typeof CLASS_ARCHETYPES)[number];

export const CLASS_IDS = [
  'WARRIOR',
  'MONK',
  'PALADIN',
  'PRIEST',
  'RANGER',
  'ROGUE',
  'MAGE',
  'SORCERER',
  'BARD',
  'WARLOCK',
  'BARBARIAN',
  'DRUID',
  'SUMMONER',
  'SHAMAN',
] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export const CLASS_RESOURCE_IDS = [
  'VIGOR',
  'MANA',
  'ADRENALINE',
  'SUBTERFUGE',
  'KI',
  'FURY',
  'ERUDITION',
  'FAITH',
  'METAMAGIC',
  'FAVOR',
  'BOND',
  'WILD_ESSENCE',
] as const;
export type ClassResourceId = (typeof CLASS_RESOURCE_IDS)[number];

export interface ClassResourceState {
  readonly id: ClassResourceId;
  readonly current: number;
  readonly max: number;
  readonly reserved: number;
}

export interface DualClassResources {
  readonly primary: ClassResourceState;
  readonly secondary: ClassResourceState;
}

export const SORCERER_NATURAL_ELEMENTS = ['FIRE', 'LIGHTNING', 'POISON', 'COLD'] as const;
export type SorcererNaturalElement = (typeof SORCERER_NATURAL_ELEMENTS)[number];

export const WARLOCK_PACT_BOONS = ['PACT_TOME', 'PACT_TALISMAN', 'PACT_BLADE'] as const;
export type WarlockPactBoonId = (typeof WARLOCK_PACT_BOONS)[number];

export const SUMMON_ENTITY_FAMILIES = ['ELEMENTAL', 'CREATURE', 'CONSTRUCT'] as const;
export type SummonEntityFamily = (typeof SUMMON_ENTITY_FAMILIES)[number];

export const PALADIN_FLAME_STANCES = ['SACRED_FLAME', 'ASHEN_PYRE'] as const;
export type PaladinFlameStance = (typeof PALADIN_FLAME_STANCES)[number];

export const TAMED_BEAST_FAMILIES = ['FEROCIOUS', 'COLOSSAL', 'CUNNING'] as const;
export type TamedBeastFamily = (typeof TAMED_BEAST_FAMILIES)[number];

export const TAMED_BEAST_STAGES = ['JUVENILE', 'MATURE', 'ALPHA', 'APEX'] as const;
export type TamedBeastStage = (typeof TAMED_BEAST_STAGES)[number];

export const SHAMAN_TOTEM_IDS = [
  'TOTEM_EARTHEN_PULSE',
  'TOTEM_STORM_CONDUCTOR',
  'TOTEM_CINDER_HEARTH',
  'TOTEM_ANCESTRAL_WATCH',
  'TOTEM_TIDAL_MIST',
  'TOTEM_MIASMA_BLIGHT',
] as const;
export type ShamanTotemId = (typeof SHAMAN_TOTEM_IDS)[number];

export const SPELL_CASTING_TIMES = ['ACTION', 'BONUS_ACTION', 'REACTION', 'RITUAL_ONLY'] as const;
export type SpellCastingTime = (typeof SPELL_CASTING_TIMES)[number];

export const SPELL_RANGE_MODES = [
  'SELF',
  'MELEE_TOUCH',
  'SHORT_NEAR',
  'LONG_FAR',
  'ALL_BANDS',
] as const;
export type SpellRangeMode = (typeof SPELL_RANGE_MODES)[number];

export const SPELL_AREA_PATTERNS = [
  'SINGLE',
  'CLEAVE_2',
  'CONE_MELEE',
  'BAND_BLAST',
  'LINE_PIERCE',
  'BARRIER_BETWEEN_BANDS',
  'ALL_ENEMIES',
  'REPOSITION',
] as const;
export type SpellAreaPattern = (typeof SPELL_AREA_PATTERNS)[number];

export const SPELL_TRADITIONS = [
  'EVOCATION',
  'ABJURATION',
  'CONJURATION',
  'DIVINATION',
  'ENCHANTMENT',
  'NECROMANCY',
  'TRANSMUTATION',
  'PRIMAL',
] as const;
export type SpellTradition = (typeof SPELL_TRADITIONS)[number];

export const SPELL_ACQUISITION_MODES = ['LEVEL_PROGRESSION', 'QUEST_OR_FACTION_REWARD'] as const;
export type SpellAcquisitionMode = (typeof SPELL_ACQUISITION_MODES)[number];
