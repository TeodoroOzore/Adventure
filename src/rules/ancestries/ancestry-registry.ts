import type { RaceCategoryId, RaceId } from '../../core/contracts/ancestries-and-classes.js';
import type { RaceCategoryDefinition, RaceDefinition } from './ancestry-types.js';
import { DARK_ELF_RACE } from './elf/dark-elf.js';
import { HIGH_ELF_RACE } from './elf/high-elf.js';
import { OCEANIC_ELF_RACE } from './elf/oceanic-elf.js';
import { SYLVAN_ELF_RACE } from './elf/sylvan-elf.js';
import { GALIK_RACE } from './feral/galik.js';
import { RATOSH_RACE } from './feral/ratosh.js';
import { SAURIAN_RACE } from './feral/saurian.js';
import { DWARF_RACE } from './hume/dwarf.js';
import { GNOME_RACE } from './hume/gnome.js';
import { GOLIATH_RACE } from './hume/goliath.js';
import { HUMAN_RACE } from './hume/human.js';
import { GOBLIN_RACE } from './orcus/goblin.js';
import { ORC_RACE } from './orcus/orc.js';
import { TROLL_RACE } from './orcus/troll.js';
import { RACE_CATEGORY_CATALOG } from './race-categories.js';

export type {
  NaturalWeaponProfile,
  RaceCategoryDefinition,
  RaceDefinition,
} from './ancestry-types.js';
export { RACE_CATEGORY_CATALOG } from './race-categories.js';

export const RACE_CATALOG: Readonly<Record<RaceId, RaceDefinition>> = {
  HUMAN: HUMAN_RACE,
  DWARF: DWARF_RACE,
  GOLIATH: GOLIATH_RACE,
  GNOME: GNOME_RACE,
  HIGH_ELF: HIGH_ELF_RACE,
  DARK_ELF: DARK_ELF_RACE,
  SYLVAN_ELF: SYLVAN_ELF_RACE,
  OCEANIC_ELF: OCEANIC_ELF_RACE,
  ORC: ORC_RACE,
  TROLL: TROLL_RACE,
  GOBLIN: GOBLIN_RACE,
  SAURIAN: SAURIAN_RACE,
  RATOSH: RATOSH_RACE,
  GALIK: GALIK_RACE,
} as const;

export function getRaceCategoryDefinition(category: RaceCategoryId): RaceCategoryDefinition {
  return RACE_CATEGORY_CATALOG[category];
}

export function getRaceDefinition(raceId: RaceId): RaceDefinition {
  return RACE_CATALOG[raceId];
}

export function listRacesByCategory(category: RaceCategoryId): readonly RaceDefinition[] {
  return Object.values(RACE_CATALOG).filter((race) => race.category === category);
}

/**
 * Computes the total racial attribute point budget (category choices + subrace bonuses + subrace choice)
 * for balance parity verification. Every race in the catalog equals +3.
 */
export function computeRaceAttributePointBudget(raceId: RaceId): number {
  const race = RACE_CATALOG[raceId];
  const cat = RACE_CATEGORY_CATALOG[race.category];
  const fixedSum = Object.values(race.abilityBonuses).reduce((acc, v) => acc + (v ?? 0), 0);
  const optionalPoolBonus = race.optionalAbilityChoicePool.length > 0 ? 1 : 0;
  return (
    cat.freeAttributeChoicesCount +
    race.extraFreeAttributeChoicesCount +
    fixedSum +
    optionalPoolBonus
  );
}
