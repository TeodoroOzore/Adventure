import type { AbilityScores } from '../../core/contracts/abilities-and-skills.js';
import {
  type ArmorWeightClass,
  EQUIPMENT_SLOTS,
  type EquippedItems,
  type InventoryItem,
} from '../../core/contracts/combat-and-items.js';
import type { UnarmoredDefenseFormula } from '../classes/class-types.js';
import { calculateAbilityModifier } from '../dice/d20-resolution.js';
import { isItemEnchantmentActive } from './equipment-slots.js';

export const MIN_CARRY_LOAD = 4 as const;
export const BASE_CARRY_LOAD_OFFSET = 6 as const;
export const HEAVY_ARMOR_PERTRECHOS_CARRY_BONUS = 3 as const;

export function calculateItemLoad(item: InventoryItem): number {
  if (item.quantity <= 0 || item.loadPerBatch <= 0) {
    return 0;
  }
  const batches = Math.ceil(item.quantity / Math.max(1, item.unitsPerLoadBatch));
  return batches * item.loadPerBatch;
}

export function calculateTotalInventoryLoad(
  inventory: readonly InventoryItem[],
  options?: {
    readonly equippedArmorId?: string | null;
    readonly ignoreEquippedHeavyArmorPenalty?: boolean;
  },
): number {
  let total = 0;
  for (const item of inventory) {
    let load = calculateItemLoad(item);
    if (
      options?.ignoreEquippedHeavyArmorPenalty === true &&
      options.equippedArmorId === item.instanceId &&
      item.category === 'ARMOR' &&
      item.armorWeightClass === 'HEAVY'
    ) {
      load = Math.max(2, load - 2);
    }
    total += load;
  }
  return total;
}

export function calculateMaxCarryLoad(
  effectiveStrength: number,
  racialCarryBonus: number,
  conditionCarryModifier: number,
  classCarryBonus = 0,
): number {
  return Math.max(
    MIN_CARRY_LOAD,
    BASE_CARRY_LOAD_OFFSET +
      effectiveStrength +
      racialCarryBonus +
      classCarryBonus +
      conditionCarryModifier,
  );
}

export function computeUnarmoredBaseAc(
  effectiveAttributes: AbilityScores,
  unarmoredFormula: UnarmoredDefenseFormula,
  naturalBaseAc: number | null,
  hasEquippedShield = false,
  mageArmorActive = false,
): number {
  const dexMod = calculateAbilityModifier(effectiveAttributes.DEX);
  const conMod = calculateAbilityModifier(effectiveAttributes.CON);
  const wisMod = calculateAbilityModifier(effectiveAttributes.WIS);

  let classUnarmored = 10 + dexMod;
  if (unarmoredFormula === 'BARBARIAN_DEX_CON') {
    classUnarmored = 10 + dexMod + conMod;
  } else if (unarmoredFormula === 'MONK_DEX_WIS' && !hasEquippedShield) {
    classUnarmored = 10 + dexMod + wisMod;
  } else if (unarmoredFormula === 'SORCERER_PRIMORDIAL_13_DEX') {
    classUnarmored = 13 + dexMod;
  }

  const mageArmorAc = mageArmorActive && !hasEquippedShield ? 13 + dexMod : 10 + dexMod;
  const racialUnarmored = naturalBaseAc !== null ? naturalBaseAc + dexMod : 10 + dexMod;
  return Math.max(classUnarmored, mageArmorAc, racialUnarmored);
}

export function isWearingNonProficientEquipment(
  inventory: readonly InventoryItem[],
  equipment: EquippedItems,
  armorProficiencies: readonly ArmorWeightClass[],
  shieldProficiency: boolean,
): boolean {
  const byId = new Map<string, InventoryItem>();
  for (const item of inventory) {
    byId.set(item.instanceId, item);
  }

  const equippedArmor = equipment.armor !== null ? byId.get(equipment.armor) : undefined;
  if (
    equippedArmor !== undefined &&
    equippedArmor.category === 'ARMOR' &&
    equippedArmor.armorWeightClass !== null &&
    !armorProficiencies.includes(equippedArmor.armorWeightClass)
  ) {
    return true;
  }

  const offHandItem = equipment.offHand !== null ? byId.get(equipment.offHand) : undefined;
  if (offHandItem !== undefined && offHandItem.category === 'SHIELD' && !shieldProficiency) {
    return true;
  }

  return false;
}

export interface ComputeArmorClassInput {
  readonly effectiveAttributes: AbilityScores;
  readonly inventory: readonly InventoryItem[];
  readonly equipment: EquippedItems;
  readonly attunedItemIds?: readonly string[];
  readonly unarmoredFormula: UnarmoredDefenseFormula;
  readonly naturalBaseAc: number | null;
  readonly conditionAcModifier: number;
  readonly mageArmorActive?: boolean;
}

export function computeArmorClass(input: ComputeArmorClassInput): number {
  const dexMod = calculateAbilityModifier(input.effectiveAttributes.DEX);
  const attunedIds = input.attunedItemIds ?? [];
  const mageArmorActive = input.mageArmorActive === true;

  const byId = new Map<string, InventoryItem>();
  for (const item of input.inventory) {
    byId.set(item.instanceId, item);
  }

  const equippedArmor =
    input.equipment.armor !== null ? byId.get(input.equipment.armor) : undefined;
  const offHandItem =
    input.equipment.offHand !== null ? byId.get(input.equipment.offHand) : undefined;
  const hasEquippedShield = offHandItem !== undefined && offHandItem.category === 'SHIELD';

  let baseAc: number;
  if (
    equippedArmor !== undefined &&
    equippedArmor.category === 'ARMOR' &&
    equippedArmor.armorClassBase !== null
  ) {
    switch (equippedArmor.armorWeightClass) {
      case 'CLOTHING':
        baseAc =
          computeUnarmoredBaseAc(
            input.effectiveAttributes,
            input.unarmoredFormula,
            input.naturalBaseAc,
            hasEquippedShield,
            mageArmorActive,
          ) + equippedArmor.armorClassBase;
        break;
      case 'LIGHT':
        baseAc = equippedArmor.armorClassBase + dexMod;
        break;
      case 'MEDIUM':
        baseAc = equippedArmor.armorClassBase + Math.min(2, dexMod);
        break;
      case 'HEAVY':
        baseAc = equippedArmor.armorClassBase;
        break;
      default:
        baseAc = equippedArmor.armorClassBase + dexMod;
        break;
    }
  } else {
    baseAc = computeUnarmoredBaseAc(
      input.effectiveAttributes,
      input.unarmoredFormula,
      input.naturalBaseAc,
      hasEquippedShield,
      mageArmorActive,
    );
  }

  const shieldBonus = hasEquippedShield ? offHandItem.shieldAcBonus : 0;

  let equipmentEnchantmentAc = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const instId = input.equipment[slot];
    if (instId === null) {
      continue;
    }
    const item = byId.get(instId);
    if (
      item !== undefined &&
      item.enchantmentBonuses !== undefined &&
      item.enchantmentBonuses !== null &&
      isItemEnchantmentActive(item, attunedIds)
    ) {
      equipmentEnchantmentAc += item.enchantmentBonuses.armorClassBonus;
    }
  }

  return Math.max(1, baseAc + shieldBonus + equipmentEnchantmentAc + input.conditionAcModifier);
}
