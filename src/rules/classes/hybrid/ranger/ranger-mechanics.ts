import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { spendHybridResources } from '../hybrid-technique-types.js';

export function castRangerHuntersMark(
  actor: ActorState,
  targetId: string,
  manaCost = 2,
): ActorState {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  const nextRes = spendHybridResources(actor, 0, manaCost);
  const requiresConcentration = actor.level < 6;
  return {
    ...actor,
    classResources: nextRes,
    activeClassStates: {
      ...actor.activeClassStates,
      markedTargetIds: [targetId],
      activeConcentrationSpellId: requiresConcentration
        ? 'RANGER_HUNTERS_MARK'
        : actor.activeClassStates.activeConcentrationSpellId,
    },
  };
}

export function executeRangerMarkedAttack(
  actor: ActorState,
  targetId: string,
  vigorCost = 0,
): {
  readonly actor: ActorState;
  readonly isQuarryMarked: boolean;
  readonly bonusMarkDieSides: 6 | 8 | 10 | null;
  readonly ignoresCover: boolean;
} {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  const nextRes = vigorCost > 0 ? spendHybridResources(actor, vigorCost, 0) : actor.classResources;
  const isMarked = actor.activeClassStates.markedTargetIds.includes(targetId);
  const bonusDie: 6 | 8 | 10 | null = !isMarked
    ? null
    : actor.level >= 17
      ? 10
      : actor.level >= 9
        ? 8
        : 6;

  return {
    actor: vigorCost > 0 ? { ...actor, classResources: nextRes } : actor,
    isQuarryMarked: isMarked,
    bonusMarkDieSides: bonusDie,
    ignoresCover: isMarked || vigorCost >= 2,
  };
}

export function triggerRangerSnareTrap(
  rng: RngCursor,
  ranger: ActorState,
  target: ActorState,
): {
  readonly ranger: ActorState;
  readonly target: ActorState;
  readonly saveResult: D20CheckResult;
  readonly damageDealt: number;
} {
  const traps = ranger.activeClassStates.activeSnareTraps;
  const trap = traps[0];
  if (trap === undefined) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.ranger.no_active_snare_trap');
  }
  const targetSheet = computeActorSheet(target);
  const save = rollD20Check(rng, {
    category: 'SAVING_THROW',
    targetDcOrAc: trap.dc,
    modifiers: [{ sourceKey: 'save.dex', value: targetSheet.savingThrowModifiers.DEX }],
  });

  let dmg = 0;
  for (let d = 0; d < trap.diceCount; d += 1) {
    dmg += rng.nextInt(1, 6);
  }
  let nextTarget = target;
  if (!save.succeeded) {
    nextTarget = {
      ...target,
      conditions: [
        ...target.conditions.filter((c) => c.conditionId !== 'BLEEDING'),
        createAppliedCondition({
          conditionId: 'BLEEDING',
          severity: 1,
          sourceKey: 'ranger.snare_trap',
        }),
      ],
      activeClassStates: {
        ...target.activeClassStates,
        slowedPositionLock: true,
      },
    };
  } else {
    dmg = Math.floor(dmg / 2);
  }

  return {
    ranger: {
      ...ranger,
      activeClassStates: {
        ...ranger.activeClassStates,
        activeSnareTraps: traps.slice(1),
      },
    },
    target: nextTarget,
    saveResult: save,
    damageDealt: dmg,
  };
}
