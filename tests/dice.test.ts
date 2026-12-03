import { describe, expect, it } from 'vitest';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { formatD20CheckBreakdown } from '../src/i18n/system-formatters.js';
import {
  calculateAbilityModifier,
  evaluateD20Outcome,
  resolveRollMode,
  rollD20Check,
  rollDicePool,
} from '../src/rules/dice/d20-resolution.js';

describe('Open SRD-Inspired d20 and Polyhedral Dice Engine', () => {
  it('enforces universal natural 20 CRITICAL_SUCCESS and natural 1 CRITICAL_FAILURE across all checks', () => {
    // Natural 20 succeeds automatically even with heavy penalties vs impossible DC
    const critSuccess = evaluateD20Outcome(20, 20 - 10, 35);
    expect(critSuccess).toEqual({ outcome: 'CRITICAL_SUCCESS', succeeded: true });

    // Natural 1 fails automatically even with huge bonuses vs trivial DC
    const critFailure = evaluateD20Outcome(1, 1 + 25, 5);
    expect(critFailure).toEqual({ outcome: 'CRITICAL_FAILURE', succeeded: false });

    // Natural 2..19 strictly compares total against target DC/AC
    expect(evaluateD20Outcome(2, 15, 15)).toEqual({ outcome: 'SUCCESS', succeeded: true });
    expect(evaluateD20Outcome(19, 14, 15)).toEqual({ outcome: 'FAILURE', succeeded: false });
  });

  it('applies advantage, disadvantage, and mutual cancellation accurately', () => {
    expect(resolveRollMode(0, 0)).toBe('NORMAL');
    expect(resolveRollMode(2, 0)).toBe('ADVANTAGE');
    expect(resolveRollMode(0, 3)).toBe('DISADVANTAGE');
    expect(resolveRollMode(4, 1)).toBe('NORMAL');

    const cursorAdv = new RngCursor(createRngState('ventaja-test', 'dice'));
    const advResult = rollD20Check(cursorAdv, {
      category: 'SKILL_CHECK',
      targetDcOrAc: 12,
      advantageSources: 1,
      modifiers: [{ sourceKey: 'skill.stealth', value: 3 }],
    });
    expect(advResult.rollMode).toBe('ADVANTAGE');
    expect(advResult.rawRolls).toHaveLength(2);
    expect(advResult.naturalRoll).toBe(Math.max(...advResult.rawRolls));
    expect(advResult.discardedRoll).toBe(Math.min(...advResult.rawRolls));
    expect(advResult.total).toBe(advResult.naturalRoll + 3);

    const cursorDis = new RngCursor(createRngState('ventaja-test', 'dice'));
    const disResult = rollD20Check(cursorDis, {
      category: 'SAVING_THROW',
      targetDcOrAc: 12,
      disadvantageSources: 1,
    });
    expect(disResult.rollMode).toBe('DISADVANTAGE');
    expect(disResult.naturalRoll).toBe(Math.min(...disResult.rawRolls));
    expect(disResult.discardedRoll).toBe(Math.max(...disResult.rawRolls));

    const formatted = formatD20CheckBreakdown(advResult, 'es');
    expect(formatted).toContain('Ventaja');
    expect(formatted).toContain('vs CD/CA 12');
  });

  it('handles critical damage doubling dice count while applying flat modifiers once', () => {
    const cursorNormal = new RngCursor(createRngState('dano-espada', 'dice'));
    const normalHit = rollDicePool(cursorNormal, {
      sides: 8,
      count: 2,
      modifiers: [{ sourceKey: 'attr.strength', value: 4 }],
      isCritical: false,
    });
    expect(normalHit.effectiveCount).toBe(2);
    expect(normalHit.rolls).toHaveLength(2);
    expect(normalHit.total).toBe(normalHit.diceSubtotal + 4);

    const cursorCrit = new RngCursor(createRngState('dano-espada', 'dice'));
    const critHit = rollDicePool(cursorCrit, {
      sides: 8,
      count: 2,
      modifiers: [{ sourceKey: 'attr.strength', value: 4 }],
      isCritical: true,
    });
    expect(critHit.effectiveCount).toBe(4);
    expect(critHit.rolls).toHaveLength(4);
    expect(critHit.total).toBe(critHit.diceSubtotal + 4);

    // Floors negative damage to 0 by default
    const weakHit = rollDicePool(cursorCrit, {
      sides: 4,
      count: 1,
      modifiers: [{ sourceKey: 'curse.weakness', value: -10 }],
    });
    expect(weakHit.total).toBe(0);
  });

  it('computes open SRD ability modifiers accurately', () => {
    expect(calculateAbilityModifier(1)).toBe(-5);
    expect(calculateAbilityModifier(8)).toBe(-1);
    expect(calculateAbilityModifier(9)).toBe(-1);
    expect(calculateAbilityModifier(10)).toBe(0);
    expect(calculateAbilityModifier(11)).toBe(0);
    expect(calculateAbilityModifier(14)).toBe(2);
    expect(calculateAbilityModifier(20)).toBe(5);
  });
});
