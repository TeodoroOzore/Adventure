import { RngCursor, type RngDrawResult, type RngState } from '../../core/rng/seeded-rng.js';

export interface TableEvaluationContext {
  readonly tags?: readonly string[];
  readonly weightMultipliersByTag?: Readonly<Record<string, number>>;
}

export interface WeightedTableEntry<
  TValue,
  TContext extends TableEvaluationContext = TableEvaluationContext,
> {
  readonly id: string;
  readonly value: TValue;
  readonly baseWeight: number;
  readonly tags?: readonly string[];
  readonly requiredTags?: readonly string[];
  readonly forbiddenTags?: readonly string[];
  readonly predicate?: (context: TContext) => boolean;
  readonly weightModifier?: (context: TContext) => number;
}

export interface WeightedTable<
  TValue,
  TContext extends TableEvaluationContext = TableEvaluationContext,
> {
  readonly id: string;
  readonly entries: readonly WeightedTableEntry<TValue, TContext>[];
}

export interface EvaluatedWeightedEntry<TValue> {
  readonly id: string;
  readonly value: TValue;
  readonly effectiveWeight: number;
}

export class EmptyWeightedTableError extends Error {
  public readonly code = 'EMPTY_WEIGHTED_TABLE' as const;

  public constructor(tableId: string) {
    super(`Weighted table "${tableId}" has no eligible entries with positive effective weight.`);
    this.name = 'EmptyWeightedTableError';
  }
}

function matchesEntryTags<TValue, TContext extends TableEvaluationContext>(
  entry: WeightedTableEntry<TValue, TContext>,
  activeTags: ReadonlySet<string>,
): boolean {
  if (entry.requiredTags !== undefined) {
    for (const tag of entry.requiredTags) {
      if (!activeTags.has(tag)) {
        return false;
      }
    }
  }
  if (entry.forbiddenTags !== undefined) {
    for (const tag of entry.forbiddenTags) {
      if (activeTags.has(tag)) {
        return false;
      }
    }
  }
  return true;
}

export function evaluateWeightedTable<TValue, TContext extends TableEvaluationContext>(
  table: WeightedTable<TValue, TContext>,
  context: TContext,
): readonly EvaluatedWeightedEntry<TValue>[] {
  const activeTags = new Set(context.tags ?? []);
  const multipliers = context.weightMultipliersByTag;
  const eligible: EvaluatedWeightedEntry<TValue>[] = [];

  for (const entry of table.entries) {
    if (!Number.isFinite(entry.baseWeight) || entry.baseWeight <= 0) {
      continue;
    }
    if (!matchesEntryTags(entry, activeTags)) {
      continue;
    }
    if (entry.predicate !== undefined && !entry.predicate(context)) {
      continue;
    }

    let weight = entry.baseWeight;
    if (entry.weightModifier !== undefined) {
      weight *= entry.weightModifier(context);
    }
    if (multipliers !== undefined && entry.tags !== undefined) {
      for (const tag of entry.tags) {
        const mult = multipliers[tag];
        if (mult !== undefined && Number.isFinite(mult) && mult >= 0) {
          weight *= mult;
        }
      }
    }

    if (Number.isFinite(weight) && weight > 0) {
      eligible.push({
        id: entry.id,
        value: entry.value,
        effectiveWeight: weight,
      });
    }
  }

  return eligible;
}

export function rollWeightedTableWithCursor<TValue, TContext extends TableEvaluationContext>(
  table: WeightedTable<TValue, TContext>,
  context: TContext,
  cursor: RngCursor,
): EvaluatedWeightedEntry<TValue> {
  const eligible = evaluateWeightedTable(table, context);
  if (eligible.length === 0) {
    throw new EmptyWeightedTableError(table.id);
  }

  let totalWeight = 0;
  for (const item of eligible) {
    totalWeight += item.effectiveWeight;
  }

  let threshold = cursor.nextFloat() * totalWeight;
  for (const item of eligible) {
    threshold -= item.effectiveWeight;
    if (threshold < 0) {
      return item;
    }
  }

  const fallback = eligible[eligible.length - 1];
  if (fallback === undefined) {
    throw new EmptyWeightedTableError(table.id);
  }
  return fallback;
}

export function rollWeightedTable<TValue, TContext extends TableEvaluationContext>(
  table: WeightedTable<TValue, TContext>,
  context: TContext,
  rng: RngState,
): RngDrawResult<EvaluatedWeightedEntry<TValue>> {
  const cursor = new RngCursor(rng);
  const value = rollWeightedTableWithCursor(table, context, cursor);
  return {
    value,
    nextState: cursor.snapshot(),
  };
}
