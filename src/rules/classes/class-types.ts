import type { AbilityId, SkillId } from '../../core/contracts/abilities-and-skills.js';
import type {
  ClassArchetype,
  ClassId,
  ClassResourceId,
} from '../../core/contracts/ancestries-and-classes.js';
import type { ArmorWeightClass } from '../../core/contracts/combat-and-items.js';
import type { ClassWeaponProficiencyRule } from '../damage-and-weapons/weapon-mastery-and-mitigation.js';
import type { SpellRank } from '../progression/level-and-feats.js';

export type UnarmoredDefenseFormula =
  | 'STANDARD_DEX'
  | 'BARBARIAN_DEX_CON'
  | 'MONK_DEX_WIS'
  | 'SORCERER_PRIMORDIAL_13_DEX';

export interface ClassProgressionSnapshot {
  readonly classId: ClassId;
  readonly level: number;
  readonly asiOrFeatLevels: readonly number[];
  readonly totalExpertiseSlots: number;
  readonly attacksPerAction: 1 | 2 | 3 | 4;
  readonly criticalHitMinNaturalRoll: 19 | 20;
  readonly weaponMasterySlots: number;
  readonly hasTacticalMaster: boolean;
  readonly ignoresLoadingProperty: boolean;
  readonly maxSpellRank: SpellRank;
  readonly warriorManeuverDieSides: 8 | 10 | 12 | null;
  readonly warriorActionSurgeMaxUses: 0 | 1 | 2;
  readonly warriorIndomitableMaxUses: 0 | 1 | 2 | 3;
  readonly sneakAttackDiceCount: number;
  readonly rogueVitalAnatomyBonus: number;
  readonly rogueHasCunningStrike: boolean;
  readonly rogueHasDeviousStrike: boolean;
  readonly rogueHasElusive: boolean;
  readonly martialArtsDieSides: 6 | 8 | 10 | 12 | null;
  readonly monkFlurryStrikesCount: 0 | 2 | 3;
  readonly monkHasKiEmpoweredStrikes: boolean;
  readonly monkHasDiseaseImmunity: boolean;
  readonly brutalCriticalExtraDice: number;
  readonly barbarianFuryDamageBonus: number;
  readonly barbarianBrutalStrikeDiceCount: 0 | 1 | 2 | 3;
  readonly barbarianHasTotemElementalResistances: boolean;
  readonly barbarianHasFeralInstinct: boolean;
  readonly barbarianHasIndomitableMight: boolean;
  readonly bardicInspirationDieSides: 6 | 8 | 10 | 12 | null;
  readonly maxActiveSummons: number;
  readonly maxActiveTotems: number;
  readonly hasReliableTalent: boolean;
  readonly hasEvasion: boolean;
  readonly hasDiamondSoulAllSaves: boolean;
  readonly hasPaladinCharismaAura: boolean;
  readonly hasJackOfAllTrades: boolean;
  readonly canDruidCastInWildShape: boolean;
  readonly druidHasBeastMultiattack: boolean;
  readonly druidHasDiseaseImmunity: boolean;
  readonly mageHasSculptSpells: boolean;
  readonly mageHasPotentEvocation: boolean;
  readonly mageMaxEruditionDcBoost: 1 | 2;
  readonly mageMaxEruditionManaDiscountPts: 2 | 3;
  readonly warlockSpellEvolutionTier: 1 | 2 | 3;
  readonly warlockMaxInvocations: number;
  readonly bardMaxMagicalSecrets: number;
  readonly attributeCapOverrides: Partial<Record<AbilityId, number>>;
  readonly unlockedFeatureKeys: readonly string[];
}

export interface SpellLearningQuota {
  readonly maxCantrips: number;
  readonly maxLeveledSpells: number;
  readonly maxSeedBonusSpells: number | null;
  readonly requiresMageGrimoireStudy: boolean;
  readonly requiresBardRehearsal: boolean;
  readonly requiresSummonerEntityBinding: boolean;
}

export interface ClassDefinition {
  readonly id: ClassId;
  readonly archetype: ClassArchetype;
  readonly hitDie: 6 | 8 | 10 | 12;
  readonly primaryAbilities: readonly [AbilityId, AbilityId];
  readonly spellcastingAbility: AbilityId | null;
  readonly primaryResourceId: 'VIGOR' | 'MANA';
  readonly secondaryResourceId: ClassResourceId;
  readonly savingThrowProficiencies: readonly [AbilityId, AbilityId];
  readonly defaultSkillProficiencies: readonly SkillId[];
  readonly eligibleSkillPool?: readonly SkillId[];
  readonly initialExpertiseCount: number;
  readonly heavyGearCarryBonus?: number;
  readonly weaponProficiencyRule: ClassWeaponProficiencyRule;
  readonly defaultWeaponMasteryTemplates: readonly string[];
  readonly armorProficiencies: readonly ArmorWeightClass[];
  readonly preferredArmorClass: ArmorWeightClass;
  readonly shieldProficiency: boolean;
  readonly unarmoredDefense: UnarmoredDefenseFormula;
  readonly subclassChoicesAtLevelOne: readonly string[];
  readonly supportsRitualCasting: boolean;
  readonly supportsSpiritTrance: boolean;
  readonly milestoneFeaturesByLevel: Readonly<Record<number, readonly string[]>>;
}

export const WORLD_INTERACTION_VECTORS = [
  'GUILD_CONTRACTS',
  'PREP_AND_ANALYSIS',
  'TRAVEL_AND_CAMP',
  'EXPLORATION_AND_INFILTRATION',
  'SOCIAL_AND_FACTIONS',
  'CLASS_OBLIGATIONS_AND_REPUTATION',
] as const;
export type WorldInteractionVectorId = (typeof WORLD_INTERACTION_VECTORS)[number];

export interface ClassWorldVectorSpec {
  readonly vectorId: WorldInteractionVectorId;
  readonly specialtyKey: string;
  readonly drawbackKey: string;
  readonly checkBonus: number;
  readonly contextTags: readonly string[];
}

export interface ClassWorldInteractionProfile {
  readonly classId: ClassId;
  readonly vectors: Readonly<Record<WorldInteractionVectorId, ClassWorldVectorSpec>>;
  readonly sleepsInHeavyArmorWithoutPenalty: boolean;
  readonly ignoresClimbingRigRequirement: boolean;
  readonly stealthHeavyArmorPenalty: number;
}
