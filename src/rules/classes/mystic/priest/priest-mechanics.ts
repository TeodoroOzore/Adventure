import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { calculateAbilityModifier } from '../../../dice/d20-resolution.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function gainPriestFaith(
  actor: ActorState,
  trigger: 'DOGMA_ACT' | 'SAVED_DYING' | 'PURGED_CORRUPTION',
  options?: { readonly inCombat?: boolean },
): ActorState {
  if (actor.classId !== 'PRIEST') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_priest');
  }
  const inCombat = options?.inCombat ?? trigger !== 'DOGMA_ACT';
  if (inCombat) {
    const used = actor.activeClassStates.combatTechniqueUses.priest_faith_gain ?? 0;
    if (used >= 2) {
      return actor;
    }
    const allowedGain = Math.min(1, 2 - used);
    return {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        combatTechniqueUses: {
          ...actor.activeClassStates.combatTechniqueUses,
          priest_faith_gain: used + allowedGain,
        },
      },
      classResources: {
        ...actor.classResources,
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current + allowedGain,
        ),
      },
    };
  }

  const outOfCombatGain = 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + outOfCombatGain,
      ),
    },
  };
}

export function channelPriestDogma(
  actor: ActorState,
  effect: 'SANCTUARY_AEGIS' | 'DOGMA_REBUKE' | 'LIFT_FROM_AGONY',
  options?: {
    readonly faithCost?: number;
    readonly polarity?: 'RADIANT' | 'NECROTIC';
  },
): {
  readonly actor: ActorState;
  readonly damageOrHealBonus: number;
  readonly damageType: DamageType;
} {
  if (actor.classId !== 'PRIEST') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_priest');
  }

  if (effect === 'LIFT_FROM_AGONY') {
    const liftUses = actor.activeClassStates.combatTechniqueUses.PRIEST_LIFT_FROM_AGONY ?? 0;
    if (liftUses >= 2) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.priest.lift_from_agony_combat_limit_reached',
      );
    }
  }

  const defaultBaseCost = effect === 'DOGMA_REBUKE' ? 1 : 2;
  const requestedCost = options?.faithCost ?? defaultBaseCost;
  // Never 0 Faith! At Lv 20 LIFT_FROM_AGONY reduces from 2 to 1 Faith (capped 2/combat).
  const actualCost =
    effect === 'LIFT_FROM_AGONY' && actor.level >= 20 ? 1 : Math.max(1, requestedCost);

  if (actualCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FAITH');
  }

  const damageType: DamageType = options?.polarity ?? 'RADIANT';
  const wisMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.WIS));

  return {
    actor: {
      ...actor,
      activeClassStates:
        effect === 'LIFT_FROM_AGONY'
          ? {
              ...actor.activeClassStates,
              combatTechniqueUses: {
                ...actor.activeClassStates.combatTechniqueUses,
                PRIEST_LIFT_FROM_AGONY:
                  (actor.activeClassStates.combatTechniqueUses.PRIEST_LIFT_FROM_AGONY ?? 0) + 1,
              },
            }
          : actor.activeClassStates,
      classResources: {
        ...actor.classResources,
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - actualCost,
        ),
      },
    },
    damageOrHealBonus: actor.level * 2 + wisMod,
    damageType,
  };
}
