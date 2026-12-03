import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';
import type {
  EquipmentSlot,
  EquippedItems,
  InventoryItem,
  ItemMaterialId,
} from '../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';

export const AMBIDEXTROUS_DUAL_WEAPON_CLASSES: readonly ClassId[] = [
  'WARRIOR',
  'ROGUE',
  'BARBARIAN',
  'MONK',
  'RANGER',
  'BARD',
  'SHAMAN',
] as const;

export const DRUID_FORBIDDEN_FORGED_METALS: readonly ItemMaterialId[] = [
  'IRON',
  'COMMON_STEEL',
  'DEEPFORGE_STEEL',
] as const;

export const WARLOCK_SIMPLE_BLADED_WEAPONS = ['DAGGER', 'SICKLE', 'HANDAXE', 'SPEAR'] as const;

export function createEmptyEquipment(): EquippedItems {
  return {
    mainHand: null,
    offHand: null,
    armor: null,
    cloak: null,
    feet: null,
    head: null,
    hands: null,
    neck: null,
    ring1: null,
    ring2: null,
    amulet: null,
    accessory: null,
  };
}

export function isItemEnchantmentActive(
  item: InventoryItem,
  attunedItemIds: readonly string[],
): boolean {
  if (item.requiresAttunement === true) {
    return attunedItemIds.includes(item.instanceId);
  }
  return true;
}

export function canEquipInSlot(item: InventoryItem, slot: EquipmentSlot): boolean {
  if (item.equipSlot === null) {
    return false;
  }
  if (item.equipSlot === slot) {
    return true;
  }
  if (
    (item.category === 'WEAPON' || item.category === 'FOCUS') &&
    (slot === 'mainHand' || slot === 'offHand')
  ) {
    const props = item.weaponProperties ?? [];
    if (slot === 'offHand' && props.includes('TWO_HANDED')) {
      return false;
    }
    return true;
  }
  if (item.category === 'RING' && (slot === 'ring1' || slot === 'ring2')) {
    return true;
  }
  return false;
}

export function resolveValidatedEquippedItems(input: {
  readonly classId: ClassId;
  readonly inventory: readonly InventoryItem[];
  readonly currentEquipment: EquippedItems;
  readonly item: InventoryItem;
  readonly slot: EquipmentSlot;
}): EquippedItems {
  const { classId, inventory, currentEquipment, item, slot } = input;
  if (!canEquipInSlot(item, slot)) {
    throw new CommandRejectedError(
      'INVALID_EQUIPMENT_SLOT',
      `error.inventory.invalid_slot:${slot}`,
    );
  }

  if (
    classId === 'DRUID' &&
    (item.category === 'ARMOR' || item.category === 'SHIELD') &&
    item.materialId !== null &&
    item.materialId !== undefined &&
    DRUID_FORBIDDEN_FORGED_METALS.includes(item.materialId)
  ) {
    throw new CommandRejectedError('INVALID_EQUIPMENT_SLOT', 'error.druid.organic_armor_taboo');
  }

  if (
    classId === 'PALADIN' &&
    item.category === 'FOCUS' &&
    (item.templateId === 'ARCANE_ORB' ||
      item.templateId === 'GRIMOIRE_FOCUS' ||
      item.templateId === 'BARDIC_INSTRUMENT')
  ) {
    throw new CommandRejectedError(
      'INVALID_EQUIPMENT_SLOT',
      'error.paladin.forbidden_arcane_focus',
    );
  }

  if (
    classId === 'BARD' &&
    item.category === 'FOCUS' &&
    (item.templateId === 'ARCANE_ORB' ||
      item.templateId === 'GRIMOIRE_FOCUS' ||
      item.templateId === 'RELIQUARY_SYMBOL')
  ) {
    throw new CommandRejectedError(
      'INVALID_EQUIPMENT_SLOT',
      'error.bard.forbidden_non_musical_focus',
    );
  }

  const byId = new Map<string, InventoryItem>();
  for (const inv of inventory) {
    byId.set(inv.instanceId, inv);
  }

  const itemIsTwoHanded = (item.weaponProperties ?? []).includes('TWO_HANDED');
  let nextEquipment: EquippedItems = {
    ...currentEquipment,
    [slot]: item.instanceId,
    ...(slot === 'mainHand' && itemIsTwoHanded ? { offHand: null } : {}),
  };

  if (slot === 'offHand') {
    const mainItem = nextEquipment.mainHand !== null ? byId.get(nextEquipment.mainHand) : undefined;
    if (mainItem !== undefined && (mainItem.weaponProperties ?? []).includes('TWO_HANDED')) {
      throw new CommandRejectedError(
        'INVALID_EQUIPMENT_SLOT',
        'error.equipment.main_hand_is_two_handed',
      );
    }
  }

  if (slot === 'mainHand' || slot === 'offHand') {
    const otherSlot: 'mainHand' | 'offHand' = slot === 'mainHand' ? 'offHand' : 'mainHand';
    const otherId = nextEquipment[otherSlot];
    const otherItem =
      otherId !== null && otherId !== item.instanceId ? byId.get(otherId) : undefined;

    const isFocusOrStaff = (it: InventoryItem): boolean =>
      it.category === 'FOCUS' || it.weaponCategory === 'ARCANE_FOCUS_STAFF';

    if (otherItem !== undefined) {
      if (isFocusOrStaff(item) && isFocusOrStaff(otherItem)) {
        throw new CommandRejectedError(
          'INVALID_EQUIPMENT_SLOT',
          'error.equipment.cannot_dual_wield_focuses',
        );
      }
      if (
        item.category === 'WEAPON' &&
        otherItem.category === 'WEAPON' &&
        !AMBIDEXTROUS_DUAL_WEAPON_CLASSES.includes(classId)
      ) {
        throw new CommandRejectedError(
          'INVALID_EQUIPMENT_SLOT',
          'error.equipment.class_cannot_dual_wield_weapons',
        );
      }
    }

    if (otherId === item.instanceId) {
      nextEquipment = { ...nextEquipment, [otherSlot]: null };
    }
  }

  return nextEquipment;
}
