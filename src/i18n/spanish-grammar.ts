import type {
  ArticleKind,
  GrammaticalAdjective,
  GrammaticalGender,
  GrammaticalNoun,
  GrammaticalNumber,
  PrepositionKind,
} from './grammar-types.js';

export interface NounPhraseOptions {
  readonly article?: ArticleKind | 'NONE';
  readonly preposition?: PrepositionKind;
  readonly number?: GrammaticalNumber;
  readonly adjectives?: readonly GrammaticalAdjective[];
  readonly adjectivePosition?: 'AFTER' | 'BEFORE';
}

const UNSTRESSED_VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'á', 'é', 'ó']);
const STRESSED_CLOSE_VOWELS = new Set(['í', 'ú']);

function stripFinalAccent(word: string): string {
  if (word.endsWith('ión')) {
    return `${word.slice(0, -3)}ion`;
  }
  if (word.endsWith('án')) {
    return `${word.slice(0, -2)}an`;
  }
  if (word.endsWith('én')) {
    return `${word.slice(0, -2)}en`;
  }
  if (word.endsWith('ín')) {
    return `${word.slice(0, -2)}in`;
  }
  if (word.endsWith('ón')) {
    return `${word.slice(0, -2)}on`;
  }
  if (word.endsWith('ún')) {
    return `${word.slice(0, -2)}un`;
  }
  if (word.endsWith('és')) {
    return `${word.slice(0, -2)}es`;
  }
  return word;
}

/**
 * Pluralizes a single Spanish word following standard orthographic rules.
 * Irregulars or multi-word compounds should supply an explicit `plural` on `GrammaticalNoun`.
 */
export function pluralizeSpanishWord(word: string): string {
  const trimmed = word.trim();
  if (trimmed.length === 0) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  const lastChar = lower.charAt(lower.length - 1);

  if (UNSTRESSED_VOWELS.has(lastChar)) {
    return `${trimmed}s`;
  }

  if (STRESSED_CLOSE_VOWELS.has(lastChar)) {
    return `${trimmed}es`;
  }

  if (lastChar === 'z') {
    return `${trimmed.slice(0, -1)}ces`;
  }

  if (lastChar === 's' || lastChar === 'x') {
    if (lower.endsWith('és')) {
      return `${stripFinalAccent(trimmed)}es`;
    }
    return trimmed;
  }

  return `${stripFinalAccent(trimmed)}es`;
}

export function resolveNounForm(
  noun: GrammaticalNoun,
  requestedNumber?: GrammaticalNumber,
): string {
  const effectiveNumber = requestedNumber ?? noun.defaultNumber ?? 'SG';
  if (effectiveNumber === 'SG') {
    return noun.singular;
  }
  if (noun.defaultNumber === 'PL') {
    return noun.plural ?? noun.singular;
  }
  if (noun.plural !== undefined) {
    return noun.plural;
  }
  return pluralizeSpanishWord(noun.singular);
}

/**
 * Resolves definite/indefinite Spanish articles, honoring the feminine stressed-a/ha rule:
 * e.g. "el agua", "un hacha", "las aguas", "unas hachas".
 */
export function getSpanishArticle(
  kind: ArticleKind,
  gender: GrammaticalGender,
  number: GrammaticalNumber,
  startsWithStressedA = false,
): string {
  if (number === 'SG') {
    const useMasculineArticle = gender === 'M' || (gender === 'F' && startsWithStressedA);
    if (kind === 'DEFINITE') {
      return useMasculineArticle ? 'el' : 'la';
    }
    return useMasculineArticle ? 'un' : 'una';
  }

  if (kind === 'DEFINITE') {
    return gender === 'M' ? 'los' : 'las';
  }
  return gender === 'M' ? 'unos' : 'unas';
}

export function contractSpanishPreposition(
  preposition: PrepositionKind,
  followingText: string,
): string {
  const prepLower = preposition === 'A' ? 'a' : 'de';
  const trimmed = followingText.trim();
  if (trimmed.length === 0) {
    return prepLower;
  }

  if (trimmed === 'el' || trimmed.startsWith('el ')) {
    const contracted = preposition === 'A' ? 'al' : 'del';
    const rest = trimmed.slice(2);
    return `${contracted}${rest}`;
  }

  return `${prepLower} ${trimmed}`;
}

export function inflectSpanishAdjective(
  adjective: GrammaticalAdjective,
  gender: GrammaticalGender,
  number: GrammaticalNumber,
): string {
  if (gender === 'M' && number === 'SG') {
    return adjective.masculineSingular;
  }

  const feminineSingular =
    adjective.feminineSingular ?? deriveFeminineAdjective(adjective.masculineSingular);

  if (gender === 'F' && number === 'SG') {
    return feminineSingular;
  }

  if (gender === 'M' && number === 'PL') {
    return adjective.masculinePlural ?? pluralizeSpanishWord(adjective.masculineSingular);
  }

  return adjective.femininePlural ?? pluralizeSpanishWord(feminineSingular);
}

function deriveFeminineAdjective(masculineSingular: string): string {
  const lower = masculineSingular.toLowerCase();
  if (lower.endsWith('o')) {
    return `${masculineSingular.slice(0, -1)}a`;
  }
  if (lower.endsWith('ón')) {
    return `${masculineSingular.slice(0, -2)}ona`;
  }
  if (lower.endsWith('án')) {
    return `${masculineSingular.slice(0, -2)}ana`;
  }
  if (lower.endsWith('or') && !lower.endsWith('ior')) {
    return `${masculineSingular}a`;
  }
  return masculineSingular;
}

export function formatNounWithArticle(
  noun: GrammaticalNoun,
  kind: ArticleKind,
  requestedNumber?: GrammaticalNumber,
): string {
  const number = requestedNumber ?? noun.defaultNumber ?? 'SG';
  const form = resolveNounForm(noun, number);
  const article = getSpanishArticle(kind, noun.gender, number, noun.startsWithStressedA === true);
  return `${article} ${form}`;
}

export function formatNounWithPreposition(
  noun: GrammaticalNoun,
  preposition: PrepositionKind,
  articleKind: ArticleKind | 'NONE' = 'DEFINITE',
  requestedNumber?: GrammaticalNumber,
): string {
  const number = requestedNumber ?? noun.defaultNumber ?? 'SG';
  if (articleKind === 'NONE') {
    return contractSpanishPreposition(preposition, resolveNounForm(noun, number));
  }
  const withArticle = formatNounWithArticle(noun, articleKind, number);
  return contractSpanishPreposition(preposition, withArticle);
}

export function formatNounPhrase(noun: GrammaticalNoun, options?: NounPhraseOptions): string {
  const number = options?.number ?? noun.defaultNumber ?? 'SG';
  const nounForm = resolveNounForm(noun, number);
  const adjectives = options?.adjectives ?? [];
  const inflectedAdjectives = adjectives.map((adj) =>
    inflectSpanishAdjective(adj, noun.gender, number),
  );

  const coreParts =
    options?.adjectivePosition === 'BEFORE'
      ? [...inflectedAdjectives, nounForm]
      : [nounForm, ...inflectedAdjectives];
  const corePhrase = coreParts.join(' ');

  const articleKind = options?.article ?? 'NONE';
  let withArticle = corePhrase;
  if (articleKind !== 'NONE') {
    // When an adjective precedes a feminine stressed-a noun (e.g. "la vieja hacha"),
    // Spanish uses the regular feminine article "la" instead of "el".
    const stressedAStillAdjacent =
      noun.startsWithStressedA === true &&
      (options?.adjectivePosition !== 'BEFORE' || inflectedAdjectives.length === 0);
    const article = getSpanishArticle(articleKind, noun.gender, number, stressedAStillAdjacent);
    withArticle = `${article} ${corePhrase}`;
  }

  if (options?.preposition !== undefined) {
    return contractSpanishPreposition(options.preposition, withArticle);
  }

  return withArticle;
}

export function capitalizeFirst(text: string): string {
  if (text.length === 0) {
    return text;
  }
  const first = text.charAt(0);
  return `${first.toLocaleUpperCase('es')}${text.slice(1)}`;
}

/**
 * Normalizes accidental standalone "de el" -> "del" and "a el" -> "al" contractions
 * that can appear when stitching procedural clauses together.
 */
export function normalizeSpanishContractions(text: string): string {
  return text
    .replace(/(?<!\p{L})De el(?!\p{L})/gu, 'Del')
    .replace(/(?<!\p{L})de el(?!\p{L})/gu, 'del')
    .replace(/(?<!\p{L})A el(?!\p{L})/gu, 'Al')
    .replace(/(?<!\p{L})a el(?!\p{L})/gu, 'al');
}
