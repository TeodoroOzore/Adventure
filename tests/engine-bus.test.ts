import { describe, expect, it } from 'vitest';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import type { GameCommand } from '../src/core/engine/engine-types.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { TimeSpan } from '../src/core/time/world-clock.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

describe('Transactional Command/Event Bus (Plan C)', () => {
  it('leaves GameState, WorldClock, and RNG cursors 100% untouched when a command is rejected', () => {
    const registry = createRulesCommandRegistry();
    const initialState = createInitialGameState({
      seed: 'vigilia-del-norte',
      initialResources: [{ id: 'supplies', current: 2, min: 0, max: 10 }],
    });

    // 1. Insufficient resource during a d20 check command -> full rollback
    const insufficientStep = dispatchCommand(
      initialState,
      {
        type: 'PERFORM_D20_CHECK',
        payload: {
          checkKey: 'analysis.inspect_ruins',
          category: 'SKILL_CHECK',
          targetDcOrAc: 14,
          durationSeconds: TimeSpan.explorationTurns(1),
          resourceCost: { resourceId: 'supplies', amount: 5 },
        },
      },
      registry,
    );

    expect(insufficientStep.committed).toBe(false);
    expect(insufficientStep.state).toBe(initialState);
    expect(insufficientStep.events).toEqual([
      {
        type: 'COMMAND_REJECTED',
        commandType: 'PERFORM_D20_CHECK',
        reasonCode: 'INSUFFICIENT_RESOURCE',
        detailKey: 'error.resource.insufficient:supplies',
      },
    ]);

    // 2. Unknown command -> full rollback
    const unknownStep = dispatchCommand(
      initialState,
      { type: 'NON_EXISTENT_COMMAND', payload: {} },
      registry,
    );
    expect(unknownStep.committed).toBe(false);
    expect(unknownStep.state).toBe(initialState);

    // 3. Invalid combat round transition outside combat -> full rollback
    const invalidCombatStep = dispatchCommand(
      initialState,
      { type: 'NEXT_COMBAT_ROUND', payload: {} },
      registry,
    );
    expect(invalidCombatStep.committed).toBe(false);
    expect(invalidCombatStep.state).toBe(initialState);
  });

  it('produces byte-identical state and event logs when replaying a command sequence from the same seed', () => {
    const registry = createRulesCommandRegistry();

    const commandScript: readonly GameCommand[] = [
      {
        type: 'PERFORM_D20_CHECK',
        payload: {
          checkKey: 'guild.analyze_contract',
          category: 'SKILL_CHECK',
          targetDcOrAc: 13,
          modifiers: [{ sourceKey: 'attr.intelligence', value: 2 }],
          durationSeconds: TimeSpan.minutes(30),
          resourceCost: { resourceId: 'gold', amount: 5 },
        },
      },
      { type: 'START_COMBAT', payload: {} },
      {
        type: 'PERFORM_D20_CHECK',
        payload: {
          checkKey: 'combat.melee_attack',
          category: 'ATTACK_ROLL',
          targetDcOrAc: 14,
          advantageSources: 1,
          modifiers: [{ sourceKey: 'attr.strength', value: 3 }],
        },
      },
      {
        type: 'ROLL_DAMAGE_POOL',
        payload: {
          poolKey: 'weapon.longsword',
          sides: 8,
          count: 1,
          modifiers: [{ sourceKey: 'attr.strength', value: 3 }],
        },
      },
      { type: 'NEXT_COMBAT_ROUND', payload: {} },
      { type: 'END_COMBAT', payload: {} },
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.ritual(),
          activity: 'RITUAL',
          reasonKey: 'ritual.warding_seal',
        },
      },
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.longRest(),
          activity: 'LONG_REST',
          reasonKey: 'camp.long_rest',
        },
      },
    ];

    function runSimulation() {
      let state = createInitialGameState({
        seed: 'cuenca-cenicienta-99',
        initialResources: [
          { id: 'gold', current: 25, min: 0, max: 10_000 },
          { id: 'rations', current: 5, min: 0, max: 20 },
        ],
      });
      const eventHistory = [];

      for (const cmd of commandScript) {
        const step = dispatchCommand(state, cmd, registry);
        expect(step.committed).toBe(true);
        expect(Object.isFrozen(step.state)).toBe(true);
        state = step.state;
        eventHistory.push(...step.events);
      }

      return { state, eventHistory };
    }

    const firstRun = runSimulation();
    const secondRun = runSimulation();

    expect(JSON.stringify(firstRun.state)).toBe(JSON.stringify(secondRun.state));
    expect(JSON.stringify(firstRun.eventHistory)).toBe(JSON.stringify(secondRun.eventHistory));
    expect(firstRun.state.turnNumber).toBe(commandScript.length);
    expect(firstRun.state.resources.gold?.current).toBe(20);
    expect(firstRun.state.combatRound).toBeNull();
  });
});
