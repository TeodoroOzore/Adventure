import type { SupportedLocale } from '../core/core-boundary.js';
import type { SituationArchetypeId } from '../procgen/seeds/situation-archetypes.js';
import type { BiomeId, ClimateId } from '../procgen/world/biome-types.js';
import type { LocationKindId } from '../procgen/world/location-types.js';
import esWorldDictionary from './es/world.json' with { type: 'json' };

const FALLBACK_LOCALE: SupportedLocale = 'es';

export function getBiomeLabel(biomeId: BiomeId, locale: SupportedLocale = FALLBACK_LOCALE): string {
  switch (locale) {
    case 'es':
      return esWorldDictionary.biomes[biomeId];
  }
}

export function getClimateLabel(
  climateId: ClimateId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esWorldDictionary.climates[climateId];
  }
}

export function getLocationKindLabel(
  kindId: LocationKindId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esWorldDictionary.locationKinds[kindId];
  }
}

export function getSituationArchetypeLabel(
  archetypeId: SituationArchetypeId,
  locale: SupportedLocale = FALLBACK_LOCALE,
): string {
  switch (locale) {
    case 'es':
      return esWorldDictionary.situationArchetypes[archetypeId];
  }
}
