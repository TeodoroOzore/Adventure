import type { FallenHeroMemorial } from '../core/contracts/actor-state.js';
import type { D20CheckResult, RollOutcome } from '../core/contracts/dice-contracts.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import type { CalendarSnapshot } from '../core/time/world-clock.js';
import { getClassLabel, getRaceLabel } from './character-labels.js';
import esCharacterDictionary from './es/character.json' with { type: 'json' };
import esSystemDictionary from './es/system.json' with { type: 'json' };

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
