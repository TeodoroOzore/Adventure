import {
  ABILITY_IDS,
  type AbilityId,
  type AbilityScores,
  type AttributeGenerationMethod,
  type SkillId,
} from '../../core/contracts/abilities-and-skills.js';

export const STANDARD_ARRAY: readonly [number, number, number, number, number, number] = [
  15, 14, 13, 12, 10, 8,
] as const;

export const POINT_BUY_BUDGET = 27 as const;

export const POINT_BUY_COSTS: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
} as const;

export const SKILL_GOVERNING_ABILITY: Readonly<Record<SkillId, AbilityId>> = {
  ATHLETICS: 'STR',
  ACROBATICS: 'DEX',
  SLEIGHT_OF_HAND: 'DEX',
  STEALTH: 'DEX',
  ARCANA: 'INT',
  HISTORY: 'INT',
  INVESTIGATION: 'INT',
  NATURE: 'INT',
  RELIGION: 'INT',
  ANIMAL_HANDLING: 'WIS',
  INSIGHT: 'WIS',
  MEDICINE: 'WIS',
  PERCEPTION: 'WIS',
  SURVIVAL: 'WIS',
  DECEPTION: 'CHA',
  INTIMIDATION: 'CHA',
  PERFORMANCE: 'CHA',
  PERSUASION: 'CHA',
} as const;

export interface AttributeValidationResult {
  readonly valid: boolean;
  readonly reasonKey: string | null;
  readonly pointsSpent: number | null;
}

export function calculateProficiencyBonus(level: number): number {
  if (!Number.isSafeInteger(level) || level < 1 || level > 20) {
    throw new RangeError(`Character level must be an integer in [1, 20], got ${level}.`);
  }
  return 2 + Math.floor((level - 1) / 4);
}

export function validateStandardArray(scores: AbilityScores): AttributeValidationResult {
  const values = ABILITY_IDS.map((id) => scores[id]).sort((a, b) => b - a);
  const expected = [...STANDARD_ARRAY];

  for (let i = 0; i < expected.length; i += 1) {
    if (values[i] !== expected[i]) {
      return {
        valid: false,
        reasonKey: 'error.attributes.standard_array_mismatch',
        pointsSpent: null,
      };
    }
  }

  return { valid: true, reasonKey: null, pointsSpent: null };
}

export function validatePointBuy(
  scores: AbilityScores,
  options?: { readonly allowUnspentPoints?: boolean },
): AttributeValidationResult {
  let totalCost = 0;

  for (const id of ABILITY_IDS) {
    const val = scores[id];
    const cost = POINT_BUY_COSTS[val];
    if (cost === undefined) {
      return {
        valid: false,
        reasonKey: `error.attributes.point_buy_out_of_range:${id}`,
        pointsSpent: null,
      };
    }
    totalCost += cost;
  }

  if (totalCost > POINT_BUY_BUDGET) {
    return {
      valid: false,
      reasonKey: 'error.attributes.point_buy_exceeds_budget',
      pointsSpent: totalCost,
    };
  }

  const allowUnspent = options?.allowUnspentPoints ?? false;
  if (!allowUnspent && totalCost !== POINT_BUY_BUDGET) {
    return {
      valid: false,
      reasonKey: 'error.attributes.point_buy_unspent_points',
      pointsSpent: totalCost,
    };
  }

  return { valid: true, reasonKey: null, pointsSpent: totalCost };
}

export function validateBaseAttributes(
  scores: AbilityScores,
  method: AttributeGenerationMethod,
  options?: { readonly allowUnspentPoints?: boolean },
): AttributeValidationResult {
  switch (method) {
    case 'STANDARD_ARRAY':
      return validateStandardArray(scores);
    case 'POINT_BUY':
      return validatePointBuy(scores, options);
  }
}
