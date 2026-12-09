import type { ClassId, RaceId } from '../core/contracts/ancestries-and-classes.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { getClassLabel, getConditionLabel, getRaceLabel } from './character-labels.js';
import esGrammarMetadata from './es/grammar-metadata.json' with { type: 'json' };
import esProceduralGrammar from './es/procedural-grammar.json' with { type: 'json' };
import type { GrammarRuleSet } from './generative-grammar.js';
import {
  type GrammaticalMetadata,
  type GrammaticalNoun,
  I18nTemplateError,
} from './grammar-types.js';
import { getItemTemplateName } from './items-and-spells-labels.js';

const DEFAULT_LOCALE: SupportedLocale = 'es';

type MetadataMap = Readonly<Record<string, GrammaticalMetadata>>;

function buildGrammaticalNoun(label: string, meta: GrammaticalMetadata): GrammaticalNoun {
  return {
    singular: label,
    gender: meta.gender,
    defaultNumber: meta.number,
    ...(meta.plural !== undefined ? { plural: meta.plural } : {}),
    ...(meta.startsWithStressedA !== undefined
      ? { startsWithStressedA: meta.startsWithStressedA }
      : {}),
  };
}

function requireMetadata(
  table: MetadataMap,
  key: string,
  catalogName: string,
): GrammaticalMetadata {
  const entry = table[key];
  if (entry === undefined) {
    throw new I18nTemplateError(
      'MISSING_KEY',
      `Missing grammatical metadata for "${key}" in "${catalogName}" catalog.`,
    );
  }
  return entry;
}

export function getItemTemplateGrammaticalNoun(
  nameKey: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): GrammaticalNoun {
  switch (locale) {
    case 'es': {
      const label = getItemTemplateName(nameKey, locale);
      const table = esGrammarMetadata.itemTemplates as MetadataMap;
      const meta = requireMetadata(table, nameKey, 'itemTemplates');
      return buildGrammaticalNoun(label, meta);
    }
  }
}

export function getRaceGrammaticalNoun(
  raceId: RaceId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): GrammaticalNoun {
  switch (locale) {
    case 'es': {
      const label = getRaceLabel(raceId, locale);
      const table = esGrammarMetadata.races as MetadataMap;
      const meta = requireMetadata(table, raceId, 'races');
      return buildGrammaticalNoun(label, meta);
    }
  }
}

export function getClassGrammaticalNoun(
  classId: ClassId,
  locale: SupportedLocale = DEFAULT_LOCALE,
): GrammaticalNoun {
  switch (locale) {
    case 'es': {
      const label = getClassLabel(classId, locale);
      const table = esGrammarMetadata.classes as MetadataMap;
      const meta = requireMetadata(table, classId, 'classes');
      return buildGrammaticalNoun(label, meta);
    }
  }
}

export function getConditionGrammaticalNoun(
  conditionId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): GrammaticalNoun {
  switch (locale) {
    case 'es': {
      const label = getConditionLabel(conditionId, locale);
      const table = esGrammarMetadata.conditions as MetadataMap;
      const meta = requireMetadata(table, conditionId, 'conditions');
      return buildGrammaticalNoun(label, meta);
    }
  }
}

export function getProceduralGrammarRuleSet(
  locale: SupportedLocale = DEFAULT_LOCALE,
): GrammarRuleSet {
  switch (locale) {
    case 'es':
      return esProceduralGrammar as GrammarRuleSet;
  }
}
