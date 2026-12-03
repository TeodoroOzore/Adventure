import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function gainBarbarianFury(
  actor: ActorState,
  trigger: 'DEALT_HIT' | 'RECKLESS_OR_CRITICAL_HIT' | 'TOOK_DAMAGE' | 'BELOW_HALF_HP',
): ActorState {
  if (actor.classId !== 'BARBARIAN') {
    return actor;
  }
  const delta =
    trigger === 'BELOW_HALF_HP'
      ? 3
      : trigger === 'TOOK_DAMAGE' || trigger === 'RECKLESS_OR_CRITICAL_HIT'
        ? 2
        : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + delta,
      ),
    },
  };
}

export function calculateBarbarianEnterFuryVigorCost(level: number): number {
  if (level >= 20) {
    return 0;
  }
  if (level >= 16) {
    return 5;
  }
  if (level >= 9) {
    return 4;
  }
  return 3;
}

export function activateBarbarianFuryState(actor: ActorState): ActorState {
  if (actor.classId !== 'BARBARIAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_barbarian');
  }
  const equippedArmorId = actor.equipment.armor;
  if (equippedArmorId !== null) {
    const equippedArmor = actor.inventory.find((i) => i.instanceId === equippedArmorId);
    if (equippedArmor?.armorWeightClass === 'HEAVY') {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.barbarian.fury_blocked_by_heavy_armor',
      );
    }
  }

  const vigorCost = calculateBarbarianEnterFuryVigorCost(actor.level);
  if (actor.classResources.primary.current < vigorCost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }

  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - vigorCost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      furyActive: true,
    },
  };
}
