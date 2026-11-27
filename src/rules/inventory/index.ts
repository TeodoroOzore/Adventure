import type {
  AbilityScores,
  ArmorWeightClass,
  EquipmentSlot,
  EquippedItems,
  InventoryItem,
} from '../../core/index.js';
import type { UnarmoredDefenseFormula } from '../classes/index.js';
import { calculateAbilityModifier } from '../dice/index.js';

export const MIN_CARRY_LOAD = 4 as const;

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

/**
 * Computes exact integer Load consumed by an item stack:
 * ceil(quantity / unitsPerLoadBatch) * loadPerBatch.
 */
export function calculateItemLoad(item: InventoryItem): number {
  if (item.quantity <= 0 || item.loadPerBatch <= 0) {
    return 0;
  }
  const batches = Math.ceil(item.quantity / Math.max(1, item.unitsPerLoadBatch));
  return batches * item.loadPerBatch;
}

export function calculateTotalInventoryLoad(inventory: readonly InventoryItem[]): number {
  let total = 0;
  for (const item of inventory) {
    total += calculateItemLoad(item);
  }
  return total;
}

export function calculateMaxCarryLoad(
  effectiveStrength: number,
  racialCarryBonus: number,
  conditionCarryModifier: number,
): number {
  return Math.max(MIN_CARRY_LOAD, effectiveStrength + racialCarryBonus + conditionCarryModifier);
}

/**
 * Computes unarmored base AC shared by bare characters and characters wearing CLOTHING:
 * - Standard: 10 + DEX
 * - Barbarian: 10 + DEX + CON (compatible with shields)
 * - Monk: 10 + DEX + WIS (only when not carrying a shield; falls back to 10 + DEX with shield)
 * - Natural armor (e.g. Saurian scales 13 + DEX): takes the highest between class and racial unarmored AC.
 */
export function computeUnarmoredBaseAc(
  effectiveAttributes: AbilityScores,
  unarmoredFormula: UnarmoredDefenseFormula,
  naturalBaseAc: number | null,
  hasEquippedShield = false,
): number {
  const dexMod = calculateAbilityModifier(effectiveAttributes.DEX);
  const conMod = calculateAbilityModifier(effectiveAttributes.CON);
  const wisMod = calculateAbilityModifier(effectiveAttributes.WIS);

  let classUnarmored = 10 + dexMod;
  if (unarmoredFormula === 'BARBARIAN_DEX_CON') {
    classUnarmored = 10 + dexMod + conMod;
  } else if (unarmoredFormula === 'MONK_DEX_WIS' && !hasEquippedShield) {
    classUnarmored = 10 + dexMod + wisMod;
  }

  const racialUnarmored = naturalBaseAc !== null ? naturalBaseAc + dexMod : 10 + dexMod;
  return Math.max(classUnarmored, racialUnarmored);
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
  readonly unarmoredFormula: UnarmoredDefenseFormula;
  readonly naturalBaseAc: number | null;
  readonly conditionAcModifier: number;
}

export function computeArmorClass(input: ComputeArmorClassInput): number {
  const dexMod = calculateAbilityModifier(input.effectiveAttributes.DEX);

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
    );
  }

  const shieldBonus = hasEquippedShield ? offHandItem.shieldAcBonus : 0;

  return Math.max(1, baseAc + shieldBonus + input.conditionAcModifier);
}

export function canEquipInSlot(item: InventoryItem, slot: EquipmentSlot): boolean {
  if (item.equipSlot === null) {
    return false;
  }
  if (item.equipSlot === slot) {
    return true;
  }
  if (item.category === 'WEAPON' && (slot === 'mainHand' || slot === 'offHand')) {
    return true;
  }
  if (item.category === 'RING' && (slot === 'ring1' || slot === 'ring2')) {
    return true;
  }
  return false;
}

/**
 * Foundational item templates for starting gear, robes/clothing, supplies, and tests.
 */
export const BASE_ITEM_TEMPLATES: Readonly<Record<string, Omit<InventoryItem, 'instanceId'>>> = {
  LONGSWORD: {
    templateId: 'LONGSWORD',
    nameKey: 'item.weapon.longsword',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    isFinesseWeapon: false,
  },
  DAGGER: {
    templateId: 'DAGGER',
    nameKey: 'item.weapon.dagger',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: 4,
    weaponDamageCount: 1,
    isFinesseWeapon: true,
  },
  CLOTH_ROBES: {
    templateId: 'CLOTH_ROBES',
    nameKey: 'item.armor.cloth_robes',
    category: 'ARMOR',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'armor',
    armorClassBase: 0,
    armorWeightClass: 'CLOTHING',
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  WARDED_ROBES: {
    templateId: 'WARDED_ROBES',
    nameKey: 'item.armor.warded_robes',
    category: 'ARMOR',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'armor',
    armorClassBase: 1,
    armorWeightClass: 'CLOTHING',
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  LEATHER_ARMOR: {
    templateId: 'LEATHER_ARMOR',
    nameKey: 'item.armor.leather',
    category: 'ARMOR',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'armor',
    armorClassBase: 11,
    armorWeightClass: 'LIGHT',
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  CHAINMAIL: {
    templateId: 'CHAINMAIL',
    nameKey: 'item.armor.chainmail',
    category: 'ARMOR',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 5,
    equipSlot: 'armor',
    armorClassBase: 16,
    armorWeightClass: 'HEAVY',
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  WOODEN_SHIELD: {
    templateId: 'WOODEN_SHIELD',
    nameKey: 'item.shield.wooden',
    category: 'SHIELD',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'offHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 2,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  SIGNET_RING: {
    templateId: 'SIGNET_RING',
    nameKey: 'item.ring.signet',
    category: 'RING',
    quantity: 1,
    unitsPerLoadBatch: 10,
    loadPerBatch: 0,
    equipSlot: 'ring1',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  RATIONS: {
    templateId: 'RATIONS',
    nameKey: 'item.consumable.rations',
    category: 'CONSUMABLE',
    quantity: 5,
    unitsPerLoadBatch: 5,
    loadPerBatch: 1,
    equipSlot: null,
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  HEALING_TONIC: {
    templateId: 'HEALING_TONIC',
    nameKey: 'item.consumable.healing_tonic',
    category: 'CONSUMABLE',
    quantity: 1,
    unitsPerLoadBatch: 2,
    loadPerBatch: 1,
    equipSlot: null,
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
  THIEVES_TOOLS: {
    templateId: 'THIEVES_TOOLS',
    nameKey: 'item.tool.thieves_tools',
    category: 'TOOL',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'accessory',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  },
} as const;

export function instantiateItemTemplate(
  templateKey: keyof typeof BASE_ITEM_TEMPLATES,
  instanceId: string,
  quantityOverride?: number,
): InventoryItem {
  const tpl = BASE_ITEM_TEMPLATES[templateKey];
  if (tpl === undefined) {
    throw new RangeError(`Unknown item template "${String(templateKey)}".`);
  }
  const cleanId = instanceId.trim();
  if (cleanId.length === 0) {
    throw new RangeError('Item instanceId must be non-empty.');
  }
  const quantity = quantityOverride ?? tpl.quantity;
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError(`Item quantity must be an integer >= 1, got ${quantity}.`);
  }
  return {
    ...tpl,
    instanceId: cleanId,
    quantity,
  };
}
