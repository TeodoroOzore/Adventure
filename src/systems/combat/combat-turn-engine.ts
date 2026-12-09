import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatEncounterState,
  CombatReactionOptionId,
  CombatSide,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { TurnExecutionContext } from '../../core/engine/turn-execution-context.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { removeConditionById } from '../../rules/actor/actor-types.js';
import { rollActorDeathSave } from '../../rules/actor/actor-vitality-and-saves.js';
import {
  prepareActorForCombatStart,
  resetActorAfterCombat,
} from '../../rules/classes/dual-resource-pools.js';
import { rollD20Check, rollDicePool } from '../../rules/dice/d20-resolution.js';
import { executeAutoAllyTurn, executeHybridBeastTurn } from './combat-ally-ai.js';
import { executeHostileCombatTurn } from './combat-enemy-ai.js';
import { resolveVoluntaryReactionChoice } from './combat-reactions.js';
import {
  type StartCombatParticipantInput,
  createCombatEncounterState,
  createFreshTurnEconomy,
  evaluateEncounterStatus,
  getActiveParticipant,
  isActorIncapacitated,
  updateParticipantInEncounter,
} from './combat-state.js';

function readAllActorsMap(
  ctx: TurnExecutionContext,
  encounter: CombatEncounterState,
): Record<string, ActorState> {
  const map: Record<string, ActorState> = {};
  for (const actorId of Object.keys(encounter.participants)) {
    const actor = ctx.getActor(actorId);
    if (actor !== undefined) {
      map[actorId] = actor;
    }
  }
  return map;
}

export function emitDiceChecks(
  ctx: TurnExecutionContext,
  checkKey: string,
  checks: readonly D20CheckResult[],
): void {
  for (const check of checks) {
    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey,
      category: check.category,
      result: check,
    });
  }
}

export function finalizeEncounterIfEnded(
  ctx: TurnExecutionContext,
  encounter: CombatEncounterState,
): CombatEncounterState {
  const actors = readAllActorsMap(ctx, encounter);
  const nextStatus = evaluateEncounterStatus(encounter, actors);
  if (nextStatus === 'ACTIVE') {
    ctx.setCombatEncounter(encounter);
    return encounter;
  }

  if (nextStatus === 'VICTORY' || nextStatus === 'RETREATED') {
    for (const participant of Object.values(encounter.participants)) {
      if (participant.side !== 'PLAYER_PARTY') {
        continue;
      }
      const actor = ctx.getActor(participant.actorId);
      if (actor === undefined || actor.vitality.lifeState === 'DEAD') {
        continue;
      }
      const sheet = computeActorSheet(actor);
      ctx.setActor(resetActorAfterCombat(actor, sheet.effectiveAttributes));
    }
  }

  const finished: CombatEncounterState = {
    ...encounter,
    status: nextStatus,
    pendingReaction: null,
  };
  ctx.setCombatEncounter(finished);
  if (ctx.getCombatRound() !== null) {
    ctx.endCombat();
  }
  return finished;
}

/**
 * Advances through turnOrder, executing automatic death saves and HOSTILE AI turns,
 * stopping whenever:
 * 1) A voluntary PLAYER_PARTY reaction window opens (`pendingReaction !== null`),
 * 2) A living PLAYER_PARTY actor's turn begins, or
 * 3) The encounter ends (`VICTORY`, `DEFEAT`, `RETREATED`).
 */
export function advanceCombatUntilPlayerDecision(
  ctx: TurnExecutionContext,
  startEncounter: CombatEncounterState,
  advanceIndexFirst: boolean,
): CombatEncounterState {
  let encounter = finalizeEncounterIfEnded(ctx, startEncounter);
  if (encounter.status !== 'ACTIVE' || encounter.pendingReaction !== null) {
    return encounter;
  }

  const rng = ctx.getRng('dice');
  const maxSteps = Math.max(40, encounter.turnOrder.length * 10);
  let shouldAdvanceIndex = advanceIndexFirst;

  for (let step = 0; step < maxSteps; step += 1) {
    if (shouldAdvanceIndex) {
      let nextIdx = encounter.activeTurnIndex + 1;
      let nextRound = encounter.roundNumber;
      if (nextIdx >= encounter.turnOrder.length) {
        nextIdx = 0;
        nextRound += 1;
        ctx.nextCombatRound();
      }
      encounter = {
        ...encounter,
        activeTurnIndex: nextIdx,
        roundNumber: nextRound,
      };
    }
    shouldAdvanceIndex = true;

    const activeParticipant = getActiveParticipant(encounter);
    if (activeParticipant === null) {
      break;
    }

    const activeActor = ctx.getActor(activeParticipant.actorId);
    if (activeActor === undefined || activeActor.vitality.lifeState === 'DEAD') {
      continue;
    }

    // Automatic Death Save at start of turn if actor is in AGONY
    if (activeActor.vitality.lifeState === 'AGONY') {
      const ds = rollActorDeathSave(rng, activeActor);
      ctx.setActor(ds.actor);
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: `combat.death_save:${activeActor.id}`,
        category: 'DEATH_SAVE',
        result: ds.roll,
      });
      if (ds.diedPermanently) {
        ctx.emitEvent({
          type: 'ACTOR_DIED_PERMANENTLY',
          actorId: ds.actor.id,
          isProtagonist: ds.actor.id === ctx.getProtagonistId(),
          causeOfDeathKey: ds.actor.vitality.causeOfDeathKey ?? 'death.succumbed_to_wounds',
        });
      }
      encounter = finalizeEncounterIfEnded(ctx, encounter);
      if (encounter.status !== 'ACTIVE') {
        return encounter;
      }
      if (ds.actor.vitality.lifeState !== 'ALIVE') {
        continue;
      }
    }

    const refreshedActor = ctx.getActor(activeParticipant.actorId);
    if (refreshedActor === undefined || refreshedActor.vitality.lifeState !== 'ALIVE') {
      continue;
    }

    // Periodic condition ticks at start of turn (BLEEDING / BURNED / POISONED) + automatic CON save
    let workingActor = refreshedActor;
    const periodicSpecs: ReadonlyArray<{
      readonly id: string;
      readonly dmgType: 'SLASHING' | 'FIRE' | 'POISON';
    }> = [
      { id: 'BLEEDING', dmgType: 'SLASHING' },
      { id: 'BURNED', dmgType: 'FIRE' },
      { id: 'POISONED', dmgType: 'POISON' },
    ];
    for (const pSpec of periodicSpecs) {
      const matchedCond = workingActor.conditions.find((c) => c.conditionId === pSpec.id);
      if (workingActor.vitality.lifeState === 'ALIVE' && matchedCond !== undefined) {
        const tickPool = rollDicePool(rng, { sides: 4, count: 1 });
        const dmgRes = applyDamageToActor(workingActor, tickPool.total, {
          damageType: pSpec.dmgType,
          causeKey: `combat.condition_tick:${pSpec.id.toLowerCase()}`,
          currentClockSeconds: ctx.getClock().totalSeconds,
          rng,
        });
        workingActor = dmgRes.actor;
        if (workingActor.vitality.lifeState === 'ALIVE') {
          const sheet = computeActorSheet(workingActor);
          const save = rollD20Check(rng, {
            category: 'SAVING_THROW',
            modifiers: [{ sourceKey: 'sheet.save.con', value: sheet.savingThrowModifiers.CON }],
            targetDcOrAc: matchedCond.saveDc ?? 12,
          });
          emitDiceChecks(ctx, `combat.condition_save:${pSpec.id.toLowerCase()}`, [save]);
          if (save.outcome === 'SUCCESS' || save.outcome === 'CRITICAL_SUCCESS') {
            workingActor = {
              ...workingActor,
              conditions: removeConditionById(workingActor.conditions, pSpec.id),
            };
          }
        }
      }
    }
    if (workingActor !== refreshedActor) {
      ctx.setActor(workingActor);
      encounter = finalizeEncounterIfEnded(ctx, encounter);
      if (encounter.status !== 'ACTIVE') {
        return encounter;
      }
      if (workingActor.vitality.lifeState !== 'ALIVE') {
        continue;
      }
    }

    // Surprised actors lose their Round 1 turn and clear surprise afterward
    if (activeParticipant.isSurprised) {
      encounter = updateParticipantInEncounter(encounter, activeParticipant.actorId, (p) => ({
        ...p,
        isSurprised: false,
        turnEconomy: createFreshTurnEconomy(workingActor, {
          keepHidden: false,
          reactionUsed: false,
        }),
      }));
      ctx.emitEvent({
        type: 'COMBAT_ACTION_RESOLVED',
        encounterId: encounter.encounterId,
        roundNumber: encounter.roundNumber,
        actorId: activeParticipant.actorId,
        targetActorId: null,
        actionKind: 'SURPRISED_SKIP',
        detailKey: 'combat.surprised_skip',
        damageDealt: 0,
        healingDone: 0,
      });
      continue;
    }

    // Incapacitated actors (STUNNED / PARALYZED / PETRIFIED / UNCONSCIOUS) skip turn + auto recovery save
    if (isActorIncapacitated(workingActor)) {
      let recoveredActor = workingActor;
      const incapCond = recoveredActor.conditions.find(
        (c) => c.conditionId === 'STUNNED' || c.conditionId === 'PARALYZED',
      );
      if (incapCond !== undefined) {
        const sheet = computeActorSheet(recoveredActor);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          modifiers: [{ sourceKey: 'sheet.save.con', value: sheet.savingThrowModifiers.CON }],
          targetDcOrAc: incapCond.saveDc ?? 13,
        });
        emitDiceChecks(ctx, 'combat.incapacitated_recovery_save', [save]);
        if (save.outcome === 'SUCCESS' || save.outcome === 'CRITICAL_SUCCESS') {
          let nextConds = removeConditionById(recoveredActor.conditions, 'STUNNED');
          nextConds = removeConditionById(nextConds, 'PARALYZED');
          recoveredActor = { ...recoveredActor, conditions: nextConds };
          ctx.setActor(recoveredActor);
        }
      }
      ctx.emitEvent({
        type: 'COMBAT_ACTION_RESOLVED',
        encounterId: encounter.encounterId,
        roundNumber: encounter.roundNumber,
        actorId: activeParticipant.actorId,
        targetActorId: null,
        actionKind: 'INCAPACITATED_SKIP',
        detailKey: 'combat.incapacitated_skip',
        damageDealt: 0,
        healingDone: 0,
      });
      continue;
    }

    // Reset actor's turn economy (including reaction reset at start of their own turn)
    encounter = updateParticipantInEncounter(encounter, activeParticipant.actorId, (p) => ({
      ...p,
      turnEconomy: createFreshTurnEconomy(workingActor, {
        keepHidden: p.turnEconomy.isHidden,
        reactionUsed: false,
      }),
    }));

    // Also clear Arcane Aegis at start of caster's turn (lasts until start of next turn)
    if (workingActor.activeClassStates.arcaneAegisActive) {
      ctx.setActor({
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          arcaneAegisActive: false,
        },
      });
    }

    if (activeParticipant.controlMode === 'PLAYER_MANUAL') {
      ctx.setCombatEncounter(encounter);
      return encounter;
    }

    if (activeParticipant.controlMode === 'SUMMON_COMMANDED') {
      // Summons act exclusively when commanded by their Summoner's Bonus/Main Action
      continue;
    }

    if (
      activeParticipant.controlMode === 'ALLY_AUTO_AI' ||
      activeParticipant.controlMode === 'BEAST_HYBRID'
    ) {
      const actorsMap = readAllActorsMap(ctx, encounter);
      const allyRes =
        activeParticipant.controlMode === 'ALLY_AUTO_AI'
          ? executeAutoAllyTurn(
              rng,
              encounter,
              actorsMap,
              activeParticipant.actorId,
              ctx.getClock().totalSeconds,
            )
          : executeHybridBeastTurn(
              rng,
              encounter,
              actorsMap,
              activeParticipant.actorId,
              ctx.getClock().totalSeconds,
            );
      encounter = allyRes.encounter;
      for (const updated of Object.values(allyRes.updatedActors)) {
        ctx.setActor(updated);
        if (updated.vitality.lifeState === 'DEAD') {
          ctx.emitEvent({
            type: 'ACTOR_DIED_PERMANENTLY',
            actorId: updated.id,
            isProtagonist: updated.id === ctx.getProtagonistId(),
            causeOfDeathKey: updated.vitality.causeOfDeathKey ?? 'death.combat',
          });
        }
      }
      emitDiceChecks(ctx, allyRes.detailKey, allyRes.checkResults);
      ctx.emitEvent({
        type: 'COMBAT_ACTION_RESOLVED',
        encounterId: encounter.encounterId,
        roundNumber: encounter.roundNumber,
        actorId: activeParticipant.actorId,
        targetActorId: allyRes.targetActorId,
        actionKind: activeParticipant.controlMode,
        detailKey: allyRes.detailKey,
        damageDealt: allyRes.damageDealt,
        healingDone: 0,
      });
      encounter = finalizeEncounterIfEnded(ctx, encounter);
      if (encounter.status !== 'ACTIVE') {
        return encounter;
      }
      continue;
    }

    // Execute deterministic HOSTILE turn
    const actorsMap = readAllActorsMap(ctx, encounter);
    const aiRes = executeHostileCombatTurn(
      rng,
      encounter,
      actorsMap,
      activeParticipant.actorId,
      ctx.getClock().totalSeconds,
    );
    encounter = aiRes.encounter;

    for (const updated of Object.values(aiRes.updatedActors)) {
      ctx.setActor(updated);
      if (updated.vitality.lifeState === 'DEAD') {
        ctx.emitEvent({
          type: 'ACTOR_DIED_PERMANENTLY',
          actorId: updated.id,
          isProtagonist: updated.id === ctx.getProtagonistId(),
          causeOfDeathKey: updated.vitality.causeOfDeathKey ?? 'death.combat',
        });
      }
    }

    emitDiceChecks(ctx, aiRes.detailKey, aiRes.checkResults);
    ctx.emitEvent({
      type: 'COMBAT_ACTION_RESOLVED',
      encounterId: encounter.encounterId,
      roundNumber: encounter.roundNumber,
      actorId: activeParticipant.actorId,
      targetActorId: aiRes.targetActorId,
      actionKind: 'HOSTILE_AI',
      detailKey: aiRes.detailKey,
      damageDealt: aiRes.damageDealt,
      healingDone: 0,
    });

    if (aiRes.reactionPrompted !== null) {
      ctx.setCombatEncounter(encounter);
      ctx.emitEvent({
        type: 'COMBAT_REACTION_PROMPTED',
        encounterId: encounter.encounterId,
        windowId: aiRes.reactionPrompted.windowId,
        reactorActorId: aiRes.reactionPrompted.reactorActorId,
        triggerSourceActorId: aiRes.reactionPrompted.triggerSourceActorId,
        triggerKind: aiRes.reactionPrompted.triggerKind,
        optionIds: aiRes.reactionPrompted.availableOptions.map((o) => o.optionId),
      });
      return encounter;
    }

    encounter = finalizeEncounterIfEnded(ctx, encounter);
    if (encounter.status !== 'ACTIVE') {
      return encounter;
    }
  }

  ctx.setCombatEncounter(encounter);
  return encounter;
}

export function startCombatEncounter(
  ctx: TurnExecutionContext,
  encounterId: string,
  participantInputs: readonly StartCombatParticipantInput[],
  options?: {
    readonly ambushSide?: CombatSide | null;
    readonly surprisedActorIds?: readonly string[];
  },
): CombatEncounterState {
  if (ctx.getCombatEncounter()?.status === 'ACTIVE') {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.already_active');
  }

  const actorsMap: Record<string, ActorState> = {};
  for (const entry of participantInputs) {
    const actor = ctx.getActor(entry.actorId);
    if (actor === undefined) {
      throw new CommandRejectedError(
        'ACTOR_NOT_FOUND',
        `error.combat.actor_missing:${entry.actorId}`,
      );
    }
    const prepared = prepareActorForCombatStart(actor);
    ctx.setActor(prepared);
    actorsMap[prepared.id] = prepared;
  }

  if (ctx.getCombatRound() === null) {
    ctx.startCombat();
  }

  const rng = ctx.getRng('dice');
  const initRes = createCombatEncounterState(
    rng,
    encounterId,
    participantInputs,
    actorsMap,
    options,
  );
  for (const item of initRes.initiativeChecks) {
    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `combat.initiative:${item.actorId}`,
      category: 'ABILITY_CHECK',
      result: item.check,
    });
  }

  return advanceCombatUntilPlayerDecision(ctx, initRes.encounter, false);
}

export function resolvePendingReactionAndContinue(
  ctx: TurnExecutionContext,
  optionId: CombatReactionOptionId,
): CombatEncounterState {
  const encounter = ctx.getCombatEncounter();
  if (encounter === null || encounter.status !== 'ACTIVE' || encounter.pendingReaction === null) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.no_pending_reaction');
  }

  const window = encounter.pendingReaction;
  const isValidOption = window.availableOptions.some((o) => o.optionId === optionId);
  if (!isValidOption) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.combat.invalid_reaction_option:${optionId}`,
    );
  }

  const reactor = ctx.getActor(window.reactorActorId);
  const attacker = ctx.getActor(window.triggerSourceActorId);
  if (reactor === undefined || attacker === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', 'error.combat.reaction_actor_missing');
  }

  const rng = ctx.getRng('dice');
  const rxRes = resolveVoluntaryReactionChoice(
    rng,
    window,
    optionId,
    reactor,
    attacker,
    ctx.getClock().totalSeconds,
  );

  ctx.setActor(rxRes.reactor);
  ctx.setActor(rxRes.attacker);
  emitDiceChecks(ctx, rxRes.detailKey, rxRes.checkResults);

  if (rxRes.reactor.vitality.lifeState === 'DEAD') {
    ctx.emitEvent({
      type: 'ACTOR_DIED_PERMANENTLY',
      actorId: rxRes.reactor.id,
      isProtagonist: rxRes.reactor.id === ctx.getProtagonistId(),
      causeOfDeathKey: rxRes.reactor.vitality.causeOfDeathKey ?? 'death.combat',
    });
  }
  if (rxRes.attacker.vitality.lifeState === 'DEAD') {
    ctx.emitEvent({
      type: 'ACTOR_DIED_PERMANENTLY',
      actorId: rxRes.attacker.id,
      isProtagonist: rxRes.attacker.id === ctx.getProtagonistId(),
      causeOfDeathKey: rxRes.attacker.vitality.causeOfDeathKey ?? 'death.combat',
    });
  }

  let nextEncounter = updateParticipantInEncounter(encounter, window.reactorActorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      reactionUsed: rxRes.reactionConsumed ? true : p.turnEconomy.reactionUsed,
    },
  }));
  nextEncounter = {
    ...nextEncounter,
    pendingReaction: null,
    totalDamageTakenByPlayer: nextEncounter.totalDamageTakenByPlayer + rxRes.finalDamageTaken,
    totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + rxRes.counterDamageDealt,
  };

  ctx.emitEvent({
    type: 'COMBAT_ACTION_RESOLVED',
    encounterId: nextEncounter.encounterId,
    roundNumber: nextEncounter.roundNumber,
    actorId: window.reactorActorId,
    targetActorId: window.triggerSourceActorId,
    actionKind: 'REACTION',
    detailKey: rxRes.detailKey,
    damageDealt: rxRes.counterDamageDealt,
    healingDone: 0,
  });

  return advanceCombatUntilPlayerDecision(ctx, nextEncounter, true);
}
