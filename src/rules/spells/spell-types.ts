import type { AbilityId } from '../../core/contracts/abilities-and-skills.js';
import {
  type ClassId,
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
} from '../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../core/contracts/combat-and-items.js';
import type { SpellRank } from '../progression/level-and-feats.js';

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

export interface CompactSpellSeed {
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

export function defineSpell(seed: CompactSpellSeed): SpellDefinition {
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
