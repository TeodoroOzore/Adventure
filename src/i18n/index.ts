import type {
  CalendarSnapshot,
  D20CheckResult,
  RollOutcome,
  SupportedLocale,
} from '../core/index.js';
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
