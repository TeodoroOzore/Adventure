/**
 * Deterministic 128-bit PRNG module (cyrb128 seed hashing + sfc32 generator).
 * All randomness in the engine derives from normalized seeds and isolated namespaces
 * to prevent Seed Drift and guarantee Ironman save/load reproducibility.
 */

export class InvalidSeedError extends Error {
  public readonly code = 'INVALID_SEED' as const;

  public constructor(message = 'Seed must be a non-empty string after trimming.') {
    super(message);
    this.name = 'InvalidSeedError';
  }
}

export interface RngState {
  readonly algorithm: 'sfc32-v1';
  readonly namespace: string;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly draws: number;
}

export interface RngDrawResult<T> {
  readonly value: T;
  readonly nextState: RngState;
}

const UINT32_RANGE = 0x1_0000_0000;
const WARMUP_ROUNDS = 12;

export function normalizeSeed(rawSeed: string): string {
  const trimmed = rawSeed.trim();
  if (trimmed.length === 0) {
    throw new InvalidSeedError();
  }
  return trimmed;
}

/**
 * Hashes an arbitrary UTF-16 string into four unsigned 32-bit integers (cyrb128).
 */
export function hashSeedToUint32Quad(input: string): readonly [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ ch, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ ch, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ ch, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ ch, 2716044179);
  }

  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;

  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0] as const;
}

function stepSfc32Raw(
  a: number,
  b: number,
  c: number,
  d: number,
): readonly [number, number, number, number, number] {
  const ua = a >>> 0;
  const ub = b >>> 0;
  const uc = c >>> 0;
  const ud = (d + 1) >>> 0;

  const t = (((ua + ub) >>> 0) + ud) >>> 0;
  const nextA = (ub ^ (ub >>> 9)) >>> 0;
  const nextB = (uc + (uc << 3)) >>> 0;
  const nextC = (((uc << 21) | (uc >>> 11)) + t) >>> 0;

  return [t, nextA, nextB, nextC, ud] as const;
}

export function createRngState(rawSeed: string, namespace = 'root'): RngState {
  const seed = normalizeSeed(rawSeed);
  const cleanNamespace = namespace.trim();
  if (cleanNamespace.length === 0) {
    throw new RangeError('RNG namespace must be a non-empty string.');
  }

  const compositeKey = `${seed}::${cleanNamespace}`;
  let [a, b, c, d] = hashSeedToUint32Quad(compositeKey);

  for (let i = 0; i < WARMUP_ROUNDS; i += 1) {
    const [, nextA, nextB, nextC, nextD] = stepSfc32Raw(a, b, c, d);
    a = nextA;
    b = nextB;
    c = nextC;
    d = nextD;
  }

  return {
    algorithm: 'sfc32-v1',
    namespace: cleanNamespace,
    a,
    b,
    c,
    d,
    draws: 0,
  };
}

export function forkRngState(
  masterSeed: string,
  parentNamespace: string,
  childSegment: string,
): RngState {
  const cleanSegment = childSegment.trim();
  if (cleanSegment.length === 0) {
    throw new RangeError('Child RNG namespace segment must be non-empty.');
  }
  const fullNamespace = `${parentNamespace.trim()}/${cleanSegment}`;
  return createRngState(masterSeed, fullNamespace);
}

export function nextUint32(state: RngState): RngDrawResult<number> {
  const [value, nextA, nextB, nextC, nextD] = stepSfc32Raw(state.a, state.b, state.c, state.d);
  return {
    value,
    nextState: {
      algorithm: 'sfc32-v1',
      namespace: state.namespace,
      a: nextA,
      b: nextB,
      c: nextC,
      d: nextD,
      draws: state.draws + 1,
    },
  };
}

/**
 * Returns a uniformly distributed floating-point number in [0, 1).
 */
export function nextFloat(state: RngState): RngDrawResult<number> {
  const draw = nextUint32(state);
  return {
    value: draw.value / UINT32_RANGE,
    nextState: draw.nextState,
  };
}

/**
 * Returns an unbiased integer in the inclusive range [min, max] using rejection sampling.
 */
export function nextInt(state: RngState, min: number, max: number): RngDrawResult<number> {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError(`Invalid integer bounds [${min}, ${max}].`);
  }

  const range = max - min + 1;
  if (range > UINT32_RANGE) {
    throw new RangeError(`Range ${range} exceeds 32-bit PRNG bound.`);
  }

  if (range === 1) {
    const draw = nextUint32(state);
    return { value: min, nextState: draw.nextState };
  }

  const threshold = (UINT32_RANGE - range) % range;
  let current = state;

  while (true) {
    const draw = nextUint32(current);
    current = draw.nextState;
    if (draw.value >= threshold) {
      return {
        value: min + (draw.value % range),
        nextState: current,
      };
    }
  }
}

export function pickOne<T>(state: RngState, items: readonly T[]): RngDrawResult<T> {
  if (items.length === 0) {
    throw new RangeError('Cannot pick an element from an empty array.');
  }
  const indexDraw = nextInt(state, 0, items.length - 1);
  const picked = items[indexDraw.value];
  if (picked === undefined) {
    throw new RangeError('Picked index out of bounds.');
  }
  return {
    value: picked,
    nextState: indexDraw.nextState,
  };
}

export function shuffleArray<T>(state: RngState, items: readonly T[]): RngDrawResult<readonly T[]> {
  const copy = [...items];
  let current = state;

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const draw = nextInt(current, 0, i);
    current = draw.nextState;
    const j = draw.value;
    const temp = copy[i];
    const swapTarget = copy[j];
    if (temp !== undefined && swapTarget !== undefined) {
      copy[i] = swapTarget;
      copy[j] = temp;
    }
  }

  return {
    value: copy,
    nextState: current,
  };
}

/**
 * Ephemeral cursor used strictly inside a single TurnExecutionContext transaction.
 * Keeps multi-roll mechanics ergonomic while preserving immutable RngState snapshots.
 */
export class RngCursor {
  private currentState: RngState;

  public constructor(initialState: RngState) {
    this.currentState = { ...initialState };
  }

  public nextUint32(): number {
    const draw = nextUint32(this.currentState);
    this.currentState = draw.nextState;
    return draw.value;
  }

  public nextFloat(): number {
    const draw = nextFloat(this.currentState);
    this.currentState = draw.nextState;
    return draw.value;
  }

  public nextInt(min: number, max: number): number {
    const draw = nextInt(this.currentState, min, max);
    this.currentState = draw.nextState;
    return draw.value;
  }

  public pickOne<T>(items: readonly T[]): T {
    const draw = pickOne(this.currentState, items);
    this.currentState = draw.nextState;
    return draw.value;
  }

  public shuffle<T>(items: readonly T[]): readonly T[] {
    const draw = shuffleArray(this.currentState, items);
    this.currentState = draw.nextState;
    return draw.value;
  }

  public snapshot(): RngState {
    return { ...this.currentState };
  }
}
