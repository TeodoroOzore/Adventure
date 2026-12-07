import type { ActorState } from '../../core/contracts/actor-state.js';
import type { InventoryItem } from '../../core/contracts/combat-and-items.js';
import type {
  CombatActionCategory,
  CombatEncounterState,
} from '../../core/contracts/combat-encounter.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { removeConditionById } from '../../rules/actor/actor-types.js';
import { healActor } from '../../rules/actor/actor-vitality-and-saves.js';
import { clampPoolToAvailable } from '../../rules/classes/dual-resource-pools.js';
import { rollDicePool } from '../../rules/dice/d20-resolution.js';
import type { CombatActionOutcome } from './combat-action-resolvers.js';
import { isActorIncapacitated, updateParticipantInEncounter } from './combat-state.js';

export function getCombatConsumableActionCategory(
  templateId: string,
  targetingSelf: boolean,
): CombatActionCategory {
  switch (templateId) {
    case 'HEALING_TONIC':
    case 'ANTITOXIN_VIAL':
      return targetingSelf ? 'BONUS_ACTION' : 'MAIN_ACTION';
    case 'MANA_ETHER':
    case 'ELEMENTAL_BLADE_OIL':
      return 'BONUS_ACTION';
    case 'BANDAGES':
    case 'SMELLING_SALTS':
    case 'DISEASE_SALVE':
      return 'MAIN_ACTION';
    default:
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.combat.item_not_usable_in_combat:${templateId}`,
      );
  }
}

function consumeOneInventoryUnit(
  inventory: readonly InventoryItem[],
  itemInstanceId: string,
): readonly InventoryItem[] {
  const next: InventoryItem[] = [];
  for (const item of inventory) {
    if (item.instanceId !== itemInstanceId) {
      next.push(item);
      continue;
    }
    if (item.quantity > 1) {
      next.push({ ...item, quantity: item.quantity - 1 });
    }
  }
  return next;
}

export function resolveCombatUseItem(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  itemInstanceId: string,
  targetActorId: string | null,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }

  const item = actor.inventory.find((i) => i.instanceId === itemInstanceId);
  if (item === undefined) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', `error.item.not_found:${itemInstanceId}`);
  }
  if (item.category !== 'CONSUMABLE') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.combat.item_not_consumable:${item.templateId}`,
    );
  }

  const resolvedTargetId = targetActorId ?? actorId;
  const target = actors[resolvedTargetId];
  if (target === undefined) {
    throw new CommandRejectedError(
      'ACTOR_NOT_FOUND',
      `error.combat.actor_missing:${resolvedTargetId}`,
    );
  }

  const targetingSelf = resolvedTargetId === actorId;
  const requiredCategory = getCombatConsumableActionCategory(item.templateId, targetingSelf);

  if (requiredCategory === 'MAIN_ACTION' && pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }
  if (requiredCategory === 'BONUS_ACTION' && pActor.turnEconomy.bonusActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
  }

  let workingActor: ActorState = {
    ...actor,
    inventory: consumeOneInventoryUnit(actor.inventory, item.instanceId),
  };
  let workingTarget: ActorState = targetingSelf ? workingActor : target;
  let healingDone = 0;

  switch (item.templateId) {
    case 'HEALING_TONIC': {
      const roll = rollDicePool(rng, { sides: 4, count: 2 });
      const amount = roll.total + 2;
      workingTarget = healActor(workingTarget, amount);
      healingDone = amount;
      break;
    }
    case 'MANA_ETHER': {
      const primaryIsMana = workingTarget.classResources.primary.id === 'MANA';
      const secondaryIsMana = workingTarget.classResources.secondary.id === 'MANA';
      if (primaryIsMana) {
        workingTarget = {
          ...workingTarget,
          classResources: {
            ...workingTarget.classResources,
            primary: clampPoolToAvailable(
              workingTarget.classResources.primary,
              workingTarget.classResources.primary.current + 4,
            ),
          },
        };
      } else if (secondaryIsMana) {
        workingTarget = {
          ...workingTarget,
          classResources: {
            ...workingTarget.classResources,
            secondary: clampPoolToAvailable(
              workingTarget.classResources.secondary,
              workingTarget.classResources.secondary.current + 4,
            ),
          },
        };
      }
      break;
    }
    case 'BANDAGES': {
      workingTarget = {
        ...workingTarget,
        conditions: removeConditionById(workingTarget.conditions, 'BLEEDING'),
      };
      if (workingTarget.vitality.lifeState === 'AGONY') {
        workingTarget = {
          ...workingTarget,
          conditions: removeConditionById(workingTarget.conditions, 'AGONY'),
          vitality: {
            ...workingTarget.vitality,
            lifeState: 'STABILIZED',
            deathSaves: { successes: 0, failures: 0 },
          },
        };
      } else if (workingTarget.vitality.lifeState === 'ALIVE') {
        const roll = rollDicePool(rng, { sides: 4, count: 1 });
        workingTarget = healActor(workingTarget, roll.total);
        healingDone = roll.total;
      }
      break;
    }
    case 'ANTITOXIN_VIAL': {
      workingTarget = {
        ...workingTarget,
        conditions: removeConditionById(workingTarget.conditions, 'POISONED'),
      };
      break;
    }
    case 'SMELLING_SALTS': {
      let conds = removeConditionById(workingTarget.conditions, 'STUNNED');
      conds = removeConditionById(conds, 'FRIGHTENED');
      conds = removeConditionById(conds, 'SHAKEN');
      workingTarget = { ...workingTarget, conditions: conds };
      break;
    }
    case 'ELEMENTAL_BLADE_OIL': {
      workingTarget = {
        ...workingTarget,
        activeClassStates: {
          ...workingTarget.activeClassStates,
          imbuedElement: 'FIRE',
        },
      };
      break;
    }
    case 'DISEASE_SALVE': {
      workingTarget = {
        ...workingTarget,
        conditions: workingTarget.conditions.filter((c) => c.category !== 'DISEASE'),
      };
      break;
    }
    default:
      break;
  }

  if (targetingSelf) {
    workingActor = workingTarget;
  }

  const nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: requiredCategory === 'MAIN_ACTION' ? true : p.turnEconomy.mainActionUsed,
      bonusActionUsed: requiredCategory === 'BONUS_ACTION' ? true : p.turnEconomy.bonusActionUsed,
    },
  }));

  const updatedActors: Record<string, ActorState> = { [actorId]: workingActor };
  if (!targetingSelf) {
    updatedActors[resolvedTargetId] = workingTarget;
  }

  return {
    encounter: nextEncounter,
    updatedActors,
    checkResults: [],
    damageDealt: 0,
    healingDone,
    detailKey: `combat.action.use_item:${item.templateId}`,
  };
}
