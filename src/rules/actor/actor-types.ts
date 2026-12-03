import type {
  AbilityId,
  AbilityScores,
  AttributeGenerationMethod,
  CombatPosition,
  SkillId,
} from '../../core/contracts/abilities-and-skills.js';
import type { ActorKind, AppliedCondition } from '../../core/contracts/actor-state.js';
import type { ClassId, RaceId, VisionMode } from '../../core/contracts/ancestries-and-classes.js';
import type { DamageType, InventoryItem } from '../../core/contracts/combat-and-items.js';
import type { NaturalWeaponProfile } from '../ancestries/ancestry-types.js';
import type {
  ClassProgressionSnapshot,
  WarriorDoctrineModifiers,
} from '../classes/class-registry.js';
import { getConditionDefinition } from '../conditions/condition-catalog.js';
import type { DamageMitigationProfile } from '../damage-and-weapons/weapon-mastery-and-mitigation.js';

export const DEATH_SAVE_TARGET_DC = 10 as const;
export const DEFAULT_ATTRIBUTE_CAP = 20 as const;

export interface CreateActorInput {
  readonly id: string;
  readonly name: string;
  readonly kind?: ActorKind;
  readonly ownerActorId?: string | null;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly subclassOrPactId?: string | null;
  readonly level?: number;
  readonly combatPosition?: CombatPosition;
  readonly baseAttributes: AbilityScores;
  readonly chosenRacialAttributes?: readonly AbilityId[];
  readonly attributeMethod: AttributeGenerationMethod;
  readonly chosenClassSkills?: readonly SkillId[];
  readonly extraSkillProficiencies?: readonly SkillId[];
  readonly skillExpertise?: readonly SkillId[];
  readonly weaponMasteries?: readonly string[];
  readonly knownSpellIds?: readonly string[];
  readonly unlockedRewardSpellIds?: readonly string[];
  readonly attunedItemIds?: readonly string[];
  readonly feats?: readonly string[];
  readonly initialInventory?: readonly InventoryItem[];
}

export interface ComputedActorSheet {
  readonly actorId: string;
  readonly progression: ClassProgressionSnapshot;
  readonly warriorDoctrine: WarriorDoctrineModifiers;
  readonly effectiveAttributes: AbilityScores;
  readonly abilityModifiers: Readonly<Record<AbilityId, number>>;
  readonly proficiencyBonus: number;
  readonly maxHp: number;
  readonly armorClass: number;
  readonly initiativeModifier: number;
  readonly hasInitiativeAdvantage: boolean;
  readonly cannotBeTargetedWithAdvantage: boolean;
  readonly visionMode: VisionMode;
  readonly naturalWeapon: NaturalWeaponProfile | null;
  readonly mitigationProfile: DamageMitigationProfile;
  readonly weaponMasterySlots: number;
  readonly activeWeaponMasteries: readonly string[];
  readonly equipmentAttackAndDamageBonus: number;
  readonly unarmedBracerAttackAndDamageBonus: number;
  readonly unarmedBracerElementalDamageType: DamageType | null;
  readonly unarmedBracerElementalDamageSides: 4 | 6 | 8 | null;
  readonly unarmedBracerOnHitConditionId: string | null;
  readonly equipmentSpellDcBonus: number;
  readonly equipmentBonusVigorMax: number;
  readonly equipmentBonusManaMax: number;
  readonly spellSaveDc: number | null;
  readonly spellAttackBonus: number | null;
  readonly totalLoad: number;
  readonly maxCarryLoad: number;
  readonly isOverloaded: boolean;
  readonly isWearingNonProficientArmor: boolean;
  readonly effectiveConditions: readonly AppliedCondition[];
  readonly skillModifiers: Readonly<Record<SkillId, number>>;
  readonly savingThrowModifiers: Readonly<Record<AbilityId, number>>;
  readonly diseaseSaveBonus: number;
  readonly poisonSaveBonus: number;
  readonly mentalSaveBonus: number;
  readonly charmSaveBonus: number;
  readonly fearSaveBonus: number;
  readonly bleedingSaveBonus: number;
  readonly climateAndExhaustionSaveBonus: number;
  readonly magicMentalSaveAdvantage: boolean;
  readonly xpBonusPercent: number;
  readonly checkDcPenalty: number;
  readonly disadvantageOnChecks: boolean;
  readonly disadvantageOnAttacks: boolean;
  readonly disadvantageOnSaves: boolean;
  readonly blockedActionTags: readonly string[];
  readonly supportsTranceRest: boolean;
  readonly maxActiveSummons: number;
}

export function upsertConditionList(
  conditions: readonly AppliedCondition[],
  incoming: AppliedCondition,
): readonly AppliedCondition[] {
  const existingIdx = conditions.findIndex((c) => c.conditionId === incoming.conditionId);
  if (existingIdx === -1) {
    return [...conditions, incoming];
  }
  const existing = conditions[existingIdx];
  if (existing === undefined) {
    return [...conditions, incoming];
  }
  const def = getConditionDefinition(incoming.conditionId);
  const maxSev = def?.maxSeverity ?? 5;
  const merged: AppliedCondition = {
    ...existing,
    severity: Math.min(maxSev, Math.max(existing.severity, incoming.severity)),
    remainingSeconds: incoming.remainingSeconds,
    sourceKey: incoming.sourceKey,
  };
  return conditions.map((c, idx) => (idx === existingIdx ? merged : c));
}

export function removeConditionById(
  conditions: readonly AppliedCondition[],
  conditionId: string,
): readonly AppliedCondition[] {
  return conditions.filter((c) => c.conditionId !== conditionId);
}
