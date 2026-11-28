import type {
  AbilityId,
  ArmorWeightClass,
  CalendarSnapshot,
  ClassId,
  ClassResourceId,
  CombatPosition,
  D20CheckResult,
  DamageType,
  EquipmentSlot,
  FallenHeroMemorial,
  InventoryItem,
  ItemCategory,
  ItemMaterialId,
  ItemRarityTier,
  LifeState,
  RaceCategoryId,
  RaceId,
  RollOutcome,
  SkillId,
  SpellAcquisitionMode,
  SpellAreaPattern,
  SpellCastingTime,
  SpellRangeMode,
  SpellTradition,
  SupportedLocale,
  WeaponCategory,
  WeaponMasteryId,
  WeaponProperty,
} from '../core/index.js';
import esCharacterDictionary from './es/character.json' with { type: 'json' };
import esItemsDictionary from './es/items.json' with { type: 'json' };
import esSpellsDictionary from './es/spells.json' with { type: 'json' };
import esSystemDictionary from './es/system.json' with { type: 'json' };

/**
 * Internationalization and generative grammar layer boundary.
 * Resolves neutral Spanish strings today while preserving multi-language extensibility.
 */
export const DEFAULT_LOCALE: SupportedLocale = 'es';

function padTwoDigits(value: number): string {
  return value.toString().padStart(2, '0');
}

export function getBootstrapMessage(locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es':
      return `${esSystemDictionary.appTitle}: ${esSystemDictionary.bootstrapReady}`;
  }
}

export function formatRollOutcome(
  outcome: RollOutcome,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSystemDictionary.diceOutcome[outcome];
  }
}

export function formatD20CheckBreakdown(
  check: D20CheckResult,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const labels = esSystemDictionary.diceLabels;
      const modeText =
        check.rollMode === 'NORMAL'
          ? ''
          : `, ${labels.discarded} ${check.discardedRoll ?? 0} | ${esSystemDictionary.rollMode[check.rollMode]}`;
      const modSign =
        check.modifiersTotal === 0
          ? ''
          : check.modifiersTotal > 0
            ? ` + ${check.modifiersTotal}`
            : ` - ${Math.abs(check.modifiersTotal)}`;
      const outcomeLabel = formatRollOutcome(check.outcome, locale);
      return `[${labels.checkPrefix}: d20(${check.naturalRoll}${modeText})${modSign} = ${check.total} ${labels.vsTarget} ${check.targetDcOrAc} -> ${outcomeLabel}]`;
    }
  }
}

export function formatCalendarSnapshot(
  calendar: CalendarSnapshot,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const cal = esSystemDictionary.calendar;
      const seasonName = cal.seasons[calendar.season];
      const phaseName = cal.dayPhases[calendar.dayPhase];
      const hh = padTwoDigits(calendar.hour);
      const mm = padTwoDigits(calendar.minute);
      const ss = padTwoDigits(calendar.second);
      return `${cal.year} ${calendar.year}, ${seasonName}, ${cal.day} ${calendar.dayOfSeason} - ${hh}:${mm}:${ss} (${phaseName})`;
    }
  }
}

export function getAbilityLabel(
  ability: AbilityId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.abilities[ability];
  }
}

export function getSkillLabel(skill: SkillId, locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.skills[skill];
  }
}

export function getDamageTypeLabel(
  damageType: DamageType,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.damageTypes[damageType];
  }
}

export function getWeaponMasteryLabel(
  masteryId: WeaponMasteryId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.weaponMasteries[masteryId];
  }
}

export function getCombatPositionLabel(
  position: CombatPosition,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.combatPositions[position];
  }
}

export function getClassResourceLabel(
  resourceId: ClassResourceId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.classResources[resourceId];
  }
}

export function getRaceCategoryLabel(
  category: RaceCategoryId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.raceCategories[category];
  }
}

export function getRaceLabel(raceId: RaceId, locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.races[raceId];
  }
}

export function getClassLabel(classId: ClassId, locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.classes[classId];
  }
}

export function getLifeStateLabel(
  lifeState: LifeState,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.lifeStates[lifeState];
  }
}

export function getConditionLabel(
  conditionId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esCharacterDictionary.conditions as Readonly<Record<string, string>>;
      return dict[conditionId] ?? conditionId;
    }
  }
}

export function getItemCategoryLabel(
  category: ItemCategory,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.itemCategories[category];
  }
}

export function getEquipmentSlotLabel(
  slot: EquipmentSlot,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.equipmentSlots[slot];
  }
}

export function getArmorWeightClassLabel(
  weightClass: ArmorWeightClass,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.armorWeightClasses[weightClass];
  }
}

export function getWeaponCategoryLabel(
  category: WeaponCategory,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.weaponCategories[category];
  }
}

export function getWeaponPropertyLabel(
  property: WeaponProperty,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.weaponProperties[property];
  }
}

export function getItemRarityLabel(
  tier: ItemRarityTier,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.rarityTiers[tier];
  }
}

export function getItemMaterialLabel(
  materialId: ItemMaterialId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esItemsDictionary.materials[materialId];
  }
}

export function getItemTemplateName(
  nameKey: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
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
  locale: SupportedLocale = DEFAULT_LOCALE,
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
  locale: SupportedLocale = DEFAULT_LOCALE,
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
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.traditions[tradition];
  }
}

export function getSpellAcquisitionModeLabel(
  mode: SpellAcquisitionMode,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.acquisitionModes[mode];
  }
}

export function getSpellCastingTimeLabel(
  castingTime: SpellCastingTime,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.castingTimes[castingTime];
  }
}

export function getSpellRangeModeLabel(
  rangeMode: SpellRangeMode,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.rangeModes[rangeMode];
  }
}

export function getSpellAreaPatternLabel(
  areaPattern: SpellAreaPattern,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esSpellsDictionary.areaPatterns[areaPattern];
  }
}

export function getSpellName(nameKey: string, locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es': {
      const dict = esSpellsDictionary.names as Readonly<Record<string, string>>;
      return dict[nameKey] ?? nameKey;
    }
  }
}

export function getSpellSummary(
  summaryKey: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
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
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esSpellsDictionary.variants as Readonly<Record<string, string>>;
      return dict[variantNameKey] ?? variantNameKey;
    }
  }
}

export function formatFallenHeroEpitaph(
  memorial: FallenHeroMemorial,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.cemetery.epitaphTemplate
        .replace('{name}', memorial.name)
        .replace('{race}', getRaceLabel(memorial.raceId, locale))
        .replace('{class}', getClassLabel(memorial.classId, locale))
        .replace('{level}', memorial.level.toString())
        .replace('{turn}', memorial.finalTurnNumber.toString())
        .replace('{seed}', memorial.masterSeed);
  }
}
