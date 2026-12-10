import type { AbilityId, CombatPosition, SkillId } from '../core/contracts/abilities-and-skills.js';
import type { LifeState } from '../core/contracts/actor-state.js';
import type {
  ClassId,
  ClassResourceId,
  RaceCategoryId,
  RaceId,
} from '../core/contracts/ancestries-and-classes.js';
import type { DamageType, WeaponMasteryId } from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import esCharacterDictionary from './es/character.json' with { type: 'json' };

const FALLBACK_LOCALE: SupportedLocale = 'es';

export function getAbilityLabel(
  ability: AbilityId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.abilities[ability];
  }
}

export function getSkillLabel(skill: SkillId, locale: SupportedLocale = FALLBACK_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.skills[skill];
  }
}

export function getDamageTypeLabel(
  damageType: DamageType,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.damageTypes[damageType];
  }
}

export function getWeaponMasteryLabel(
  masteryId: WeaponMasteryId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.weaponMasteries[masteryId];
  }
}

export function getCombatPositionLabel(
  position: CombatPosition,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.combatPositions[position];
  }
}

export function getClassResourceLabel(
  resourceId: ClassResourceId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.classResources[resourceId];
  }
}

export function getRaceCategoryLabel(
  category: RaceCategoryId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.raceCategories[category];
  }
}

export function getRaceCategoryDescription(
  category: RaceCategoryId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.raceCategoryDescriptions[category];
  }
}

export function getRaceLabel(raceId: RaceId, locale: SupportedLocale = FALLBACK_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.races[raceId];
  }
}

export function getRaceDescription(
  raceId: RaceId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.raceDescriptions[raceId];
  }
}

export function getClassLabel(classId: ClassId, locale: SupportedLocale = FALLBACK_LOCALE): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.classes[classId];
  }
}

export function getLifeStateLabel(
  lifeState: LifeState,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCharacterDictionary.lifeStates[lifeState];
  }
}

export function getConditionLabel(
  conditionId: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esCharacterDictionary.conditions as Readonly<Record<string, string>>;
      return dict[conditionId] ?? conditionId;
    }
  }
}

export function getWarriorDoctrineLabel(
  doctrineId: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esCharacterDictionary.warriorDoctrines as Readonly<Record<string, string>>;
      return dict[doctrineId] ?? doctrineId;
    }
  }
}

export function getMartialTechniqueName(
  nameKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const dict = esCharacterDictionary.martialTechniques as Readonly<Record<string, string>>;
      return dict[nameKey] ?? nameKey;
    }
  }
}

export function getClassTechniqueName(
  nameKey: string,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const martial = esCharacterDictionary.martialTechniques as Readonly<Record<string, string>>;
      const mystic = esCharacterDictionary.mysticTechniques as Readonly<Record<string, string>>;
      const hybrid = esCharacterDictionary.hybridTechniques as Readonly<Record<string, string>>;
      return martial[nameKey] ?? mystic[nameKey] ?? hybrid[nameKey] ?? nameKey;
    }
  }
}
