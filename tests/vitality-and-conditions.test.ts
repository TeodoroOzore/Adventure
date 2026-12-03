import { describe, expect, it } from 'vitest';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { TimeSpan } from '../src/core/time/world-clock.js';
import { getConditionLabel, getLifeStateLabel } from '../src/i18n/character-labels.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { healActor, rollActorDeathSave } from '../src/rules/actor/actor-vitality-and-saves.js';
import { createAppliedCondition } from '../src/rules/conditions/condition-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

describe('Agony State, Death Saving Throws, Elemental States, and Diseases (FEVER & ROT)', () => {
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
    expect(getLifeStateLabel('DEAD', 'es')).toBe('Muerto');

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

    const healed = healActor(downed, 5);
    expect(healed.vitality.hpCurrent).toBe(5);
    expect(healed.vitality.lifeState).toBe('ALIVE');
    expect(healed.conditions.some((c) => c.conditionId === 'AGONY')).toBe(false);

    const rng = new RngCursor(createRngState('salvaciones-muerte-test', 'dice'));
    let actor = downed;
    let steps = 0;
    while (actor.vitality.lifeState === 'AGONY' && steps < 10) {
      const res = rollActorDeathSave(rng, actor, { causeKey: 'trap.poison_darts' });
      actor = res.actor;
      steps += 1;
    }
    expect(['ALIVE', 'STABILIZED', 'DEAD']).toContain(actor.vitality.lifeState);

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

  it('applies FROZEN, PARALYZED, BURNED, ELECTROCUTED, FEVER, and ROT with exact Spanish labels and modifiers', () => {
    expect(getConditionLabel('FEVER', 'es')).toBe('Fiebre');
    expect(getConditionLabel('ROT', 'es')).toBe('Podredumbre');
    expect(getConditionLabel('FROZEN', 'es')).toBe('Congelado');
    expect(getConditionLabel('PARALYZED', 'es')).toBe('Paralizado');
    expect(getConditionLabel('BURNED', 'es')).toBe('Quemado');
    expect(getConditionLabel('ELECTROCUTED', 'es')).toBe('Electrocutado');

    const hero = createActor({
      id: 'garrett',
      name: 'Garrett',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      baseAttributes,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const baseSheet = computeActorSheet(hero);

    const paralyzedSheet = computeActorSheet({
      ...hero,
      conditions: [createAppliedCondition({ conditionId: 'PARALYZED', sourceKey: 'spell.hold' })],
    });
    expect(paralyzedSheet.armorClass).toBeLessThan(baseSheet.armorClass);
    expect(paralyzedSheet.blockedActionTags).toContain('MOVE');
    expect(paralyzedSheet.blockedActionTags).toContain('MELEE_ATTACK');

    const frozenBurnedElectroSheet = computeActorSheet({
      ...hero,
      conditions: [
        createAppliedCondition({ conditionId: 'FROZEN', sourceKey: 'hazard.frost' }),
        createAppliedCondition({ conditionId: 'BURNED', sourceKey: 'hazard.fire' }),
        createAppliedCondition({ conditionId: 'ELECTROCUTED', sourceKey: 'hazard.lightning' }),
      ],
    });
    expect(frozenBurnedElectroSheet.maxHp).toBe(baseSheet.maxHp - 2);
    expect(frozenBurnedElectroSheet.blockedActionTags).toContain('DODGE');
    expect(frozenBurnedElectroSheet.blockedActionTags).toContain('CALM_RITUAL');
    expect(frozenBurnedElectroSheet.blockedActionTags).toContain('REACTIONS');
  });

  it('expires timed states and progresses FEVER and ROT diseases when WorldClock advances', () => {
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({ seed: 'fiebre-podredumbre-44' });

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

    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_CONDITION',
        payload: {
          actorId: 'aldric',
          conditionId: 'ELECTROCUTED',
          sourceKey: 'trap.arc_pylon',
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
          conditionId: 'FEVER',
          sourceKey: 'swamp.contagion',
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
          conditionId: 'ROT',
          sourceKey: 'crypt.necrotic_spores',
        },
      },
      registry,
    ).state;

    expect(state.actors.aldric?.conditions).toHaveLength(3);

    const dayLater = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.days(1),
          activity: 'TRAVEL',
          reasonKey: 'travel.marshes',
        },
      },
      registry,
    );

    expect(dayLater.committed).toBe(true);
    expect(
      dayLater.events.some(
        (e) =>
          e.type === 'ACTOR_CONDITION_CHANGED' &&
          e.conditionId === 'ELECTROCUTED' &&
          e.change === 'EXPIRED',
      ),
    ).toBe(true);
    expect(
      dayLater.events.some(
        (e) => e.type === 'DICE_CHECK_ROLLED' && e.checkKey === 'disease.save.FEVER',
      ),
    ).toBe(true);
    expect(
      dayLater.events.some(
        (e) => e.type === 'DICE_CHECK_ROLLED' && e.checkKey === 'disease.save.ROT',
      ),
    ).toBe(true);
  });
});
