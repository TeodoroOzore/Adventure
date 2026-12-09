import type {
  CombatEncounterStatus,
  CombatReactionOptionId,
} from '../core/contracts/combat-encounter.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import esCombatDictionary from './es/combat.json' with { type: 'json' };

const DEFAULT_LOCALE: SupportedLocale = 'es';

export function getCombatStatusLabel(
  status: CombatEncounterStatus,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCombatDictionary.statuses[status];
  }
}

export function getCombatReactionLabel(
  optionId: CombatReactionOptionId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esCombatDictionary.reactions[optionId];
  }
}

export function getCombatActionDetailLabel(
  detailKey: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const normalized = detailKey.split(':')[0] ?? detailKey;
      const actions = esCombatDictionary.actions as Readonly<Record<string, string>>;
      const ai = esCombatDictionary.ai as Readonly<Record<string, string>>;
      if (normalized.startsWith('combat.action.')) {
        const key = normalized.slice('combat.action.'.length);
        return actions[key] ?? detailKey;
      }
      if (normalized.startsWith('combat.ai.')) {
        const key = normalized.slice('combat.ai.'.length);
        return ai[key] ?? detailKey;
      }
      if (normalized === 'combat.retreat.succeeded') {
        return esCombatDictionary.actions.retreat_succeeded;
      }
      if (normalized === 'combat.retreat.failed') {
        return esCombatDictionary.actions.retreat_failed;
      }
      if (normalized === 'combat.surprised_skip') {
        return esCombatDictionary.actions.surprised_skip;
      }
      if (normalized === 'combat.incapacitated_skip') {
        return esCombatDictionary.actions.incapacitated_skip;
      }
      return detailKey;
    }
  }
}

export function getCombatErrorLabel(
  errorKey: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  switch (locale) {
    case 'es': {
      const normalized = errorKey.split(':')[0] ?? errorKey;
      const errors = esCombatDictionary.errors as Readonly<Record<string, string>>;
      if (normalized.startsWith('error.combat.')) {
        const key = normalized.slice('error.combat.'.length);
        return errors[key] ?? errorKey;
      }
      return errorKey;
    }
  }
}
