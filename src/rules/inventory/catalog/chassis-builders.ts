import type {
  ArmorWeightClass,
  FocusSubtype,
  InventoryItem,
} from '../../../core/contracts/combat-and-items.js';

export function makeWeaponChassis(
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

export function makeGearChassis(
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
    readonly focusSubtype?: FocusSubtype | null;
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
    ...(def.focusSubtype !== undefined ? { focusSubtype: def.focusSubtype } : {}),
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
