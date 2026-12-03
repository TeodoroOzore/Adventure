import type { ActorState } from '../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { createInitialDualResources } from '../classes/dual-resource-pools.js';
import { createAppliedCondition } from '../conditions/condition-catalog.js';
import { rollD20Check } from '../dice/d20-resolution.js';
import { computeActorSheet } from './actor-sheet.js';
import { DEATH_SAVE_TARGET_DC, removeConditionById, upsertConditionList } from './actor-types.js';

export { DEATH_SAVE_TARGET_DC };

export interface DeathSaveResolution {
  readonly actor: ActorState;
  readonly roll: D20CheckResult;
  readonly revivedWithOneHp: boolean;
  readonly stabilized: boolean;
  readonly diedPermanently: boolean;
}

export function rollActorDeathSave(
  rng: RngCursor,
  actor: ActorState,
  options?: { readonly causeKey?: string },
): DeathSaveResolution {
  if (actor.vitality.lifeState !== 'AGONY') {
    throw new CommandRejectedError('ACTOR_NOT_DYING', `error.actor.not_in_agony:${actor.id}`);
  }

  const sheet = computeActorSheet(actor);
  const roll = rollD20Check(rng, {
    category: 'DEATH_SAVE',
    targetDcOrAc: DEATH_SAVE_TARGET_DC,
    disadvantageSources: sheet.disadvantageOnSaves ? 1 : 0,
  });

  const causeKey = options?.causeKey ?? 'death.succumbed_to_wounds';

  if (roll.outcome === 'CRITICAL_SUCCESS') {
    const conditionsWithoutAgony = removeConditionById(actor.conditions, 'AGONY');
    const conditionsWithAftermath = upsertConditionList(
      conditionsWithoutAgony,
      createAppliedCondition({ conditionId: 'WOUNDED', severity: 1, sourceKey: 'agony.recovery' }),
    );
    return {
      actor: {
        ...actor,
        conditions: conditionsWithAftermath,
        vitality: {
          ...actor.vitality,
          hpCurrent: 1,
          lifeState: 'ALIVE',
          deathSaves: { successes: 0, failures: 0 },
          causeOfDeathKey: null,
        },
      },
      roll,
      revivedWithOneHp: true,
      stabilized: false,
      diedPermanently: false,
    };
  }

  if (roll.outcome === 'SUCCESS') {
    const nextSuccesses = Math.min(3, actor.vitality.deathSaves.successes + 1);
    const stabilized = nextSuccesses >= 3;
    const nextConditions = stabilized
      ? upsertConditionList(
          removeConditionById(actor.conditions, 'AGONY'),
          createAppliedCondition({
            conditionId: 'WOUNDED',
            severity: 1,
            sourceKey: 'agony.stabilized',
          }),
        )
      : actor.conditions;

    return {
      actor: {
        ...actor,
        conditions: nextConditions,
        vitality: {
          ...actor.vitality,
          lifeState: stabilized ? 'STABILIZED' : 'AGONY',
          deathSaves: {
            successes: nextSuccesses,
            failures: actor.vitality.deathSaves.failures,
          },
        },
      },
      roll,
      revivedWithOneHp: false,
      stabilized,
      diedPermanently: false,
    };
  }

  const failureDelta = roll.outcome === 'CRITICAL_FAILURE' ? 2 : 1;
  const nextFailures = Math.min(3, actor.vitality.deathSaves.failures + failureDelta);
  const diedPermanently = nextFailures >= 3;
  const nextConditions = diedPermanently
    ? removeConditionById(actor.conditions, 'AGONY')
    : actor.conditions;

  return {
    actor: {
      ...actor,
      conditions: nextConditions,
      vitality: {
        ...actor.vitality,
        lifeState: diedPermanently ? 'DEAD' : 'AGONY',
        deathSaves: {
          successes: actor.vitality.deathSaves.successes,
          failures: nextFailures,
        },
        causeOfDeathKey: diedPermanently ? causeKey : null,
      },
    },
    roll,
    revivedWithOneHp: false,
    stabilized: false,
    diedPermanently,
  };
}

export function healActor(actor: ActorState, amount: number): ActorState {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError(`Heal amount must be a positive integer, got ${amount}.`);
  }
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.cannot_heal_dead:${actor.id}`);
  }

  const sheet = computeActorSheet(actor);
  const nextHp = Math.min(sheet.maxHp, actor.vitality.hpCurrent + amount);
  const nextConditions = removeConditionById(actor.conditions, 'AGONY');

  return {
    ...actor,
    conditions: nextConditions,
    vitality: {
      ...actor.vitality,
      hpCurrent: nextHp,
      lifeState: 'ALIVE',
      deathSaves: { successes: 0, failures: 0 },
      causeOfDeathKey: null,
    },
  };
}

export function syncActorMaxResourcesWithEquipment(actor: ActorState): ActorState {
  const sheet = computeActorSheet(actor);
  const freshMax = createInitialDualResources(
    actor.classId,
    actor.raceId,
    actor.level,
    sheet.effectiveAttributes,
    {
      bonusVigorMax: sheet.equipmentBonusVigorMax,
      bonusManaMax: sheet.equipmentBonusManaMax,
    },
  );

  const adjustPool = (
    currentPool: ActorState['classResources']['primary'],
    targetMax: number,
  ): ActorState['classResources']['primary'] => {
    const deltaMax = targetMax - currentPool.max;
    const maxAvail = Math.max(0, targetMax - currentPool.reserved);
    const boostedCurrent =
      deltaMax > 0 && currentPool.id !== 'ADRENALINE' && currentPool.id !== 'FURY'
        ? currentPool.current + deltaMax
        : currentPool.current;
    return {
      ...currentPool,
      max: targetMax,
      current: Math.max(0, Math.min(maxAvail, boostedCurrent)),
    };
  };

  return {
    ...actor,
    classResources: {
      primary: adjustPool(actor.classResources.primary, freshMax.primary.max),
      secondary: adjustPool(actor.classResources.secondary, freshMax.secondary.max),
    },
  };
}
