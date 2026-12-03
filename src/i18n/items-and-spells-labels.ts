import type {
  SpellAcquisitionMode,
  SpellAreaPattern,
  SpellCastingTime,
  SpellRangeMode,
  SpellTradition,
} from '../core/contracts/ancestries-and-classes.js';
import type {
  ArmorWeightClass,
  EquipmentSlot,
  InventoryItem,
  ItemCategory,
  ItemMaterialId,
  ItemRarityTier,
  WeaponCategory,
  WeaponProperty,
} from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { getDamageTypeLabel } from './character-labels.js';
import esItemsDictionary from './es/items.json' with { type: 'json' };
import esSpellsDictionary from './es/spells.json' with { type: 'json' };

const FALLBACK_LOCALE: SupportedLocale = 'es';

export function getItemCategoryLabel(
  category: ItemCategory,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.itemCategories[category];
  }
}

export function getEquipmentSlotLabel(
  slot: EquipmentSlot,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.equipmentSlots[slot];
  }
}

export function getArmorWeightClassLabel(
  weightClass: ArmorWeightClass,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.armorWeightClasses[weightClass];
  }
}

export function getWeaponCategoryLabel(
  category: WeaponCategory,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.weaponCategories[category];
  }
}

export function getWeaponPropertyLabel(
  property: WeaponProperty,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.weaponProperties[property];
  }
}

export function getItemRarityLabel(
  tier: ItemRarityTier,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.rarityTiers[tier];
  }
}

export function getItemMaterialLabel(
  materialId: ItemMaterialId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.materials[materialId];
  }
}

export function getItemTemplateName(
  nameKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const templates = esItemsDictionary.templates as Readonly<Record<string, string>>;
      return templates[nameKey] ?? nameKey;
    }
  }
}

export function formatInventoryItemDisplayName(
  item: InventoryItem,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const baseName = getItemTemplateName(item.nameKey, locale);
      if (item.customProperNameKey !== undefined && item.customProperNameKey !== null) {
        const epicDict = esItemsDictionary.epicNames as Readonly<Record<string, string>>;
        const legendDict = esItemsDictionary.legendaryNames as Readonly<Record<string, string>>;
        const proper =
          legendDict[item.customProperNameKey] ??
          epicDict[item.customProperNameKey] ??
          item.customProperNameKey;
        return `${proper} (${baseName})`;
      }
      const tier = item.rarityTier ?? 'BASE';
      if (tier === 'ADVANCED' && item.materialId !== undefined && item.materialId !== null) {
        return `${baseName} de ${getItemMaterialLabel(item.materialId, locale)}`;
      }
      if (tier === 'MAGIC') {
        const elem =
          item.enchantmentBonuses?.bonusElementalDamageType ??
          item.enchantmentBonuses?.grantedResistance ??
          null;
        if (elem !== null) {
          return `${baseName} de ${getDamageTypeLabel(elem, locale)}`;
        }
        return `${baseName} (${getItemRarityLabel('MAGIC', locale)})`;
      }
      return baseName;
    }
  }
}

export function getLegendaryLoreText(
  loreKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const loreDict = esItemsDictionary.legendaryLore as Readonly<Record<string, string>>;
      return loreDict[loreKey] ?? loreKey;
    }
  }
}

export function getSpellTraditionLabel(
  tradition: SpellTradition,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.traditions[tradition];
  }
}

export function getSpellAcquisitionModeLabel(
  mode: SpellAcquisitionMode,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.acquisitionModes[mode];
  }
}

export function getSpellCastingTimeLabel(
  castingTime: SpellCastingTime,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.castingTimes[castingTime];
  }
}

export function getSpellRangeModeLabel(
  rangeMode: SpellRangeMode,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.rangeModes[rangeMode];
  }
}

export function getSpellAreaPatternLabel(
  areaPattern: SpellAreaPattern,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.areaPatterns[areaPattern];
  }
}

export function getSpellName(nameKey: string, locale: SupportedLocale = FALLBACK_LOCALE): string {
  switch (locale) {
    case 'es': {
      const dict = esSpellsDictionary.names as Readonly<Record<string, string>>;
      return dict[nameKey] ?? nameKey;
    }
  }
}

export function getSpellSummary(
  summaryKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esSpellsDictionary.summaries as Readonly<Record<string, string>>;
      return dict[summaryKey] ?? summaryKey;
    }
  }
}

export function getSpellVariantName(
  variantNameKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esSpellsDictionary.variants as Readonly<Record<string, string>>;
      return dict[variantNameKey] ?? variantNameKey;
    }
  }
}
