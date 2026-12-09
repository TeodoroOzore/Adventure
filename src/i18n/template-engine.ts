import {
  type GrammaticalNoun,
  type GrammaticalNumber,
  I18nTemplateError,
  type TemplateParamValue,
  type TemplateParams,
  isGrammaticalNoun,
} from './grammar-types.js';
import {
  capitalizeFirst,
  formatNounWithArticle,
  formatNounWithPreposition,
  normalizeSpanishContractions,
  resolveNounForm,
} from './spanish-grammar.js';

export interface RenderTemplateOptions {
  readonly strict?: boolean;
  readonly normalizeContractions?: boolean;
}

const TOKEN_REGEX = /\{([^{}]+)\}/g;

const VALID_MODIFIERS = new Set(['def', 'indef', 'de', 'a', 'pl', 'sg', 'cap', 'lower', 'upper']);

function applyModifiersToValue(
  varName: string,
  value: TemplateParamValue,
  modifiers: readonly string[],
): string {
  for (const mod of modifiers) {
    if (!VALID_MODIFIERS.has(mod)) {
      throw new I18nTemplateError(
        'INVALID_MODIFIER',
        `Unknown template modifier "${mod}" on variable "${varName}".`,
      );
    }
  }

  let requestedNumber: GrammaticalNumber | undefined;
  let articleOrPrep: 'def' | 'indef' | 'de' | 'a' | undefined;
  const textModifiers: Array<'cap' | 'lower' | 'upper'> = [];

  for (const mod of modifiers) {
    if (mod === 'pl') {
      requestedNumber = 'PL';
    } else if (mod === 'sg') {
      requestedNumber = 'SG';
    } else if (mod === 'def' || mod === 'indef' || mod === 'de' || mod === 'a') {
      articleOrPrep = mod;
    } else if (mod === 'cap' || mod === 'lower' || mod === 'upper') {
      textModifiers.push(mod);
    }
  }

  let resolved: string;
  if (isGrammaticalNoun(value)) {
    const effectiveNumber = requestedNumber ?? value.defaultNumber ?? 'SG';
    switch (articleOrPrep) {
      case 'def':
        resolved = formatNounWithArticle(value, 'DEFINITE', effectiveNumber);
        break;
      case 'indef':
        resolved = formatNounWithArticle(value, 'INDEFINITE', effectiveNumber);
        break;
      case 'de':
        resolved = formatNounWithPreposition(value, 'DE', 'DEFINITE', effectiveNumber);
        break;
      case 'a':
        resolved = formatNounWithPreposition(value, 'A', 'DEFINITE', effectiveNumber);
        break;
      default:
        resolved = resolveNounForm(value, effectiveNumber);
        break;
    }
  } else {
    if (articleOrPrep !== undefined || requestedNumber !== undefined) {
      throw new I18nTemplateError(
        'INVALID_MODIFIER',
        `Grammatical modifier requires a GrammaticalNoun for variable "${varName}".`,
      );
    }
    resolved = String(value);
  }

  for (const mod of textModifiers) {
    if (mod === 'cap') {
      resolved = capitalizeFirst(resolved);
    } else if (mod === 'lower') {
      resolved = resolved.toLocaleLowerCase('es');
    } else if (mod === 'upper') {
      resolved = resolved.toLocaleUpperCase('es');
    }
  }

  return resolved;
}

function resolvePluralDirective(body: string, params: TemplateParams, strict: boolean): string {
  const parts = body.split('|');
  if (parts.length !== 3) {
    throw new I18nTemplateError(
      'INVALID_TEMPLATE',
      `Invalid plural directive "{plural:${body}}". Expected "{plural:countVar|singular|plural}".`,
    );
  }
  const [countKeyRaw, singularForm, pluralForm] = parts;
  const countKey = (countKeyRaw ?? '').trim();
  const countValue = params[countKey];

  if (countValue === undefined) {
    if (strict) {
      throw new I18nTemplateError(
        'MISSING_VARIABLE',
        `Missing plural count variable "${countKey}" in template.`,
      );
    }
    return `[MISSING:${countKey}]`;
  }

  const numeric = typeof countValue === 'number' ? countValue : Number(countValue);
  if (!Number.isFinite(numeric)) {
    throw new I18nTemplateError(
      'INVALID_TEMPLATE',
      `Plural count variable "${countKey}" must be a finite number.`,
    );
  }

  return Math.abs(numeric) === 1 ? (singularForm ?? '') : (pluralForm ?? '');
}

function resolveAgreeDirective(body: string, params: TemplateParams, strict: boolean): string {
  const parts = body.split('|');
  if (parts.length !== 3 && parts.length !== 5) {
    throw new I18nTemplateError(
      'INVALID_TEMPLATE',
      `Invalid agree directive "{agree:${body}}". Expected 2 or 4 inflected forms.`,
    );
  }

  const nounSpec = (parts[0] ?? '').trim();
  const [nounKeyRaw, numberOverrideRaw] = nounSpec.split(':');
  const nounKey = (nounKeyRaw ?? '').trim();
  const value = params[nounKey];

  if (value === undefined) {
    if (strict) {
      throw new I18nTemplateError(
        'MISSING_VARIABLE',
        `Missing grammatical noun variable "${nounKey}" for agree directive.`,
      );
    }
    return `[MISSING:${nounKey}]`;
  }

  if (!isGrammaticalNoun(value)) {
    throw new I18nTemplateError(
      'INVALID_MODIFIER',
      `Agree directive requires a GrammaticalNoun for variable "${nounKey}".`,
    );
  }

  let effectiveNumber: GrammaticalNumber = value.defaultNumber ?? 'SG';
  if (numberOverrideRaw === 'pl') {
    effectiveNumber = 'PL';
  } else if (numberOverrideRaw === 'sg') {
    effectiveNumber = 'SG';
  } else if (numberOverrideRaw !== undefined) {
    throw new I18nTemplateError(
      'INVALID_MODIFIER',
      `Invalid number override "${numberOverrideRaw}" in agree directive for "${nounKey}".`,
    );
  }

  return selectAgreedForm(value, effectiveNumber, parts);
}

function selectAgreedForm(
  noun: GrammaticalNoun,
  number: GrammaticalNumber,
  parts: readonly string[],
): string {
  if (parts.length === 3) {
    const masc = parts[1] ?? '';
    const fem = parts[2] ?? '';
    return noun.gender === 'M' ? masc : fem;
  }

  const mascSg = parts[1] ?? '';
  const femSg = parts[2] ?? '';
  const mascPl = parts[3] ?? '';
  const femPl = parts[4] ?? '';

  if (number === 'SG') {
    return noun.gender === 'M' ? mascSg : femSg;
  }
  return noun.gender === 'M' ? mascPl : femPl;
}

/**
 * Renders a localized template with strict variable validation, grammatical modifiers,
 * pluralization, and gender/number agreement.
 */
export function renderTemplate(
  template: string,
  params: TemplateParams = {},
  options?: RenderTemplateOptions,
): string {
  const strict = options?.strict ?? true;
  const shouldNormalizeContractions = options?.normalizeContractions ?? true;

  const rendered = template.replace(TOKEN_REGEX, (_fullMatch, rawExpression: string) => {
    const expr = rawExpression.trim();
    if (expr.length === 0) {
      if (strict) {
        throw new I18nTemplateError('INVALID_TEMPLATE', 'Empty template placeholder "{}" found.');
      }
      return '{}';
    }

    if (expr.startsWith('plural:')) {
      return resolvePluralDirective(expr.slice('plural:'.length), params, strict);
    }

    if (expr.startsWith('agree:')) {
      return resolveAgreeDirective(expr.slice('agree:'.length), params, strict);
    }

    const segments = expr.split('|').map((segment) => segment.trim());
    const varName = segments[0] ?? '';
    const modifiers = segments.slice(1);
    const value = params[varName];

    if (value === undefined) {
      if (strict) {
        throw new I18nTemplateError(
          'MISSING_VARIABLE',
          `Missing template variable "${varName}" in template "${template}".`,
        );
      }
      return `[MISSING:${varName}]`;
    }

    return applyModifiersToValue(varName, value, modifiers);
  });

  return shouldNormalizeContractions ? normalizeSpanishContractions(rendered) : rendered;
}
