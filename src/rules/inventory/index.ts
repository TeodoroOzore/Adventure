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
 * Complete foundational catalog of 5.5e-mastery weapons, armors, shields, accessories, and supplies.
 */
export const BASE_ITEM_TEMPLATES: Readonly<Record<string, Omit<InventoryItem, 'instanceId'>>> = {
  // Simple Melee & Focus Weapons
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
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE', 'THROWN'],
    weaponMastery: 'NICK',
    weaponDamageSides: 4,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  },
  SICKLE: {
    templateId: 'SICKLE',
    nameKey: 'item.weapon.sickle',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT'],
    weaponMastery: 'NICK',
    weaponDamageSides: 4,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  HANDAXE: {
    templateId: 'HANDAXE',
    nameKey: 'item.weapon.handaxe',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT', 'THROWN'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  MACE: {
    templateId: 'MACE',
    nameKey: 'item.weapon.mace',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: [],
    weaponMastery: 'SAP',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  },
  SPEAR: {
    templateId: 'SPEAR',
    nameKey: 'item.weapon.spear',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['VERSATILE', 'THROWN'],
    weaponMastery: 'SAP',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 8,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },
  QUARTERSTAFF: {
    templateId: 'QUARTERSTAFF',
    nameKey: 'item.weapon.quarterstaff',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'ARCANE_FOCUS_STAFF',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 8,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  },

  // Simple Ranged Weapons
  SHORTBOW: {
    templateId: 'SHORTBOW',
    nameKey: 'item.weapon.shortbow',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_RANGED',
    weaponProperties: ['RANGED', 'TWO_HANDED'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },
  LIGHT_CROSSBOW: {
    templateId: 'LIGHT_CROSSBOW',
    nameKey: 'item.weapon.light_crossbow',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'SIMPLE_RANGED',
    weaponProperties: ['RANGED', 'TWO_HANDED'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },

  // Martial Melee Weapons
  SHORTSWORD: {
    templateId: 'SHORTSWORD',
    nameKey: 'item.weapon.shortsword',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  },
  SCIMITAR: {
    templateId: 'SCIMITAR',
    nameKey: 'item.weapon.scimitar',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE'],
    weaponMastery: 'NICK',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: true,
  },
  RAPIER: {
    templateId: 'RAPIER',
    nameKey: 'item.weapon.rapier',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['FINESSE'],
    weaponMastery: 'VEX',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  },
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
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'SAP',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  BATTLEAXE: {
    templateId: 'BATTLEAXE',
    nameKey: 'item.weapon.battleaxe',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  WARHAMMER: {
    templateId: 'WARHAMMER',
    nameKey: 'item.weapon.warhammer',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'PUSH',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  },
  GREATAXE: {
    templateId: 'GREATAXE',
    nameKey: 'item.weapon.greataxe',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 4,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'CLEAVE',
    weaponDamageSides: 12,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  GREATSWORD: {
    templateId: 'GREATSWORD',
    nameKey: 'item.weapon.greatsword',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 4,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'GRAZE',
    weaponDamageSides: 6,
    weaponDamageCount: 2,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  HALBERD: {
    templateId: 'HALBERD',
    nameKey: 'item.weapon.halberd',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 4,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED', 'REACH'],
    weaponMastery: 'CLEAVE',
    weaponDamageSides: 10,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  },
  MAUL: {
    templateId: 'MAUL',
    nameKey: 'item.weapon.maul',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 4,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 6,
    weaponDamageCount: 2,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  },

  // Martial Ranged Weapons
  HAND_CROSSBOW: {
    templateId: 'HAND_CROSSBOW',
    nameKey: 'item.weapon.hand_crossbow',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['LIGHT', 'RANGED'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },
  LONGBOW: {
    templateId: 'LONGBOW',
    nameKey: 'item.weapon.longbow',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 2,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['HEAVY', 'RANGED', 'TWO_HANDED'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },
  HEAVY_CROSSBOW: {
    templateId: 'HEAVY_CROSSBOW',
    nameKey: 'item.weapon.heavy_crossbow',
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 3,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['HEAVY', 'RANGED', 'TWO_HANDED'],
    weaponMastery: 'PUSH',
    weaponDamageSides: 10,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  },

  // Clothing, Armors, Shields, Accessories, and Consumables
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
  SCALE_MAIL: {
    templateId: 'SCALE_MAIL',
    nameKey: 'item.armor.scale_mail',
    category: 'ARMOR',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 3,
    equipSlot: 'armor',
    armorClassBase: 14,
    armorWeightClass: 'MEDIUM',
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
