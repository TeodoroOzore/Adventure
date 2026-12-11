/**
 * Core contracts for the 13 damage types, weapons, masteries, equipment slots, and inventory items.
 */

export const DAMAGE_TYPES = [
  'SLASHING',
  'PIERCING',
  'BLUDGEONING',
  'FIRE',
  'COLD',
  'LIGHTNING',
  'THUNDER',
  'POISON',
  'ACID',
  'NECROTIC',
  'RADIANT',
  'PSYCHIC',
  'ARCANE',
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const PHYSICAL_DAMAGE_TYPES: readonly DamageType[] = [
  'SLASHING',
  'PIERCING',
  'BLUDGEONING',
] as const;

export const WEAPON_CATEGORIES = [
  'SIMPLE_MELEE',
  'SIMPLE_RANGED',
  'MARTIAL_MELEE',
  'MARTIAL_RANGED',
  'ARCANE_FOCUS_STAFF',
  'NATURAL',
] as const;
export type WeaponCategory = (typeof WEAPON_CATEGORIES)[number];

export const WEAPON_PROPERTIES = [
  'LIGHT',
  'FINESSE',
  'HEAVY',
  'TWO_HANDED',
  'VERSATILE',
  'REACH',
  'THROWN',
  'RANGED',
  'LOADING',
  'FIREARM',
] as const;
export type WeaponProperty = (typeof WEAPON_PROPERTIES)[number];

export const WEAPON_MASTERIES = [
  'CLEAVE',
  'GRAZE',
  'NICK',
  'PUSH',
  'SAP',
  'SLOW',
  'TOPPLE',
  'VEX',
] as const;
export type WeaponMasteryId = (typeof WEAPON_MASTERIES)[number];

export const ITEM_CATEGORIES = [
  'WEAPON',
  'FOCUS',
  'ARMOR',
  'BOOTS',
  'HELM',
  'GLOVES',
  'NECKLACE',
  'RING',
  'AMULET',
  'ACCESSORY',
  'CLOAK',
  'SHIELD',
  'CONSUMABLE',
  'TOOL',
  'TREASURE',
  'QUEST_ITEM',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const FOCUS_SUBTYPES = ['ARCANE', 'RELIQUARY', 'TOTEMIC', 'BARDIC_INSTRUMENT'] as const;
export type FocusSubtype = (typeof FOCUS_SUBTYPES)[number];

export const ITEM_RARITY_TIERS = ['BASE', 'ADVANCED', 'MAGIC', 'EPIC', 'LEGENDARY'] as const;
export type ItemRarityTier = (typeof ITEM_RARITY_TIERS)[number];

export const ITEM_MATERIAL_IDS = [
  'IRON',
  'COMMON_STEEL',
  'ASH_WOOD',
  'CURED_LEATHER',
  'LINEN_CLOTH',
  'BRONZE',
  'CRYSTAL_GLASS',
  'DEEPFORGE_STEEL',
  'ALCHEMICAL_SILVER',
  'COLD_IRON',
  'PRIMAL_BONE',
  'HARDENED_SCALE',
  'UMBRAL_SILK',
  'LUNAR_STEEL',
] as const;
export type ItemMaterialId = (typeof ITEM_MATERIAL_IDS)[number];

export const ARMOR_WEIGHT_CLASSES = ['CLOTHING', 'LIGHT', 'MEDIUM', 'HEAVY'] as const;
export type ArmorWeightClass = (typeof ARMOR_WEIGHT_CLASSES)[number];

export const EQUIPMENT_SLOTS = [
  'mainHand',
  'offHand',
  'armor',
  'cloak',
  'feet',
  'head',
  'accessory',
  'hands',
  'neck',
  'ring1',
  'ring2',
  'amulet',
] as const;
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export const MAX_ATTUNED_ITEMS = 3 as const;

export interface ItemEnchantmentBonuses {
  readonly attackAndDamageBonus: number;
  readonly armorClassBonus: number;
  readonly spellDcBonus: number;
  readonly bonusElementalDamageType: DamageType | null;
  readonly bonusElementalDamageSides: 4 | 6 | 8 | null;
  readonly grantedResistance: DamageType | null;
  readonly bonusVigorMax: number;
  readonly bonusManaMax: number;
  readonly onHitConditionId: string | null;
}

export interface InventoryItem {
  readonly instanceId: string;
  readonly templateId: string;
  readonly nameKey: string;
  readonly customProperNameKey?: string | null;
  readonly loreHistoryKey?: string | null;
  readonly uniqueWorldKey?: string | null;
  readonly rarityTier?: ItemRarityTier;
  readonly materialId?: ItemMaterialId | null;
  readonly requiresAttunement?: boolean;
  readonly enchantmentBonuses?: ItemEnchantmentBonuses | null;
  readonly category: ItemCategory;
  readonly focusSubtype?: FocusSubtype | null;
  readonly quantity: number;
  readonly unitsPerLoadBatch: number;
  readonly loadPerBatch: number;
  readonly equipSlot: EquipmentSlot | null;
  readonly armorClassBase: number | null;
  readonly armorWeightClass: ArmorWeightClass | null;
  readonly shieldAcBonus: number;
  readonly weaponCategory?: WeaponCategory | null;
  readonly weaponProperties?: readonly WeaponProperty[];
  readonly weaponMastery?: WeaponMasteryId | null;
  readonly weaponDamageSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly weaponDamageCount: number;
  readonly weaponVersatileDamageSides?: 6 | 8 | 10 | 12 | null;
  readonly weaponDamageType?: DamageType | null;
  readonly isFinesseWeapon: boolean;
}

export type EquippedItems = Readonly<Record<EquipmentSlot, string | null>>;
