import { describe, expect, it } from 'vitest';
import {
  InvalidSeedError,
  RngCursor,
  createRngState,
  forkRngState,
  nextFloat,
  nextInt,
  normalizeSeed,
  pickOne,
  shuffleArray,
} from '../src/core/rng/seeded-rng.js';

describe('Hierarchical Deterministic PRNG (sfc32 + cyrb128)', () => {
  it('trims valid seeds and rejects empty or whitespace-only seeds', () => {
    expect(normalizeSeed('  castillo-bruma-42  ')).toBe('castillo-bruma-42');
    expect(() => normalizeSeed('')).toThrow(InvalidSeedError);
    expect(() => normalizeSeed('    \t\n  ')).toThrow(InvalidSeedError);
  });

  it('produces identical sequences for identical seeds and resumes cleanly from JSON snapshots', () => {
    const runA = new RngCursor(createRngState('puerto-blanco', 'world'));
    const runB = new RngCursor(createRngState('  puerto-blanco ', 'world'));

    const firstFiveA = Array.from({ length: 5 }, () => runA.nextInt(1, 1000));
    const firstFiveB = Array.from({ length: 5 }, () => runB.nextInt(1, 1000));
    expect(firstFiveA).toEqual(firstFiveB);

    const serializedSnapshot = JSON.stringify(runA.snapshot());
    const restoredCursor = new RngCursor(JSON.parse(serializedSnapshot));

    const nextTenFromOriginal = Array.from({ length: 10 }, () => runA.nextInt(1, 1000));
    const nextTenFromRestored = Array.from({ length: 10 }, () => restoredCursor.nextInt(1, 1000));
    expect(nextTenFromRestored).toEqual(nextTenFromOriginal);
  });

  it('prevents Seed Drift across forked subsystem namespaces', () => {
    const seed = 'cronica-gris-001';
    const questInitial = forkRngState(seed, 'root', 'quest:contrato-1');
    const diceCursor = new RngCursor(forkRngState(seed, 'root', 'dice'));

    for (let i = 0; i < 500; i += 1) {
      diceCursor.nextInt(1, 20);
    }

    const questAfterHeavyDiceUse = forkRngState(seed, 'root', 'quest:contrato-1');
    const seqA = new RngCursor(questInitial);
    const seqB = new RngCursor(questAfterHeavyDiceUse);

    for (let i = 0; i < 20; i += 1) {
      expect(seqA.nextUint32()).toBe(seqB.nextUint32());
    }
  });

  it('generates bounded unbiased integers covering every face of a d20', () => {
    let state = createRngState('distribucion-d20', 'dice');
    const counts = new Map<number, number>();
    const samples = 4_000;

    for (let i = 0; i < samples; i += 1) {
      const draw = nextInt(state, 1, 20);
      state = draw.nextState;
      expect(draw.value).toBeGreaterThanOrEqual(1);
      expect(draw.value).toBeLessThanOrEqual(20);
      counts.set(draw.value, (counts.get(draw.value) ?? 0) + 1);
    }

    expect(counts.size).toBe(20);
    for (let face = 1; face <= 20; face += 1) {
      const count = counts.get(face) ?? 0;
      expect(count).toBeGreaterThan(130);
      expect(count).toBeLessThan(270);
    }
  });

  it('handles floats, single-value ranges, pickOne, and non-mutating shuffle', () => {
    let state = createRngState('utilidades-rng', 'test');

    const floatDraw = nextFloat(state);
    state = floatDraw.nextState;
    expect(floatDraw.value).toBeGreaterThanOrEqual(0);
    expect(floatDraw.value).toBeLessThan(1);

    const fixedDraw = nextInt(state, 7, 7);
    state = fixedDraw.nextState;
    expect(fixedDraw.value).toBe(7);

    const factions = ['Vigilia', 'Ceniza', 'Velo', 'Hierro'] as const;
    const picked = pickOne(state, factions);
    state = picked.nextState;
    expect(factions).toContain(picked.value);

    const shuffled = shuffleArray(state, factions);
    expect(factions).toEqual(['Vigilia', 'Ceniza', 'Velo', 'Hierro']);
    expect([...shuffled.value].sort()).toEqual([...factions].sort());
  });
});
