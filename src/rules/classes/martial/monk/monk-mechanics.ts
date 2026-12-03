import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { InventoryItem } from '../../../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function meditateMonkVigorToKi(
  actor: ActorState,
  vigorToConvert = 4,
  options?: { readonly inCombat?: boolean },
): ActorState {
  if (actor.classId !== 'MONK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_monk');
  }
  if (!Number.isSafeInteger(vigorToConvert) || vigorToConvert < 2) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.monk.invalid_meditation_cost');
  }

  const inCombat = options?.inCombat ?? true;
  if (inCombat) {
    const usedInCombat = actor.activeClassStates.combatTechniqueUses.MONK_KI_MEDITATION ?? 0;
    if (usedInCombat >= 1) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.monk.meditation_limit_per_combat_reached',
      );
    }
  } else {
    const usedInRestCycle = actor.activeClassStates.restCycleTechniqueUses.MONK_KI_MEDITATION ?? 0;
    if (usedInRestCycle >= 1) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.monk.meditation_limit_per_rest_reached',
      );
    }
  }

  if (actor.classResources.primary.current < vigorToConvert) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }

  const kiGain = Math.max(1, Math.floor(vigorToConvert / 2));

  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      combatTechniqueUses: inCombat
        ? {
            ...actor.activeClassStates.combatTechniqueUses,
            MONK_KI_MEDITATION:
              (actor.activeClassStates.combatTechniqueUses.MONK_KI_MEDITATION ?? 0) + 1,
          }
        : actor.activeClassStates.combatTechniqueUses,
      restCycleTechniqueUses: !inCombat
        ? {
            ...actor.activeClassStates.restCycleTechniqueUses,
            MONK_KI_MEDITATION:
              (actor.activeClassStates.restCycleTechniqueUses.MONK_KI_MEDITATION ?? 0) + 1,
          }
        : actor.activeClassStates.restCycleTechniqueUses,
    },
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - vigorToConvert,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + kiGain,
      ),
    },
  };
}

export function canMonkUseMartialArts(actor: ActorState): boolean {
  if (actor.classId !== 'MONK') {
    return false;
  }
  const byId = new Map<string, InventoryItem>();
  for (const item of actor.inventory) {
    byId.set(item.instanceId, item);
  }
  const armor = actor.equipment.armor !== null ? byId.get(actor.equipment.armor) : undefined;
  if (
    armor !== undefined &&
    armor.category === 'ARMOR' &&
    armor.armorWeightClass !== 'CLOTHING' &&
    armor.armorWeightClass !== null
  ) {
    return false;
  }
  const offHand = actor.equipment.offHand !== null ? byId.get(actor.equipment.offHand) : undefined;
  if (offHand?.category === 'SHIELD') {
    return false;
  }
  return true;
}

export function isMonkMartialWeapon(weapon: InventoryItem): boolean {
  if (weapon.category !== 'WEAPON') {
    return false;
  }
  if (weapon.templateId === 'QUARTERSTAFF') {
    return true;
  }
  const cat = weapon.weaponCategory ?? 'SIMPLE_MELEE';
  if (cat === 'SIMPLE_MELEE' || cat === 'NATURAL') {
    return true;
  }
  const props = weapon.weaponProperties ?? [];
  return cat === 'MARTIAL_MELEE' && props.includes('LIGHT');
}
