import type { SupportedLocale } from '../core/index.js';
import esSystemDictionary from './es/system.json' with { type: 'json' };

/**
 * Internationalization and generative grammar layer boundary.
 * Resolves neutral Spanish strings today while preserving multi-language extensibility.
 */
export const DEFAULT_LOCALE: SupportedLocale = 'es';

export function getBootstrapMessage(locale: SupportedLocale = DEFAULT_LOCALE): string {
  switch (locale) {
    case 'es':
      return `${esSystemDictionary.appTitle}: ${esSystemDictionary.bootstrapReady}`;
  }
}
