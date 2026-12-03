import type {
  DamageType,
  InventoryItem,
  ItemEnchantmentBonuses,
  ItemMaterialId,
  ItemRarityTier,
} from '../../core/contracts/combat-and-items.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { instantiateItemTemplate } from '../inventory/item-catalog.js';

export const BASE_MATERIALS: readonly ItemMaterialId[] = [
  'IRON',
  'COMMON_STEEL',
  'ASH_WOOD',
  'CURED_LEATHER',
  'LINEN_CLOTH',
  'BRONZE',
  'CRYSTAL_GLASS',
] as const;

export const RARE_ADVANCED_MATERIALS: readonly ItemMaterialId[] = [
  'DEEPFORGE_STEEL',
  'ALCHEMICAL_SILVER',
  'COLD_IRON',
  'PRIMAL_BONE',
  'HARDENED_SCALE',
  'UMBRAL_SILK',
  'LUNAR_STEEL',
] as const;

export const ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES: readonly DamageType[] = [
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

export const EPIC_NAME_KEYS = [
  'epic_name.frost_whisper',
  'epic_name.ember_verdict',
  'epic_name.umbral_fang',
  'epic_name.storm_bastion',
  'epic_name.ashen_oath',
  'epic_name.void_echo',
  'epic_name.crimson_vesper',
  'epic_name.iron_requiem',
  'epic_name.pale_omen',
  'epic_name.thunder_warden',
  'epic_name.venom_thorn',
  'epic_name.twilight_aegis',
] as const;

export const LEGENDARY_NAMING_CATALOG = [
  {
    nameKey: 'legendary_name.broken_watcher_blade',
    loreKey: 'legendary_lore.broken_watcher',
  },
  {
    nameKey: 'legendary_name.crown_of_the_sunken_citadel',
    loreKey: 'legendary_lore.sunken_citadel',
  },
  {
    nameKey: 'legendary_name.heart_of_the_first_winter',
    loreKey: 'legendary_lore.first_winter',
  },
  {
    nameKey: 'legendary_name.shroud_of_silent_ash',
    loreKey: 'legendary_lore.silent_ash',
  },
  {
    nameKey: 'legendary_name.scepter_of_the_hollow_star',
    loreKey: 'legendary_lore.hollow_star',
  },
  {
    nameKey: 'legendary_name.bulwark_of_the_drowned_vow',
    loreKey: 'legendary_lore.drowned_vow',
  },
  {
    nameKey: 'legendary_name.fang_of_the_howling_pass',
    loreKey: 'legendary_lore.howling_pass',
  },
  {
    nameKey: 'legendary_name.codex_of_the_ashen_eclipse',
    loreKey: 'legendary_lore.ashen_eclipse',
  },
] as const;

const CONDITION_ON_HIT_BY_ELEMENT: Partial<Record<DamageType, string>> = {
  FIRE: 'BURNED',
  COLD: 'FROZEN',
  LIGHTNING: 'ELECTROCUTED',
  THUNDER: 'PRONE',
  POISON: 'POISONED',
  PSYCHIC: 'SHAKEN',
  NECROTIC: 'BLEEDING',
};

export interface EvolveEquipmentInput {
  readonly templateId: string;
  readonly instanceId: string;
  readonly targetTier: ItemRarityTier;
  readonly rng: RngCursor;
  readonly existingWorldUniqueKeys?: ReadonlySet<string>;
  readonly explicitUniqueKey?: string;
}

function emptyBonuses(): ItemEnchantmentBonuses {
  return {
    attackAndDamageBonus: 0,
    armorClassBonus: 0,
    spellDcBonus: 0,
    bonusElementalDamageType: null,
    bonusElementalDamageSides: null,
    grantedResistance: null,
    bonusVigorMax: 0,
    bonusManaMax: 0,
    onHitConditionId: null,
  };
}

function isArcaneFocusOrStaff(item: InventoryItem): boolean {
  return item.category === 'FOCUS' || item.weaponCategory === 'ARCANE_FOCUS_STAFF';
}

function isOffensiveChassis(item: InventoryItem): boolean {
  return (
    item.category === 'WEAPON' || item.category === 'FOCUS' || item.templateId === 'COMBAT_BRACERS'
  );
}

function isWeaponOrUnarmedBracer(item: InventoryItem): boolean {
  return item.category === 'WEAPON' || item.templateId === 'COMBAT_BRACERS';
}

/**
 * Generates or evolves any equippable item chassis into one of the 5 tiers:
 * 1. BASE: Common materials, base stats, no attunement.
 * 2. ADVANCED: Rare non-magical materials (+1 non-magical craft bonus), no attunement.
 * 3. MAGIC: Magical properties tied to the 10 elemental/mystic damage types, no attunement.
 * 4. EPIC: Named advanced magic item with potent multi-bonuses, requires Attunement (1h, max 3).
 * 5. LEGENDARY: One-of-a-kind world artifact with lore background & peak power, requires Attunement.
 */
export function generateEvolvedEquipment(input: EvolveEquipmentInput): InventoryItem {
  const baseItem = instantiateItemTemplate(input.templateId, input.instanceId);
  if (baseItem.equipSlot === null) {
    throw new RangeError(
      `Non-equippable item "${input.templateId}" cannot be evolved through equipment tiers.`,
    );
  }

  const { rng, targetTier } = input;

  if (targetTier === 'BASE') {
    const material = baseItem.materialId ?? rng.pickOne(BASE_MATERIALS);
    return {
      ...baseItem,
      rarityTier: 'BASE',
      materialId: material,
      requiresAttunement: false,
      enchantmentBonuses: null,
    };
  }

  const rareMaterial = rng.pickOne(RARE_ADVANCED_MATERIALS);

  if (targetTier === 'ADVANCED') {
    const isOff = isOffensiveChassis(baseItem);
    const isOffStrike = isWeaponOrUnarmedBracer(baseItem);
    const isFocusStaff = isArcaneFocusOrStaff(baseItem);
    const bonuses: ItemEnchantmentBonuses = {
      ...emptyBonuses(),
      attackAndDamageBonus: isOffStrike ? 1 : 0,
      spellDcBonus: isFocusStaff ? 1 : 0,
      armorClassBonus:
        !isOff && (baseItem.category === 'ARMOR' || baseItem.category === 'SHIELD') ? 1 : 0,
      bonusVigorMax: 0,
    };
    const loadReduction = rareMaterial === 'LUNAR_STEEL' || rareMaterial === 'UMBRAL_SILK' ? 1 : 0;

    return {
      ...baseItem,
      rarityTier: 'ADVANCED',
      materialId: rareMaterial,
      requiresAttunement: false,
      loadPerBatch: Math.max(0, baseItem.loadPerBatch - loadReduction),
      enchantmentBonuses: bonuses,
    };
  }

  const chosenElement = rng.pickOne(ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES);

  if (targetTier === 'MAGIC') {
    const isOff = isOffensiveChassis(baseItem);
    const isOffStrike = isWeaponOrUnarmedBracer(baseItem);
    const isFocusStaff = isArcaneFocusOrStaff(baseItem);
    const bonuses: ItemEnchantmentBonuses = {
      ...emptyBonuses(),
      attackAndDamageBonus: isOffStrike ? 1 : 0,
      spellDcBonus: isFocusStaff ? 1 : 0,
      bonusElementalDamageType: isOffStrike ? chosenElement : null,
      bonusElementalDamageSides: isOffStrike ? 4 : null,
      armorClassBonus:
        !isOff && (baseItem.category === 'ARMOR' || baseItem.category === 'SHIELD') ? 1 : 0,
      grantedResistance: !isOff ? chosenElement : null,
      bonusVigorMax:
        baseItem.category === 'ARMOR' ||
        baseItem.category === 'AMULET' ||
        baseItem.category === 'ACCESSORY'
          ? 1
          : 0,
      bonusManaMax: isFocusStaff || baseItem.category === 'RING' ? 3 : 0,
    };

    return {
      ...baseItem,
      rarityTier: 'MAGIC',
      materialId: rareMaterial,
      requiresAttunement: false,
      enchantmentBonuses: bonuses,
    };
  }

  if (targetTier === 'EPIC') {
    const epicNameKey = rng.pickOne(EPIC_NAME_KEYS);
    const isOff = isOffensiveChassis(baseItem);
    const isOffStrike = isWeaponOrUnarmedBracer(baseItem);
    const isFocusStaff = isArcaneFocusOrStaff(baseItem);
    const bonuses: ItemEnchantmentBonuses = {
      ...emptyBonuses(),
      attackAndDamageBonus: isOffStrike ? 2 : 0,
      spellDcBonus: isFocusStaff ? 2 : 0,
      bonusElementalDamageType: isOffStrike ? chosenElement : null,
      bonusElementalDamageSides: isOffStrike ? 6 : null,
      onHitConditionId: isOffStrike ? (CONDITION_ON_HIT_BY_ELEMENT[chosenElement] ?? null) : null,
      armorClassBonus: !isOff ? 2 : 0,
      grantedResistance: !isOff ? chosenElement : null,
      bonusVigorMax: !isOff ? 2 : 0,
      bonusManaMax: isFocusStaff || !isOff ? 5 : 0,
    };

    return {
      ...baseItem,
      rarityTier: 'EPIC',
      materialId: rareMaterial,
      customProperNameKey: epicNameKey,
      requiresAttunement: true,
      enchantmentBonuses: bonuses,
    };
  }

  // LEGENDARY: Strictly unique existence per world seed, lore-bound, peak power, requires Attunement
  const legendLore = rng.pickOne(LEGENDARY_NAMING_CATALOG);
  const uniqueKey =
    input.explicitUniqueKey ?? `legendary:${input.templateId}:${legendLore.nameKey}`;

  if (input.existingWorldUniqueKeys?.has(uniqueKey)) {
    throw new RangeError(
      `Legendary artifact "${uniqueKey}" already exists in this world seed and cannot be duplicated.`,
    );
  }

  const isOff = isOffensiveChassis(baseItem);
  const isOffStrike = isWeaponOrUnarmedBracer(baseItem);
  const isFocusStaff = isArcaneFocusOrStaff(baseItem);
  const legendaryBonuses: ItemEnchantmentBonuses = {
    attackAndDamageBonus: isOffStrike ? 3 : 0,
    spellDcBonus: isFocusStaff ? 3 : 1,
    bonusElementalDamageType: isOffStrike ? chosenElement : null,
    bonusElementalDamageSides: isOffStrike ? 8 : null,
    onHitConditionId: isOffStrike ? (CONDITION_ON_HIT_BY_ELEMENT[chosenElement] ?? 'SHAKEN') : null,
    armorClassBonus: !isOff ? 3 : 1,
    grantedResistance: chosenElement,
    bonusVigorMax: 4,
    bonusManaMax: 8,
  };

  return {
    ...baseItem,
    rarityTier: 'LEGENDARY',
    materialId: rareMaterial,
    customProperNameKey: legendLore.nameKey,
    loreHistoryKey: legendLore.loreKey,
    uniqueWorldKey: uniqueKey,
    requiresAttunement: true,
    enchantmentBonuses: legendaryBonuses,
  };
}
