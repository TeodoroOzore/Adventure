import type { AbilityId, SkillId } from '../../core/contracts/abilities-and-skills.js';
import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';

export const MAX_CHARACTER_LEVEL = 20 as const;

export const ASI_OR_FEAT_LEVELS = [4, 8, 12, 16, 19] as const;

export const WARRIOR_ASI_OR_FEAT_LEVELS = [4, 6, 8, 12, 14, 16, 19] as const;

export const ROGUE_ASI_OR_FEAT_LEVELS = [4, 8, 10, 12, 16, 19] as const;

export const MAX_EQUIPMENT_VIGOR_BONUS = 8 as const;
export const MAX_EQUIPMENT_MANA_BONUS = 12 as const;
export const MAX_EQUIPMENT_HYBRID_MANA_BONUS = 8 as const;
export const MAX_EQUIPMENT_SPELL_DC_BONUS = 3 as const;

export function getClassAsiOrFeatLevels(classId: ClassId): readonly number[] {
  if (classId === 'WARRIOR') {
    return WARRIOR_ASI_OR_FEAT_LEVELS;
  }
  if (classId === 'ROGUE') {
    return ROGUE_ASI_OR_FEAT_LEVELS;
  }
  return ASI_OR_FEAT_LEVELS;
}

/**
 * Cumulative XP thresholds for Levels 1 through 20 (open SRD progression curve).
 */
export const XP_THRESHOLD_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 0,
  2: 300,
  3: 900,
  4: 2_700,
  5: 6_500,
  6: 14_000,
  7: 23_000,
  8: 34_000,
  9: 48_000,
  10: 64_000,
  11: 85_000,
  12: 100_000,
  13: 120_000,
  14: 140_000,
  15: 165_000,
  16: 195_000,
  17: 225_000,
  18: 265_000,
  19: 305_000,
  20: 355_000,
} as const;

export type SpellRank = 0 | 1 | 2 | 3 | 4 | 5;

export const BASE_MANA_COST_BY_SPELL_RANK: Readonly<Record<SpellRank, number>> = {
  0: 0, // Cantrips: 0 Mana, costs Time (6s)
  1: 3,
  2: 6,
  3: 10,
  4: 15,
  5: 22,
} as const;

export interface FeatDefinition {
  readonly id: string;
  readonly nameKey: string;
  readonly abilityBonus?: Partial<Record<AbilityId, number>>;
  readonly hpPerLevelBonus: number;
  readonly initiativeBonus: number;
  readonly bonusWeaponMasteries?: number;
  readonly bonusSkillProficiency?: SkillId;
  readonly grantsConcentrationAdvantage: boolean;
  readonly requiresSpellcasting?: boolean;
  readonly effectKey: string;
}

export const FEAT_CATALOG: Readonly<Record<string, FeatDefinition>> = {
  WEAPON_MASTER: {
    id: 'WEAPON_MASTER',
    nameKey: 'feat.weapon_master',
    abilityBonus: { STR: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    bonusWeaponMasteries: 1,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.mastery_training',
  },
  GREAT_WEAPON_MASTER: {
    id: 'GREAT_WEAPON_MASTER',
    nameKey: 'feat.great_weapon_master',
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.heavy_power_cleave',
  },
  SHARPSHOOTER: {
    id: 'SHARPSHOOTER',
    nameKey: 'feat.sharpshooter',
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.ignore_cover_precision',
  },
  TOUGH: {
    id: 'TOUGH',
    nameKey: 'feat.tough',
    hpPerLevelBonus: 2,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.hardy_vitality',
  },
  ALERT: {
    id: 'ALERT',
    nameKey: 'feat.alert',
    hpPerLevelBonus: 0,
    initiativeBonus: 5,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.cannot_be_surprised',
  },
  SENTINEL: {
    id: 'SENTINEL',
    nameKey: 'feat.sentinel',
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.lockdown_guard',
  },
  WAR_CASTER: {
    id: 'WAR_CASTER',
    nameKey: 'feat.war_caster',
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: true,
    requiresSpellcasting: true,
    effectKey: 'feat.effect.battle_spellcasting',
  },
  RITUAL_ADEPT: {
    id: 'RITUAL_ADEPT',
    nameKey: 'feat.ritual_adept',
    abilityBonus: { INT: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    requiresSpellcasting: true,
    effectKey: 'feat.effect.expanded_rituals',
  },
  FIELD_MEDIC: {
    id: 'FIELD_MEDIC',
    nameKey: 'feat.field_medic',
    abilityBonus: { WIS: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    bonusSkillProficiency: 'MEDICINE',
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.emergency_triage',
  },
  SHADOW_INFILTRATOR: {
    id: 'SHADOW_INFILTRATOR',
    nameKey: 'feat.shadow_infiltrator',
    abilityBonus: { DEX: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 1,
    bonusSkillProficiency: 'STEALTH',
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.silent_lockpick',
  },
  SILVER_DIPLOMAT: {
    id: 'SILVER_DIPLOMAT',
    nameKey: 'feat.silver_diplomat',
    abilityBonus: { CHA: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    bonusSkillProficiency: 'PERSUASION',
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.faction_leverage',
  },
  ELEMENTAL_ADEPT: {
    id: 'ELEMENTAL_ADEPT',
    nameKey: 'feat.elemental_adept',
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    requiresSpellcasting: true,
    effectKey: 'feat.effect.pierce_elemental_resistance',
  },
  RESILIENT_MIND: {
    id: 'RESILIENT_MIND',
    nameKey: 'feat.resilient_mind',
    abilityBonus: { WIS: 1 },
    hpPerLevelBonus: 0,
    initiativeBonus: 0,
    grantsConcentrationAdvantage: false,
    effectKey: 'feat.effect.mental_fortitude',
  },
} as const;

export function isFeatEligibleForClass(featId: string, hasSpellcastingAbility: boolean): boolean {
  const feat = FEAT_CATALOG[featId];
  if (feat === undefined) {
    return false;
  }
  if (feat.requiresSpellcasting === true && !hasSpellcastingAbility) {
    return false;
  }
  return true;
}

export function resolveLevelFromXp(xp: number): number {
  if (!Number.isSafeInteger(xp) || xp < 0) {
    throw new RangeError(`XP must be a non-negative safe integer, got ${xp}.`);
  }
  let resolved = 1;
  for (let lvl = 2; lvl <= MAX_CHARACTER_LEVEL; lvl += 1) {
    const threshold = XP_THRESHOLD_BY_LEVEL[lvl];
    if (threshold !== undefined && xp >= threshold) {
      resolved = lvl;
    } else {
      break;
    }
  }
  return resolved;
}

export function calculateAwardedXp(baseXp: number, xpBonusPercent: number): number {
  if (!Number.isSafeInteger(baseXp) || baseXp < 0) {
    throw new RangeError(`baseXp must be a non-negative safe integer, got ${baseXp}.`);
  }
  if (baseXp === 0 || xpBonusPercent === 0) {
    return baseXp;
  }
  // Exact integer math: e.g. Human +2% on 100 XP -> 102 XP; minimum +1 XP when baseXp >= 50
  return Math.floor((baseXp * (100 + xpBonusPercent)) / 100);
}

/**
 * Cantrips scale their dice multiplier at levels 1, 5, 11, and 17.
 */
export function getCantripDiceMultiplier(level: number): 1 | 2 | 3 | 4 {
  if (level >= 17) {
    return 4;
  }
  if (level >= 11) {
    return 3;
  }
  if (level >= 5) {
    return 2;
  }
  return 1;
}

/**
 * Calculates Mana cost for a spell rank:
 * - Leveled spells (Rank I..V) NEVER cost 0 Mana passively or via Rituals/Mastery (minimum floor >= 1).
 * - ONLY spending Mage Erudition (eruditionDiscount > 0) may reduce a native Mage spell's effective cost down to 0.
 */
export function calculateSpellManaCost(
  rank: SpellRank,
  options?: {
    readonly asRitual?: boolean;
    readonly passiveCostReduction?: number;
    readonly eruditionDiscount?: number;
  },
): number {
  if (rank === 0) {
    return 0;
  }
  const base = BASE_MANA_COST_BY_SPELL_RANK[rank];
  const afterRitual = options?.asRitual === true ? Math.max(1, Math.floor(base / 2)) : base;
  const passiveReduction = Math.max(0, options?.passiveCostReduction ?? 0);
  const preEruditionCost = Math.max(1, afterRitual - passiveReduction);
  const eruditionDiscount = Math.max(0, options?.eruditionDiscount ?? 0);
  return Math.max(0, preEruditionCost - eruditionDiscount);
}
