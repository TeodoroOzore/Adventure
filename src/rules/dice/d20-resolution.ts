import {
  type CheckCategory,
  type D20CheckResult,
  DIE_SIDES,
  type DicePoolResult,
  type DieSides,
  type RollMode,
  type RollModifier,
  type RollOutcome,
} from '../../core/contracts/dice-contracts.js';
import type { CommandRegistry } from '../../core/engine/command-bus.js';
import { CommandRejectedError, type GameCommand } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';

export interface RollD20CheckInput {
  readonly category: CheckCategory;
  readonly targetDcOrAc: number;
  readonly modifiers?: readonly RollModifier[];
  readonly rollMode?: RollMode;
  readonly advantageSources?: number;
  readonly disadvantageSources?: number;
}

export interface RollDicePoolInput {
  readonly sides: DieSides;
  readonly count: number;
  readonly modifiers?: readonly RollModifier[];
  readonly isCritical?: boolean;
  readonly floorZero?: boolean;
}

export type PerformD20CheckCommand = GameCommand<
  'PERFORM_D20_CHECK',
  {
    readonly checkKey: string;
    readonly category: CheckCategory;
    readonly targetDcOrAc: number;
    readonly modifiers?: readonly RollModifier[];
    readonly rollMode?: RollMode;
    readonly advantageSources?: number;
    readonly disadvantageSources?: number;
    readonly durationSeconds?: number;
    readonly resourceCost?: {
      readonly resourceId: string;
      readonly amount: number;
    };
  }
>;

export type RollDamagePoolCommand = GameCommand<
  'ROLL_DAMAGE_POOL',
  {
    readonly poolKey: string;
    readonly sides: DieSides;
    readonly count: number;
    readonly modifiers?: readonly RollModifier[];
    readonly isCritical?: boolean;
  }
>;

/**
 * Resolves open SRD 5.1 advantage/disadvantage cancellation:
 * if at least one source of each is present, they cancel out to NORMAL.
 */
export function resolveRollMode(advantageSources = 0, disadvantageSources = 0): RollMode {
  if (
    !Number.isSafeInteger(advantageSources) ||
    advantageSources < 0 ||
    !Number.isSafeInteger(disadvantageSources) ||
    disadvantageSources < 0
  ) {
    throw new RangeError('Advantage and disadvantage source counts must be non-negative integers.');
  }

  if (advantageSources > 0 && disadvantageSources > 0) {
    return 'NORMAL';
  }
  if (advantageSources > 0) {
    return 'ADVANTAGE';
  }
  if (disadvantageSources > 0) {
    return 'DISADVANTAGE';
  }
  return 'NORMAL';
}

function validateModifiers(modifiers: readonly RollModifier[]): number {
  let sum = 0;
  for (const mod of modifiers) {
    if (mod.sourceKey.trim().length === 0 || !Number.isSafeInteger(mod.value)) {
      throw new RangeError(`Invalid RollModifier "${mod.sourceKey}": ${mod.value}.`);
    }
    sum += mod.value;
  }
  return sum;
}

/**
 * Evaluates a d20 roll under the universal project rule:
 * - Natural 20 is ALWAYS CRITICAL_SUCCESS (automatic success regardless of DC/AC).
 * - Natural 1 is ALWAYS CRITICAL_FAILURE (automatic failure regardless of DC/AC).
 * - Natural 2..19 compares (naturalRoll + modifiersTotal) >= targetDcOrAc.
 */
export function evaluateD20Outcome(
  naturalRoll: number,
  total: number,
  targetDcOrAc: number,
): { readonly outcome: RollOutcome; readonly succeeded: boolean } {
  if (naturalRoll === 20) {
    return { outcome: 'CRITICAL_SUCCESS', succeeded: true };
  }
  if (naturalRoll === 1) {
    return { outcome: 'CRITICAL_FAILURE', succeeded: false };
  }
  const succeeded = total >= targetDcOrAc;
  return {
    outcome: succeeded ? 'SUCCESS' : 'FAILURE',
    succeeded,
  };
}

export function rollD20Check(rng: RngCursor, input: RollD20CheckInput): D20CheckResult {
  if (!Number.isSafeInteger(input.targetDcOrAc)) {
    throw new RangeError(`targetDcOrAc must be a safe integer, got ${input.targetDcOrAc}.`);
  }

  const modifiers = input.modifiers !== undefined ? [...input.modifiers] : [];
  const modifiersTotal = validateModifiers(modifiers);

  const rollMode =
    input.rollMode ?? resolveRollMode(input.advantageSources ?? 0, input.disadvantageSources ?? 0);

  let rawRolls: readonly number[];
  let naturalRoll: number;
  let discardedRoll: number | null;

  if (rollMode === 'NORMAL') {
    const first = rng.nextInt(1, 20);
    rawRolls = [first];
    naturalRoll = first;
    discardedRoll = null;
  } else {
    const first = rng.nextInt(1, 20);
    const second = rng.nextInt(1, 20);
    rawRolls = [first, second];
    if (rollMode === 'ADVANTAGE') {
      naturalRoll = Math.max(first, second);
      discardedRoll = Math.min(first, second);
    } else {
      naturalRoll = Math.min(first, second);
      discardedRoll = Math.max(first, second);
    }
  }

  const total = naturalRoll + modifiersTotal;
  const { outcome, succeeded } = evaluateD20Outcome(naturalRoll, total, input.targetDcOrAc);

  return {
    category: input.category,
    rollMode,
    rawRolls,
    naturalRoll,
    discardedRoll,
    modifiers,
    modifiersTotal,
    total,
    targetDcOrAc: input.targetDcOrAc,
    outcome,
    succeeded,
  };
}

/**
 * Rolls polyhedral dice pools (damage, healing, percentile tables).
 * On critical hit (isCritical = true), doubles the number of dice rolled while
 * applying flat modifiers once, clamping minimum damage to 0 by default.
 */
export function rollDicePool(rng: RngCursor, input: RollDicePoolInput): DicePoolResult {
  if (!DIE_SIDES.includes(input.sides)) {
    throw new RangeError(`Unsupported die sides: d${input.sides}.`);
  }
  if (!Number.isSafeInteger(input.count) || input.count < 1) {
    throw new RangeError(`Dice count must be an integer >= 1, got ${input.count}.`);
  }

  const modifiers = input.modifiers !== undefined ? [...input.modifiers] : [];
  const modifiersTotal = validateModifiers(modifiers);
  const isCritical = input.isCritical ?? false;
  const effectiveCount = isCritical ? input.count * 2 : input.count;

  const rolls: number[] = [];
  let diceSubtotal = 0;
  for (let i = 0; i < effectiveCount; i += 1) {
    const dieValue = rng.nextInt(1, input.sides);
    rolls.push(dieValue);
    diceSubtotal += dieValue;
  }

  const rawTotal = diceSubtotal + modifiersTotal;
  const floorZero = input.floorZero ?? true;
  const total = floorZero ? Math.max(0, rawTotal) : rawTotal;

  return {
    sides: input.sides,
    baseCount: input.count,
    effectiveCount,
    isCritical,
    rolls,
    diceSubtotal,
    modifiers,
    modifiersTotal,
    rawTotal,
    total,
  };
}

/**
 * Calculates the standard open SRD ability modifier: floor((score - 10) / 2).
 */
export function calculateAbilityModifier(score: number): number {
  if (!Number.isSafeInteger(score) || score < 1 || score > 30) {
    throw new RangeError(`Ability score must be an integer in [1, 30], got ${score}.`);
  }
  return Math.floor((score - 10) / 2);
}

export function registerDiceCommands(registry: CommandRegistry): CommandRegistry {
  registry.register<PerformD20CheckCommand>('PERFORM_D20_CHECK', (ctx, cmd) => {
    const { payload } = cmd;
    if (payload.checkKey.trim().length === 0 || !Number.isSafeInteger(payload.targetDcOrAc)) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.dice.invalid_check_payload');
    }

    if (payload.resourceCost !== undefined) {
      ctx.spendResource(
        payload.resourceCost.resourceId,
        payload.resourceCost.amount,
        `check_cost:${payload.checkKey}`,
      );
    }

    const diceRng = ctx.getRng('dice');
    const checkInput: RollD20CheckInput = {
      category: payload.category,
      targetDcOrAc: payload.targetDcOrAc,
      ...(payload.modifiers !== undefined ? { modifiers: payload.modifiers } : {}),
      ...(payload.rollMode !== undefined ? { rollMode: payload.rollMode } : {}),
      ...(payload.advantageSources !== undefined
        ? { advantageSources: payload.advantageSources }
        : {}),
      ...(payload.disadvantageSources !== undefined
        ? { disadvantageSources: payload.disadvantageSources }
        : {}),
    };

    try {
      const result = rollD20Check(diceRng, checkInput);
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: payload.checkKey,
        category: payload.category,
        result,
      });
    } catch (err: unknown) {
      if (err instanceof RangeError) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          'error.dice.invalid_modifiers_or_bounds',
        );
      }
      throw err;
    }

    if (payload.durationSeconds !== undefined && payload.durationSeconds > 0) {
      ctx.advanceTime(payload.durationSeconds, `check_time:${payload.checkKey}`);
    }
  });

  registry.register<RollDamagePoolCommand>('ROLL_DAMAGE_POOL', (ctx, cmd) => {
    const { payload } = cmd;
    if (payload.poolKey.trim().length === 0) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.dice.empty_pool_key');
    }

    const diceRng = ctx.getRng('dice');
    try {
      const result = rollDicePool(diceRng, {
        sides: payload.sides,
        count: payload.count,
        ...(payload.modifiers !== undefined ? { modifiers: payload.modifiers } : {}),
        ...(payload.isCritical !== undefined ? { isCritical: payload.isCritical } : {}),
      });
      ctx.emitEvent({
        type: 'DICE_POOL_ROLLED',
        poolKey: payload.poolKey,
        result,
      });
    } catch (err: unknown) {
      if (err instanceof RangeError) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.dice.invalid_pool_bounds');
      }
      throw err;
    }
  });

  return registry;
}
