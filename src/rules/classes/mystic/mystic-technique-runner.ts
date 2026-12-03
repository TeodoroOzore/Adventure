import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { CommandRegistry } from '../../../core/engine/command-bus.js';
import { CommandRejectedError, type GameCommand } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import {
  bindSummonerEntityBlueprint,
  rehearseBardSpell,
  studyMageGrimoireThesis,
} from '../../spells/spell-learning.js';
import { DRUID_TECHNIQUES, executeDruidTechnique } from './druid/druid-techniques.js';
import { MAGE_TECHNIQUES, executeMageTechnique } from './mage/mage-techniques.js';
import type {
  EternalFlameBlessingId,
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
  MysticTechniqueId,
} from './mystic-technique-types.js';
import { PRIEST_TECHNIQUES, executePriestTechnique } from './priest/priest-techniques.js';
import { SORCERER_TECHNIQUES, executeSorcererTechnique } from './sorcerer/sorcerer-techniques.js';
import { SUMMONER_TECHNIQUES, executeSummonerTechnique } from './summoner/summoner-techniques.js';
import { WARLOCK_TECHNIQUES, executeWarlockTechnique } from './warlock/warlock-techniques.js';

export type {
  EternalFlameBlessingId,
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
  MysticTechniqueId,
};

export const MYSTIC_TECHNIQUE_CATALOG: Readonly<
  Record<MysticTechniqueId, MysticTechniqueDefinition>
> = {
  ...MAGE_TECHNIQUES,
  ...PRIEST_TECHNIQUES,
  ...SORCERER_TECHNIQUES,
  ...WARLOCK_TECHNIQUES,
  ...SUMMONER_TECHNIQUES,
  ...DRUID_TECHNIQUES,
};

export function executeMysticTechnique(
  rng: RngCursor,
  actor: ActorState,
  input: ExecuteMysticTechniqueInput,
): ExecuteMysticTechniqueResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const spec = MYSTIC_TECHNIQUE_CATALOG[input.techniqueId];
  if (actor.classId !== spec.classId) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.class.mismatch:${spec.classId}`,
    );
  }
  if (actor.level < spec.minLevel) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.technique.level_locked:${spec.minLevel}`,
    );
  }

  const sheet = computeActorSheet(actor);
  const baseEmpty: ExecuteMysticTechniqueResult = {
    actor,
    targetActor: input.targetActor ?? null,
    checkResult: null,
    damageDealt: 0,
    damageType: null,
    healingDone: 0,
    prayerBlessing: null,
    triggeredOverdriveIds: [],
    rollBonusGranted: 0,
    enemySavePenalty: 0,
  };

  switch (spec.classId) {
    case 'MAGE':
      return executeMageTechnique(rng, actor, sheet, input, baseEmpty);
    case 'PRIEST':
      return executePriestTechnique(rng, actor, sheet, input, baseEmpty);
    case 'SORCERER':
      return executeSorcererTechnique(actor, sheet, input, baseEmpty);
    case 'WARLOCK':
      return executeWarlockTechnique(rng, actor, sheet, input, baseEmpty);
    case 'SUMMONER':
      return executeSummonerTechnique(rng, actor, sheet, input, baseEmpty);
    case 'DRUID':
      return executeDruidTechnique(rng, actor, sheet, input, baseEmpty);
    default:
      return baseEmpty;
  }
}

export type ExecuteMysticTechniqueCommand = GameCommand<
  'EXECUTE_MYSTIC_TECHNIQUE',
  {
    readonly actorId: string;
    readonly techniqueId: MysticTechniqueId;
    readonly targetActorId?: string;
    readonly polarity?: 'RADIANT' | 'NECROTIC';
    readonly fontDirection?: 'MANA_TO_METAMAGIC' | 'METAMAGIC_TO_MANA';
    readonly summonInstanceId?: string;
  }
>;

export type StudyMageThesisCommand = GameCommand<
  'STUDY_MAGE_THESIS',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type BindSummonerEntityCommand = GameCommand<
  'BIND_SUMMONER_ENTITY',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type RehearseBardSpellCommand = GameCommand<
  'REHEARSE_BARD_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export function registerMysticTechniqueCommands(registry: CommandRegistry): CommandRegistry {
  registry.register<ExecuteMysticTechniqueCommand>('EXECUTE_MYSTIC_TECHNIQUE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const target =
      cmd.payload.targetActorId !== undefined ? ctx.getActor(cmd.payload.targetActorId) : undefined;

    const res = executeMysticTechnique(ctx.getRng('dice'), actor, {
      techniqueId: cmd.payload.techniqueId,
      ...(target !== undefined ? { targetActor: target } : {}),
      ...(cmd.payload.polarity !== undefined ? { polarity: cmd.payload.polarity } : {}),
      ...(cmd.payload.fontDirection !== undefined
        ? { fontDirection: cmd.payload.fontDirection }
        : {}),
      ...(cmd.payload.summonInstanceId !== undefined
        ? { summonInstanceId: cmd.payload.summonInstanceId }
        : {}),
    });

    ctx.setActor(res.actor);
    if (res.targetActor !== null) {
      ctx.setActor(res.targetActor);
    }
    if (res.checkResult !== null) {
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: `mystic_tech:${cmd.payload.techniqueId.toLowerCase()}`,
        category: res.checkResult.category,
        result: res.checkResult,
      });
    }
  });

  registry.register<StudyMageThesisCommand>('STUDY_MAGE_THESIS', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.spell.cannot_study_in_combat');
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const res = studyMageGrimoireThesis(actor, cmd.payload.spellId);
    ctx.setActor(res.actor);
    ctx.advanceTime(res.durationSeconds, `study_thesis:${cmd.payload.spellId}`);
  });

  registry.register<BindSummonerEntityCommand>('BIND_SUMMONER_ENTITY', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.summoner.cannot_bind_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const res = bindSummonerEntityBlueprint(actor, cmd.payload.spellId);
    ctx.setActor(res.actor);
    ctx.advanceTime(res.durationSeconds, `bind_entity:${cmd.payload.spellId}`);
  });

  registry.register<RehearseBardSpellCommand>('REHEARSE_BARD_SPELL', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.bard.cannot_rehearse_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const res = rehearseBardSpell(actor, cmd.payload.spellId);
    ctx.setActor(res.actor);
    ctx.advanceTime(res.durationSeconds, `rehearse_spell:${cmd.payload.spellId}`);
  });

  return registry;
}
