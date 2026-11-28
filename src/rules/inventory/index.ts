import {
  type AbilityScores,
  type ArmorWeightClass,
  EQUIPMENT_SLOTS,
  type EquipmentSlot,
  type EquippedItems,
  type InventoryItem,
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

export function isItemEnchantmentActive(
  item: InventoryItem,
  attunedItemIds: readonly string[],
): boolean {
  if (item.requiresAttunement === true) {
    return attunedItemIds.includes(item.instanceId);
  }
  return true;
}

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
  readonly attunedItemIds?: readonly string[];
  readonly unarmoredFormula: UnarmoredDefenseFormula;
  readonly naturalBaseAc: number | null;
  readonly conditionAcModifier: number;
}

export function computeArmorClass(input: ComputeArmorClassInput): number {
  const dexMod = calculateAbilityModifier(input.effectiveAttributes.DEX);
  const attunedIds = input.attunedItemIds ?? [];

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

function makeWeaponChassis(
  def: Pick<
    InventoryItem,
    | 'templateId'
    | 'nameKey'
    | 'loadPerBatch'
    | 'weaponCategory'
    | 'weaponProperties'
    | 'weaponMastery'
    | 'weaponDamageSides'
    | 'weaponDamageCount'
    | 'weaponDamageType'
    | 'isFinesseWeapon'
  > & { readonly weaponVersatileDamageSides?: 6 | 8 | 10 | 12 | null },
): Omit<InventoryItem, 'instanceId'> {
  return {
    templateId: def.templateId,
    nameKey: def.nameKey,
    rarityTier: 'BASE',
    materialId:
      def.weaponCategory === 'ARCANE_FOCUS_STAFF' ||
      def.templateId === 'SHORTBOW' ||
      def.templateId === 'LONGBOW'
        ? 'ASH_WOOD'
        : 'COMMON_STEEL',
    requiresAttunement: false,
    enchantmentBonuses: null,
    category: 'WEAPON',
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: def.loadPerBatch,
    equipSlot: 'mainHand',
    armorClassBase: null,
    armorWeightClass: null,
    shieldAcBonus: 0,
    weaponCategory: def.weaponCategory ?? null,
    weaponProperties: def.weaponProperties ?? [],
    weaponMastery: def.weaponMastery ?? null,
    weaponDamageSides: def.weaponDamageSides,
    weaponDamageCount: def.weaponDamageCount,
    weaponVersatileDamageSides: def.weaponVersatileDamageSides ?? null,
    weaponDamageType: def.weaponDamageType ?? null,
    isFinesseWeapon: def.isFinesseWeapon,
  };
}

function makeGearChassis(
  def: Pick<
    InventoryItem,
    'templateId' | 'nameKey' | 'category' | 'equipSlot' | 'loadPerBatch' | 'materialId'
  > & {
    readonly quantity?: number;
    readonly unitsPerLoadBatch?: number;
    readonly armorClassBase?: number | null;
    readonly armorWeightClass?: ArmorWeightClass | null;
    readonly shieldAcBonus?: number;
    readonly weaponCategory?: InventoryItem['weaponCategory'];
  },
): Omit<InventoryItem, 'instanceId'> {
  return {
    templateId: def.templateId,
    nameKey: def.nameKey,
    rarityTier: 'BASE',
    materialId: def.materialId ?? null,
    requiresAttunement: false,
    enchantmentBonuses: null,
    category: def.category,
    quantity: def.quantity ?? 1,
    unitsPerLoadBatch: def.unitsPerLoadBatch ?? 1,
    loadPerBatch: def.loadPerBatch,
    equipSlot: def.equipSlot,
    armorClassBase: def.armorClassBase ?? null,
    armorWeightClass: def.armorWeightClass ?? null,
    shieldAcBonus: def.shieldAcBonus ?? 0,
    ...(def.weaponCategory !== undefined ? { weaponCategory: def.weaponCategory } : {}),
    weaponDamageSides: null,
    weaponDamageCount: 0,
    isFinesseWeapon: false,
  };
}

/**
 * Complete chassis catalog (87 base templates):
 * - 27 Approved Weapons (21 base + Javelin, Flail, Morningstar, Trident, Pistol, Musket)
 * - 4 Mystic Focuses/Channelers
 * - 16 Armors (4 Clothing, 3 Light, 5 Medium, 4 Heavy)
 * - 3 Shields
 * - 21 Wearable Gear Chassis (4 Head, 3 Cloak, 3 Hands, 3 Feet, 8 Neck/Amulet/Ring/Accessory)
 * - 16 Tools & Consumables (6 Tools, 10 Consumables)
 */
export const BASE_ITEM_TEMPLATES: Readonly<Record<string, Omit<InventoryItem, 'instanceId'>>> = {
  // === 1. WEAPONS (27) ===
  DAGGER: makeWeaponChassis({
    templateId: 'DAGGER',
    nameKey: 'item.weapon.dagger',
    loadPerBatch: 1,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE', 'THROWN'],
    weaponMastery: 'NICK',
    weaponDamageSides: 4,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  }),
  SICKLE: makeWeaponChassis({
    templateId: 'SICKLE',
    nameKey: 'item.weapon.sickle',
    loadPerBatch: 1,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT'],
    weaponMastery: 'NICK',
    weaponDamageSides: 4,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  HANDAXE: makeWeaponChassis({
    templateId: 'HANDAXE',
    nameKey: 'item.weapon.handaxe',
    loadPerBatch: 1,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['LIGHT', 'THROWN'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  JAVELIN: makeWeaponChassis({
    templateId: 'JAVELIN',
    nameKey: 'item.weapon.javelin',
    loadPerBatch: 1,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['THROWN'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  MACE: makeWeaponChassis({
    templateId: 'MACE',
    nameKey: 'item.weapon.mace',
    loadPerBatch: 2,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: [],
    weaponMastery: 'SAP',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  }),
  SPEAR: makeWeaponChassis({
    templateId: 'SPEAR',
    nameKey: 'item.weapon.spear',
    loadPerBatch: 2,
    weaponCategory: 'SIMPLE_MELEE',
    weaponProperties: ['VERSATILE', 'THROWN'],
    weaponMastery: 'SAP',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 8,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  QUARTERSTAFF: makeWeaponChassis({
    templateId: 'QUARTERSTAFF',
    nameKey: 'item.weapon.quarterstaff',
    loadPerBatch: 2,
    weaponCategory: 'ARCANE_FOCUS_STAFF',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 8,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  }),
  SHORTBOW: makeWeaponChassis({
    templateId: 'SHORTBOW',
    nameKey: 'item.weapon.shortbow',
    loadPerBatch: 2,
    weaponCategory: 'SIMPLE_RANGED',
    weaponProperties: ['RANGED', 'TWO_HANDED'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  LIGHT_CROSSBOW: makeWeaponChassis({
    templateId: 'LIGHT_CROSSBOW',
    nameKey: 'item.weapon.light_crossbow',
    loadPerBatch: 2,
    weaponCategory: 'SIMPLE_RANGED',
    weaponProperties: ['RANGED', 'TWO_HANDED', 'LOADING'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  SHORTSWORD: makeWeaponChassis({
    templateId: 'SHORTSWORD',
    nameKey: 'item.weapon.shortsword',
    loadPerBatch: 1,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  }),
  SCIMITAR: makeWeaponChassis({
    templateId: 'SCIMITAR',
    nameKey: 'item.weapon.scimitar',
    loadPerBatch: 1,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['LIGHT', 'FINESSE'],
    weaponMastery: 'NICK',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: true,
  }),
  RAPIER: makeWeaponChassis({
    templateId: 'RAPIER',
    nameKey: 'item.weapon.rapier',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['FINESSE'],
    weaponMastery: 'VEX',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: true,
  }),
  LONGSWORD: makeWeaponChassis({
    templateId: 'LONGSWORD',
    nameKey: 'item.weapon.longsword',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'SAP',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  BATTLEAXE: makeWeaponChassis({
    templateId: 'BATTLEAXE',
    nameKey: 'item.weapon.battleaxe',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  WARHAMMER: makeWeaponChassis({
    templateId: 'WARHAMMER',
    nameKey: 'item.weapon.warhammer',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE'],
    weaponMastery: 'PUSH',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  }),
  FLAIL: makeWeaponChassis({
    templateId: 'FLAIL',
    nameKey: 'item.weapon.flail',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: [],
    weaponMastery: 'SAP',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  }),
  MORNINGSTAR: makeWeaponChassis({
    templateId: 'MORNINGSTAR',
    nameKey: 'item.weapon.morningstar',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: [],
    weaponMastery: 'SAP',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  TRIDENT: makeWeaponChassis({
    templateId: 'TRIDENT',
    nameKey: 'item.weapon.trident',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['VERSATILE', 'THROWN'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponVersatileDamageSides: 10,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  GREATAXE: makeWeaponChassis({
    templateId: 'GREATAXE',
    nameKey: 'item.weapon.greataxe',
    loadPerBatch: 4,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'CLEAVE',
    weaponDamageSides: 12,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  GREATSWORD: makeWeaponChassis({
    templateId: 'GREATSWORD',
    nameKey: 'item.weapon.greatsword',
    loadPerBatch: 4,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'GRAZE',
    weaponDamageSides: 6,
    weaponDamageCount: 2,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  HALBERD: makeWeaponChassis({
    templateId: 'HALBERD',
    nameKey: 'item.weapon.halberd',
    loadPerBatch: 4,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED', 'REACH'],
    weaponMastery: 'CLEAVE',
    weaponDamageSides: 10,
    weaponDamageCount: 1,
    weaponDamageType: 'SLASHING',
    isFinesseWeapon: false,
  }),
  MAUL: makeWeaponChassis({
    templateId: 'MAUL',
    nameKey: 'item.weapon.maul',
    loadPerBatch: 4,
    weaponCategory: 'MARTIAL_MELEE',
    weaponProperties: ['HEAVY', 'TWO_HANDED'],
    weaponMastery: 'TOPPLE',
    weaponDamageSides: 6,
    weaponDamageCount: 2,
    weaponDamageType: 'BLUDGEONING',
    isFinesseWeapon: false,
  }),
  HAND_CROSSBOW: makeWeaponChassis({
    templateId: 'HAND_CROSSBOW',
    nameKey: 'item.weapon.hand_crossbow',
    loadPerBatch: 1,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['LIGHT', 'RANGED', 'LOADING'],
    weaponMastery: 'VEX',
    weaponDamageSides: 6,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  LONGBOW: makeWeaponChassis({
    templateId: 'LONGBOW',
    nameKey: 'item.weapon.longbow',
    loadPerBatch: 2,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['HEAVY', 'RANGED', 'TWO_HANDED'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 8,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  HEAVY_CROSSBOW: makeWeaponChassis({
    templateId: 'HEAVY_CROSSBOW',
    nameKey: 'item.weapon.heavy_crossbow',
    loadPerBatch: 3,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['HEAVY', 'RANGED', 'TWO_HANDED', 'LOADING'],
    weaponMastery: 'PUSH',
    weaponDamageSides: 10,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  PISTOL: makeWeaponChassis({
    templateId: 'PISTOL',
    nameKey: 'item.weapon.pistol',
    loadPerBatch: 1,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['RANGED', 'LOADING', 'FIREARM'],
    weaponMastery: 'VEX',
    weaponDamageSides: 10,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),
  MUSKET: makeWeaponChassis({
    templateId: 'MUSKET',
    nameKey: 'item.weapon.musket',
    loadPerBatch: 3,
    weaponCategory: 'MARTIAL_RANGED',
    weaponProperties: ['RANGED', 'TWO_HANDED', 'LOADING', 'FIREARM'],
    weaponMastery: 'SLOW',
    weaponDamageSides: 12,
    weaponDamageCount: 1,
    weaponDamageType: 'PIERCING',
    isFinesseWeapon: false,
  }),

  // === 2. MYSTIC FOCUSES / CHANNELERS (4) ===
  ARCANE_ORB: makeGearChassis({
    templateId: 'ARCANE_ORB',
    nameKey: 'item.focus.arcane_orb',
    category: 'FOCUS',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'CRYSTAL_GLASS',
    weaponCategory: 'ARCANE_FOCUS_STAFF',
  }),
  GRIMOIRE_FOCUS: makeGearChassis({
    templateId: 'GRIMOIRE_FOCUS',
    nameKey: 'item.focus.grimoire',
    category: 'FOCUS',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
    weaponCategory: 'ARCANE_FOCUS_STAFF',
  }),
  RELIQUARY_SYMBOL: makeGearChassis({
    templateId: 'RELIQUARY_SYMBOL',
    nameKey: 'item.focus.reliquary_symbol',
    category: 'FOCUS',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'BRONZE',
    weaponCategory: 'ARCANE_FOCUS_STAFF',
  }),
  TOTEMIC_FETISH: makeGearChassis({
    templateId: 'TOTEMIC_FETISH',
    nameKey: 'item.focus.totemic_fetish',
    category: 'FOCUS',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'ASH_WOOD',
    weaponCategory: 'ARCANE_FOCUS_STAFF',
  }),

  // === 3. ARMOR CHASSIS (15) ===
  CLOTH_ROBES: makeGearChassis({
    templateId: 'CLOTH_ROBES',
    nameKey: 'item.armor.cloth_robes',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
    armorClassBase: 0,
    armorWeightClass: 'CLOTHING',
  }),
  RITUAL_VESTMENTS: makeGearChassis({
    templateId: 'RITUAL_VESTMENTS',
    nameKey: 'item.armor.ritual_vestments',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
    armorClassBase: 0,
    armorWeightClass: 'CLOTHING',
  }),
  DISCIPLINE_GARB: makeGearChassis({
    templateId: 'DISCIPLINE_GARB',
    nameKey: 'item.armor.discipline_garb',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
    armorClassBase: 0,
    armorWeightClass: 'CLOTHING',
  }),
  WARDED_ROBES: makeGearChassis({
    templateId: 'WARDED_ROBES',
    nameKey: 'item.armor.warded_robes',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 1,
    materialId: 'UMBRAL_SILK',
    armorClassBase: 1,
    armorWeightClass: 'CLOTHING',
  }),
  PADDED_ARMOR: makeGearChassis({
    templateId: 'PADDED_ARMOR',
    nameKey: 'item.armor.padded',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 2,
    materialId: 'LINEN_CLOTH',
    armorClassBase: 11,
    armorWeightClass: 'LIGHT',
  }),
  LEATHER_ARMOR: makeGearChassis({
    templateId: 'LEATHER_ARMOR',
    nameKey: 'item.armor.leather',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 2,
    materialId: 'CURED_LEATHER',
    armorClassBase: 11,
    armorWeightClass: 'LIGHT',
  }),
  STUDDED_LEATHER: makeGearChassis({
    templateId: 'STUDDED_LEATHER',
    nameKey: 'item.armor.studded_leather',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 2,
    materialId: 'CURED_LEATHER',
    armorClassBase: 12,
    armorWeightClass: 'LIGHT',
  }),
  HIDE_ARMOR: makeGearChassis({
    templateId: 'HIDE_ARMOR',
    nameKey: 'item.armor.hide',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 3,
    materialId: 'CURED_LEATHER',
    armorClassBase: 12,
    armorWeightClass: 'MEDIUM',
  }),
  CHAIN_SHIRT: makeGearChassis({
    templateId: 'CHAIN_SHIRT',
    nameKey: 'item.armor.chain_shirt',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 3,
    materialId: 'COMMON_STEEL',
    armorClassBase: 13,
    armorWeightClass: 'MEDIUM',
  }),
  SCALE_MAIL: makeGearChassis({
    templateId: 'SCALE_MAIL',
    nameKey: 'item.armor.scale_mail',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 3,
    materialId: 'COMMON_STEEL',
    armorClassBase: 14,
    armorWeightClass: 'MEDIUM',
  }),
  BREASTPLATE: makeGearChassis({
    templateId: 'BREASTPLATE',
    nameKey: 'item.armor.breastplate',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 3,
    materialId: 'COMMON_STEEL',
    armorClassBase: 14,
    armorWeightClass: 'MEDIUM',
  }),
  HALF_PLATE: makeGearChassis({
    templateId: 'HALF_PLATE',
    nameKey: 'item.armor.half_plate',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 4,
    materialId: 'COMMON_STEEL',
    armorClassBase: 15,
    armorWeightClass: 'MEDIUM',
  }),
  RING_MAIL: makeGearChassis({
    templateId: 'RING_MAIL',
    nameKey: 'item.armor.ring_mail',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 4,
    materialId: 'IRON',
    armorClassBase: 14,
    armorWeightClass: 'HEAVY',
  }),
  CHAINMAIL: makeGearChassis({
    templateId: 'CHAINMAIL',
    nameKey: 'item.armor.chainmail',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 5,
    materialId: 'COMMON_STEEL',
    armorClassBase: 16,
    armorWeightClass: 'HEAVY',
  }),
  SPLINT_ARMOR: makeGearChassis({
    templateId: 'SPLINT_ARMOR',
    nameKey: 'item.armor.splint',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 5,
    materialId: 'COMMON_STEEL',
    armorClassBase: 17,
    armorWeightClass: 'HEAVY',
  }),
  FULL_PLATE: makeGearChassis({
    templateId: 'FULL_PLATE',
    nameKey: 'item.armor.full_plate',
    category: 'ARMOR',
    equipSlot: 'armor',
    loadPerBatch: 6,
    materialId: 'COMMON_STEEL',
    armorClassBase: 18,
    armorWeightClass: 'HEAVY',
  }),

  // === 4. SHIELDS (3) ===
  BUCKLER_SHIELD: makeGearChassis({
    templateId: 'BUCKLER_SHIELD',
    nameKey: 'item.shield.buckler',
    category: 'SHIELD',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'COMMON_STEEL',
    shieldAcBonus: 1,
  }),
  WOODEN_SHIELD: makeGearChassis({
    templateId: 'WOODEN_SHIELD',
    nameKey: 'item.shield.wooden',
    category: 'SHIELD',
    equipSlot: 'offHand',
    loadPerBatch: 2,
    materialId: 'ASH_WOOD',
    shieldAcBonus: 2,
  }),
  TOWER_SHIELD: makeGearChassis({
    templateId: 'TOWER_SHIELD',
    nameKey: 'item.shield.tower',
    category: 'SHIELD',
    equipSlot: 'offHand',
    loadPerBatch: 4,
    materialId: 'COMMON_STEEL',
    shieldAcBonus: 3,
  }),

  // === 5. HEAD / HELM (4) ===
  SCOUT_HOOD: makeGearChassis({
    templateId: 'SCOUT_HOOD',
    nameKey: 'item.head.scout_hood',
    category: 'HELM',
    equipSlot: 'head',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  ARCANE_CIRCLET: makeGearChassis({
    templateId: 'ARCANE_CIRCLET',
    nameKey: 'item.head.arcane_circlet',
    category: 'HELM',
    equipSlot: 'head',
    loadPerBatch: 1,
    materialId: 'BRONZE',
  }),
  IRON_COIF: makeGearChassis({
    templateId: 'IRON_COIF',
    nameKey: 'item.head.iron_coif',
    category: 'HELM',
    equipSlot: 'head',
    loadPerBatch: 1,
    materialId: 'IRON',
  }),
  GREAT_HELM: makeGearChassis({
    templateId: 'GREAT_HELM',
    nameKey: 'item.head.great_helm',
    category: 'HELM',
    equipSlot: 'head',
    loadPerBatch: 2,
    materialId: 'COMMON_STEEL',
  }),

  // === 6. CLOAKS (3) ===
  TRAVELER_CLOAK: makeGearChassis({
    templateId: 'TRAVELER_CLOAK',
    nameKey: 'item.cloak.traveler',
    category: 'CLOAK',
    equipSlot: 'cloak',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
  }),
  SHADOW_MANTLE: makeGearChassis({
    templateId: 'SHADOW_MANTLE',
    nameKey: 'item.cloak.shadow_mantle',
    category: 'CLOAK',
    equipSlot: 'cloak',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
  }),
  ORDER_CAPE: makeGearChassis({
    templateId: 'ORDER_CAPE',
    nameKey: 'item.cloak.order_cape',
    category: 'CLOAK',
    equipSlot: 'cloak',
    loadPerBatch: 1,
    materialId: 'LINEN_CLOTH',
  }),

  // === 7. GLOVES / HANDS (3) ===
  DEFT_GLOVES: makeGearChassis({
    templateId: 'DEFT_GLOVES',
    nameKey: 'item.hands.deft_gloves',
    category: 'GLOVES',
    equipSlot: 'hands',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  COMBAT_BRACERS: makeGearChassis({
    templateId: 'COMBAT_BRACERS',
    nameKey: 'item.hands.combat_bracers',
    category: 'GLOVES',
    equipSlot: 'hands',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  STEEL_GAUNTLETS: makeGearChassis({
    templateId: 'STEEL_GAUNTLETS',
    nameKey: 'item.hands.steel_gauntlets',
    category: 'GLOVES',
    equipSlot: 'hands',
    loadPerBatch: 1,
    materialId: 'COMMON_STEEL',
  }),

  // === 8. BOOTS / FEET (3) ===
  SILENT_BOOTS: makeGearChassis({
    templateId: 'SILENT_BOOTS',
    nameKey: 'item.feet.silent_boots',
    category: 'BOOTS',
    equipSlot: 'feet',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  MARCHING_BOOTS: makeGearChassis({
    templateId: 'MARCHING_BOOTS',
    nameKey: 'item.feet.marching_boots',
    category: 'BOOTS',
    equipSlot: 'feet',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  ARMORED_GREAVES: makeGearChassis({
    templateId: 'ARMORED_GREAVES',
    nameKey: 'item.feet.armored_greaves',
    category: 'BOOTS',
    equipSlot: 'feet',
    loadPerBatch: 2,
    materialId: 'COMMON_STEEL',
  }),

  // === 9. NECKLACES, AMULETS, RINGS & ACCESSORIES (8) ===
  CHAIN_NECKLACE: makeGearChassis({
    templateId: 'CHAIN_NECKLACE',
    nameKey: 'item.neck.chain_necklace',
    category: 'NECKLACE',
    equipSlot: 'neck',
    loadPerBatch: 0,
    unitsPerLoadBatch: 10,
    materialId: 'BRONZE',
  }),
  RUNIC_TORC: makeGearChassis({
    templateId: 'RUNIC_TORC',
    nameKey: 'item.neck.runic_torc',
    category: 'NECKLACE',
    equipSlot: 'neck',
    loadPerBatch: 1,
    materialId: 'IRON',
  }),
  WARDING_AMULET: makeGearChassis({
    templateId: 'WARDING_AMULET',
    nameKey: 'item.amulet.warding',
    category: 'AMULET',
    equipSlot: 'amulet',
    loadPerBatch: 0,
    unitsPerLoadBatch: 5,
    materialId: 'BRONZE',
  }),
  RITUAL_TALISMAN: makeGearChassis({
    templateId: 'RITUAL_TALISMAN',
    nameKey: 'item.amulet.ritual_talisman',
    category: 'AMULET',
    equipSlot: 'amulet',
    loadPerBatch: 0,
    unitsPerLoadBatch: 5,
    materialId: 'ASH_WOOD',
  }),
  SIGNET_RING: makeGearChassis({
    templateId: 'SIGNET_RING',
    nameKey: 'item.ring.signet',
    category: 'RING',
    equipSlot: 'ring1',
    loadPerBatch: 0,
    unitsPerLoadBatch: 10,
    materialId: 'BRONZE',
  }),
  GEMMED_BAND: makeGearChassis({
    templateId: 'GEMMED_BAND',
    nameKey: 'item.ring.gemmed_band',
    category: 'RING',
    equipSlot: 'ring1',
    loadPerBatch: 0,
    unitsPerLoadBatch: 10,
    materialId: 'CRYSTAL_GLASS',
  }),
  UTILITY_BELT: makeGearChassis({
    templateId: 'UTILITY_BELT',
    nameKey: 'item.accessory.utility_belt',
    category: 'ACCESSORY',
    equipSlot: 'accessory',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  COMPONENT_POUCH: makeGearChassis({
    templateId: 'COMPONENT_POUCH',
    nameKey: 'item.accessory.component_pouch',
    category: 'ACCESSORY',
    equipSlot: 'accessory',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),

  // === 10. TOOLS & ADVENTURING GEAR (6) ===
  THIEVES_TOOLS: makeGearChassis({
    templateId: 'THIEVES_TOOLS',
    nameKey: 'item.tool.thieves_tools',
    category: 'TOOL',
    equipSlot: 'accessory',
    loadPerBatch: 1,
    materialId: 'COMMON_STEEL',
  }),
  HEALER_HERBAL_KIT: makeGearChassis({
    templateId: 'HEALER_HERBAL_KIT',
    nameKey: 'item.tool.healer_herbal_kit',
    category: 'TOOL',
    equipSlot: 'accessory',
    loadPerBatch: 1,
    materialId: 'CURED_LEATHER',
  }),
  ALCHEMIST_POISON_KIT: makeGearChassis({
    templateId: 'ALCHEMIST_POISON_KIT',
    nameKey: 'item.tool.alchemist_poison_kit',
    category: 'TOOL',
    equipSlot: 'accessory',
    loadPerBatch: 2,
    materialId: 'CRYSTAL_GLASS',
  }),
  CLIMBING_RIG: makeGearChassis({
    templateId: 'CLIMBING_RIG',
    nameKey: 'item.tool.climbing_rig',
    category: 'TOOL',
    equipSlot: null,
    loadPerBatch: 2,
    materialId: 'IRON',
  }),
  LANTERN: makeGearChassis({
    templateId: 'LANTERN',
    nameKey: 'item.tool.lantern',
    category: 'TOOL',
    equipSlot: 'offHand',
    loadPerBatch: 1,
    materialId: 'BRONZE',
  }),
  TORCH: makeGearChassis({
    templateId: 'TORCH',
    nameKey: 'item.tool.torch',
    category: 'TOOL',
    equipSlot: 'offHand',
    quantity: 3,
    unitsPerLoadBatch: 3,
    loadPerBatch: 1,
    materialId: 'ASH_WOOD',
  }),

  // === 11. CONSUMABLES (10) ===
  RATIONS: makeGearChassis({
    templateId: 'RATIONS',
    nameKey: 'item.consumable.rations',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 5,
    unitsPerLoadBatch: 5,
    loadPerBatch: 1,
  }),
  WATERSKIN: makeGearChassis({
    templateId: 'WATERSKIN',
    nameKey: 'item.consumable.waterskin',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 1,
    loadPerBatch: 1,
  }),
  HEALING_TONIC: makeGearChassis({
    templateId: 'HEALING_TONIC',
    nameKey: 'item.consumable.healing_tonic',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 2,
    loadPerBatch: 1,
  }),
  MANA_ETHER: makeGearChassis({
    templateId: 'MANA_ETHER',
    nameKey: 'item.consumable.mana_ether',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 2,
    loadPerBatch: 1,
  }),
  SMELLING_SALTS: makeGearChassis({
    templateId: 'SMELLING_SALTS',
    nameKey: 'item.consumable.smelling_salts',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 3,
    loadPerBatch: 1,
  }),
  BANDAGES: makeGearChassis({
    templateId: 'BANDAGES',
    nameKey: 'item.consumable.bandages',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 3,
    unitsPerLoadBatch: 3,
    loadPerBatch: 1,
  }),
  ANTITOXIN_VIAL: makeGearChassis({
    templateId: 'ANTITOXIN_VIAL',
    nameKey: 'item.consumable.antitoxin_vial',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 3,
    loadPerBatch: 1,
  }),
  DISEASE_SALVE: makeGearChassis({
    templateId: 'DISEASE_SALVE',
    nameKey: 'item.consumable.disease_salve',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 2,
    loadPerBatch: 1,
  }),
  ELEMENTAL_BLADE_OIL: makeGearChassis({
    templateId: 'ELEMENTAL_BLADE_OIL',
    nameKey: 'item.consumable.elemental_blade_oil',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 1,
    unitsPerLoadBatch: 3,
    loadPerBatch: 1,
  }),
  AMMUNITION_PACK: makeGearChassis({
    templateId: 'AMMUNITION_PACK',
    nameKey: 'item.consumable.ammunition_pack',
    category: 'CONSUMABLE',
    equipSlot: null,
    quantity: 20,
    unitsPerLoadBatch: 20,
    loadPerBatch: 1,
  }),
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
