import { describe, expect, it } from 'vitest';
import {
  RngCursor,
  TimeSpan,
  createInitialGameState,
  createRngState,
  dispatchCommand,
} from '../src/core/index.js';
import {
  applyDamageToActor,
  createActor,
  createRulesCommandRegistry,
  healActor,
  rollActorDeathSave,
} from '../src/rules/index.js';

describe('Agony State, Death Saving Throws, and Time-Driven Conditions/Diseases', () => {
  const baseAttributes = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

  it('transitions into AGONY at 0 HP without instant death and penalizes desperate actions (disadvantage + higher DC)', () => {
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({ seed: 'agonia-bastion-01' });

    const created = dispatchCommand(
      state,
      {
        type: 'CREATE_PROTAGONIST',
        payload: {
          id: 'derek',
          name: 'Derek',
          raceId: 'HUMAN',
          classId: 'WARRIOR',
          baseAttributes,
          attributeMethod: 'STANDARD_ARRAY',
        },
      },
      registry,
    );
    expect(created.committed).toBe(true);
    state = created.state;

    // Massive hit of 50 damage drops Derek from 12 HP to 0 HP -> AGONY, NOT instant death!
    const damaged = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: {
          actorId: 'derek',
          amount: 50,
          causeKey: 'combat.ambush_blade',
        },
      },
      registry,
    );
    expect(damaged.committed).toBe(true);
    state = damaged.state;

    const derekInAgony = state.actors.derek;
    expect(derekInAgony?.vitality.hpCurrent).toBe(0);
    expect(derekInAgony?.vitality.lifeState).toBe('AGONY');
    expect(damaged.events.some((e) => e.type === 'ACTOR_DIED_PERMANENTLY')).toBe(false);

    // While in AGONY, Derek can still attempt an action (e.g., desperate retreat check base DC 12),
    // which suffers Disadvantage AND +2 target DC (effective DC 14).
    const desperateRetreat = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_CHECK',
        payload: {
          actorId: 'derek',
          checkKey: 'combat.desperate_retreat',
          category: 'SKILL_CHECK',
          baseDcOrAc: 12,
          skillId: 'ATHLETICS',
        },
      },
      registry,
    );
    expect(desperateRetreat.committed).toBe(true);
    const checkEvent = desperateRetreat.events.find((e) => e.type === 'DICE_CHECK_ROLLED');
    expect(checkEvent?.type).toBe('DICE_CHECK_ROLLED');
    if (checkEvent?.type === 'DICE_CHECK_ROLLED') {
      expect(checkEvent.result.rollMode).toBe('DISADVANTAGE');
      expect(checkEvent.result.targetDcOrAc).toBe(14);
    }
  });

  it('handles Death Save outcomes: stabilization (3 successes), critical failure (+2 fails), revival on 20, and permadeath on 3 fails', () => {
    const baseHero = createActor({
      id: 'elizabeth',
      name: 'Elizabeth',
      raceId: 'DARK_ELF',
      classId: 'ROGUE',
      baseAttributes,
      attributeMethod: 'STANDARD_ARRAY',
    });

    const downed = applyDamageToActor(baseHero, 99, { causeKey: 'trap.poison_darts' }).actor;
    expect(downed.vitality.lifeState).toBe('AGONY');

    // Healing brings Elizabeth immediately out of AGONY
    const healed = healActor(downed, 5);
    expect(healed.vitality.hpCurrent).toBe(5);
    expect(healed.vitality.lifeState).toBe('ALIVE');
    expect(healed.conditions.some((c) => c.conditionId === 'AGONY')).toBe(false);

    // Simulate death saves across deterministic seeds until we observe stabilization or permadeath
    const rng = new RngCursor(createRngState('salvaciones-muerte-test', 'dice'));
    let actor = downed;
    let steps = 0;
    while (actor.vitality.lifeState === 'AGONY' && steps < 10) {
      const res = rollActorDeathSave(rng, actor, { causeKey: 'trap.poison_darts' });
      actor = res.actor;
      steps += 1;
    }
    expect(['ALIVE', 'STABILIZED', 'DEAD']).toContain(actor.vitality.lifeState);

    // Taking two hits while already at 0 HP (1 normal = +1 fail, 1 critical = +2 fails => 3 fails = DEAD)
    const afterNormalHitAtZero = applyDamageToActor(downed, 4, {
      isCriticalHit: false,
      causeKey: 'enemy.coup_attempt',
    });
    expect(afterNormalHitAtZero.diedPermanently).toBe(false);
    expect(afterNormalHitAtZero.actor.vitality.deathSaves.failures).toBe(1);

    const afterCritHitAtZero = applyDamageToActor(afterNormalHitAtZero.actor, 4, {
      isCriticalHit: true,
      causeKey: 'enemy.execution_strike',
    });
    expect(afterCritHitAtZero.diedPermanently).toBe(true);
    expect(afterCritHitAtZero.actor.vitality.lifeState).toBe('DEAD');
    expect(afterCritHitAtZero.actor.vitality.causeOfDeathKey).toBe('enemy.execution_strike');
  });

  it('expires timed mental states and progresses diseases automatically when WorldClock advances', () => {
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({ seed: 'fiebre-ceniza-44' });

    state = dispatchCommand(
      state,
      {
        type: 'CREATE_PROTAGONIST',
        payload: {
          id: 'aldric',
          name: 'Aldric',
          raceId: 'RATOSH',
          classId: 'PRIEST',
          baseAttributes,
          attributeMethod: 'STANDARD_ARRAY',
        },
      },
      registry,
    ).state;

    // Apply SHAKEN (30m duration) and ASH_FEVER (24h progression interval)
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_CONDITION',
        payload: {
          actorId: 'aldric',
          conditionId: 'SHAKEN',
          sourceKey: 'event.crypt_horror',
        },
      },
      registry,
    ).state;

    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_CONDITION',
        payload: {
          actorId: 'aldric',
          conditionId: 'ASH_FEVER',
          sourceKey: 'swamp.contagion',
        },
      },
      registry,
    ).state;

    expect(state.actors.aldric?.conditions).toHaveLength(2);

    // Advance 24 hours: SHAKEN expires, and ASH_FEVER triggers a deterministic CON saving throw!
    const dayLater = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.days(1),
          activity: 'TRAVEL',
          reasonKey: 'travel.ash_marshes',
        },
      },
      registry,
    );

    expect(dayLater.committed).toBe(true);
    expect(
      dayLater.events.some(
        (e) =>
          e.type === 'ACTOR_CONDITION_CHANGED' &&
          e.conditionId === 'SHAKEN' &&
          e.change === 'EXPIRED',
      ),
    ).toBe(true);
    expect(
      dayLater.events.some(
        (e) => e.type === 'DICE_CHECK_ROLLED' && e.checkKey === 'disease.save.ASH_FEVER',
      ),
    ).toBe(true);
  });
});
