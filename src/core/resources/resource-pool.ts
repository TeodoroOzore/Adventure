/**
 * Bounded integer resource pool primitives for systemic cost tracking
 * (supplies, rations, light, currency, energy, sanity, faction influence, etc.).
 */

export interface ResourcePool {
  readonly id: string;
  readonly current: number;
  readonly min: number;
  readonly max: number;
}

export interface CreateResourcePoolInput {
  readonly id: string;
  readonly current: number;
  readonly min?: number;
  readonly max: number;
}

export interface ResourceAdjustmentResult {
  readonly previousPool: ResourcePool;
  readonly pool: ResourcePool;
  readonly requestedDelta: number;
  readonly appliedDelta: number;
  readonly overflowDelta: number;
  readonly depleted: boolean;
  readonly capped: boolean;
}

export function createResourcePool(input: CreateResourcePoolInput): ResourcePool {
  const id = input.id.trim();
  if (id.length === 0) {
    throw new RangeError('ResourcePool id must be non-empty.');
  }
  const min = input.min ?? 0;
  const max = input.max;
  const current = input.current;

  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError(`Invalid ResourcePool bounds [${min}, ${max}] for "${id}".`);
  }
  if (!Number.isSafeInteger(current) || current < min || current > max) {
    throw new RangeError(
      `Initial value ${current} for ResourcePool "${id}" must lie within [${min}, ${max}].`,
    );
  }

  return { id, current, min, max };
}

export function canSpendResource(pool: ResourcePool, amount: number): boolean {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return false;
  }
  return pool.current - amount >= pool.min;
}

export function adjustResourceClamped(pool: ResourcePool, delta: number): ResourceAdjustmentResult {
  if (!Number.isSafeInteger(delta)) {
    throw new RangeError(`Resource delta must be a safe integer, got ${delta}.`);
  }

  const unclamped = pool.current + delta;
  const clamped = Math.min(pool.max, Math.max(pool.min, unclamped));
  const appliedDelta = clamped - pool.current;
  const overflowDelta = unclamped - clamped;

  const nextPool: ResourcePool = {
    id: pool.id,
    current: clamped,
    min: pool.min,
    max: pool.max,
  };

  return {
    previousPool: pool,
    pool: nextPool,
    requestedDelta: delta,
    appliedDelta,
    overflowDelta,
    depleted: nextPool.current === nextPool.min,
    capped: nextPool.current === nextPool.max,
  };
}
