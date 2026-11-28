import {
  type AbilityId,
  type ActorState,
  type ClassId,
  type ClassResourceState,
  type CombatPosition,
  CommandRejectedError,
  type D20CheckResult,
  type DamageType,
  type RngCursor,
  SPELL_ACQUISITION_MODES,
  SPELL_AREA_PATTERNS,
  SPELL_CASTING_TIMES,
  SPELL_RANGE_MODES,
  SPELL_TRADITIONS,
  type SpellAcquisitionMode,
  type SpellAreaPattern,
  type SpellCastingTime,
  type SpellRangeMode,
  type SpellTradition,
  TIME_SECONDS,
} from '../../core/index.js';
import { SKILL_GOVERNING_ABILITY, calculateProficiencyBonus } from '../attributes/index.js';
import { getClassDefinition, getClassProgressionAtLevel } from '../classes/index.js';
import { getCombatBandDistance, resolveEffectiveCombatBand } from '../damage-and-weapons/index.js';
import { calculateAbilityModifier, rollD20Check } from '../dice/index.js';
import {
  type SpellRank,
  calculateSpellManaCost,
  getCantripDiceMultiplier,
} from '../progression/index.js';

export {
  SPELL_ACQUISITION_MODES,
  SPELL_AREA_PATTERNS,
  SPELL_CASTING_TIMES,
  SPELL_RANGE_MODES,
  SPELL_TRADITIONS,
  type SpellAcquisitionMode,
  type SpellAreaPattern,
  type SpellCastingTime,
  type SpellRangeMode,
  type SpellTradition,
};

export const SPELL_RESOLUTION_MODES = [
  'SPELL_ATTACK',
  'SAVING_THROW',
  'AUTOMATIC_UTILITY',
  'HEALING',
  'SUMMON_ENTITY',
] as const;
export type SpellResolutionMode = (typeof SPELL_RESOLUTION_MODES)[number];

export const SPELL_REACTION_TRIGGERS = [
  'ON_HIT_BY_ATTACK',
  'ON_ENEMY_SPELL_CAST',
  'ON_ELEMENTAL_DAMAGE_TAKEN',
  'ON_DAMAGED_BY_ENEMY',
  'ON_ALLY_TARGETED',
  'ON_FALLING_OR_FORCED_MOVE',
  'ON_ENEMY_ENTERS_MELEE',
] as const;
export type SpellReactionTrigger = (typeof SPELL_REACTION_TRIGGERS)[number];

export const SPELLCASTING_CLASS_IDS = [
  'MAGE',
  'PRIEST',
  'SORCERER',
  'WARLOCK',
  'SUMMONER',
  'DRUID',
  'PALADIN',
  'RANGER',
  'SHAMAN',
  'BARD',
] as const satisfies readonly ClassId[];
export type SpellcastingClassId = (typeof SPELLCASTING_CLASS_IDS)[number];

export interface SpellDefinition {
  readonly id: string;
  readonly nameKey: string;
  readonly summaryKey: string;
  readonly rank: SpellRank;
  readonly tradition: SpellTradition;
  readonly allowedClasses: readonly SpellcastingClassId[];
  readonly exclusiveToClass: SpellcastingClassId | null;
  readonly acquisitionMode: SpellAcquisitionMode;
  readonly castingTime: SpellCastingTime;
  readonly reactionTrigger: SpellReactionTrigger | null;
  readonly rangeMode: SpellRangeMode;
  readonly areaPattern: SpellAreaPattern;
  readonly grantsFreeRepositionBands: 0 | 1 | 2;
  readonly isDefensiveWard: boolean;
  readonly resolutionMode: SpellResolutionMode;
  readonly savingThrowAbility: AbilityId | null;
  readonly damageType: DamageType | null;
  readonly baseDiceCount: number;
  readonly baseDieSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly healsHp: boolean;
  readonly curesConditionIds: readonly string[];
  readonly inflictsConditionId: string | null;
  readonly isRitual: boolean;
  readonly requiresConcentration: boolean;
  readonly bondReserveCost: number;
}

export interface SpellVariantDefinition {
  readonly id: string;
  readonly baseSpellId: string;
  readonly nameKey: string;
  readonly overrideDamageType: DamageType | null;
  readonly overrideInflictsConditionId: string | null;
  readonly bonusDiceCount: number;
  readonly manaCostDelta: number;
  readonly requiresQuestUnlock: boolean;
}

interface CompactSpellSeed {
  readonly id: string;
  readonly slug: string;
  readonly rank: SpellRank;
  readonly tradition: SpellTradition;
  readonly classes: readonly SpellcastingClassId[];
  readonly exclusive?: SpellcastingClassId;
  readonly time?: SpellCastingTime;
  readonly trigger?: SpellReactionTrigger;
  readonly range: SpellRangeMode;
  readonly area?: SpellAreaPattern;
  readonly reposition?: 0 | 1 | 2;
  readonly defensive?: boolean;
  readonly mode: SpellResolutionMode;
  readonly save?: AbilityId;
  readonly dmg?: DamageType;
  readonly dice?: readonly [number, 4 | 6 | 8 | 10 | 12];
  readonly heals?: boolean;
  readonly cures?: readonly string[];
  readonly inflicts?: string;
  readonly ritual?: boolean;
  readonly conc?: boolean;
  readonly bond?: number;
}

function defineSpell(seed: CompactSpellSeed): SpellDefinition {
  const exclusive =
    seed.exclusive ?? (seed.classes.length === 1 ? (seed.classes[0] ?? null) : null);
  return {
    id: seed.id,
    nameKey: `spell.${seed.slug}.name`,
    summaryKey: `spell.${seed.slug}.summary`,
    rank: seed.rank,
    tradition: seed.tradition,
    allowedClasses: seed.classes,
    exclusiveToClass: exclusive,
    acquisitionMode: seed.rank === 5 ? 'QUEST_OR_FACTION_REWARD' : 'LEVEL_PROGRESSION',
    castingTime: seed.time ?? 'ACTION',
    reactionTrigger: seed.trigger ?? null,
    rangeMode: seed.range,
    areaPattern:
      seed.area ?? (seed.reposition !== undefined && seed.reposition > 0 ? 'REPOSITION' : 'SINGLE'),
    grantsFreeRepositionBands: seed.reposition ?? 0,
    isDefensiveWard: seed.defensive ?? false,
    resolutionMode: seed.mode,
    savingThrowAbility: seed.save ?? null,
    damageType: seed.dmg ?? null,
    baseDiceCount: seed.dice?.[0] ?? 0,
    baseDieSides: seed.dice?.[1] ?? null,
    healsHp: seed.heals ?? false,
    curesConditionIds: seed.cures ?? [],
    inflictsConditionId: seed.inflicts ?? null,
    isRitual: seed.ritual ?? false,
    requiresConcentration: seed.conc ?? false,
    bondReserveCost: seed.bond ?? 0,
  };
}

const SPELL_SEED_LIST: readonly CompactSpellSeed[] = [
  // =========================================================================
  // RANK 0 — CANTRIPS / TRUCOS (18 Spells | 0 Mana native, +1 Mana if cross-studied)
  // =========================================================================
  {
    id: 'FIRE_BOLT',
    slug: 'fire_bolt',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER'],
    range: 'LONG_FAR',
    mode: 'SPELL_ATTACK',
    dmg: 'FIRE',
    dice: [1, 10],
  },
  {
    id: 'FROST_RAY',
    slug: 'frost_ray',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'DRUID'],
    range: 'SHORT_NEAR',
    mode: 'SPELL_ATTACK',
    dmg: 'COLD',
    dice: [1, 8],
  },
  {
    id: 'SHOCKING_GRASP',
    slug: 'shocking_grasp',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'SPELL_ATTACK',
    dmg: 'LIGHTNING',
    dice: [1, 8],
  },
  {
    id: 'ACID_SPLASH',
    slug: 'acid_splash',
    rank: 0,
    tradition: 'CONJURATION',
    classes: ['MAGE', 'SORCERER', 'SUMMONER'],
    range: 'SHORT_NEAR',
    area: 'CLEAVE_2',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'ACID',
    dice: [1, 6],
  },
  {
    id: 'ARCANE_DISCHARGE',
    slug: 'arcane_discharge',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    range: 'LONG_FAR',
    mode: 'SPELL_ATTACK',
    dmg: 'ARCANE',
    dice: [1, 10],
  },
  {
    id: 'SACRED_RADIANCE',
    slug: 'sacred_radiance',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['PRIEST', 'PALADIN'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'RADIANT',
    dice: [1, 8],
  },
  {
    id: 'GRAVE_TOLL',
    slug: 'grave_toll',
    rank: 0,
    tradition: 'NECROMANCY',
    classes: ['PRIEST', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'NECROTIC',
    dice: [1, 8],
  },
  {
    id: 'CUTTING_MOCKERY',
    slug: 'cutting_mockery',
    rank: 0,
    tradition: 'ENCHANTMENT',
    classes: ['BARD'],
    exclusive: 'BARD',
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'PSYCHIC',
    dice: [1, 6],
    inflicts: 'SHAKEN',
  },
  {
    id: 'THORN_LASH',
    slug: 'thorn_lash',
    rank: 0,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'RANGER', 'SHAMAN'],
    range: 'SHORT_NEAR',
    mode: 'SPELL_ATTACK',
    dmg: 'PIERCING',
    dice: [1, 6],
  },
  {
    id: 'THUNDER_CLAP',
    slug: 'thunder_clap',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['DRUID', 'SHAMAN', 'SORCERER', 'BARD'],
    range: 'ALL_BANDS',
    area: 'CONE_MELEE',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'THUNDER',
    dice: [1, 6],
  },
  {
    id: 'POISON_MIASMA',
    slug: 'poison_miasma',
    rank: 0,
    tradition: 'CONJURATION',
    classes: ['DRUID', 'WARLOCK', 'SORCERER'],
    range: 'MELEE_TOUCH',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'POISON',
    dice: [1, 10],
  },
  {
    id: 'MAGE_HAND',
    slug: 'mage_hand',
    rank: 0,
    tradition: 'CONJURATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK', 'BARD', 'SUMMONER'],
    range: 'SHORT_NEAR',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'BEACON_LIGHT',
    slug: 'beacon_light',
    rank: 0,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'PRIEST', 'BARD', 'SORCERER', 'PALADIN'],
    range: 'MELEE_TOUCH',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'GUIDANCE_PULSE',
    slug: 'guidance_pulse',
    rank: 0,
    tradition: 'DIVINATION',
    classes: ['PRIEST', 'DRUID', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'STABILIZE_DYING',
    slug: 'stabilize_dying',
    rank: 0,
    tradition: 'NECROMANCY',
    classes: ['PRIEST', 'DRUID', 'SHAMAN', 'PALADIN'],
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    cures: ['AGONY'],
  },
  {
    id: 'MINOR_FIGMENT',
    slug: 'minor_figment',
    rank: 0,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER', 'BARD', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'PRIMAL_CRAFT',
    slug: 'primal_craft',
    rank: 0,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'RANGER', 'SHAMAN'],
    range: 'SHORT_NEAR',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'TETHER_PULSE',
    slug: 'tether_pulse',
    rank: 0,
    tradition: 'CONJURATION',
    classes: ['SUMMONER'],
    exclusive: 'SUMMONER',
    range: 'SHORT_NEAR',
    mode: 'SPELL_ATTACK',
    dmg: 'PSYCHIC',
    dice: [1, 8],
  },

  // =========================================================================
  // RANK I — INITIATE, DEFENSIVE & REACTION SPELLS (30 Spells | 3 Mana Base)
  // =========================================================================
  {
    id: 'ARCANE_DARTS',
    slug: 'arcane_darts',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER'],
    range: 'ALL_BANDS',
    mode: 'AUTOMATIC_UTILITY',
    dmg: 'ARCANE',
    dice: [3, 4],
  },
  {
    id: 'BURNING_HANDS',
    slug: 'burning_hands',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    area: 'CONE_MELEE',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [3, 6],
    inflicts: 'BURNED',
  },
  {
    id: 'THUNDERWAVE',
    slug: 'thunderwave',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'DRUID', 'SHAMAN', 'BARD'],
    range: 'MELEE_TOUCH',
    area: 'CONE_MELEE',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'THUNDER',
    dice: [2, 8],
    inflicts: 'PRONE',
  },
  {
    id: 'ICE_SHARDS',
    slug: 'ice_shards',
    rank: 1,
    tradition: 'CONJURATION',
    classes: ['MAGE', 'SORCERER', 'DRUID'],
    range: 'SHORT_NEAR',
    area: 'BAND_BLAST',
    mode: 'SPELL_ATTACK',
    dmg: 'COLD',
    dice: [2, 8],
  },
  {
    id: 'ARCANE_AEGIS',
    slug: 'arcane_aegis',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SORCERER', 'SUMMONER'],
    time: 'REACTION',
    trigger: 'ON_HIT_BY_ATTACK',
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'ABSORB_ELEMENTS',
    slug: 'absorb_elements',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SORCERER', 'DRUID', 'RANGER', 'SHAMAN'],
    time: 'REACTION',
    trigger: 'ON_ELEMENTAL_DAMAGE_TAKEN',
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    dice: [1, 6],
  },
  {
    id: 'FEATHER_DESCENT',
    slug: 'feather_descent',
    rank: 1,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'SORCERER', 'BARD'],
    time: 'REACTION',
    trigger: 'ON_FALLING_OR_FORCED_MOVE',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'MAGE_WARDING_ARMOR',
    slug: 'mage_warding_armor',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SORCERER', 'SUMMONER', 'WARLOCK'],
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'GRIMOIRE_SIGIL_WARD',
    slug: 'grimoire_sigil_ward',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['MAGE'],
    exclusive: 'MAGE',
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'CHAOS_ELEMENTAL_BOLT',
    slug: 'chaos_elemental_bolt',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['SORCERER'],
    exclusive: 'SORCERER',
    range: 'LONG_FAR',
    area: 'CLEAVE_2',
    mode: 'SPELL_ATTACK',
    dmg: 'ARCANE',
    dice: [2, 8],
  },
  {
    id: 'MEND_WOUNDS',
    slug: 'mend_wounds',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['PRIEST', 'DRUID', 'PALADIN', 'RANGER', 'BARD', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    dice: [1, 8],
    heals: true,
    cures: ['AGONY', 'BLEEDING'],
  },
  {
    id: 'RALLYING_WORD',
    slug: 'rallying_word',
    rank: 1,
    tradition: 'ENCHANTMENT',
    classes: ['PRIEST', 'BARD', 'DRUID'],
    time: 'BONUS_ACTION',
    range: 'SHORT_NEAR',
    mode: 'HEALING',
    dice: [1, 4],
    heals: true,
    cures: ['AGONY'],
  },
  {
    id: 'SANCTUARY_AUSTERE_WARD',
    slug: 'sanctuary_austere_ward',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['PRIEST'],
    exclusive: 'PRIEST',
    time: 'BONUS_ACTION',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'WIS',
  },
  {
    id: 'GUIDING_LANCE',
    slug: 'guiding_lance',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['PRIEST', 'PALADIN'],
    range: 'LONG_FAR',
    mode: 'SPELL_ATTACK',
    dmg: 'RADIANT',
    dice: [4, 6],
  },
  {
    id: 'INFLICT_DECAY',
    slug: 'inflict_decay',
    rank: 1,
    tradition: 'NECROMANCY',
    classes: ['PRIEST', 'WARLOCK'],
    range: 'MELEE_TOUCH',
    mode: 'SPELL_ATTACK',
    dmg: 'NECROTIC',
    dice: [3, 10],
  },
  {
    id: 'BLESS_COHORT',
    slug: 'bless_cohort',
    rank: 1,
    tradition: 'ENCHANTMENT',
    classes: ['PRIEST', 'PALADIN'],
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'BLOOD_HEX',
    slug: 'blood_hex',
    rank: 1,
    tradition: 'NECROMANCY',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    time: 'BONUS_ACTION',
    range: 'LONG_FAR',
    mode: 'AUTOMATIC_UTILITY',
    dmg: 'NECROTIC',
    dice: [1, 6],
    conc: true,
  },
  {
    id: 'HELLFIRE_REBUKE',
    slug: 'hellfire_rebuke',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    time: 'REACTION',
    trigger: 'ON_DAMAGED_BY_ENEMY',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [2, 10],
  },
  {
    id: 'FROST_RIME_ARMOR',
    slug: 'frost_rime_armor',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['WARLOCK', 'SORCERER'],
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    dmg: 'COLD',
    dice: [1, 6],
  },
  {
    id: 'ENTANGLING_ROOTS',
    slug: 'entangling_roots',
    rank: 1,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'RANGER'],
    range: 'SHORT_NEAR',
    area: 'BARRIER_BETWEEN_BANDS',
    mode: 'SAVING_THROW',
    save: 'STR',
    conc: true,
  },
  {
    id: 'QUARRY_INSTINCT',
    slug: 'quarry_instinct',
    rank: 1,
    tradition: 'DIVINATION',
    classes: ['RANGER'],
    exclusive: 'RANGER',
    time: 'BONUS_ACTION',
    range: 'LONG_FAR',
    mode: 'AUTOMATIC_UTILITY',
    dice: [1, 6],
    conc: true,
  },
  {
    id: 'ZEPHYR_STRIDE',
    slug: 'zephyr_stride',
    rank: 1,
    tradition: 'PRIMAL',
    classes: ['RANGER', 'DRUID'],
    time: 'BONUS_ACTION',
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 1,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'SEARING_BRAND',
    slug: 'searing_brand',
    rank: 1,
    tradition: 'EVOCATION',
    classes: ['PALADIN'],
    exclusive: 'PALADIN',
    time: 'BONUS_ACTION',
    range: 'MELEE_TOUCH',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'FIRE',
    dice: [2, 6],
    inflicts: 'BURNED',
    conc: true,
  },
  {
    id: 'OATH_INTERCEPTION_AEGIS',
    slug: 'oath_interception_aegis',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['PALADIN'],
    exclusive: 'PALADIN',
    time: 'REACTION',
    trigger: 'ON_ALLY_TARGETED',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'DISTRACTING_GLINT',
    slug: 'distracting_glint',
    rank: 1,
    tradition: 'ENCHANTMENT',
    classes: ['BARD'],
    exclusive: 'BARD',
    time: 'REACTION',
    trigger: 'ON_HIT_BY_ATTACK',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'DISSONANT_WHISPERS',
    slug: 'dissonant_whispers',
    rank: 1,
    tradition: 'ENCHANTMENT',
    classes: ['BARD', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'PSYCHIC',
    dice: [3, 6],
    inflicts: 'SHAKEN',
  },
  {
    id: 'DETECT_ARCANA_RITUAL',
    slug: 'detect_arcana_ritual',
    rank: 1,
    tradition: 'DIVINATION',
    classes: [
      'MAGE',
      'PRIEST',
      'DRUID',
      'BARD',
      'SHAMAN',
      'SUMMONER',
      'WARLOCK',
      'PALADIN',
      'RANGER',
    ],
    range: 'ALL_BANDS',
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
    conc: true,
  },
  {
    id: 'IDENTIFY_RELIC',
    slug: 'identify_relic',
    rank: 1,
    tradition: 'DIVINATION',
    classes: ['MAGE', 'BARD', 'SUMMONER', 'PRIEST'],
    time: 'RITUAL_ONLY',
    range: 'MELEE_TOUCH',
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
  {
    id: 'TETHER_AEGIS_TRANSFER',
    slug: 'tether_aegis_transfer',
    rank: 1,
    tradition: 'ABJURATION',
    classes: ['SUMMONER'],
    exclusive: 'SUMMONER',
    time: 'REACTION',
    trigger: 'ON_HIT_BY_ATTACK',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'SPIRIT_LINK_WARD',
    slug: 'spirit_link_ward',
    rank: 1,
    tradition: 'PRIMAL',
    classes: ['SHAMAN'],
    exclusive: 'SHAMAN',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },

  // =========================================================================
  // RANK II — ADEPT, REPOSITION & DEFENSIVE SPELLS (28 Spells | 6 Mana Base)
  // =========================================================================
  {
    id: 'VEIL_APPEARANCE',
    slug: 'veil_appearance',
    rank: 2,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'SORCERER', 'BARD', 'WARLOCK'],
    range: 'SELF',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'SUMMON_UMBRAL_SERVITOR',
    slug: 'summon_umbral_servitor',
    rank: 2,
    tradition: 'CONJURATION',
    classes: ['SUMMONER', 'MAGE', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    ritual: true,
    bond: 1,
  },
  {
    id: 'ANCESTRAL_FANG_SPIRIT',
    slug: 'ancestral_fang_spirit',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['SHAMAN', 'DRUID', 'SUMMONER'],
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'ARCANE',
    dice: [1, 8],
    bond: 1,
  },
  {
    id: 'SCORCHING_SALVO',
    slug: 'scorching_salvo',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER'],
    range: 'LONG_FAR',
    area: 'CLEAVE_2',
    mode: 'SPELL_ATTACK',
    dmg: 'FIRE',
    dice: [3, 6],
  },
  {
    id: 'SONIC_SHATTER',
    slug: 'sonic_shatter',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'BARD', 'WARLOCK', 'SHAMAN'],
    range: 'SHORT_NEAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'THUNDER',
    dice: [3, 8],
  },
  {
    id: 'CAUSTIC_ARROW',
    slug: 'caustic_arrow',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'DRUID'],
    range: 'LONG_FAR',
    mode: 'SPELL_ATTACK',
    dmg: 'ACID',
    dice: [4, 4],
  },
  {
    id: 'ARCANE_MATRIX_RECALL',
    slug: 'arcane_matrix_recall',
    rank: 2,
    tradition: 'ABJURATION',
    classes: ['MAGE'],
    exclusive: 'MAGE',
    time: 'BONUS_ACTION',
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'REACTIVE_ESSENCE_SHIELD',
    slug: 'reactive_essence_shield',
    rank: 2,
    tradition: 'ABJURATION',
    classes: ['SORCERER'],
    exclusive: 'SORCERER',
    time: 'REACTION',
    trigger: 'ON_ELEMENTAL_DAMAGE_TAKEN',
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    dmg: 'ARCANE',
    dice: [2, 6],
  },
  {
    id: 'MIST_STEP',
    slug: 'mist_step',
    rank: 2,
    tradition: 'CONJURATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK', 'SUMMONER', 'PALADIN', 'RANGER'],
    time: 'BONUS_ACTION',
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 1,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'MIST_REFLEX_STEP',
    slug: 'mist_reflex_step',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['RANGER'],
    exclusive: 'RANGER',
    time: 'REACTION',
    trigger: 'ON_ENEMY_ENTERS_MELEE',
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 1,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'MIRROR_PHANTOMS',
    slug: 'mirror_phantoms',
    rank: 2,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER', 'BARD', 'WARLOCK'],
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'BARKSKIN_CARAPACE',
    slug: 'barkskin_carapace',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['DRUID'],
    exclusive: 'DRUID',
    time: 'BONUS_ACTION',
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'ANCESTRAL_INTERVENTION',
    slug: 'ancestral_intervention',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['SHAMAN'],
    exclusive: 'SHAMAN',
    time: 'REACTION',
    trigger: 'ON_ALLY_TARGETED',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'HEALING',
    dice: [2, 6],
    heals: true,
  },
  {
    id: 'TOTEMIC_TEMPEST_SURGE',
    slug: 'totemic_tempest_surge',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['SHAMAN'],
    exclusive: 'SHAMAN',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'THUNDER',
    dice: [2, 8],
  },
  {
    id: 'RESONANT_DIRGE_OF_DREAD',
    slug: 'resonant_dirge_of_dread',
    rank: 2,
    tradition: 'ENCHANTMENT',
    classes: ['BARD'],
    exclusive: 'BARD',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'PSYCHIC',
    dice: [2, 6],
    inflicts: 'SHAKEN',
  },
  {
    id: 'HOLD_HUMANOID',
    slug: 'hold_humanoid',
    rank: 2,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'PRIEST', 'SORCERER', 'WARLOCK', 'BARD'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    inflicts: 'PARALYZED',
    conc: true,
  },
  {
    id: 'LESSER_PURIFICATION',
    slug: 'lesser_purification',
    rank: 2,
    tradition: 'ABJURATION',
    classes: ['PRIEST', 'DRUID', 'PALADIN', 'RANGER', 'BARD', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    cures: ['POISONED', 'PARALYZED', 'BLEEDING', 'FEVER'],
  },
  {
    id: 'SPIRITUAL_GLAIVE',
    slug: 'spiritual_glaive',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['PRIEST', 'SHAMAN'],
    time: 'BONUS_ACTION',
    range: 'SHORT_NEAR',
    mode: 'SPELL_ATTACK',
    dmg: 'RADIANT',
    dice: [2, 8],
  },
  {
    id: 'CIRCLE_OF_TRUTH',
    slug: 'circle_of_truth',
    rank: 2,
    tradition: 'ENCHANTMENT',
    classes: ['PRIEST', 'PALADIN', 'BARD'],
    range: 'ALL_BANDS',
    mode: 'SAVING_THROW',
    save: 'CHA',
  },
  {
    id: 'VEIL_OF_SHADOWS',
    slug: 'veil_of_shadows',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'RANGER'],
    range: 'SELF',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'THORN_BARRICADE',
    slug: 'thorn_barricade',
    rank: 2,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'RANGER'],
    range: 'SHORT_NEAR',
    area: 'BARRIER_BETWEEN_BANDS',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'PIERCING',
    dice: [2, 6],
    conc: true,
  },
  {
    id: 'LUNAR_BEAM',
    slug: 'lunar_beam',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['DRUID'],
    exclusive: 'DRUID',
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'RADIANT',
    dice: [2, 10],
    conc: true,
  },
  {
    id: 'SEARING_METAL',
    slug: 'searing_metal',
    rank: 2,
    tradition: 'TRANSMUTATION',
    classes: ['DRUID', 'BARD', 'SHAMAN'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'FIRE',
    dice: [2, 8],
    inflicts: 'BURNED',
    conc: true,
  },
  {
    id: 'INVISIBLE_SHROUD',
    slug: 'invisible_shroud',
    rank: 2,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER', 'WARLOCK', 'BARD'],
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'MIND_SPIKE',
    slug: 'mind_spike',
    rank: 2,
    tradition: 'DIVINATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK', 'BARD'],
    range: 'LONG_FAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'PSYCHIC',
    dice: [3, 8],
    conc: true,
  },
  {
    id: 'DARKNESS_PALL',
    slug: 'darkness_pall',
    rank: 2,
    tradition: 'EVOCATION',
    classes: ['WARLOCK', 'SORCERER', 'MAGE'],
    range: 'SHORT_NEAR',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'SUMMON_PACK_SENTINEL',
    slug: 'summon_pack_sentinel',
    rank: 2,
    tradition: 'CONJURATION',
    classes: ['SUMMONER'],
    exclusive: 'SUMMONER',
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'SLASHING',
    dice: [2, 6],
    bond: 2,
    conc: true,
  },
  {
    id: 'OATH_STEED_BOND',
    slug: 'oath_steed_bond',
    rank: 2,
    tradition: 'CONJURATION',
    classes: ['PALADIN'],
    exclusive: 'PALADIN',
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 1,
    mode: 'SUMMON_ENTITY',
    ritual: true,
    bond: 1,
  },

  // =========================================================================
  // RANK III — MASTER, REACTION & HYBRID CAPSTONE SPELLS (26 Spells | 10 Mana Base)
  // =========================================================================
  {
    id: 'AUGURY_OMEN_RITUAL',
    slug: 'augury_omen_ritual',
    rank: 3,
    tradition: 'DIVINATION',
    classes: ['PRIEST', 'DRUID', 'SHAMAN', 'SUMMONER'],
    time: 'RITUAL_ONLY',
    range: 'SELF',
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
  {
    id: 'UNSEAL_WARD',
    slug: 'unseal_ward',
    rank: 3,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'BARD', 'SORCERER'],
    range: 'SHORT_NEAR',
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'CONFLAGRATION_ORB',
    slug: 'conflagration_orb',
    rank: 3,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER'],
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [8, 6],
    inflicts: 'BURNED',
  },
  {
    id: 'LIGHTNING_LANCE',
    slug: 'lightning_lance',
    rank: 3,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'SHAMAN'],
    range: 'ALL_BANDS',
    area: 'LINE_PIERCE',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'LIGHTNING',
    dice: [8, 6],
    inflicts: 'ELECTROCUTED',
  },
  {
    id: 'PRIMORDIAL_OVERLOAD_BURST',
    slug: 'primordial_overload_burst',
    rank: 3,
    tradition: 'EVOCATION',
    classes: ['SORCERER'],
    exclusive: 'SORCERER',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'LIGHTNING',
    dice: [6, 6],
  },
  {
    id: 'COUNTER_WEAVE',
    slug: 'counter_weave',
    rank: 3,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK'],
    time: 'REACTION',
    trigger: 'ON_ENEMY_SPELL_CAST',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'DISPEL_ENCHANTMENT',
    slug: 'dispel_enchantment',
    rank: 3,
    tradition: 'ABJURATION',
    classes: [
      'MAGE',
      'PRIEST',
      'DRUID',
      'SORCERER',
      'WARLOCK',
      'PALADIN',
      'BARD',
      'SHAMAN',
      'SUMMONER',
    ],
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'TEMPORAL_SURGE',
    slug: 'temporal_surge',
    rank: 3,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'SORCERER', 'SUMMONER'],
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'WINGED_ASCENT',
    slug: 'winged_ascent',
    rank: 3,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK'],
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 2,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'TRANSPOSITION_SWAP',
    slug: 'transposition_swap',
    rank: 3,
    tradition: 'CONJURATION',
    classes: ['SUMMONER'],
    exclusive: 'SUMMONER',
    time: 'BONUS_ACTION',
    range: 'ALL_BANDS',
    area: 'REPOSITION',
    reposition: 2,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'BALLAD_OF_SWIFT_STRIDE',
    slug: 'ballad_of_swift_stride',
    rank: 3,
    tradition: 'ENCHANTMENT',
    classes: ['BARD'],
    exclusive: 'BARD',
    range: 'ALL_BANDS',
    area: 'REPOSITION',
    reposition: 1,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'HYPNOTIC_WEAVE',
    slug: 'hypnotic_weave',
    rank: 3,
    tradition: 'ENCHANTMENT',
    classes: ['BARD', 'MAGE', 'SORCERER', 'WARLOCK'],
    range: 'SHORT_NEAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'WIS',
    inflicts: 'PARALYZED',
    conc: true,
  },
  {
    id: 'SANCTUARY_GUARDIANS',
    slug: 'sanctuary_guardians',
    rank: 3,
    tradition: 'CONJURATION',
    classes: ['PRIEST'],
    exclusive: 'PRIEST',
    range: 'MELEE_TOUCH',
    area: 'CONE_MELEE',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'RADIANT',
    dice: [3, 8],
    conc: true,
  },
  {
    id: 'BREATH_OF_RETURN',
    slug: 'breath_of_return',
    rank: 3,
    tradition: 'NECROMANCY',
    classes: ['PRIEST', 'PALADIN', 'DRUID', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    dice: [3, 8],
    heals: true,
    cures: ['AGONY', 'WOUNDED'],
  },
  {
    id: 'REJUVENATING_SPORES',
    slug: 'rejuvenating_spores',
    rank: 3,
    tradition: 'PRIMAL',
    classes: ['DRUID'],
    exclusive: 'DRUID',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'HEALING',
    dice: [2, 8],
    heals: true,
    conc: true,
  },
  {
    id: 'PURGE_BLIGHT_AND_CURSE',
    slug: 'purge_blight_and_curse',
    rank: 3,
    tradition: 'ABJURATION',
    classes: ['PRIEST', 'PALADIN', 'WARLOCK', 'MAGE', 'SHAMAN'],
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    cures: ['FEVER', 'ROT', 'POISONED', 'PARANOID', 'STRESSED'],
  },
  {
    id: 'CALL_STORM_TEMPEST',
    slug: 'call_storm_tempest',
    rank: 3,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'SHAMAN'],
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'LIGHTNING',
    dice: [3, 10],
    conc: true,
  },
  {
    id: 'VOID_MIRE_HUNGER',
    slug: 'void_mire_hunger',
    rank: 3,
    tradition: 'CONJURATION',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    range: 'LONG_FAR',
    area: 'BARRIER_BETWEEN_BANDS',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'COLD',
    dice: [4, 6],
    inflicts: 'FROZEN',
    conc: true,
  },
  {
    id: 'VAMPIRIC_SIPHON',
    slug: 'vampiric_siphon',
    rank: 3,
    tradition: 'NECROMANCY',
    classes: ['WARLOCK', 'MAGE'],
    range: 'MELEE_TOUCH',
    mode: 'SPELL_ATTACK',
    dmg: 'NECROTIC',
    dice: [3, 6],
    heals: true,
    conc: true,
  },
  {
    id: 'AURA_OF_VIGIL_VITALITY',
    slug: 'aura_of_vigil_vitality',
    rank: 3,
    tradition: 'ABJURATION',
    classes: ['PALADIN', 'PRIEST'],
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'HEALING',
    dice: [2, 6],
    heals: true,
    conc: true,
  },
  {
    id: 'CRUSADER_MANTLE',
    slug: 'crusader_mantle',
    rank: 3,
    tradition: 'EVOCATION',
    classes: ['PALADIN'],
    exclusive: 'PALADIN',
    range: 'ALL_BANDS',
    mode: 'AUTOMATIC_UTILITY',
    dmg: 'RADIANT',
    dice: [1, 4],
    conc: true,
  },
  {
    id: 'STORM_OF_THORNS',
    slug: 'storm_of_thorns',
    rank: 3,
    tradition: 'PRIMAL',
    classes: ['RANGER'],
    exclusive: 'RANGER',
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'PIERCING',
    dice: [3, 8],
  },
  {
    id: 'LIGHTNING_QUIVER',
    slug: 'lightning_quiver',
    rank: 3,
    tradition: 'TRANSMUTATION',
    classes: ['RANGER'],
    exclusive: 'RANGER',
    time: 'BONUS_ACTION',
    range: 'LONG_FAR',
    area: 'LINE_PIERCE',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'LIGHTNING',
    dice: [4, 8],
  },
  {
    id: 'SUMMON_ABYSSAL_VANGUARD',
    slug: 'summon_abyssal_vanguard',
    rank: 3,
    tradition: 'CONJURATION',
    classes: ['SUMMONER', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'NECROTIC',
    dice: [3, 8],
    bond: 2,
    conc: true,
  },
  {
    id: 'ANCESTRAL_TOTEM_BARRIER',
    slug: 'ancestral_totem_barrier',
    rank: 3,
    tradition: 'PRIMAL',
    classes: ['SHAMAN'],
    exclusive: 'SHAMAN',
    range: 'ALL_BANDS',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
  {
    id: 'SPEAK_WITH_ASHES_RITUAL',
    slug: 'speak_with_ashes_ritual',
    rank: 3,
    tradition: 'NECROMANCY',
    classes: ['PRIEST', 'BARD', 'WARLOCK', 'SHAMAN'],
    time: 'RITUAL_ONLY',
    range: 'MELEE_TOUCH',
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },

  // =========================================================================
  // RANK IV — HIGH MYSTIC & DEFENSIVE SPELLS (18 Spells | 15 Mana Base)
  // =========================================================================
  {
    id: 'HAILSTORM_CATACLYSM',
    slug: 'hailstorm_cataclysm',
    rank: 4,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'DRUID'],
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'COLD',
    dice: [6, 8],
    inflicts: 'FROZEN',
  },
  {
    id: 'WALL_OF_CINDERS',
    slug: 'wall_of_cinders',
    rank: 4,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'DRUID'],
    range: 'SHORT_NEAR',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [5, 8],
    inflicts: 'BURNED',
    conc: true,
  },
  {
    id: 'CONTAINMENT_SPHERE',
    slug: 'containment_sphere',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['MAGE'],
    exclusive: 'MAGE',
    range: 'SHORT_NEAR',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'DEX',
    conc: true,
  },
  {
    id: 'BLOODLINE_CATACLYSM_NOVA',
    slug: 'bloodline_cataclysm_nova',
    rank: 4,
    tradition: 'EVOCATION',
    classes: ['SORCERER'],
    exclusive: 'SORCERER',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [7, 8],
  },
  {
    id: 'STONESKIN_BASTION',
    slug: 'stoneskin_bastion',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'DRUID', 'SORCERER'],
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'ARCANE_COUNTER_AEGIS',
    slug: 'arcane_counter_aegis',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'PRIEST', 'SUMMONER'],
    time: 'REACTION',
    trigger: 'ON_ENEMY_SPELL_CAST',
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'GREATER_SHADOW_VEIL',
    slug: 'greater_shadow_veil',
    rank: 4,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER'],
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'RIFT_STEP',
    slug: 'rift_step',
    rank: 4,
    tradition: 'CONJURATION',
    classes: ['MAGE', 'SORCERER', 'WARLOCK', 'SUMMONER'],
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 2,
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'METAMORPHIC_HEX',
    slug: 'metamorphic_hex',
    rank: 4,
    tradition: 'TRANSMUTATION',
    classes: ['MAGE', 'DRUID', 'SORCERER'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    conc: true,
  },
  {
    id: 'BANISH_BEYOND_VEIL',
    slug: 'banish_beyond_veil',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'PRIEST', 'SORCERER', 'WARLOCK', 'SUMMONER'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'CHA',
    conc: true,
  },
  {
    id: 'DEATH_AEGIS_WARD',
    slug: 'death_aegis_ward',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['PRIEST'],
    exclusive: 'PRIEST',
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
  },
  {
    id: 'WITHERING_BLIGHT',
    slug: 'withering_blight',
    rank: 4,
    tradition: 'NECROMANCY',
    classes: ['DRUID', 'WARLOCK', 'MAGE', 'SORCERER'],
    range: 'SHORT_NEAR',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'NECROTIC',
    dice: [8, 8],
  },
  {
    id: 'SHADOW_OF_TORMENT',
    slug: 'shadow_of_torment',
    rank: 4,
    tradition: 'NECROMANCY',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    range: 'SELF',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'NECROTIC',
    dice: [4, 8],
    conc: true,
  },
  {
    id: 'PSYCHIC_LANCE',
    slug: 'psychic_lance',
    rank: 4,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER', 'WARLOCK'],
    range: 'LONG_FAR',
    mode: 'SAVING_THROW',
    save: 'INT',
    dmg: 'PSYCHIC',
    dice: [7, 6],
    inflicts: 'PARALYZED',
  },
  {
    id: 'FREEDOM_STRIDE',
    slug: 'freedom_stride',
    rank: 4,
    tradition: 'ABJURATION',
    classes: ['PRIEST', 'DRUID'],
    range: 'MELEE_TOUCH',
    defensive: true,
    mode: 'HEALING',
    cures: ['PARALYZED', 'FROZEN', 'PRONE'],
  },
  {
    id: 'DIVINE_OMEN_RITUAL',
    slug: 'divine_omen_ritual',
    rank: 4,
    tradition: 'DIVINATION',
    classes: ['PRIEST', 'DRUID', 'MAGE'],
    time: 'RITUAL_ONLY',
    range: 'SELF',
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
  {
    id: 'SUMMON_ELEMENTAL_TITAN',
    slug: 'summon_elemental_titan',
    rank: 4,
    tradition: 'CONJURATION',
    classes: ['SUMMONER', 'DRUID', 'MAGE'],
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'FIRE',
    dice: [4, 10],
    bond: 3,
    conc: true,
  },
  {
    id: 'SUMMON_VOID_ABERRATION',
    slug: 'summon_void_aberration',
    rank: 4,
    tradition: 'CONJURATION',
    classes: ['SUMMONER', 'WARLOCK'],
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'PSYCHIC',
    dice: [4, 8],
    bond: 3,
    conc: true,
  },

  // =========================================================================
  // RANK V — ULTIMATE MYSTIC ARCANUMS (16 Spells | 22 Mana Base)
  // STRICT INVARIANT: ALL RANK V SPELLS REQUIRE QUEST_OR_FACTION_REWARD UNLOCK!
  // =========================================================================
  {
    id: 'ARCANE_SINGULARITY',
    slug: 'arcane_singularity',
    rank: 5,
    tradition: 'EVOCATION',
    classes: ['MAGE'],
    exclusive: 'MAGE',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'STR',
    dmg: 'ARCANE',
    dice: [10, 8],
    inflicts: 'PRONE',
  },
  {
    id: 'GLOBE_OF_INVULNERABILITY_WARD',
    slug: 'globe_of_invulnerability_ward',
    rank: 5,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SORCERER', 'PRIEST'],
    range: 'SELF',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'CATACLYSM_STARFALL',
    slug: 'cataclysm_starfall',
    rank: 5,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER'],
    range: 'LONG_FAR',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'FIRE',
    dice: [10, 8],
    inflicts: 'BURNED',
  },
  {
    id: 'GLACIAL_EXTINCTION_CONE',
    slug: 'glacial_extinction_cone',
    rank: 5,
    tradition: 'EVOCATION',
    classes: ['MAGE', 'SORCERER', 'DRUID'],
    range: 'ALL_BANDS',
    area: 'CONE_MELEE',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'COLD',
    dice: [8, 10],
    inflicts: 'FROZEN',
  },
  {
    id: 'ARCANE_SOVEREIGN_BARRIER',
    slug: 'arcane_sovereign_barrier',
    rank: 5,
    tradition: 'ABJURATION',
    classes: ['MAGE', 'SUMMONER'],
    range: 'ALL_BANDS',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'AUTOMATIC_UTILITY',
    conc: true,
  },
  {
    id: 'MIND_DOMINION_DECREE',
    slug: 'mind_dominion_decree',
    rank: 5,
    tradition: 'ENCHANTMENT',
    classes: ['MAGE', 'SORCERER', 'WARLOCK'],
    range: 'LONG_FAR',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'PSYCHIC',
    dice: [6, 10],
    inflicts: 'PARALYZED',
    conc: true,
  },
  {
    id: 'PILLAR_OF_ASHEN_JUDGMENT',
    slug: 'pillar_of_ashen_judgment',
    rank: 5,
    tradition: 'EVOCATION',
    classes: ['PRIEST'],
    exclusive: 'PRIEST',
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'DEX',
    dmg: 'RADIANT',
    dice: [10, 6],
  },
  {
    id: 'SUPREME_CONVALESCENCE',
    slug: 'supreme_convalescence',
    rank: 5,
    tradition: 'ABJURATION',
    classes: ['PRIEST', 'DRUID'],
    range: 'ALL_BANDS',
    defensive: true,
    mode: 'HEALING',
    dice: [6, 10],
    heals: true,
    cures: ['AGONY', 'WOUNDED', 'EXHAUSTED', 'FEVER', 'ROT', 'POISONED', 'BLEEDING', 'PARALYZED'],
  },
  {
    id: 'RECALL_FALLEN_SOUL',
    slug: 'recall_fallen_soul',
    rank: 5,
    tradition: 'NECROMANCY',
    classes: ['PRIEST'],
    exclusive: 'PRIEST',
    time: 'RITUAL_ONLY',
    range: 'MELEE_TOUCH',
    mode: 'HEALING',
    dice: [4, 10],
    heals: true,
    ritual: true,
    cures: ['AGONY', 'WOUNDED'],
  },
  {
    id: 'PRIMORDIAL_TEMPEST_WRATH',
    slug: 'primordial_tempest_wrath',
    rank: 5,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'SORCERER'],
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'LIGHTNING',
    dice: [9, 8],
    inflicts: 'ELECTROCUTED',
    conc: true,
  },
  {
    id: 'PLAGUE_OF_ASH_LOCUSTS',
    slug: 'plague_of_ash_locusts',
    rank: 5,
    tradition: 'PRIMAL',
    classes: ['DRUID', 'WARLOCK'],
    range: 'LONG_FAR',
    area: 'BAND_BLAST',
    mode: 'SAVING_THROW',
    save: 'CON',
    dmg: 'POISON',
    dice: [8, 8],
    inflicts: 'POISONED',
    conc: true,
  },
  {
    id: 'WORLD_TREE_TRANSLOCATION',
    slug: 'world_tree_translocation',
    rank: 5,
    tradition: 'PRIMAL',
    classes: ['DRUID'],
    exclusive: 'DRUID',
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 2,
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
  {
    id: 'ABYSSAL_RIFT_DECREE',
    slug: 'abyssal_rift_decree',
    rank: 5,
    tradition: 'NECROMANCY',
    classes: ['WARLOCK'],
    exclusive: 'WARLOCK',
    range: 'ALL_BANDS',
    area: 'ALL_ENEMIES',
    mode: 'SAVING_THROW',
    save: 'WIS',
    dmg: 'NECROTIC',
    dice: [10, 8],
    inflicts: 'SHAKEN',
  },
  {
    id: 'ELDRITCH_ECLIPSE_PACT',
    slug: 'eldritch_eclipse_pact',
    rank: 5,
    tradition: 'CONJURATION',
    classes: ['WARLOCK', 'SORCERER'],
    range: 'ALL_BANDS',
    area: 'BARRIER_BETWEEN_BANDS',
    defensive: true,
    mode: 'SAVING_THROW',
    save: 'CHA',
    dmg: 'ARCANE',
    dice: [9, 8],
    conc: true,
  },
  {
    id: 'SUMMON_SOVEREIGN_AVATAR',
    slug: 'summon_sovereign_avatar',
    rank: 5,
    tradition: 'CONJURATION',
    classes: ['SUMMONER'],
    exclusive: 'SUMMONER',
    range: 'SHORT_NEAR',
    mode: 'SUMMON_ENTITY',
    dmg: 'ARCANE',
    dice: [6, 10],
    bond: 4,
    conc: true,
  },
  {
    id: 'CONVERGENCE_OF_THE_THRESHOLD',
    slug: 'convergence_of_the_threshold',
    rank: 5,
    tradition: 'CONJURATION',
    classes: ['SUMMONER', 'MAGE', 'PRIEST'],
    range: 'SELF',
    area: 'REPOSITION',
    reposition: 2,
    mode: 'AUTOMATIC_UTILITY',
    ritual: true,
  },
];

export const SPELL_CATALOG: Readonly<Record<string, SpellDefinition>> = Object.freeze(
  Object.fromEntries(SPELL_SEED_LIST.map((seed) => [seed.id, defineSpell(seed)])),
);

export const SPELL_VARIANTS: Readonly<Record<string, SpellVariantDefinition>> = {
  ASHEN_CONFLAGRATION: {
    id: 'ASHEN_CONFLAGRATION',
    baseSpellId: 'CONFLAGRATION_ORB',
    nameKey: 'spell_variant.ashen_conflagration',
    overrideDamageType: 'NECROTIC',
    overrideInflictsConditionId: 'SHAKEN',
    bonusDiceCount: 0,
    manaCostDelta: 1,
    requiresQuestUnlock: false,
  },
  GLACIAL_FIRE_BOLT: {
    id: 'GLACIAL_FIRE_BOLT',
    baseSpellId: 'FIRE_BOLT',
    nameKey: 'spell_variant.glacial_fire_bolt',
    overrideDamageType: 'COLD',
    overrideInflictsConditionId: 'FROZEN',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  STORM_ARCANE_DARTS: {
    id: 'STORM_ARCANE_DARTS',
    baseSpellId: 'ARCANE_DARTS',
    nameKey: 'spell_variant.storm_arcane_darts',
    overrideDamageType: 'LIGHTNING',
    overrideInflictsConditionId: null,
    bonusDiceCount: 1,
    manaCostDelta: 1,
    requiresQuestUnlock: false,
  },
  URN_GUIDING_LANCE: {
    id: 'URN_GUIDING_LANCE',
    baseSpellId: 'GUIDING_LANCE',
    nameKey: 'spell_variant.urn_guiding_lance',
    overrideDamageType: 'NECROTIC',
    overrideInflictsConditionId: null,
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  CRIMSON_SEARING_BRAND: {
    id: 'CRIMSON_SEARING_BRAND',
    baseSpellId: 'SEARING_BRAND',
    nameKey: 'spell_variant.crimson_searing_brand',
    overrideDamageType: 'NECROTIC',
    overrideInflictsConditionId: 'BLEEDING',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  VENOM_THORN_LASH: {
    id: 'VENOM_THORN_LASH',
    baseSpellId: 'THORN_LASH',
    nameKey: 'spell_variant.venom_thorn_lash',
    overrideDamageType: 'POISON',
    overrideInflictsConditionId: 'POISONED',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  ABYSSAL_LIGHTNING_LANCE: {
    id: 'ABYSSAL_LIGHTNING_LANCE',
    baseSpellId: 'LIGHTNING_LANCE',
    nameKey: 'spell_variant.abyssal_lightning_lance',
    overrideDamageType: 'ARCANE',
    overrideInflictsConditionId: 'SHAKEN',
    bonusDiceCount: 1,
    manaCostDelta: 2,
    requiresQuestUnlock: true,
  },
  RADIANT_SPIRIT_GLAIVE_ASH: {
    id: 'RADIANT_SPIRIT_GLAIVE_ASH',
    baseSpellId: 'SPIRITUAL_GLAIVE',
    nameKey: 'spell_variant.ashen_spirit_glaive',
    overrideDamageType: 'NECROTIC',
    overrideInflictsConditionId: null,
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  THUNDER_SHATTER_OVERLOAD: {
    id: 'THUNDER_SHATTER_OVERLOAD',
    baseSpellId: 'SONIC_SHATTER',
    nameKey: 'spell_variant.thunder_shatter_overload',
    overrideDamageType: 'THUNDER',
    overrideInflictsConditionId: 'PRONE',
    bonusDiceCount: 1,
    manaCostDelta: 1,
    requiresQuestUnlock: false,
  },
  FROST_ELEMENTAL_TITAN: {
    id: 'FROST_ELEMENTAL_TITAN',
    baseSpellId: 'SUMMON_ELEMENTAL_TITAN',
    nameKey: 'spell_variant.frost_elemental_titan',
    overrideDamageType: 'COLD',
    overrideInflictsConditionId: 'FROZEN',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  STORM_ELEMENTAL_TITAN: {
    id: 'STORM_ELEMENTAL_TITAN',
    baseSpellId: 'SUMMON_ELEMENTAL_TITAN',
    nameKey: 'spell_variant.storm_elemental_titan',
    overrideDamageType: 'LIGHTNING',
    overrideInflictsConditionId: 'ELECTROCUTED',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  CORROSIVE_BLIGHT: {
    id: 'CORROSIVE_BLIGHT',
    baseSpellId: 'WITHERING_BLIGHT',
    nameKey: 'spell_variant.corrosive_blight',
    overrideDamageType: 'ACID',
    overrideInflictsConditionId: null,
    bonusDiceCount: 1,
    manaCostDelta: 1,
    requiresQuestUnlock: false,
  },
  ECLIPSE_LUNAR_BEAM: {
    id: 'ECLIPSE_LUNAR_BEAM',
    baseSpellId: 'LUNAR_BEAM',
    nameKey: 'spell_variant.eclipse_lunar_beam',
    overrideDamageType: 'COLD',
    overrideInflictsConditionId: 'FROZEN',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  PSYCHIC_ARCANE_DISCHARGE: {
    id: 'PSYCHIC_ARCANE_DISCHARGE',
    baseSpellId: 'ARCANE_DISCHARGE',
    nameKey: 'spell_variant.psychic_arcane_discharge',
    overrideDamageType: 'PSYCHIC',
    overrideInflictsConditionId: 'SHAKEN',
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  SANCTUARY_ASH_GUARDIANS: {
    id: 'SANCTUARY_ASH_GUARDIANS',
    baseSpellId: 'SANCTUARY_GUARDIANS',
    nameKey: 'spell_variant.sanctuary_ash_guardians',
    overrideDamageType: 'NECROTIC',
    overrideInflictsConditionId: null,
    bonusDiceCount: 0,
    manaCostDelta: 0,
    requiresQuestUnlock: false,
  },
  RADIANT_STARFALL_JUDGMENT: {
    id: 'RADIANT_STARFALL_JUDGMENT',
    baseSpellId: 'CATACLYSM_STARFALL',
    nameKey: 'spell_variant.radiant_starfall_judgment',
    overrideDamageType: 'RADIANT',
    overrideInflictsConditionId: null,
    bonusDiceCount: 1,
    manaCostDelta: 2,
    requiresQuestUnlock: true,
  },
  VOID_GLACIAL_EXTINCTION: {
    id: 'VOID_GLACIAL_EXTINCTION',
    baseSpellId: 'GLACIAL_EXTINCTION_CONE',
    nameKey: 'spell_variant.void_glacial_extinction',
    overrideDamageType: 'ARCANE',
    overrideInflictsConditionId: 'PARALYZED',
    bonusDiceCount: 0,
    manaCostDelta: 1,
    requiresQuestUnlock: true,
  },
  SILENT_MIND_SPIKE: {
    id: 'SILENT_MIND_SPIKE',
    baseSpellId: 'MIND_SPIKE',
    nameKey: 'spell_variant.silent_mind_spike',
    overrideDamageType: 'PSYCHIC',
    overrideInflictsConditionId: 'PARANOID',
    bonusDiceCount: 0,
    manaCostDelta: 1,
    requiresQuestUnlock: false,
  },
} as const;

export function getSpellDefinition(spellId: string): SpellDefinition {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new RangeError(`Unknown spell "${spellId}".`);
  }
  return spell;
}

export function getSpellVariantDefinition(variantId: string): SpellVariantDefinition {
  const variant = SPELL_VARIANTS[variantId];
  if (variant === undefined) {
    throw new RangeError(`Unknown spell variant "${variantId}".`);
  }
  return variant;
}

export function isNativeClassSpell(spell: SpellDefinition, classId: ClassId): boolean {
  return (spell.allowedClasses as readonly string[]).includes(classId);
}

export function listSpellsForClass(
  classId: ClassId,
  options?: {
    readonly maxRank?: SpellRank;
    readonly includeQuestRewards?: boolean;
    readonly exclusiveOnly?: boolean;
  },
): readonly SpellDefinition[] {
  const maxRank = options?.maxRank ?? 5;
  const includeQuestRewards = options?.includeQuestRewards ?? true;
  const exclusiveOnly = options?.exclusiveOnly === true;
  return Object.values(SPELL_CATALOG).filter((spell) => {
    if (!isNativeClassSpell(spell, classId)) {
      return false;
    }
    if (exclusiveOnly && spell.exclusiveToClass !== classId) {
      return false;
    }
    if (spell.rank > maxRank) {
      return false;
    }
    if (!includeQuestRewards && spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD') {
      return false;
    }
    return true;
  });
}

export interface SpellPositionEvaluation {
  readonly effectiveBand: CombatPosition;
  readonly inRange: boolean;
  readonly incursMeleeDisadvantage: boolean;
  readonly hasFriendlyFireRiskInMelee: boolean;
  readonly maxRepositionBands: 0 | 1 | 2;
}

/**
 * Evaluates spell range, Disadvantage in MELEE, and free band movement across the
 * 3-band gridless tactical system (MELEE / NEAR / FAR):
 * - Spells with rangeMode === 'ALL_BANDS', 'SELF', or 'MELEE_TOUCH' NEVER suffer Melee Disadvantage.
 * - Ranged cantrips (rank === 0) and ranged SPELL_ATTACK spells ('SHORT_NEAR' / 'LONG_FAR')
 *   suffer Disadvantage when the target is in MELEE (or caster is engaged in MELEE).
 */
export function evaluateSpellPositioning(input: {
  readonly spell: SpellDefinition;
  readonly casterPosition: CombatPosition;
  readonly targetPosition: CombatPosition;
  readonly hasHostileInMeleeWithCaster?: boolean;
  readonly casterHasSculptSpells?: boolean;
}): SpellPositionEvaluation {
  const { spell, casterPosition, targetPosition } = input;
  const effectiveBand = resolveEffectiveCombatBand(casterPosition, targetPosition);

  let inRange = false;
  switch (spell.rangeMode) {
    case 'SELF':
    case 'ALL_BANDS':
      inRange = true;
      break;
    case 'MELEE_TOUCH':
      inRange = effectiveBand === 'MELEE';
      break;
    case 'SHORT_NEAR':
      inRange = effectiveBand === 'MELEE' || effectiveBand === 'NEAR';
      break;
    case 'LONG_FAR':
      inRange = true;
      break;
  }

  const isRangedTargetedMode = spell.rangeMode === 'SHORT_NEAR' || spell.rangeMode === 'LONG_FAR';
  const isRangedCantripOrSpellAttack =
    isRangedTargetedMode && (spell.rank === 0 || spell.resolutionMode === 'SPELL_ATTACK');
  const engagedInMelee =
    (casterPosition === 'MELEE' && targetPosition === 'MELEE') ||
    input.hasHostileInMeleeWithCaster === true;

  const incursMeleeDisadvantage = isRangedCantripOrSpellAttack && engagedInMelee;

  const hasFriendlyFireRiskInMelee =
    spell.areaPattern === 'BAND_BLAST' &&
    targetPosition === casterPosition &&
    input.casterHasSculptSpells !== true;

  return {
    effectiveBand,
    inRange,
    incursMeleeDisadvantage,
    hasFriendlyFireRiskInMelee,
    maxRepositionBands: spell.grantsFreeRepositionBands,
  };
}

const BARD_MAGICAL_SECRETS_MAX_CROSS_SPELLS = 2 as const;

export function canActorLearnSpell(actor: ActorState, spellId: string): boolean {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    return false;
  }

  const classDef = getClassDefinition(actor.classId);
  if (classDef.spellcastingAbility === null) {
    return false;
  }

  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);
  if (spell.rank > prog.maxSpellRank) {
    return false;
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spell.id)
  ) {
    return false;
  }

  if (isNativeClassSpell(spell, actor.classId)) {
    return true;
  }

  // Exclusive class spells cannot be learned through normal progression (only MAGE external study can transcribe them)
  if (spell.exclusiveToClass !== null) {
    return false;
  }

  // Bard Magical Secrets (Lv 10+): can learn up to 2 shared cross-class spells <= Rank III
  if (actor.classId === 'BARD' && prog.unlockedFeatureKeys.includes('bard.magical_secrets_1')) {
    const currentCrossCount = actor.knownSpellIds.filter((knownId) => {
      const known = SPELL_CATALOG[knownId];
      return known !== undefined && !isNativeClassSpell(known, 'BARD');
    }).length;
    return currentCrossCount < BARD_MAGICAL_SECRETS_MAX_CROSS_SPELLS;
  }

  return false;
}

export function unlockRewardSpellForActor(actor: ActorState, spellId: string): ActorState {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }
  if (actor.unlockedRewardSpellIds.includes(spellId)) {
    return actor;
  }
  return {
    ...actor,
    unlockedRewardSpellIds: [...actor.unlockedRewardSpellIds, spellId],
  };
}

export function learnSpellForActor(actor: ActorState, spellId: string): ActorState {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }
  if (actor.knownSpellIds.includes(spellId)) {
    return actor;
  }
  if (!canActorLearnSpell(actor, spellId)) {
    const reason =
      spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
      !actor.unlockedRewardSpellIds.includes(spellId)
        ? `error.spell.quest_or_faction_unlock_required:${spellId}`
        : `error.spell.ineligible_for_actor:${spellId}`;
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', reason);
  }
  return {
    ...actor,
    knownSpellIds: [...actor.knownSpellIds, spellId],
  };
}

export interface MageExternalSpellStudyResult {
  readonly actor: ActorState;
  readonly spell: SpellDefinition;
  readonly checkResult: D20CheckResult;
  readonly memorized: boolean;
  readonly studyDurationSeconds: number;
}

/**
 * Plan A + Plan C Combined:
 * Exclusively allows a MAGE to study and memorize ANY spell from ANY class (including
 * another class's exclusive set) when possessing a scroll, codex, relic, or mentor source.
 * Consumes study hours (2h * max(1, rank)) and rolls an ARCANA check (DC = 12 + 2 * rank).
 */
export function studyExternalSpellForMage(
  rng: RngCursor,
  actor: ActorState,
  spellId: string,
  options?: {
    readonly hasScrollOrTomeSource?: boolean;
    readonly effectiveIntScore?: number;
  },
): MageExternalSpellStudyResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (actor.classId !== 'MAGE') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.spell.external_study_only_mage',
    );
  }
  if (options?.hasScrollOrTomeSource === false) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.spell.external_source_required',
    );
  }

  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }

  const prog = getClassProgressionAtLevel('MAGE', actor.level, actor.subclassOrPactId);
  if (spell.rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spell.id)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.quest_or_faction_unlock_required:${spellId}`,
    );
  }

  const studyDurationSeconds = Math.max(1, spell.rank) * 2 * TIME_SECONDS.HOUR;
  const intScore =
    options?.effectiveIntScore ?? actor.baseAttributes[SKILL_GOVERNING_ABILITY.ARCANA];
  const intMod = calculateAbilityModifier(intScore);
  const profBonus = calculateProficiencyBonus(actor.level);
  const isArcanaExpert = actor.skillExpertise.includes('ARCANA');
  const isArcanaProf = actor.skillProficiencies.includes('ARCANA');
  const arcanaMod = intMod + (isArcanaExpert ? profBonus * 2 : isArcanaProf ? profBonus : 0);

  const targetDc = 12 + spell.rank * 2;
  const checkResult = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    targetDcOrAc: targetDc,
    modifiers: [{ sourceKey: 'skill.arcana.grimoire_study', value: arcanaMod }],
  });

  if (!checkResult.succeeded) {
    return {
      actor,
      spell,
      checkResult,
      memorized: false,
      studyDurationSeconds,
    };
  }

  const nextKnown = actor.knownSpellIds.includes(spell.id)
    ? actor.knownSpellIds
    : [...actor.knownSpellIds, spell.id];

  return {
    actor: {
      ...actor,
      knownSpellIds: nextKnown,
    },
    spell,
    checkResult,
    memorized: true,
    studyDurationSeconds,
  };
}

export function calculateCrossClassMageManaSurcharge(rank: SpellRank): number {
  return rank >= 3 ? 2 : 1;
}

function clampPool(pool: ClassResourceState, nextCurrent: number): ClassResourceState {
  const maxAvail = Math.max(0, pool.max - pool.reserved);
  return {
    ...pool,
    current: Math.max(0, Math.min(maxAvail, nextCurrent)),
  };
}

export interface CastSpellOptions {
  readonly asRitual?: boolean;
  readonly variantId?: string;
  readonly blockedActionTags?: readonly string[];
  readonly spendMageConcentrationForManaDiscount?: number;
  readonly spendMageConcentrationForDcBoost?: number;
  readonly repositionToBand?: CombatPosition;
}

export interface CastSpellOutcome {
  readonly actor: ActorState;
  readonly spell: SpellDefinition;
  readonly isCrossClassMageCast: boolean;
  readonly manaSpent: number;
  readonly manaReservedForSummon: number;
  readonly bondReserved: number;
  readonly spellDcBonusFromConcentration: number;
  readonly durationSeconds: number;
  readonly effectiveDamageType: DamageType | null;
  readonly effectiveDiceCount: number;
  readonly effectiveDieSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly effectiveInflictsConditionId: string | null;
}

export function resolveActorSpellCast(
  actor: ActorState,
  spellId: string,
  options?: CastSpellOptions,
): CastSpellOutcome {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }

  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }

  if (!actor.knownSpellIds.includes(spellId)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.not_known:${spellId}`);
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spellId)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.quest_or_faction_unlock_required:${spellId}`,
    );
  }

  const asRitual = options?.asRitual === true || spell.castingTime === 'RITUAL_ONLY';
  const blockedTags = options?.blockedActionTags ?? [];
  if (blockedTags.includes('CAST_SPELL') || actor.activeClassStates.furyActive) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.casting_blocked');
  }

  const classDef = getClassDefinition(actor.classId);
  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);

  if (spell.rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  if (actor.classId === 'DRUID') {
    const isFullBeastShape =
      actor.activeClassStates.wildShapeFormId !== null &&
      actor.activeClassStates.wildShapeFormId !== 'PRIMAL_ASPECT_MINOR';
    if (isFullBeastShape && !prog.canDruidCastInWildShape) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.druid.cannot_cast_in_wild_shape_yet',
      );
    }
  }

  if (asRitual) {
    if (blockedTags.includes('RITUAL_CASTING')) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.ritual_blocked');
    }
    const hasRitualFeat = actor.feats.includes('RITUAL_ADEPT');
    if (!spell.isRitual || (!classDef.supportsRitualCasting && !hasRitualFeat)) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.not_ritual_capable');
    }
  }

  if (options?.repositionToBand !== undefined) {
    if (spell.grantsFreeRepositionBands <= 0) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.does_not_reposition:${spell.id}`,
      );
    }
    const dist = getCombatBandDistance(actor.combatPosition, options.repositionToBand);
    if (dist > spell.grantsFreeRepositionBands) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.reposition_exceeds_range:${dist}`,
      );
    }
  }

  let variant: SpellVariantDefinition | null = null;
  if (options?.variantId !== undefined) {
    const found = SPELL_VARIANTS[options.variantId];
    if (found === undefined || found.baseSpellId !== spell.id) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.invalid_variant:${options.variantId}`,
      );
    }
    if (found.requiresQuestUnlock && !actor.unlockedRewardSpellIds.includes(found.id)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.variant_unlock_required:${found.id}`,
      );
    }
    variant = found;
  }

  const isCrossClassMageCast = actor.classId === 'MAGE' && !isNativeClassSpell(spell, 'MAGE');
  const concDiscountPts = options?.spendMageConcentrationForManaDiscount ?? 0;
  const concDcPts = options?.spendMageConcentrationForDcBoost ?? 0;
  const totalConcSpent = concDiscountPts + concDcPts;

  if (totalConcSpent > 0) {
    if (actor.classId !== 'MAGE') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_mage');
    }
    if (isCrossClassMageCast) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.mage.concentration_requires_native_spell',
      );
    }
    if (totalConcSpent > actor.classResources.secondary.current) {
      throw new CommandRejectedError(
        'INSUFFICIENT_RESOURCE',
        'error.resource.insufficient:CONCENTRATION',
      );
    }
  }

  const mageArchmageFree =
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    !spell.healsHp &&
    actor.level >= 20 &&
    (spell.rank === 1 || spell.rank === 2);

  const baseManaCost = mageArchmageFree
    ? 0
    : calculateSpellManaCost(spell.rank, {
        asRitual,
        concentrationDiscount: concDiscountPts * 2,
      });

  const crossSurcharge = isCrossClassMageCast
    ? calculateCrossClassMageManaSurcharge(spell.rank)
    : 0;
  const variantDelta =
    spell.rank === 0 && !isCrossClassMageCast ? 0 : (variant?.manaCostDelta ?? 0);
  const totalManaCost = Math.max(0, baseManaCost + crossSurcharge + variantDelta);

  const manaReservedForSummon =
    isCrossClassMageCast && spell.bondReserveCost > 0 ? spell.bondReserveCost * 5 : 0;

  const usesPrimaryMana = actor.classResources.primary.id === 'MANA';
  const usesSecondaryMana = actor.classResources.secondary.id === 'MANA';
  if (!usesPrimaryMana && !usesSecondaryMana) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.no_mana_pool');
  }

  const activeManaPool = usesPrimaryMana
    ? actor.classResources.primary
    : actor.classResources.secondary;
  if (totalManaCost + manaReservedForSummon > activeManaPool.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  let nextPrimary = usesPrimaryMana
    ? {
        ...actor.classResources.primary,
        reserved: actor.classResources.primary.reserved + manaReservedForSummon,
        current: actor.classResources.primary.current - totalManaCost - manaReservedForSummon,
      }
    : actor.classResources.primary;

  let nextSecondary = usesSecondaryMana
    ? clampPool(
        actor.classResources.secondary,
        actor.classResources.secondary.current - totalManaCost,
      )
    : actor.classResources.secondary;

  let bondReserved = 0;
  if (actor.classId === 'SUMMONER' && spell.bondReserveCost > 0) {
    if (nextSecondary.current < spell.bondReserveCost) {
      throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
    }
    bondReserved = spell.bondReserveCost;
    nextSecondary = {
      ...nextSecondary,
      reserved: nextSecondary.reserved + bondReserved,
      current: nextSecondary.current - bondReserved,
    };
  } else if (actor.classId === 'MAGE') {
    // Non-Mage studied spells NEVER contribute to Concentration
    const concGain = !isCrossClassMageCast && spell.rank === 0 ? 1 : 0;
    nextSecondary = clampPool(nextSecondary, nextSecondary.current - totalConcSpent + concGain);
  } else if (actor.classId === 'DRUID') {
    const essenceGain = spell.rank === 0 ? 1 : 2;
    nextSecondary = clampPool(nextSecondary, nextSecondary.current + essenceGain);
  }

  if (usesPrimaryMana && manaReservedForSummon === 0) {
    nextPrimary = clampPool(
      actor.classResources.primary,
      actor.classResources.primary.current - totalManaCost,
    );
  }

  const cantripMult = spell.rank === 0 ? getCantripDiceMultiplier(actor.level) : 1;
  const effectiveDiceCount =
    spell.baseDiceCount > 0
      ? spell.baseDiceCount * cantripMult + (variant?.bonusDiceCount ?? 0)
      : 0;

  return {
    actor: {
      ...actor,
      combatPosition: options?.repositionToBand ?? actor.combatPosition,
      activeClassStates:
        options?.repositionToBand !== undefined
          ? { ...actor.activeClassStates, slowedPositionLock: false }
          : actor.activeClassStates,
      classResources: {
        primary: nextPrimary,
        secondary: nextSecondary,
      },
    },
    spell,
    isCrossClassMageCast,
    manaSpent: totalManaCost,
    manaReservedForSummon,
    bondReserved,
    spellDcBonusFromConcentration: concDcPts,
    durationSeconds: asRitual ? TIME_SECONDS.RITUAL : TIME_SECONDS.COMBAT_ROUND,
    effectiveDamageType: variant?.overrideDamageType ?? spell.damageType,
    effectiveDiceCount,
    effectiveDieSides: spell.baseDieSides,
    effectiveInflictsConditionId: variant?.overrideInflictsConditionId ?? spell.inflictsConditionId,
  };
}
