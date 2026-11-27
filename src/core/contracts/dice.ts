/**
 * Pure data contracts for polyhedral dice rolls and open SRD-inspired d20 checks.
 * Placed in core contracts so GameEvent payloads remain strongly typed without
 * introducing upward dependencies from core to rules.
 */

export const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
export type DieSides = (typeof DIE_SIDES)[number];

export const ROLL_MODES = ['NORMAL', 'ADVANTAGE', 'DISADVANTAGE'] as const;
export type RollMode = (typeof ROLL_MODES)[number];

export const ROLL_OUTCOMES = [
  'CRITICAL_SUCCESS',
  'SUCCESS',
  'FAILURE',
  'CRITICAL_FAILURE',
] as const;
export type RollOutcome = (typeof ROLL_OUTCOMES)[number];

export const CHECK_CATEGORIES = [
  'ABILITY_CHECK',
  'SKILL_CHECK',
  'ATTACK_ROLL',
  'SAVING_THROW',
  'DEATH_SAVE',
  'INITIATIVE',
  'CONTEST',
] as const;
export type CheckCategory = (typeof CHECK_CATEGORIES)[number];

export interface RollModifier {
  readonly sourceKey: string;
  readonly value: number;
}

export interface D20CheckResult {
  readonly category: CheckCategory;
  readonly rollMode: RollMode;
  readonly rawRolls: readonly number[];
  readonly naturalRoll: number;
  readonly discardedRoll: number | null;
  readonly modifiers: readonly RollModifier[];
  readonly modifiersTotal: number;
  readonly total: number;
  readonly targetDcOrAc: number;
  readonly outcome: RollOutcome;
  readonly succeeded: boolean;
}

export interface DicePoolResult {
  readonly sides: DieSides;
  readonly baseCount: number;
  readonly effectiveCount: number;
  readonly isCritical: boolean;
  readonly rolls: readonly number[];
  readonly diceSubtotal: number;
  readonly modifiers: readonly RollModifier[];
  readonly modifiersTotal: number;
  readonly rawTotal: number;
  readonly total: number;
}
