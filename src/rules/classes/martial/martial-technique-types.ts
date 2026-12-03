import type { AbilityId, CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { ClassResourceId } from '../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import { clampPoolToAvailable } from '../dual-resource-pools.js';

export const TECHNIQUE_ACTION_COSTS = [
  'ACTION',
  'BONUS_ACTION',
  'REACTION',
  'FREE_TURN',
  'ON_ATTACK_MODIFIER',
  'OUT_OF_COMBAT',
] as const;
export type TechniqueActionCost = (typeof TECHNIQUE_ACTION_COSTS)[number];

export const MARTIAL_TECHNIQUE_IDS = [
  // Warrior (10)
  'WARRIOR_SECOND_WIND',
  'WARRIOR_DEFENSIVE_PARRY',
  'WARRIOR_ACTION_SURGE',
  'WARRIOR_TACTICAL_ASSESSMENT',
  'WARRIOR_PRECISION_LUNGE',
  'WARRIOR_MENACING_BLOW',
  'WARRIOR_SUNDERING_STRIKE',
  'WARRIOR_INDOMITABLE',
  'WARRIOR_SPELLBREAKER',
  'WARRIOR_RELENTLESS_RIPOSTE',
  // Rogue (8)
  'ROGUE_DIRTY_FEINT',
  'ROGUE_CUNNING_MANEUVER',
  'ROGUE_STEADY_AIM',
  'ROGUE_SWIFT_TOXIN',
  'ROGUE_UNCANNY_DODGE',
  'ROGUE_SMOKE_SHROUD',
  'ROGUE_AMBUSH_ASSAULT',
  'ROGUE_LETHAL_MASTERSTROKE',
  // Monk (10)
  'MONK_FLURRY_OF_BLOWS',
  'MONK_PATIENT_DEFENSE',
  'MONK_STEP_OF_THE_WIND',
  'MONK_DEFLECT_ATTACKS',
  'MONK_KI_MEDITATION',
  'MONK_STUNNING_STRIKE',
  'MONK_WHOLENESS_AND_STILLNESS',
  'MONK_DIAMOND_REROLL',
  'MONK_QUIVERING_PALM',
  'MONK_SUPERIOR_DEFENSE',
  // Barbarian (9)
  'BARBARIAN_ENTER_FURY',
  'BARBARIAN_RECKLESS_ASSAULT',
  'BARBARIAN_PRIMAL_VIGOR',
  'BARBARIAN_FRENZIED_STRIKE',
  'BARBARIAN_MINDLESS_RESOLVE',
  'BARBARIAN_BRUTAL_STRIKE',
  'BARBARIAN_TERRIFYING_ROAR',
  'BARBARIAN_RELENTLESS_RAGE',
  'BARBARIAN_VENGEFUL_RETALIATION',
] as const;
export type MartialTechniqueId = (typeof MARTIAL_TECHNIQUE_IDS)[number];

export const ROGUE_CUNNING_STRIKE_IDS = [
  'ARTERIAL_BLEED',
  'SWEEP_PRONE',
  'ELUSIVE_WITHDRAW',
  'BLINDING_DUST',
  'CONCUSSIVE_DAZE',
] as const;
export type RogueCunningStrikeId = (typeof ROGUE_CUNNING_STRIKE_IDS)[number];

export interface MartialTechniqueDefinition {
  readonly id: MartialTechniqueId;
  readonly classId: 'WARRIOR' | 'ROGUE' | 'MONK' | 'BARBARIAN';
  readonly minLevel: number;
  readonly nameKey: string;
  readonly summaryKey: string;
  readonly actionCost: TechniqueActionCost;
  readonly allowedRangeBands: readonly CombatPosition[];
  readonly maxUsesPerCombat: number | null;
  readonly maxUsesPerRestCycle: number | null;
}

export interface TechniqueResourceCost {
  readonly vigorCost: number;
  readonly secondaryCost: number;
}

export function makeMartialTech(
  id: MartialTechniqueId,
  classId: MartialTechniqueDefinition['classId'],
  minLevel: number,
  actionCost: TechniqueActionCost,
  allowedRangeBands: readonly CombatPosition[],
  maxUsesPerCombat: number | null = null,
  maxUsesPerRestCycle: number | null = null,
): MartialTechniqueDefinition {
  const slug = id.toLowerCase();
  return {
    id,
    classId,
    minLevel,
    nameKey: `technique.name.${slug}`,
    summaryKey: `technique.summary.${slug}`,
    actionCost,
    allowedRangeBands,
    maxUsesPerCombat,
    maxUsesPerRestCycle,
  };
}

export interface ExecuteMartialTechniqueInput {
  readonly techniqueId: MartialTechniqueId;
  readonly inCombat?: boolean;
  readonly combatRound?: number | null;
  readonly targetActor?: ActorState;
  readonly targetPosition?: CombatPosition;
  readonly moveToPosition?: CombatPosition;
  readonly incomingDamage?: number;
  readonly incomingDamageType?: DamageType;
  readonly deflectCounterstrike?: boolean;
  readonly failedSaveDc?: number;
  readonly failedSaveAbility?: AbilityId;
  readonly cunningUseToolOrConsumable?: boolean;
}

export interface ExecuteMartialTechniqueResult {
  readonly actor: ActorState;
  readonly targetActor?: ActorState;
  readonly technique: MartialTechniqueDefinition;
  readonly vigorSpent: number;
  readonly secondarySpent: number;
  readonly healedHp: number;
  readonly tempHpGranted: number;
  readonly damageMitigated: number;
  readonly reducedDamageRemaining: number;
  readonly counterDamageDealt: number;
  readonly grantedExtraMainAction: boolean;
  readonly grantedAdvantageNextAttack: boolean;
  readonly checkOrSaveResult: D20CheckResult | null;
  readonly inflictedConditionId: string | null;
  readonly preventedAgonyViaRelentlessRage: boolean;
}

export type MartialOutcomeBuilder = (
  nextActor: ActorState,
  overrides?: Partial<ExecuteMartialTechniqueResult>,
) => ExecuteMartialTechniqueResult;

export function spendMartialDualPools(
  actor: ActorState,
  cost: TechniqueResourceCost,
  secondaryId: ClassResourceId,
): ActorState['classResources'] {
  if (cost.vigorCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (cost.secondaryCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      `error.resource.insufficient:${secondaryId}`,
    );
  }
  return {
    primary: clampPoolToAvailable(
      actor.classResources.primary,
      actor.classResources.primary.current - cost.vigorCost,
    ),
    secondary: clampPoolToAvailable(
      actor.classResources.secondary,
      actor.classResources.secondary.current - cost.secondaryCost,
    ),
  };
}

export function incrementCombatUse(
  states: ActorState['activeClassStates'],
  key: string,
): ActorState['activeClassStates'] {
  return {
    ...states,
    combatTechniqueUses: {
      ...states.combatTechniqueUses,
      [key]: (states.combatTechniqueUses[key] ?? 0) + 1,
    },
  };
}
