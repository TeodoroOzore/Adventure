/**
 * Shared grammatical and template contracts for the multilingual i18n engine.
 * Designed so additional locales can implement their own grammar modules without touching engine layers.
 */

export type GrammaticalGender = 'M' | 'F';
export type GrammaticalNumber = 'SG' | 'PL';
export type ArticleKind = 'DEFINITE' | 'INDEFINITE';
export type PrepositionKind = 'A' | 'DE';

export interface GrammaticalMetadata {
  readonly gender: GrammaticalGender;
  readonly number: GrammaticalNumber;
  readonly startsWithStressedA?: boolean;
  readonly plural?: string;
}

export interface GrammaticalNoun {
  readonly singular: string;
  readonly plural?: string;
  readonly gender: GrammaticalGender;
  readonly defaultNumber?: GrammaticalNumber;
  readonly startsWithStressedA?: boolean;
}

export interface GrammaticalAdjective {
  readonly masculineSingular: string;
  readonly feminineSingular?: string;
  readonly masculinePlural?: string;
  readonly femininePlural?: string;
}

export type TemplateParamValue = string | number | GrammaticalNoun;
export type TemplateParams = Readonly<Record<string, TemplateParamValue>>;

export type I18nErrorCode =
  | 'MISSING_VARIABLE'
  | 'MISSING_KEY'
  | 'INVALID_MODIFIER'
  | 'INVALID_TEMPLATE'
  | 'GRAMMAR_MAX_DEPTH'
  | 'GRAMMAR_UNKNOWN_SYMBOL'
  | 'GRAMMAR_NO_MATCHING_RULE';

export class I18nTemplateError extends Error {
  public readonly code: I18nErrorCode;

  public constructor(code: I18nErrorCode, message: string) {
    super(message);
    this.name = 'I18nTemplateError';
    this.code = code;
  }
}

export function isGrammaticalNoun(value: unknown): value is GrammaticalNoun {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<GrammaticalNoun>;
  return (
    typeof candidate.singular === 'string' && (candidate.gender === 'M' || candidate.gender === 'F')
  );
}
