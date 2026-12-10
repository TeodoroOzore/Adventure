import type { RollModifier } from '../../core/contracts/dice-contracts.js';
import type { CommandRegistry } from '../../core/engine/command-bus.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import {
  prepareActorForCombatStart,
  resetActorAfterCombat,
} from '../classes/dual-resource-pools.js';
import { evaluateD20Outcome, rollD20Check } from '../dice/d20-resolution.js';
import type {
  ApplyActorDamageCommand,
  CreateProtagonistCommand,
  HealActorCommand,
  PerformActorCheckCommand,
  RollActorDeathSaveCommand,
} from './actor-command-types.js';
import { applyDamageToActor } from './actor-damage.js';
import { createActor } from './actor-factory.js';
import { computeActorSheet } from './actor-sheet.js';
import { healActor, rollActorDeathSave } from './actor-vitality-and-saves.js';

export function registerActorCombatAndVitalityCommands(registry: CommandRegistry): void {
  registry.register('START_COMBAT', (ctx) => {
    ctx.startCombat();
    for (const actor of ctx.listActors()) {
      if (actor.vitality.lifeState !== 'DEAD') {
        ctx.setActor(prepareActorForCombatStart(actor));
      }
    }
  });

  registry.register('END_COMBAT', (ctx) => {
    ctx.endCombat();
    for (const actor of ctx.listActors()) {
      if (actor.vitality.lifeState !== 'DEAD') {
        const sheet = computeActorSheet(actor);
        ctx.setActor(resetActorAfterCombat(actor, sheet.effectiveAttributes));
      }
    }
  });

  registry.register<CreateProtagonistCommand>('CREATE_PROTAGONIST', (ctx, cmd) => {
    const actor = createActor({
      id: cmd.payload.id,
      name: cmd.payload.name,
      kind: 'PROTAGONIST',
      raceId: cmd.payload.raceId,
      classId: cmd.payload.classId,
      baseAttributes: cmd.payload.baseAttributes,
      attributeMethod: cmd.payload.attributeMethod,
      ...(cmd.payload.subclassOrPactId !== undefined
        ? { subclassOrPactId: cmd.payload.subclassOrPactId }
        : {}),
      ...(cmd.payload.chosenRacialAttributes !== undefined
        ? { chosenRacialAttributes: cmd.payload.chosenRacialAttributes }
        : {}),
      ...(cmd.payload.chosenClassSkills !== undefined
        ? { chosenClassSkills: cmd.payload.chosenClassSkills }
        : {}),
      ...(cmd.payload.extraSkillProficiencies !== undefined
        ? { extraSkillProficiencies: cmd.payload.extraSkillProficiencies }
        : {}),
      ...(cmd.payload.skillExpertise !== undefined
        ? { skillExpertise: cmd.payload.skillExpertise }
        : {}),
      ...(cmd.payload.weaponMasteries !== undefined
        ? { weaponMasteries: cmd.payload.weaponMasteries }
        : {}),
      ...(cmd.payload.initialInventory !== undefined
        ? { initialInventory: cmd.payload.initialInventory }
        : {}),
    });
    ctx.registerActor(actor, { asProtagonist: true });
  });

  registry.register<PerformActorCheckCommand>('PERFORM_ACTOR_CHECK', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    if (actor.vitality.lifeState === 'DEAD') {
      throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
    }

    const sheet = computeActorSheet(actor);
    const modifiers: RollModifier[] = [];

    if (cmd.payload.skillId !== undefined) {
      modifiers.push({
        sourceKey: `skill.${cmd.payload.skillId.toLowerCase()}`,
        value: sheet.skillModifiers[cmd.payload.skillId],
      });
    } else if (cmd.payload.abilityId !== undefined) {
      const modValue =
        cmd.payload.category === 'SAVING_THROW'
          ? sheet.savingThrowModifiers[cmd.payload.abilityId] +
            (cmd.payload.isMagicalMentalEffect === true ? sheet.mentalSaveBonus : 0)
          : sheet.abilityModifiers[cmd.payload.abilityId];
      modifiers.push({
        sourceKey: `ability.${cmd.payload.abilityId.toLowerCase()}`,
        value: modValue,
      });
    }

    if (cmd.payload.extraModifiers !== undefined) {
      modifiers.push(...cmd.payload.extraModifiers);
    }

    const diceRng = ctx.getRng('dice');
    const pendingInsp = actor.activeClassStates.pendingInspirationDieSides;
    if (pendingInsp !== null) {
      const inspRoll = diceRng.nextInt(1, pendingInsp);
      modifiers.push({
        sourceKey: 'bard.inspiration',
        value: inspRoll,
      });
      ctx.setActor({
        ...actor,
        activeClassStates: {
          ...actor.activeClassStates,
          pendingInspirationDieSides: null,
        },
      });
    }

    const gnomishMagicAdv =
      cmd.payload.category === 'SAVING_THROW' &&
      cmd.payload.isMagicalMentalEffect === true &&
      sheet.magicMentalSaveAdvantage &&
      cmd.payload.abilityId !== undefined &&
      ['INT', 'WIS', 'CHA'].includes(cmd.payload.abilityId);

    const conditionDisadvantage =
      (cmd.payload.category === 'ATTACK_ROLL' && sheet.disadvantageOnAttacks) ||
      (cmd.payload.category === 'SAVING_THROW' && sheet.disadvantageOnSaves) ||
      ((cmd.payload.category === 'SKILL_CHECK' ||
        cmd.payload.category === 'ABILITY_CHECK' ||
        cmd.payload.category === 'CONTEST') &&
        sheet.disadvantageOnChecks);

    const effectiveTarget =
      cmd.payload.category === 'ATTACK_ROLL'
        ? cmd.payload.baseDcOrAc
        : cmd.payload.baseDcOrAc + sheet.checkDcPenalty;

    const barbStrAdvantage =
      actor.activeClassStates.furyActive &&
      (cmd.payload.category === 'SAVING_THROW' ||
        cmd.payload.category === 'ABILITY_CHECK' ||
        cmd.payload.category === 'SKILL_CHECK') &&
      (cmd.payload.abilityId === 'STR' || cmd.payload.skillId === 'ATHLETICS');

    const monkPatientDexAdvantage =
      actor.activeClassStates.patientDefenseActive &&
      cmd.payload.category === 'SAVING_THROW' &&
      cmd.payload.abilityId === 'DEX';

    const barbDangerSenseDexAdvantage =
      actor.classId === 'BARBARIAN' &&
      actor.level >= 2 &&
      cmd.payload.category === 'SAVING_THROW' &&
      cmd.payload.abilityId === 'DEX' &&
      !actor.conditions.some((c) => c.conditionId === 'PARALYZED');

    let result = rollD20Check(ctx.getRng('dice'), {
      category: cmd.payload.category,
      targetDcOrAc: effectiveTarget,
      modifiers,
      advantageSources:
        (cmd.payload.advantageSources ?? 0) +
        (gnomishMagicAdv ? 1 : 0) +
        (barbStrAdvantage ? 1 : 0) +
        (monkPatientDexAdvantage ? 1 : 0) +
        (barbDangerSenseDexAdvantage ? 1 : 0),
      disadvantageSources: (cmd.payload.disadvantageSources ?? 0) + (conditionDisadvantage ? 1 : 0),
    });

    if (
      cmd.payload.skillId !== undefined &&
      actor.skillProficiencies.includes(cmd.payload.skillId) &&
      sheet.progression.hasReliableTalent &&
      result.naturalRoll >= 2 &&
      result.naturalRoll < 10
    ) {
      const elevatedTotal = 10 + result.modifiersTotal;
      const evaluated = evaluateD20Outcome(10, elevatedTotal, effectiveTarget);
      result = {
        ...result,
        naturalRoll: 10,
        total: elevatedTotal,
        outcome: evaluated.outcome,
        succeeded: evaluated.succeeded,
      };
    }

    // Bard Lv 9 Silver Tongue: floors natural 2..7 to 8 on PERSUASION, DECEPTION, PERFORMANCE (NEVER overrides Natural 1!)
    if (
      actor.classId === 'BARD' &&
      actor.level >= 9 &&
      cmd.payload.skillId !== undefined &&
      (cmd.payload.skillId === 'PERSUASION' ||
        cmd.payload.skillId === 'DECEPTION' ||
        cmd.payload.skillId === 'PERFORMANCE') &&
      result.naturalRoll >= 2 &&
      result.naturalRoll < 8
    ) {
      const elevatedTotal = 8 + result.modifiersTotal;
      const evaluated = evaluateD20Outcome(8, elevatedTotal, effectiveTarget);
      result = {
        ...result,
        naturalRoll: 8,
        total: elevatedTotal,
        outcome: evaluated.outcome,
        succeeded: evaluated.succeeded,
      };
    }

    // Barbarian Lv 18 Indomitable Might: floors STR check/save total at STR score (NEVER overrides Natural 1!)
    if (
      sheet.progression.barbarianHasIndomitableMight &&
      result.naturalRoll >= 2 &&
      (cmd.payload.abilityId === 'STR' || cmd.payload.skillId === 'ATHLETICS') &&
      result.total < sheet.effectiveAttributes.STR
    ) {
      const strFloorTotal = sheet.effectiveAttributes.STR;
      const evaluated = evaluateD20Outcome(result.naturalRoll, strFloorTotal, effectiveTarget);
      result = {
        ...result,
        total: strFloorTotal,
        outcome: evaluated.outcome,
        succeeded: evaluated.succeeded,
      };
    }

    if (
      cmd.payload.category === 'ATTACK_ROLL' &&
      result.naturalRoll >= sheet.progression.criticalHitMinNaturalRoll &&
      result.naturalRoll < 20
    ) {
      result = {
        ...result,
        outcome: 'CRITICAL_SUCCESS',
        succeeded: true,
      };
    }

    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: cmd.payload.checkKey,
      category: cmd.payload.category,
      result,
    });

    if (cmd.payload.durationSeconds !== undefined && cmd.payload.durationSeconds > 0) {
      ctx.advanceTime(cmd.payload.durationSeconds, `actor_check:${cmd.payload.checkKey}`);
    }
  });

  registry.register<ApplyActorDamageCommand>('APPLY_ACTOR_DAMAGE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    if (actor.vitality.lifeState === 'DEAD') {
      throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
    }

    const outcome = applyDamageToActor(actor, cmd.payload.amount, {
      ...(cmd.payload.damageType !== undefined ? { damageType: cmd.payload.damageType } : {}),
      ...(cmd.payload.isCriticalHit !== undefined
        ? { isCriticalHit: cmd.payload.isCriticalHit }
        : {}),
      causeKey: cmd.payload.causeKey,
      currentClockSeconds: ctx.getClock().totalSeconds,
      rng: ctx.getRng('dice'),
    });
    ctx.setActor(outcome.actor);

    if (
      outcome.concentrationCheckResult !== null &&
      outcome.concentrationCheckResult !== undefined
    ) {
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: `concentration.save:${actor.id}`,
        category: 'SAVING_THROW',
        result: outcome.concentrationCheckResult,
      });
    }

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: outcome.actor.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: outcome.actor.vitality.lifeState,
      deathSaveSuccesses: outcome.actor.vitality.deathSaves.successes,
      deathSaveFailures: outcome.actor.vitality.deathSaves.failures,
      reasonKey: cmd.payload.causeKey,
    });

    if (outcome.enteredAgony) {
      ctx.emitEvent({
        type: 'ACTOR_CONDITION_CHANGED',
        actorId: actor.id,
        conditionId: 'AGONY',
        category: 'PHYSICAL',
        change: 'APPLIED',
        severity: 1,
      });
    }

    if (outcome.diedPermanently) {
      ctx.emitEvent({
        type: 'ACTOR_DIED_PERMANENTLY',
        actorId: actor.id,
        isProtagonist: ctx.getProtagonistId() === actor.id,
        causeOfDeathKey: cmd.payload.causeKey,
      });
    }
  });

  registry.register<HealActorCommand>('HEAL_ACTOR', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const healed = healActor(actor, cmd.payload.amount);
    ctx.setActor(healed);

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: healed.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: healed.vitality.lifeState,
      deathSaveSuccesses: 0,
      deathSaveFailures: 0,
      reasonKey: cmd.payload.reasonKey,
    });
  });

  registry.register<RollActorDeathSaveCommand>('ROLL_ACTOR_DEATH_SAVE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const resolution = rollActorDeathSave(
      ctx.getRng('dice'),
      actor,
      cmd.payload.causeKey !== undefined ? { causeKey: cmd.payload.causeKey } : undefined,
    );
    ctx.setActor(resolution.actor);

    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `death_save:${actor.id}`,
      category: 'DEATH_SAVE',
      result: resolution.roll,
    });

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: resolution.actor.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: resolution.actor.vitality.lifeState,
      deathSaveSuccesses: resolution.actor.vitality.deathSaves.successes,
      deathSaveFailures: resolution.actor.vitality.deathSaves.failures,
      reasonKey: 'vitality.death_save',
    });

    if (resolution.diedPermanently) {
      ctx.emitEvent({
        type: 'ACTOR_DIED_PERMANENTLY',
        actorId: actor.id,
        isProtagonist: ctx.getProtagonistId() === actor.id,
        causeOfDeathKey: resolution.actor.vitality.causeOfDeathKey ?? 'death.succumbed_to_wounds',
      });
    }
  });
}
