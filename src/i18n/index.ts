import type {
  AbilityId,
  CalendarSnapshot,
  ClassId,
  ClassResourceId,
  D20CheckResult,
  DamageType,
  FallenHeroMemorial,
  LifeState,
  RaceCategoryId,
  RaceId,
  RollOutcome,
  SkillId,
  SupportedLocale,
  WeaponMasteryId,
} from '../core/index.js';
import esCharacterDictionary from './es/character.json' with { type: 'json' };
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
