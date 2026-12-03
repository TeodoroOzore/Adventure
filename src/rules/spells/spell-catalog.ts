import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';
import { resolveEffectiveCombatBand } from '../damage-and-weapons/combat-positioning.js';
import type { SpellRank } from '../progression/level-and-feats.js';
import { CANTRIPS_RANK_0_SEEDS } from './catalog/cantrips-rank-0.js';
import { CLASS_SIGNATURE_SPELL_SEEDS } from './catalog/class-signature-spells.js';
import { SPELL_VARIANTS } from './catalog/spell-variants.js';
import { SPELLS_RANK_1_SEEDS } from './catalog/spells-rank-1.js';
import { SPELLS_RANK_2_SEEDS } from './catalog/spells-rank-2.js';
import { SPELLS_RANK_3_SEEDS } from './catalog/spells-rank-3.js';
import { SPELLS_RANK_4_SEEDS } from './catalog/spells-rank-4.js';
import { SPELLS_RANK_5_SEEDS } from './catalog/spells-rank-5.js';
import {
  type CompactSpellSeed,
  type SpellDefinition,
  type SpellVariantDefinition,
  defineSpell,
} from './spell-types.js';

export { SPELL_VARIANTS };

const SPELL_SEED_LIST: readonly CompactSpellSeed[] = [
  ...CANTRIPS_RANK_0_SEEDS,
  ...SPELLS_RANK_1_SEEDS,
  ...SPELLS_RANK_2_SEEDS,
  ...SPELLS_RANK_3_SEEDS,
  ...SPELLS_RANK_4_SEEDS,
  ...SPELLS_RANK_5_SEEDS,
  ...CLASS_SIGNATURE_SPELL_SEEDS,
];

export const SPELL_CATALOG: Readonly<Record<string, SpellDefinition>> = Object.freeze(
  Object.fromEntries(SPELL_SEED_LIST.map((seed) => [seed.id, defineSpell(seed)])),
);

export function getSpellDefinition(spellId: string): SpellDefinition {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new RangeError(`Unknown spell "${spellId}".`);
  }
  return spell;
}

export function getSpellVariantDefinition(variantId: string): SpellVariantDefinition {
  const variant = SPELL_VARIANTS[variantId];
  if (variant === undefined) {
    throw new RangeError(`Unknown spell variant "${variantId}".`);
  }
  return variant;
}

export function isNativeClassSpell(spell: SpellDefinition, classId: ClassId): boolean {
  return (spell.allowedClasses as readonly string[]).includes(classId);
}

export function listSpellsForClass(
  classId: ClassId,
  options?: {
    readonly maxRank?: SpellRank;
    readonly includeQuestRewards?: boolean;
    readonly exclusiveOnly?: boolean;
  },
): readonly SpellDefinition[] {
  const maxRank = options?.maxRank ?? 5;
  const includeQuestRewards = options?.includeQuestRewards ?? true;
  const exclusiveOnly = options?.exclusiveOnly === true;
  return Object.values(SPELL_CATALOG).filter((spell) => {
    if (!isNativeClassSpell(spell, classId)) {
      return false;
    }
    if (exclusiveOnly && spell.exclusiveToClass !== classId) {
      return false;
    }
    if (spell.rank > maxRank) {
      return false;
    }
    if (!includeQuestRewards && spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD') {
      return false;
    }
    return true;
  });
}

export interface SpellPositionEvaluation {
  readonly effectiveBand: CombatPosition;
  readonly inRange: boolean;
  readonly incursMeleeDisadvantage: boolean;
  readonly hasFriendlyFireRiskInMelee: boolean;
  readonly maxRepositionBands: 0 | 1 | 2;
}

/**
 * Evaluates spell range, Disadvantage in MELEE, and free band movement across the
 * 3-band gridless tactical system (MELEE / NEAR / FAR):
 * - Spells with rangeMode === 'ALL_BANDS', 'SELF', or 'MELEE_TOUCH' NEVER suffer Melee Disadvantage.
 * - Ranged cantrips (rank === 0) and ranged SPELL_ATTACK spells ('SHORT_NEAR' / 'LONG_FAR')
 *   suffer Disadvantage when the target is in MELEE (or caster is engaged in MELEE).
 */
export function evaluateSpellPositioning(input: {
  readonly spell: SpellDefinition;
  readonly casterPosition: CombatPosition;
  readonly targetPosition: CombatPosition;
  readonly hasHostileInMeleeWithCaster?: boolean;
  readonly casterHasSculptSpells?: boolean;
}): SpellPositionEvaluation {
  const { spell, casterPosition, targetPosition } = input;
  const effectiveBand = resolveEffectiveCombatBand(casterPosition, targetPosition);

  let inRange = false;
  switch (spell.rangeMode) {
    case 'SELF':
    case 'ALL_BANDS':
      inRange = true;
      break;
    case 'MELEE_TOUCH':
      inRange = effectiveBand === 'MELEE';
      break;
    case 'SHORT_NEAR':
      inRange = effectiveBand === 'MELEE' || effectiveBand === 'NEAR';
      break;
    case 'LONG_FAR':
      inRange = true;
      break;
  }

  const isRangedTargetedMode = spell.rangeMode === 'SHORT_NEAR' || spell.rangeMode === 'LONG_FAR';
  const isRangedCantripOrSpellAttack =
    isRangedTargetedMode && (spell.rank === 0 || spell.resolutionMode === 'SPELL_ATTACK');
  const engagedInMelee =
    (casterPosition === 'MELEE' && targetPosition === 'MELEE') ||
    input.hasHostileInMeleeWithCaster === true;

  const incursMeleeDisadvantage = isRangedCantripOrSpellAttack && engagedInMelee;

  const hasFriendlyFireRiskInMelee =
    spell.areaPattern === 'BAND_BLAST' &&
    targetPosition === casterPosition &&
    input.casterHasSculptSpells !== true;

  return {
    effectiveBand,
    inRange,
    incursMeleeDisadvantage,
    hasFriendlyFireRiskInMelee,
    maxRepositionBands: spell.grantsFreeRepositionBands,
  };
}
