import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function triggerWarriorAdrenaline(
  actor: ActorState,
  trigger: 'HIT' | 'DAMAGED' | 'CRITICAL_HIT' | 'BELOW_HALF_HP' | 'TACTICAL_ASSESSMENT',
): ActorState {
  if (actor.classId !== 'WARRIOR') {
    return actor;
  }
  const gain = trigger === 'CRITICAL_HIT' || trigger === 'BELOW_HALF_HP' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + gain,
      ),
    },
  };
}

export function applyWarriorSteelSurvivorTurnStart(actor: ActorState): ActorState {
  if (
    actor.classId !== 'WARRIOR' ||
    actor.level < 18 ||
    actor.vitality.lifeState !== 'ALIVE' ||
    actor.vitality.hpCurrent <= 0
  ) {
    return actor;
  }
  const sheet = computeActorSheet(actor);
  if (actor.vitality.hpCurrent >= Math.ceil(sheet.maxHp / 2)) {
    return actor;
  }
  const grant = Math.max(1, 5 + sheet.abilityModifiers.CON);
  return {
    ...actor,
    vitality: {
      ...actor.vitality,
      tempHp: Math.max(actor.vitality.tempHp, grant),
    },
  };
}
