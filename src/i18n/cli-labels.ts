import type { SupportedLocale } from '../core/core-boundary.js';
import esCliDictionary from './es/cli.json' with { type: 'json' };
import type { TemplateParams } from './grammar-types.js';
import { renderTemplate } from './template-engine.js';

const FALLBACK_LOCALE: SupportedLocale = 'es';

export type CliDictionary = typeof esCliDictionary;

export function getCliDictionary(locale: SupportedLocale = FALLBACK_LOCALE): CliDictionary {
  switch (locale) {
    case 'es':
      return esCliDictionary;
  }
}

export function formatCliText(template: string, params: TemplateParams = {}): string {
  return renderTemplate(template, params);
}
