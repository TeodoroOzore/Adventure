import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import {
  type EquipmentSlot,
  type InventoryItem,
  MAX_ATTUNED_ITEMS,
} from '../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { getClassDefinition } from '../classes/class-registry.js';
import { getCombatBandDistance } from '../damage-and-weapons/combat-positioning.js';
import { hasMasteredWeaponFamily } from '../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { resolveValidatedEquippedItems } from '../inventory/equipment-slots.js';
import { resolveValidatedWeaponMasteries } from './actor-factory-helpers.js';
import { computeActorSheet } from './actor-sheet.js';
import { syncActorMaxResourcesWithEquipment } from './actor-vitality-and-saves.js';

export function assignActorWeaponMasteries(
  actor: ActorState,
  templateIds: readonly string[],
): ActorState {
  const sheet = computeActorSheet(actor);
  const validated = resolveValidatedWeaponMasteries(
    actor.classId,
    sheet.weaponMasterySlots,
    actor.kind,
    templateIds,
  );
  return {
    ...actor,
    weaponMasteries: validated,
  };
}

export function hasActorMasteredWeapon(actor: ActorState, weapon: InventoryItem): boolean {
  const sheet = computeActorSheet(actor);
  const classDef = getClassDefinition(actor.classId);
  return hasMasteredWeaponFamily(
    weapon,
    sheet.activeWeaponMasteries,
    classDef.weaponProficiencyRule,
  );
}

export function retrainActorWeaponMasteryOnLongRest(
  actor: ActorState,
  replaceTemplateId: string,
  withTemplateId: string,
): ActorState {
  if (!actor.weaponMasteries.includes(replaceTemplateId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.weapon_mastery.not_currently_mastered:${replaceTemplateId}`,
    );
  }
  if (replaceTemplateId === withTemplateId) {
    return actor;
  }
  const nextList = actor.weaponMasteries.map((tpl) =>
    tpl === replaceTemplateId ? withTemplateId : tpl,
  );
  return assignActorWeaponMasteries(actor, nextList);
}

export function moveActorCombatPosition(
  actor: ActorState,
  targetPosition: CombatPosition,
  options?: {
    readonly viaFreeSpellReposition?: boolean;
    readonly maxBandsAllowed?: 1 | 2;
    readonly spendFullMainActionWhenSlowed?: boolean;
  },
): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (actor.combatPosition === targetPosition) {
    return actor;
  }

  const dist = getCombatBandDistance(actor.combatPosition, targetPosition);
  const maxAllowed = options?.viaFreeSpellReposition === true ? (options.maxBandsAllowed ?? 1) : 1;
  if (dist > maxAllowed) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.position.too_far_in_single_move:${dist}`,
    );
  }

  if (
    actor.activeClassStates.slowedPositionLock &&
    options?.viaFreeSpellReposition !== true &&
    options?.spendFullMainActionWhenSlowed !== true
  ) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.position.locked_by_slow');
  }

  return {
    ...actor,
    combatPosition: targetPosition,
    activeClassStates: {
      ...actor.activeClassStates,
      slowedPositionLock: false,
    },
  };
}

export function equipActorItem(
  actor: ActorState,
  instanceId: string,
  slot: EquipmentSlot,
): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const item = actor.inventory.find((i) => i.instanceId === instanceId);
  if (item === undefined) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', `error.inventory.missing:${instanceId}`);
  }
  const nextEquipment = resolveValidatedEquippedItems({
    classId: actor.classId,
    inventory: actor.inventory,
    currentEquipment: actor.equipment,
    item,
    slot,
  });
  return syncActorMaxResourcesWithEquipment({
    ...actor,
    equipment: nextEquipment,
  });
}

export function attuneActorToItem(actor: ActorState, instanceId: string): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const item = actor.inventory.find((i) => i.instanceId === instanceId);
  if (item === undefined) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', `error.inventory.missing:${instanceId}`);
  }
  if (item.requiresAttunement !== true) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.not_required:${instanceId}`,
    );
  }
  if (actor.attunedItemIds.includes(instanceId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.already_attuned:${instanceId}`,
    );
  }
  if (actor.attunedItemIds.length >= MAX_ATTUNED_ITEMS) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.max_slots_reached:${MAX_ATTUNED_ITEMS}`,
    );
  }

  return syncActorMaxResourcesWithEquipment({
    ...actor,
    attunedItemIds: [...actor.attunedItemIds, instanceId],
  });
}

export function unattuneActorFromItem(actor: ActorState, instanceId: string): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (!actor.attunedItemIds.includes(instanceId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.not_attuned:${instanceId}`,
    );
  }
  return syncActorMaxResourcesWithEquipment({
    ...actor,
    attunedItemIds: actor.attunedItemIds.filter((id) => id !== instanceId),
  });
}
