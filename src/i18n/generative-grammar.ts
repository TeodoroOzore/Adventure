import { RngCursor, type RngDrawResult, type RngState } from '../core/rng/seeded-rng.js';
import {
  type GrammaticalMetadata,
  type GrammaticalNoun,
  type GrammaticalNumber,
  I18nTemplateError,
  type TemplateParams,
} from './grammar-types.js';
import {
  capitalizeFirst,
  formatNounWithArticle,
  formatNounWithPreposition,
  normalizeSpanishContractions,
  resolveNounForm,
} from './spanish-grammar.js';
import { renderTemplate } from './template-engine.js';

export interface GrammarProduction {
  readonly text: string;
  readonly weight?: number;
  readonly requiredTags?: readonly string[];
  readonly forbiddenTags?: readonly string[];
  readonly nounMeta?: GrammaticalMetadata;
}

export type GrammarRuleSet = Readonly<Record<string, readonly GrammarProduction[]>>;

export interface GrammarContext {
  readonly tags?: readonly string[];
  readonly variables?: TemplateParams;
}

export interface GrammarExpandOptions {
  readonly maxDepth?: number;
  readonly strict?: boolean;
  readonly normalizeContractions?: boolean;
}

const DEFAULT_MAX_DEPTH = 16;
const SYMBOL_TOKEN_REGEX = /#([a-zA-Z0-9_.-]+)#/g;

function matchesContextTags(
  production: GrammarProduction,
  activeTags: ReadonlySet<string>,
): boolean {
  if (production.requiredTags !== undefined) {
    for (const tag of production.requiredTags) {
      if (!activeTags.has(tag)) {
        return false;
      }
    }
  }
  if (production.forbiddenTags !== undefined) {
    for (const tag of production.forbiddenTags) {
      if (activeTags.has(tag)) {
        return false;
      }
    }
  }
  return true;
}

function pickWeightedProduction(
  productions: readonly GrammarProduction[],
  cursor: RngCursor,
  symbol: string,
): GrammarProduction {
  let totalWeight = 0;
  for (const prod of productions) {
    const weight = prod.weight ?? 1;
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new I18nTemplateError(
        'INVALID_TEMPLATE',
        `Production weight for grammar symbol "${symbol}" must be a positive finite number.`,
      );
    }
    totalWeight += weight;
  }

  let threshold = cursor.nextFloat() * totalWeight;
  for (const prod of productions) {
    threshold -= prod.weight ?? 1;
    if (threshold < 0) {
      return prod;
    }
  }

  const last = productions[productions.length - 1];
  if (last === undefined) {
    throw new I18nTemplateError(
      'GRAMMAR_NO_MATCHING_RULE',
      `No eligible production found for grammar symbol "${symbol}".`,
    );
  }
  return last;
}

function applyGrammarModifiers(
  text: string,
  modifiers: readonly string[],
  symbol: string,
  nounMeta?: GrammaticalMetadata,
): string {
  if (modifiers.length === 0) {
    return text;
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
    } else {
      throw new I18nTemplateError(
        'INVALID_MODIFIER',
        `Unknown grammar modifier "${mod}" on symbol "${symbol}".`,
      );
    }
  }

  let resolved = text;
  if (articleOrPrep !== undefined || requestedNumber !== undefined) {
    if (nounMeta === undefined) {
      throw new I18nTemplateError(
        'INVALID_MODIFIER',
        `Grammar symbol "${symbol}" requires nounMeta to use grammatical modifiers.`,
      );
    }
    const noun: GrammaticalNoun = {
      singular: text,
      gender: nounMeta.gender,
      defaultNumber: nounMeta.number,
      ...(nounMeta.plural !== undefined ? { plural: nounMeta.plural } : {}),
      ...(nounMeta.startsWithStressedA !== undefined
        ? { startsWithStressedA: nounMeta.startsWithStressedA }
        : {}),
    };
    const effectiveNumber = requestedNumber ?? nounMeta.number;
    switch (articleOrPrep) {
      case 'def':
        resolved = formatNounWithArticle(noun, 'DEFINITE', effectiveNumber);
        break;
      case 'indef':
        resolved = formatNounWithArticle(noun, 'INDEFINITE', effectiveNumber);
        break;
      case 'de':
        resolved = formatNounWithPreposition(noun, 'DE', 'DEFINITE', effectiveNumber);
        break;
      case 'a':
        resolved = formatNounWithPreposition(noun, 'A', 'DEFINITE', effectiveNumber);
        break;
      default:
        resolved = resolveNounForm(noun, effectiveNumber);
        break;
    }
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

function expandSymbolRecursive(
  ruleSet: GrammarRuleSet,
  symbol: string,
  modifiers: readonly string[],
  cursor: RngCursor,
  activeTags: ReadonlySet<string>,
  depth: number,
  maxDepth: number,
  strict: boolean,
): string {
  if (depth > maxDepth) {
    throw new I18nTemplateError(
      'GRAMMAR_MAX_DEPTH',
      `Grammar expansion exceeded maximum depth (${maxDepth}) at symbol "${symbol}".`,
    );
  }

  const candidates = ruleSet[symbol];
  if (candidates === undefined || candidates.length === 0) {
    if (strict) {
      throw new I18nTemplateError(
        'GRAMMAR_UNKNOWN_SYMBOL',
        `Unknown or empty grammar symbol "${symbol}".`,
      );
    }
    return `[MISSING:#${symbol}#]`;
  }

  const eligible = candidates.filter((prod) => matchesContextTags(prod, activeTags));
  if (eligible.length === 0) {
    if (strict) {
      throw new I18nTemplateError(
        'GRAMMAR_NO_MATCHING_RULE',
        `No grammar production matched active tags for symbol "${symbol}".`,
      );
    }
    return `[NO_MATCH:#${symbol}#]`;
  }

  const picked = pickWeightedProduction(eligible, cursor, symbol);
  const expandedText = picked.text.replace(SYMBOL_TOKEN_REGEX, (_match, rawToken: string) => {
    const parts = rawToken.split('.');
    const childSymbol = parts[0] ?? '';
    const childModifiers = parts.slice(1);
    return expandSymbolRecursive(
      ruleSet,
      childSymbol,
      childModifiers,
      cursor,
      activeTags,
      depth + 1,
      maxDepth,
      strict,
    );
  });

  return applyGrammarModifiers(expandedText, modifiers, symbol, picked.nounMeta);
}

/**
 * Expands a recursive generative grammar using an ephemeral RngCursor.
 * Supports contextual tag filtering, Spanish grammatical modifiers, and template variable interpolation.
 */
export function expandGrammarWithCursor(
  ruleSet: GrammarRuleSet,
  startSymbol: string,
  cursor: RngCursor,
  context?: GrammarContext,
  options?: GrammarExpandOptions,
): string {
  const maxDepth = options?.maxDepth ?? DEFAULT_MAX_DEPTH;
  const strict = options?.strict ?? true;
  const shouldNormalizeContractions = options?.normalizeContractions ?? true;
  const activeTags = new Set(context?.tags ?? []);

  const expanded = expandSymbolRecursive(
    ruleSet,
    startSymbol,
    [],
    cursor,
    activeTags,
    0,
    maxDepth,
    strict,
  );

  const rendered =
    context?.variables !== undefined || expanded.includes('{')
      ? renderTemplate(expanded, context?.variables ?? {}, {
          strict,
          normalizeContractions: shouldNormalizeContractions,
        })
      : expanded;

  return shouldNormalizeContractions ? normalizeSpanishContractions(rendered) : rendered;
}

/**
 * Pure immutable variant returning both the generated text and the advanced RngState.
 */
export function expandGrammar(
  ruleSet: GrammarRuleSet,
  startSymbol: string,
  rng: RngState,
  context?: GrammarContext,
  options?: GrammarExpandOptions,
): RngDrawResult<string> {
  const cursor = new RngCursor(rng);
  const value = expandGrammarWithCursor(ruleSet, startSymbol, cursor, context, options);
  return {
    value,
    nextState: cursor.snapshot(),
  };
}
