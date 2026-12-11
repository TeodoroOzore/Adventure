import type {
  AbilityId,
  AbilityScores,
  AttributeGenerationMethod,
  CombatPosition,
  SkillId,
} from './abilities-and-skills.js';
import type {
  ClassId,
  DualClassResources,
  PaladinFlameStance,
  RaceCategoryId,
  RaceId,
  SorcererNaturalElement,
  SummonEntityFamily,
  TamedBeastFamily,
  TamedBeastStage,
  WarlockPactBoonId,
} from './ancestries-and-classes.js';
import type { DamageType, EquippedItems, InventoryItem } from './combat-and-items.js';

/**
 * Core contracts for actor state, vitality, conditions, active class states, and fallen memorials.
 */

export const ACTOR_KINDS = [
  'PROTAGONIST',
  'COMPANION',
  'ALLY',
  'SUBORDINATE',
  'FAMILIAR',
  'SUMMON',
  'NPC',
] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const LIFE_STATES = ['ALIVE', 'AGONY', 'STABILIZED', 'DEAD'] as const;
export type LifeState = (typeof LIFE_STATES)[number];

export const CONDITION_CATEGORIES = ['PHYSICAL', 'MENTAL', 'DISEASE'] as const;
export type ConditionCategory = (typeof CONDITION_CATEGORIES)[number];

export interface AppliedCondition {
  readonly conditionId: string;
  readonly category: ConditionCategory;
  readonly severity: number;
  readonly remainingSeconds: number | null;
  readonly elapsedDiseaseSeconds: number;
  readonly consecutiveSaves: number;
  readonly sourceKey: string;
  readonly saveDc?: number;
}

export interface DeathSaveCounters {
  readonly successes: number;
  readonly failures: number;
}

export interface ActorVitalityState {
  readonly hpCurrent: number;
  readonly hpBaseMax: number;
  readonly tempHp: number;
  readonly hitDiceCurrent: number;
  readonly hitDiceMax: number;
  readonly hitDieSides: 6 | 8 | 10 | 12;
  readonly lifeState: LifeState;
  readonly deathSaves: DeathSaveCounters;
  readonly causeOfDeathKey: string | null;
}

export interface ActiveSummonedEntity {
  readonly instanceId: string;
  readonly spellId: string;
  readonly family: SummonEntityFamily;
  readonly rank: 1 | 2 | 3 | 4 | 5;
  readonly hpCurrent: number;
  readonly hpMax: number;
  readonly tempHp: number;
  readonly armorClass: number;
  readonly position: CombatPosition;
  readonly bondReserved: number;
}

export interface TamedBeastCompanion {
  readonly id: string;
  readonly speciesId: string;
  readonly name: string;
  readonly family: TamedBeastFamily;
  readonly level: number;
  readonly experiencePoints: number;
  readonly affinity: number;
  readonly stage: TamedBeastStage;
  readonly hpCurrent: number;
  readonly maxHp: number;
  readonly armorClass: number;
  readonly lifeState: 'ALIVE' | 'AGONY';
  readonly unlockedTechniqueIds: readonly string[];
}

export interface ActiveRangerSnareTrap {
  readonly trapId: string;
  readonly diceCount: 2 | 3;
  readonly dc: number;
  readonly cunningEnhanced: boolean;
}

export const BARBARIAN_WAR_PAINT_PATTERNS = [
  'NONE',
  'TRIBAL',
  'BERSERKER',
  'BESTIAL',
  'ANCESTRAL',
  'PRIMORDIAL_ROOT',
] as const;
export type BarbarianWarPaintPatternId = (typeof BARBARIAN_WAR_PAINT_PATTERNS)[number];

export const PALADIN_ACTIVE_AURAS = ['NONE', 'PRESENCE', 'COURAGE', 'ASHEN'] as const;
export type PaladinActiveAuraId = (typeof PALADIN_ACTIVE_AURAS)[number];

export interface ActorActiveClassStates {
  readonly furyActive: boolean;
  readonly recklessAssaultActive: boolean;
  readonly patientDefenseActive: boolean;
  readonly superiorDefenseActive: boolean;
  readonly wildShapeFormId: string | null;
  readonly markedTargetIds: readonly string[];
  readonly activeTotemIds: readonly string[];
  readonly activeTotemRounds: Readonly<Record<string, number>>;
  readonly imbuedElement: DamageType | null;
  readonly offHandImbuedElement: DamageType | null;
  readonly swiftToxinCharges: number;
  readonly quiveringPalmTargetId: string | null;
  readonly tacticalAssessedTargetIds: readonly string[];
  readonly combatTechniqueUses: Readonly<Record<string, number>>;
  readonly restCycleTechniqueUses: Readonly<Record<string, number>>;
  readonly longRestTechniqueUses: Readonly<Record<string, number>>;
  readonly suppressedRegenUntilSecond: number | null;
  readonly vexAdvantageTargetId: string | null;
  readonly sappedNextAttackDisadvantage: boolean;
  readonly slowedPositionLock: boolean;
  readonly activeConcentrationSpellId: string | null;
  readonly mageArmorActive: boolean;
  readonly arcaneAegisActive: boolean;
  readonly overchannelPrimed: boolean;
  readonly prayerAdvantageActive: boolean;
  readonly prayerDamageReduction: number;
  readonly activeElementalAttunement: SorcererNaturalElement;
  readonly innateSorceryRoundsRemaining: number;
  readonly activePactBoon: WarlockPactBoonId | null;
  readonly unlockedWarlockInvocations: readonly string[];
  readonly activeSummons: readonly ActiveSummonedEntity[];
  readonly boundSummonSpellIds: readonly string[];
  readonly pendingStudySpellIds: readonly string[];
  readonly unmasteredBardSpellIds: readonly string[];
  readonly seedDiscoveredSpellCount: number;
  readonly paladinFlameStance: PaladinFlameStance;
  readonly swornEnemyTargetId: string | null;
  readonly oathSteedActive: boolean;
  readonly sovereignChampionActive: boolean;
  readonly sovereignChampionRoundsRemaining: number;
  readonly activeBeastCompanion: TamedBeastCompanion | null;
  readonly stabledBeastCompanions: readonly TamedBeastCompanion[];
  readonly activeSnareTraps: readonly ActiveRangerSnareTrap[];
  readonly rangerNaturalVeilAdvantage: boolean;
  readonly bardFlourishAcBonus: number;
  readonly pendingInspirationDieSides: 6 | 8 | 10 | 12 | null;
  // Persistent out-of-combat class action & preparation states
  readonly warriorSharpenTier: 0 | 1 | 2 | 3;
  readonly warriorSharpenDamageBonus: number;
  readonly warriorFirstAttackAdvantage: boolean;
  readonly warriorReinforcedArmorBonus: number;
  readonly barbarianWarPaintPattern: BarbarianWarPaintPatternId;
  readonly barbarianWarPaintResistance: DamageType | null;
  readonly barbarianWarPaintAcBonus: number;
  readonly sorcererDoubleMagicCharges: number;
  readonly paladinActiveAura: PaladinActiveAuraId;
  readonly prepInitiativeBonus: number;
  readonly prepFleeBonus: number;
  readonly prepSocialBonus: number;
  readonly prepFirstAttackAdvantage: boolean;
  readonly prepFirstHitBonusDice: number;
  readonly prepFirstSaveAdvantage: boolean;
  readonly prepCampWardActive: boolean;
  readonly prepElementalResistance: DamageType | null;
  readonly rogueHiddenPocketsActive: boolean;
  readonly rogueDisguiseActive: boolean;
}

export interface ActorState {
  readonly id: string;
  readonly name: string;
  readonly kind: ActorKind;
  readonly ownerActorId: string | null;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly subclassOrPactId: string | null;
  readonly level: number;
  readonly experiencePoints: number;
  readonly combatPosition: CombatPosition;
  readonly baseAttributes: AbilityScores;
  readonly chosenRacialAttributes: readonly AbilityId[];
  readonly attributeMethod: AttributeGenerationMethod;
  readonly skillProficiencies: readonly SkillId[];
  readonly skillExpertise: readonly SkillId[];
  readonly savingThrowProficiencies: readonly AbilityId[];
  readonly weaponMasteries: readonly string[];
  readonly knownSpellIds: readonly string[];
  readonly unlockedRewardSpellIds: readonly string[];
  readonly attunedItemIds: readonly string[];
  readonly feats: readonly string[];
  readonly classResources: DualClassResources;
  readonly racialTraitUses: Readonly<Record<string, number>>;
  readonly activeClassStates: ActorActiveClassStates;
  readonly vitality: ActorVitalityState;
  readonly inventory: readonly InventoryItem[];
  readonly equipment: EquippedItems;
  readonly conditions: readonly AppliedCondition[];
}

export interface FallenHeroMemorial {
  readonly memorialVersion: 1;
  readonly characterId: string;
  readonly name: string;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly level: number;
  readonly masterSeed: string;
  readonly finalTurnNumber: number;
  readonly finalTotalSeconds: number;
  readonly causeOfDeathKey: string;
  readonly baseAttributes: AbilityScores;
  readonly activeConditionIdsAtDeath: readonly string[];
  readonly integritySha256: string;
}
