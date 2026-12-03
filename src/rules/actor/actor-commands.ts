import type { AppliedCondition } from '../../core/contracts/actor-state.js';
import type { CommandRegistry } from '../../core/engine/command-bus.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import { createAppliedCondition } from '../conditions/condition-catalog.js';
import { studyExternalSpellForMage } from '../spells/mage-external-study.js';
import { resolveActorSpellCast } from '../spells/spell-casting.js';
import { learnSpellForActor, unlockRewardSpellForActor } from '../spells/spell-learning.js';
import { registerActorCombatAndVitalityCommands } from './actor-combat-and-check-commands.js';
import type {
  ApplyActorConditionCommand,
  AttuneActorItemCommand,
  CastActorSpellCommand,
  EquipActorItemCommand,
  LearnActorSpellCommand,
  MoveActorPositionCommand,
  PerformActorRestCommand,
  StudyMageExternalSpellCommand,
  UnattuneActorItemCommand,
  UnlockActorRewardSpellCommand,
} from './actor-command-types.js';
import {
  attuneActorToItem,
  equipActorItem,
  moveActorCombatPosition,
  unattuneActorFromItem,
} from './actor-masteries-and-positioning.js';
import { performActorRest } from './actor-progression-and-rest.js';
import { computeActorSheet } from './actor-sheet.js';
import { advanceActorConditionsOnTimeHook } from './actor-time-hooks.js';
import { upsertConditionList } from './actor-types.js';

export * from './actor-command-types.js';

export function registerActorCommands(registry: CommandRegistry): CommandRegistry {
  registry.registerTimeHook(advanceActorConditionsOnTimeHook);
  registerActorCombatAndVitalityCommands(registry);

  registry.register<EquipActorItemCommand>('EQUIP_ACTOR_ITEM', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(equipActorItem(actor, cmd.payload.instanceId, cmd.payload.slot));
  });

  registry.register<AttuneActorItemCommand>('ATTUNE_ACTOR_ITEM', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.attunement.cannot_attune_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const attuned = attuneActorToItem(actor, cmd.payload.instanceId);
    ctx.setActor(attuned);
    ctx.advanceTime(TIME_SECONDS.ATTUNEMENT, `attunement:${cmd.payload.instanceId}`);
  });

  registry.register<UnattuneActorItemCommand>('UNATTUNE_ACTOR_ITEM', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.attunement.cannot_unattune_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const unattuned = unattuneActorFromItem(actor, cmd.payload.instanceId);
    ctx.setActor(unattuned);
    const elapsed = cmd.payload.durationSeconds ?? TIME_SECONDS.ATTUNEMENT;
    if (elapsed > 0) {
      ctx.advanceTime(elapsed, `unattunement:${cmd.payload.instanceId}`);
    }
  });

  registry.register<UnlockActorRewardSpellCommand>('UNLOCK_ACTOR_REWARD_SPELL', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(unlockRewardSpellForActor(actor, cmd.payload.spellId));
  });

  registry.register<LearnActorSpellCommand>('LEARN_ACTOR_SPELL', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(learnSpellForActor(actor, cmd.payload.spellId));
  });

  registry.register<CastActorSpellCommand>('CAST_ACTOR_SPELL', (ctx, cmd) => {
    if (cmd.payload.asRitual === true && ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.spell.cannot_cast_ritual_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const sheet = computeActorSheet(actor);
    const outcome = resolveActorSpellCast(actor, cmd.payload.spellId, {
      ...(cmd.payload.asRitual !== undefined ? { asRitual: cmd.payload.asRitual } : {}),
      inCombat: ctx.getCombatRound() !== null,
      ...(cmd.payload.variantId !== undefined ? { variantId: cmd.payload.variantId } : {}),
      ...(cmd.payload.repositionToBand !== undefined
        ? { repositionToBand: cmd.payload.repositionToBand }
        : {}),
      ...(cmd.payload.summonPosition !== undefined
        ? { summonPosition: cmd.payload.summonPosition }
        : {}),
      ...(cmd.payload.spendMageEruditionForManaDiscount !== undefined
        ? {
            spendMageEruditionForManaDiscount: cmd.payload.spendMageEruditionForManaDiscount,
          }
        : {}),
      ...(cmd.payload.spendMageEruditionForDcBoost !== undefined
        ? { spendMageEruditionForDcBoost: cmd.payload.spendMageEruditionForDcBoost }
        : {}),
      ...(cmd.payload.useArchmageSovereignSurge !== undefined
        ? { useArchmageSovereignSurge: cmd.payload.useArchmageSovereignSurge }
        : {}),
      ...(cmd.payload.sorcererMetamagicMods !== undefined
        ? { sorcererMetamagicMods: cmd.payload.sorcererMetamagicMods }
        : {}),
      ...(cmd.payload.sorcererTransmutedElement !== undefined
        ? { sorcererTransmutedElement: cmd.payload.sorcererTransmutedElement }
        : {}),
      ...(cmd.payload.spendWarlockFavorMode !== undefined
        ? { spendWarlockFavorMode: cmd.payload.spendWarlockFavorMode }
        : {}),
      ...(cmd.payload.targetIsHexed !== undefined
        ? { targetIsHexed: cmd.payload.targetIsHexed }
        : {}),
      blockedActionTags: sheet.blockedActionTags,
    });
    ctx.setActor(outcome.actor);
    if (ctx.getCombatRound() === null && outcome.durationSeconds > 0) {
      ctx.advanceTime(outcome.durationSeconds, `cast_spell:${cmd.payload.spellId}`);
    }
  });

  registry.register<MoveActorPositionCommand>('MOVE_ACTOR_POSITION', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const moved = moveActorCombatPosition(actor, cmd.payload.targetPosition, {
      ...(cmd.payload.spendFullMainActionWhenSlowed !== undefined
        ? { spendFullMainActionWhenSlowed: cmd.payload.spendFullMainActionWhenSlowed }
        : {}),
    });
    ctx.setActor(moved);
  });

  registry.register<PerformActorRestCommand>('PERFORM_ACTOR_REST', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.rest.cannot_rest_in_combat');
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const rested = performActorRest(actor, cmd.payload.restKind, {
      ...(cmd.payload.hitDiceToSpend !== undefined
        ? { hitDiceToSpend: cmd.payload.hitDiceToSpend }
        : {}),
      rng: ctx.getRng('dice'),
      ...(cmd.payload.retrainWeaponMastery !== undefined
        ? { retrainWeaponMastery: cmd.payload.retrainWeaponMastery }
        : {}),
    });
    ctx.setActor(rested);
    const restSeconds =
      cmd.payload.restKind === 'SHORT_REST'
        ? TIME_SECONDS.SHORT_REST
        : cmd.payload.restKind === 'TRANCE'
          ? TIME_SECONDS.TRANCE
          : TIME_SECONDS.LONG_REST;
    ctx.advanceTime(restSeconds, `rest:${cmd.payload.restKind.toLowerCase()}`);
  });

  registry.register<StudyMageExternalSpellCommand>('STUDY_MAGE_EXTERNAL_SPELL', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.spell.cannot_study_in_combat');
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const sheet = computeActorSheet(actor);
    const res = studyExternalSpellForMage(ctx.getRng('dice'), actor, cmd.payload.spellId, {
      ...(cmd.payload.hasScrollOrTomeSource !== undefined
        ? { hasScrollOrTomeSource: cmd.payload.hasScrollOrTomeSource }
        : {}),
      effectiveIntScore: sheet.effectiveAttributes.INT,
    });
    ctx.setActor(res.actor);
    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `study_spell:${cmd.payload.spellId}`,
      category: 'SKILL_CHECK',
      result: res.checkResult,
    });
    ctx.advanceTime(res.studyDurationSeconds, `study_spell:${cmd.payload.spellId}`);
  });

  registry.register<ApplyActorConditionCommand>('APPLY_ACTOR_CONDITION', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    let applied: AppliedCondition;
    try {
      applied = createAppliedCondition({
        conditionId: cmd.payload.conditionId,
        sourceKey: cmd.payload.sourceKey,
        ...(cmd.payload.severity !== undefined ? { severity: cmd.payload.severity } : {}),
        ...(cmd.payload.durationSeconds !== undefined
          ? { durationSeconds: cmd.payload.durationSeconds }
          : {}),
      });
    } catch (err: unknown) {
      if (err instanceof RangeError) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.condition.invalid');
      }
      throw err;
    }

    const sheet = computeActorSheet(actor);
    if (
      (sheet.progression.monkHasDiseaseImmunity || sheet.progression.druidHasDiseaseImmunity) &&
      applied.category === 'DISEASE'
    ) {
      return;
    }

    const nextConditions = upsertConditionList(actor.conditions, applied);
    ctx.setActor({
      ...actor,
      conditions: nextConditions,
    });

    ctx.emitEvent({
      type: 'ACTOR_CONDITION_CHANGED',
      actorId: actor.id,
      conditionId: applied.conditionId,
      category: applied.category,
      change: 'APPLIED',
      severity: applied.severity,
    });
  });

  return registry;
}
