import type { AppliedCondition } from '../../core/contracts/actor-state.js';
import type { TurnExecutionContext } from '../../core/engine/turn-execution-context.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import { getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { getConditionDefinition } from '../conditions/condition-catalog.js';
import { rollD20Check } from '../dice/d20-resolution.js';
import { computeActorSheet } from './actor-sheet.js';
import { healActor } from './actor-vitality-and-saves.js';

export function advanceActorConditionsOnTimeHook(
  ctx: TurnExecutionContext,
  deltaSeconds: number,
): void {
  const diceRng = ctx.getRng('dice');
  const currentTotalSeconds = ctx.getClock().totalSeconds;
  const previousTotalSeconds = currentTotalSeconds - deltaSeconds;
  const crossedMinutes =
    Math.floor(currentTotalSeconds / TIME_SECONDS.MINUTE) -
    Math.floor(previousTotalSeconds / TIME_SECONDS.MINUTE);

  for (let actor of ctx.listActors()) {
    if (actor.vitality.lifeState === 'DEAD') {
      continue;
    }

    const raceDef = getRaceDefinition(actor.raceId);
    const sheet = computeActorSheet(actor);

    // Out-of-combat Troll blood regeneration capped at outOfCombatRegenMaxHpPercent (50% maxHp)
    if (
      ctx.getCombatRound() === null &&
      crossedMinutes > 0 &&
      raceDef.outOfCombatRegenHpPerMinute > 0 &&
      actor.vitality.hpCurrent > 0 &&
      !actor.conditions.some((c) => c.conditionId === 'BURNED') &&
      currentTotalSeconds >= (actor.activeClassStates.suppressedRegenUntilSecond ?? 0)
    ) {
      const regenCap = Math.ceil((sheet.maxHp * raceDef.outOfCombatRegenMaxHpPercent) / 100);
      if (actor.vitality.hpCurrent < regenCap) {
        const potentialHeal = crossedMinutes * raceDef.outOfCombatRegenHpPerMinute;
        const allowedHeal = Math.min(potentialHeal, regenCap - actor.vitality.hpCurrent);
        if (allowedHeal > 0) {
          actor = healActor(actor, allowedHeal);
          ctx.setActor(actor);
        }
      }
    }

    if (actor.conditions.length === 0) {
      continue;
    }

    const updatedConditions: AppliedCondition[] = [];
    let mutated = false;

    for (const cond of actor.conditions) {
      const def = getConditionDefinition(cond.conditionId);
      if (def === undefined) {
        continue;
      }

      if (cond.remainingSeconds !== null) {
        // Out-of-combat residual damage for BLEEDING / BURNED / POISONED, strictly floored at 1 HP
        const isOutOfCombatDot =
          ctx.getCombatRound() === null &&
          (cond.conditionId === 'BLEEDING' ||
            cond.conditionId === 'BURNED' ||
            cond.conditionId === 'POISONED');
        if (isOutOfCombatDot && actor.vitality.hpCurrent > 1) {
          const activeElapsed = Math.min(deltaSeconds, cond.remainingSeconds);
          const ticks = Math.floor(activeElapsed / TIME_SECONDS.COMBAT_ROUND);
          if (ticks > 0) {
            const nonLethalDmg = Math.min(ticks, actor.vitality.hpCurrent - 1);
            if (nonLethalDmg > 0) {
              actor = {
                ...actor,
                vitality: {
                  ...actor.vitality,
                  hpCurrent: Math.max(1, actor.vitality.hpCurrent - nonLethalDmg),
                },
              };
              mutated = true;
            }
          }
        }

        const left = cond.remainingSeconds - deltaSeconds;
        if (left <= 0) {
          mutated = true;
          ctx.emitEvent({
            type: 'ACTOR_CONDITION_CHANGED',
            actorId: actor.id,
            conditionId: cond.conditionId,
            category: cond.category,
            change: 'EXPIRED',
            severity: 0,
          });
          continue;
        }
        mutated = true;
        updatedConditions.push({ ...cond, remainingSeconds: left });
        continue;
      }

      if (def.diseaseProgression !== undefined) {
        const prog = def.diseaseProgression;
        let totalElapsed = cond.elapsedDiseaseSeconds + deltaSeconds;
        let currentSeverity = cond.severity;
        let currentConsecutiveSaves = cond.consecutiveSaves;
        let cured = false;

        while (totalElapsed >= prog.intervalSeconds && !cured) {
          totalElapsed -= prog.intervalSeconds;
          mutated = true;

          const saveBonus = sheet.savingThrowModifiers[prog.saveAbility] + sheet.diseaseSaveBonus;
          const saveRoll = rollD20Check(diceRng, {
            category: 'SAVING_THROW',
            targetDcOrAc: prog.baseSaveDc + sheet.checkDcPenalty,
            modifiers: [{ sourceKey: `save.disease.${cond.conditionId}`, value: saveBonus }],
            disadvantageSources: sheet.disadvantageOnSaves ? 1 : 0,
          });

          ctx.emitEvent({
            type: 'DICE_CHECK_ROLLED',
            checkKey: `disease.save.${cond.conditionId}`,
            category: 'SAVING_THROW',
            result: saveRoll,
          });

          if (saveRoll.succeeded) {
            currentConsecutiveSaves += saveRoll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
            if (currentConsecutiveSaves >= prog.savesToCure) {
              cured = true;
              ctx.emitEvent({
                type: 'ACTOR_CONDITION_CHANGED',
                actorId: actor.id,
                conditionId: cond.conditionId,
                category: cond.category,
                change: 'REMOVED',
                severity: 0,
              });
            }
          } else {
            currentConsecutiveSaves = 0;
            const nextSev = Math.min(def.maxSeverity, currentSeverity + 1);
            if (nextSev > currentSeverity) {
              currentSeverity = nextSev;
              ctx.emitEvent({
                type: 'ACTOR_CONDITION_CHANGED',
                actorId: actor.id,
                conditionId: cond.conditionId,
                category: cond.category,
                change: 'WORSENED',
                severity: currentSeverity,
              });
            }
          }
        }

        if (!cured) {
          if (totalElapsed !== cond.elapsedDiseaseSeconds) {
            mutated = true;
          }
          updatedConditions.push({
            ...cond,
            severity: currentSeverity,
            elapsedDiseaseSeconds: totalElapsed,
            consecutiveSaves: currentConsecutiveSaves,
          });
        }
        continue;
      }

      updatedConditions.push(cond);
    }

    if (mutated) {
      ctx.setActor({
        ...actor,
        conditions: updatedConditions,
      });
    }
  }
}
