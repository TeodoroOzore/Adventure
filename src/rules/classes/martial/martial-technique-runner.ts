import type { AbilityId, CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { ClassId } from '../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import type { CommandRegistry } from '../../../core/engine/command-bus.js';
import { CommandRejectedError, type GameCommand } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../core/time/world-clock.js';
import { moveActorCombatPosition } from '../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { getCombatBandDistance } from '../../damage-and-weapons/combat-positioning.js';
import {
  activateBarbarianFuryState,
  calculateBarbarianEnterFuryVigorCost,
} from './barbarian/barbarian-mechanics.js';
import {
  BARBARIAN_TECHNIQUES,
  executeBarbarianTechnique,
} from './barbarian/barbarian-techniques.js';
import {
  type ExecuteMartialTechniqueInput,
  type ExecuteMartialTechniqueResult,
  MARTIAL_TECHNIQUE_IDS,
  type MartialTechniqueDefinition,
  type MartialTechniqueId,
  ROGUE_CUNNING_STRIKE_IDS,
  type RogueCunningStrikeId,
  TECHNIQUE_ACTION_COSTS,
  type TechniqueActionCost,
  type TechniqueResourceCost,
  incrementCombatUse,
  spendMartialDualPools as spendDualPools,
} from './martial-technique-types.js';
import { meditateMonkVigorToKi } from './monk/monk-mechanics.js';
import { MONK_TECHNIQUES, executeMonkTechnique } from './monk/monk-techniques.js';
import { ROGUE_TECHNIQUES, executeRogueTechnique } from './rogue/rogue-techniques.js';
import { WARRIOR_TECHNIQUES, executeWarriorTechnique } from './warrior/warrior-techniques.js';

export {
  type ExecuteMartialTechniqueInput,
  type ExecuteMartialTechniqueResult,
  MARTIAL_TECHNIQUE_IDS,
  type MartialTechniqueDefinition,
  type MartialTechniqueId,
  ROGUE_CUNNING_STRIKE_IDS,
  type RogueCunningStrikeId,
  TECHNIQUE_ACTION_COSTS,
  type TechniqueActionCost,
  type TechniqueResourceCost,
};

export const CLASS_TECHNIQUE_CATALOG: Readonly<
  Record<MartialTechniqueId, MartialTechniqueDefinition>
> = {
  ...WARRIOR_TECHNIQUES,
  ...ROGUE_TECHNIQUES,
  ...MONK_TECHNIQUES,
  ...BARBARIAN_TECHNIQUES,
};

export function getMartialTechniqueDefinition(id: MartialTechniqueId): MartialTechniqueDefinition {
  return CLASS_TECHNIQUE_CATALOG[id];
}

export function listTechniquesForClass(
  classId: ClassId,
  maxLevel = 20,
): readonly MartialTechniqueDefinition[] {
  return Object.values(CLASS_TECHNIQUE_CATALOG).filter(
    (tech) => tech.classId === classId && tech.minLevel <= maxLevel,
  );
}

/**
 * Computes exact Plan V1 resource costs for every Martial technique at the actor's level.
 */
export function resolveTechniqueResourceCost(
  actor: ActorState,
  techniqueId: MartialTechniqueId,
  options?: {
    readonly jumpTwoBands?: boolean;
    readonly deflectCounterstrike?: boolean;
    readonly cunningUseToolOrConsumable?: boolean;
  },
): TechniqueResourceCost {
  const lvl = actor.level;
  switch (techniqueId) {
    // Warrior (strictly separated Vigor vs Adrenaline per user audit comments)
    case 'WARRIOR_SECOND_WIND':
      return { vigorCost: lvl >= 17 ? 5 : lvl >= 9 ? 4 : 3, secondaryCost: 0 };
    case 'WARRIOR_DEFENSIVE_PARRY':
      return { vigorCost: 0, secondaryCost: 1 };
    case 'WARRIOR_ACTION_SURGE':
      return { vigorCost: lvl >= 20 ? 6 : lvl >= 11 ? 5 : 4, secondaryCost: 3 };
    case 'WARRIOR_TACTICAL_ASSESSMENT':
      return { vigorCost: 2, secondaryCost: 0 };
    case 'WARRIOR_PRECISION_LUNGE':
      return { vigorCost: lvl >= 17 ? 4 : lvl >= 11 ? 3 : 2, secondaryCost: 0 };
    case 'WARRIOR_MENACING_BLOW':
    case 'WARRIOR_SUNDERING_STRIKE':
      return { vigorCost: lvl >= 17 ? 5 : lvl >= 11 ? 4 : 3, secondaryCost: 1 };
    case 'WARRIOR_INDOMITABLE':
      return { vigorCost: 4, secondaryCost: 0 };
    case 'WARRIOR_SPELLBREAKER':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'WARRIOR_RELENTLESS_RIPOSTE':
      return { vigorCost: 0, secondaryCost: 1 };

    // Rogue
    case 'ROGUE_DIRTY_FEINT':
      return { vigorCost: 0, secondaryCost: 1 };
    case 'ROGUE_CUNNING_MANEUVER':
      return {
        vigorCost: options?.cunningUseToolOrConsumable === true ? 1 : 2,
        secondaryCost: 0,
      };
    case 'ROGUE_STEADY_AIM':
      return { vigorCost: 2, secondaryCost: 0 };
    case 'ROGUE_SWIFT_TOXIN':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'ROGUE_UNCANNY_DODGE':
      return { vigorCost: lvl >= 11 ? 3 : 2, secondaryCost: 0 };
    case 'ROGUE_SMOKE_SHROUD':
      return { vigorCost: 2, secondaryCost: 2 };
    case 'ROGUE_AMBUSH_ASSAULT':
      return { vigorCost: 4, secondaryCost: 2 };
    case 'ROGUE_LETHAL_MASTERSTROKE':
      return { vigorCost: 5, secondaryCost: 3 };

    // Monk
    case 'MONK_FLURRY_OF_BLOWS':
      return { vigorCost: 0, secondaryCost: 1 };
    case 'MONK_PATIENT_DEFENSE':
      return { vigorCost: lvl >= 11 ? 3 : 2, secondaryCost: 0 };
    case 'MONK_STEP_OF_THE_WIND':
      return { vigorCost: options?.jumpTwoBands === true ? 3 : 2, secondaryCost: 0 };
    case 'MONK_DEFLECT_ATTACKS':
      return {
        vigorCost: 2,
        secondaryCost: options?.deflectCounterstrike === true ? 1 : 0,
      };
    case 'MONK_KI_MEDITATION':
      return { vigorCost: 4, secondaryCost: 0 };
    case 'MONK_STUNNING_STRIKE':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'MONK_WHOLENESS_AND_STILLNESS':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'MONK_DIAMOND_REROLL':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'MONK_QUIVERING_PALM':
      return { vigorCost: 4, secondaryCost: 4 };
    case 'MONK_SUPERIOR_DEFENSE':
      return { vigorCost: 3, secondaryCost: 3 };

    // Barbarian
    case 'BARBARIAN_ENTER_FURY':
      return { vigorCost: calculateBarbarianEnterFuryVigorCost(lvl), secondaryCost: 0 };
    case 'BARBARIAN_RECKLESS_ASSAULT':
      return { vigorCost: 0, secondaryCost: 0 };
    case 'BARBARIAN_PRIMAL_VIGOR':
      return { vigorCost: lvl >= 11 ? 4 : 3, secondaryCost: 0 };
    case 'BARBARIAN_FRENZIED_STRIKE':
      return { vigorCost: 0, secondaryCost: 3 };
    case 'BARBARIAN_MINDLESS_RESOLVE':
      return { vigorCost: 0, secondaryCost: 2 };
    case 'BARBARIAN_BRUTAL_STRIKE':
      return { vigorCost: 2, secondaryCost: 0 };
    case 'BARBARIAN_TERRIFYING_ROAR':
      return { vigorCost: 2, secondaryCost: 3 };
    case 'BARBARIAN_RELENTLESS_RAGE':
      return { vigorCost: 3, secondaryCost: 2 };
    case 'BARBARIAN_VENGEFUL_RETALIATION':
      return { vigorCost: 0, secondaryCost: 2 };
  }
}

function resolveMaxCombatUsesForActor(
  actor: ActorState,
  tech: MartialTechniqueDefinition,
): number | null {
  if (tech.id === 'WARRIOR_ACTION_SURGE') {
    return actor.level >= 17 ? 2 : 1;
  }
  if (tech.id === 'WARRIOR_INDOMITABLE') {
    return actor.level >= 17 ? 3 : actor.level >= 13 ? 2 : 1;
  }
  return tech.maxUsesPerCombat;
}

export function executeMartialTechnique(
  rng: RngCursor,
  actor: ActorState,
  input: ExecuteMartialTechniqueInput,
): ExecuteMartialTechniqueResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }

  const tech = getMartialTechniqueDefinition(input.techniqueId);
  if (actor.classId !== tech.classId) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.technique.wrong_class:${tech.id}`,
    );
  }
  if (actor.level < tech.minLevel) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.technique.level_locked:${tech.id}`,
    );
  }

  const inCombat = input.inCombat ?? true;
  const maxCombatUses = resolveMaxCombatUsesForActor(actor, tech);
  if (inCombat && maxCombatUses !== null) {
    const used = actor.activeClassStates.combatTechniqueUses[tech.id] ?? 0;
    if (used >= maxCombatUses) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        `error.technique.combat_limit_reached:${tech.id}`,
      );
    }
  }
  if (!inCombat && tech.maxUsesPerRestCycle !== null) {
    const usedRest = actor.activeClassStates.restCycleTechniqueUses[tech.id] ?? 0;
    if (usedRest >= tech.maxUsesPerRestCycle) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.technique.rest_limit_reached:${tech.id}`,
      );
    }
  }

  const jumpTwoBands =
    tech.id === 'MONK_STEP_OF_THE_WIND' &&
    input.moveToPosition !== undefined &&
    getCombatBandDistance(actor.combatPosition, input.moveToPosition) === 2;

  if (jumpTwoBands && actor.level < 9) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.monk.two_band_jump_requires_level_9',
    );
  }

  const cost = resolveTechniqueResourceCost(actor, tech.id, {
    jumpTwoBands,
    ...(input.deflectCounterstrike !== undefined
      ? { deflectCounterstrike: input.deflectCounterstrike }
      : {}),
    ...(input.cunningUseToolOrConsumable !== undefined
      ? { cunningUseToolOrConsumable: input.cunningUseToolOrConsumable }
      : {}),
  });

  const baseOutcome = (
    nextActor: ActorState,
    overrides?: Partial<ExecuteMartialTechniqueResult>,
  ): ExecuteMartialTechniqueResult => ({
    actor: nextActor,
    ...(input.targetActor !== undefined ? { targetActor: input.targetActor } : {}),
    technique: tech,
    vigorSpent: cost.vigorCost,
    secondarySpent: cost.secondaryCost,
    healedHp: 0,
    tempHpGranted: 0,
    damageMitigated: 0,
    reducedDamageRemaining: input.incomingDamage ?? 0,
    counterDamageDealt: 0,
    grantedExtraMainAction: false,
    grantedAdvantageNextAttack: false,
    checkOrSaveResult: null,
    inflictedConditionId: null,
    preventedAgonyViaRelentlessRage: false,
    ...overrides,
  });

  // Special delegated handlers that manage their own pools/cooldowns
  if (tech.id === 'MONK_KI_MEDITATION') {
    const meditated = meditateMonkVigorToKi(actor, 4, { inCombat });
    return baseOutcome(meditated, { vigorSpent: 4, secondarySpent: 0 });
  }

  if (tech.id === 'BARBARIAN_ENTER_FURY') {
    let furious = activateBarbarianFuryState(actor);
    if (input.moveToPosition !== undefined && actor.level >= 5) {
      furious = moveActorCombatPosition(furious, input.moveToPosition);
    }
    furious = {
      ...furious,
      activeClassStates: incrementCombatUse(furious.activeClassStates, tech.id),
    };
    return baseOutcome(furious);
  }

  const sheet = computeActorSheet(actor);
  const nextPools = spendDualPools(actor, cost, actor.classResources.secondary.id);
  const workingStates = inCombat
    ? incrementCombatUse(actor.activeClassStates, tech.id)
    : {
        ...actor.activeClassStates,
        restCycleTechniqueUses: {
          ...actor.activeClassStates.restCycleTechniqueUses,
          [tech.id]: (actor.activeClassStates.restCycleTechniqueUses[tech.id] ?? 0) + 1,
        },
      };

  const workingActor: ActorState = {
    ...actor,
    classResources: nextPools,
    activeClassStates: workingStates,
  };

  switch (tech.classId) {
    case 'WARRIOR':
      return executeWarriorTechnique(rng, actor, workingActor, sheet, input, baseOutcome);
    case 'ROGUE':
      return executeRogueTechnique(rng, workingActor, sheet, input, baseOutcome);
    case 'MONK':
      return executeMonkTechnique(rng, actor, workingActor, sheet, input, baseOutcome);
    case 'BARBARIAN':
      return executeBarbarianTechnique(rng, actor, workingActor, sheet, input, baseOutcome);
  }
}

export type ExecuteMartialTechniqueCommand = GameCommand<
  'EXECUTE_MARTIAL_TECHNIQUE',
  {
    readonly actorId: string;
    readonly techniqueId: MartialTechniqueId;
    readonly targetActorId?: string;
    readonly moveToPosition?: CombatPosition;
    readonly incomingDamage?: number;
    readonly incomingDamageType?: DamageType;
    readonly deflectCounterstrike?: boolean;
    readonly failedSaveDc?: number;
    readonly failedSaveAbility?: AbilityId;
    readonly cunningUseToolOrConsumable?: boolean;
  }
>;

export function registerMartialTechniqueCommands(registry: CommandRegistry): CommandRegistry {
  registry.register<ExecuteMartialTechniqueCommand>('EXECUTE_MARTIAL_TECHNIQUE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const inCombat = ctx.getCombatRound() !== null;
    const targetActor =
      cmd.payload.targetActorId !== undefined ? ctx.getActor(cmd.payload.targetActorId) : undefined;

    const res = executeMartialTechnique(ctx.getRng('dice'), actor, {
      techniqueId: cmd.payload.techniqueId,
      inCombat,
      combatRound: ctx.getCombatRound(),
      ...(targetActor !== undefined ? { targetActor } : {}),
      ...(cmd.payload.moveToPosition !== undefined
        ? { moveToPosition: cmd.payload.moveToPosition }
        : {}),
      ...(cmd.payload.incomingDamage !== undefined
        ? { incomingDamage: cmd.payload.incomingDamage }
        : {}),
      ...(cmd.payload.incomingDamageType !== undefined
        ? { incomingDamageType: cmd.payload.incomingDamageType }
        : {}),
      ...(cmd.payload.deflectCounterstrike !== undefined
        ? { deflectCounterstrike: cmd.payload.deflectCounterstrike }
        : {}),
      ...(cmd.payload.failedSaveDc !== undefined ? { failedSaveDc: cmd.payload.failedSaveDc } : {}),
      ...(cmd.payload.failedSaveAbility !== undefined
        ? { failedSaveAbility: cmd.payload.failedSaveAbility }
        : {}),
      ...(cmd.payload.cunningUseToolOrConsumable !== undefined
        ? { cunningUseToolOrConsumable: cmd.payload.cunningUseToolOrConsumable }
        : {}),
    });

    ctx.setActor(res.actor);
    if (res.targetActor !== undefined) {
      ctx.setActor(res.targetActor);
    }

    if (res.checkOrSaveResult !== null) {
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: `technique:${cmd.payload.techniqueId.toLowerCase()}`,
        category: res.checkOrSaveResult.category,
        result: res.checkOrSaveResult,
      });
    }

    if (!inCombat) {
      ctx.advanceTime(
        10 * TIME_SECONDS.MINUTE,
        `technique_out_of_combat:${cmd.payload.techniqueId.toLowerCase()}`,
      );
    }
  });

  return registry;
}
