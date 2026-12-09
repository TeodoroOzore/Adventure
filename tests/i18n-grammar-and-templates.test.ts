import { describe, expect, it } from 'vitest';
import { createRngState } from '../src/core/rng/seeded-rng.js';
import {
  getClassGrammaticalNoun,
  getConditionGrammaticalNoun,
  getItemTemplateGrammaticalNoun,
  getProceduralGrammarRuleSet,
  getRaceGrammaticalNoun,
} from '../src/i18n/catalog-grammar.js';
import esCharacterDictionary from '../src/i18n/es/character.json' with { type: 'json' };
import esItemsDictionary from '../src/i18n/es/items.json' with { type: 'json' };
import { type GrammarRuleSet, expandGrammar } from '../src/i18n/generative-grammar.js';
import {
  type GrammaticalAdjective,
  type GrammaticalNoun,
  I18nTemplateError,
} from '../src/i18n/grammar-types.js';
import {
  contractSpanishPreposition,
  formatNounPhrase,
  formatNounWithArticle,
  formatNounWithPreposition,
  getSpanishArticle,
  inflectSpanishAdjective,
  pluralizeSpanishWord,
} from '../src/i18n/spanish-grammar.js';
import { formatFallenHeroEpitaph } from '../src/i18n/system-formatters.js';
import { renderTemplate } from '../src/i18n/template-engine.js';

describe('Bloque 3.1 - Spanish Grammar, Templates, and Deterministic Generative Grammar', () => {
  describe('Spanish grammatical agreement and phonetic rules', () => {
    it('pluralizes regular and orthographic edge-case nouns cleanly', () => {
      expect(pluralizeSpanishWord('espada')).toBe('espadas');
      expect(pluralizeSpanishWord('hoz')).toBe('hoces');
      expect(pluralizeSpanishWord('bastón')).toBe('bastones');
      expect(pluralizeSpanishWord('rubí')).toBe('rubíes');
      expect(pluralizeSpanishWord('marqués')).toBe('marqueses');
    });

    it('handles definite/indefinite articles and feminine stressed-a/ha rule accurately', () => {
      const agua: GrammaticalNoun = {
        singular: 'agua',
        gender: 'F',
        startsWithStressedA: true,
      };
      const hacha: GrammaticalNoun = {
        singular: 'hacha',
        gender: 'F',
        startsWithStressedA: true,
      };
      const espada: GrammaticalNoun = { singular: 'espada', gender: 'F' };
      const escudo: GrammaticalNoun = { singular: 'escudo', gender: 'M' };

      expect(getSpanishArticle('DEFINITE', 'F', 'SG', true)).toBe('el');
      expect(getSpanishArticle('INDEFINITE', 'F', 'SG', true)).toBe('un');
      expect(getSpanishArticle('DEFINITE', 'F', 'PL', true)).toBe('las');
      expect(getSpanishArticle('INDEFINITE', 'F', 'PL', true)).toBe('unas');

      expect(formatNounWithArticle(agua, 'DEFINITE')).toBe('el agua');
      expect(formatNounWithArticle(agua, 'DEFINITE', 'PL')).toBe('las aguas');
      expect(formatNounWithArticle(hacha, 'INDEFINITE')).toBe('un hacha');
      expect(formatNounWithPreposition(hacha, 'DE', 'DEFINITE')).toBe('del hacha');
      expect(formatNounWithPreposition(agua, 'A', 'DEFINITE')).toBe('al agua');
      expect(formatNounWithPreposition(espada, 'DE', 'DEFINITE')).toBe('de la espada');
      expect(formatNounWithPreposition(escudo, 'A', 'DEFINITE')).toBe('al escudo');
    });

    it('inflects adjectives and switches stressed-a article when adjective precedes noun', () => {
      const hacha: GrammaticalNoun = {
        singular: 'hacha',
        gender: 'F',
        startsWithStressedA: true,
      };
      const oxidado: GrammaticalAdjective = { masculineSingular: 'oxidado' };
      const viejo: GrammaticalAdjective = { masculineSingular: 'viejo' };
      const fuerte: GrammaticalAdjective = { masculineSingular: 'fuerte' };

      expect(inflectSpanishAdjective(oxidado, 'F', 'SG')).toBe('oxidada');
      expect(inflectSpanishAdjective(oxidado, 'F', 'PL')).toBe('oxidadas');
      expect(inflectSpanishAdjective(fuerte, 'F', 'PL')).toBe('fuertes');

      expect(
        formatNounPhrase(hacha, {
          article: 'DEFINITE',
          adjectives: [oxidado],
          adjectivePosition: 'AFTER',
        }),
      ).toBe('el hacha oxidada');

      expect(
        formatNounPhrase(hacha, {
          article: 'DEFINITE',
          adjectives: [viejo],
          adjectivePosition: 'BEFORE',
        }),
      ).toBe('la vieja hacha');

      expect(
        formatNounPhrase(hacha, {
          article: 'DEFINITE',
          preposition: 'DE',
          adjectives: [oxidado],
          adjectivePosition: 'AFTER',
        }),
      ).toBe('del hacha oxidada');
    });

    it('contracts standalone prepositions cleanly', () => {
      expect(contractSpanishPreposition('DE', 'el castillo')).toBe('del castillo');
      expect(contractSpanishPreposition('A', 'el puente')).toBe('al puente');
      expect(contractSpanishPreposition('DE', 'la torre')).toBe('de la torre');
    });
  });

  describe('Strict template interpolation engine', () => {
    it('renders modifiers, pluralization, and gender/number agreement', () => {
      const sword: GrammaticalNoun = { singular: 'espada', gender: 'F' };
      const castle: GrammaticalNoun = { singular: 'Castillo de la Bruma', gender: 'M' };
      const boots: GrammaticalNoun = {
        singular: 'botas silenciosas',
        plural: 'botas silenciosas',
        gender: 'F',
        defaultNumber: 'PL',
      };

      expect(
        renderTemplate(
          '{item|def|cap} {agree:item|está forjado|está forjada} en las fraguas {place|de}.',
          { item: sword, place: castle },
        ),
      ).toBe('La espada está forjada en las fraguas del Castillo de la Bruma.');

      expect(
        renderTemplate(
          'Hallaste {count} {plural:count|ración|raciones} y {gear|def} {agree:gear|oculto|oculta|ocultos|ocultas}.',
          { count: 1, gear: boots },
        ),
      ).toBe('Hallaste 1 ración y las botas silenciosas ocultas.');

      expect(
        renderTemplate('Quedan {count} {plural:count|día|días} antes del asedio.', { count: 4 }),
      ).toBe('Quedan 4 días antes del asedio.');
    });

    it('throws typed I18nTemplateError in strict mode and supports non-strict fallback', () => {
      expect(() => renderTemplate('Hola {missingName}', {})).toThrowError(I18nTemplateError);
      try {
        renderTemplate('Hola {missingName}', {});
      } catch (err) {
        expect(err).toBeInstanceOf(I18nTemplateError);
        expect((err as I18nTemplateError).code).toBe('MISSING_VARIABLE');
      }

      expect(renderTemplate('Hola {missingName}', {}, { strict: false })).toBe(
        'Hola [MISSING:missingName]',
      );

      expect(() => renderTemplate('{plain|def}', { plain: 'texto' })).toThrowError(
        I18nTemplateError,
      );
      expect(() => renderTemplate('{plain|unknownMod}', { plain: 'texto' })).toThrowError(
        I18nTemplateError,
      );
    });
  });

  describe('Deterministic recursive generative grammar engine', () => {
    it('produces identical output for identical seeds and respects contextual tags', () => {
      const rules = getProceduralGrammarRuleSet('es');
      const rng1 = createRngState('seed-fase3-grammar', 'i18n/test');
      const rng2 = createRngState('seed-fase3-grammar', 'i18n/test');

      const first = expandGrammar(rules, 'contractTitle', rng1, { tags: ['biome:ruins'] });
      const second = expandGrammar(rules, 'contractTitle', rng2, { tags: ['biome:ruins'] });

      expect(first.value).toBe(second.value);
      expect(first.nextState).toEqual(second.nextState);
      expect(first.value.length).toBeGreaterThan(10);
      expect(first.value).not.toContain('#');
      expect(first.value).not.toContain('de el ');
      expect(first.value).not.toContain('a el ');

      const swampRules: GrammarRuleSet = {
        entry: [{ text: 'Niebla sobre #place.def# para {hero}.' }],
        place: [
          {
            text: 'Cuenca Cenicienta',
            nounMeta: { gender: 'F', number: 'SG' },
            requiredTags: ['biome:swamp'],
          },
          {
            text: 'Puerto Blanco',
            nounMeta: { gender: 'M', number: 'SG' },
            requiredTags: ['biome:city'],
          },
        ],
      };

      const swampResult = expandGrammar(swampRules, 'entry', rng1, {
        tags: ['biome:swamp'],
        variables: { hero: 'Aldric' },
      });
      expect(swampResult.value).toBe('Niebla sobre la Cuenca Cenicienta para Aldric.');
    });

    it('guards against infinite recursion, unknown symbols, and unmatched tag filters', () => {
      const cyclic: GrammarRuleSet = {
        start: [{ text: '#loop#' }],
        loop: [{ text: '#loop#' }],
      };
      const rng = createRngState('seed-cycle-guard', 'i18n/guard');

      expect(() => expandGrammar(cyclic, 'start', rng, undefined, { maxDepth: 6 })).toThrowError(
        I18nTemplateError,
      );

      expect(() => expandGrammar(cyclic, 'nonexistent', rng)).toThrowError(I18nTemplateError);

      const taggedOnly: GrammarRuleSet = {
        start: [{ text: 'Solo noche', requiredTags: ['time:night'] }],
      };
      expect(() => expandGrammar(taggedOnly, 'start', rng, { tags: ['time:day'] })).toThrowError(
        I18nTemplateError,
      );
    });
  });

  describe('Enriched catalogs completeness and backwards compatibility', () => {
    it('provides grammatical metadata for every item template, race, class, and condition', () => {
      for (const key of Object.keys(esItemsDictionary.templates)) {
        const noun = getItemTemplateGrammaticalNoun(key, 'es');
        expect(noun.singular.length).toBeGreaterThan(0);
        expect(['M', 'F']).toContain(noun.gender);
      }

      for (const raceId of Object.keys(esCharacterDictionary.races)) {
        const noun = getRaceGrammaticalNoun(raceId as Parameters<typeof getRaceGrammaticalNoun>[0]);
        expect(noun.singular.length).toBeGreaterThan(0);
      }

      for (const classId of Object.keys(esCharacterDictionary.classes)) {
        const noun = getClassGrammaticalNoun(
          classId as Parameters<typeof getClassGrammaticalNoun>[0],
        );
        expect(noun.singular.length).toBeGreaterThan(0);
      }

      for (const conditionId of Object.keys(esCharacterDictionary.conditions)) {
        const noun = getConditionGrammaticalNoun(conditionId, 'es');
        expect(noun.singular.length).toBeGreaterThan(0);
      }

      const battleaxe = getItemTemplateGrammaticalNoun('item.weapon.battleaxe', 'es');
      expect(formatNounWithArticle(battleaxe, 'DEFINITE')).toBe('el Hacha de Batalla');
      expect(formatNounWithPreposition(battleaxe, 'DE', 'DEFINITE')).toBe('del Hacha de Batalla');
      expect(formatNounWithArticle(battleaxe, 'DEFINITE', 'PL')).toBe('las Hachas de Batalla');

      const silentBoots = getItemTemplateGrammaticalNoun('item.feet.silent_boots', 'es');
      expect(formatNounWithArticle(silentBoots, 'DEFINITE')).toBe('las Botas Silenciosas');
    });

    it('preserves exact backwards compatibility on formatFallenHeroEpitaph', () => {
      const epitaph = formatFallenHeroEpitaph({
        memorialVersion: 1,
        characterId: 'hero-1',
        name: 'Aldric',
        raceCategory: 'HUME',
        raceId: 'HUMAN',
        classId: 'WARRIOR',
        level: 3,
        masterSeed: 'seed-ironman-01',
        finalTurnNumber: 42,
        finalTotalSeconds: 18000,
        causeOfDeathKey: 'COMBAT_DEATH_SAVES',
        baseAttributes: { STR: 15, DEX: 12, CON: 14, INT: 10, WIS: 11, CHA: 10 },
        activeConditionIdsAtDeath: ['AGONY'],
        integritySha256: 'hash',
      });

      expect(epitaph).toBe(
        'Aldric (Humano - Guerrero, Nivel 3) cayó en el turno 42 bajo la semilla "seed-ironman-01".',
      );
    });
  });
});
