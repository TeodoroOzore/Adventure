import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { ClassId } from '../../../core/contracts/ancestries-and-classes.js';
import type { CommandRegistry } from '../../../core/engine/command-bus.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import {
  type ClassWorldActionDefinition,
  type ClassWorldActionExecutionOptions,
  type ClassWorldActionOutcome,
  type ClassWorldActionRequirementFailure,
  type ExecuteClassWorldActionCommand,
  evaluateClassWorldActionRequirements,
} from './class-world-action-types.js';
import {
  HYBRID_OUT_OF_COMBAT_ACTIONS,
  executeHybridOutOfCombatAction,
} from './hybrid-out-of-combat-actions.js';
import {
  MARTIAL_OUT_OF_COMBAT_ACTIONS,
  executeMartialOutOfCombatAction,
} from './martial-out-of-combat-actions.js';
import {
  MYSTIC_OUT_OF_COMBAT_ACTIONS,
  executeMysticOutOfCombatAction,
} from './mystic-out-of-combat-actions.js';

export type {
  ClassWorldActionDefinition,
  ClassWorldActionExecutionOptions,
  ClassWorldActionOutcome,
  ClassWorldActionRequirementFailure,
  ExecuteClassWorldActionCommand,
};
export {
  WAR_PAINT_PIGMENT_TEMPLATE_IDS,
  WAR_PAINT_PIGMENT_TO_ELEMENT,
  evaluateClassWorldActionRequirements,
  listBindableSummonSpellIds,
} from './class-world-action-types.js';

export const ALL_CLASS_WORLD_ACTIONS: readonly ClassWorldActionDefinition[] = [
  ...MARTIAL_OUT_OF_COMBAT_ACTIONS,
  ...MYSTIC_OUT_OF_COMBAT_ACTIONS,
  ...HYBRID_OUT_OF_COMBAT_ACTIONS,
];

const ACTION_BY_ID: ReadonlyMap<string, ClassWorldActionDefinition> = new Map(
  ALL_CLASS_WORLD_ACTIONS.map((def) => [def.id, def]),
);

const MARTIAL_CLASS_IDS = new Set<ClassId>(['WARRIOR', 'ROGUE', 'MONK', 'BARBARIAN']);
const MYSTIC_CLASS_IDS = new Set<ClassId>([
  'MAGE',
  'PRIEST',
  'SORCERER',
  'WARLOCK',
  'SUMMONER',
  'DRUID',
]);

export function listClassWorldActionsForClass(
  classId: ClassId,
): readonly ClassWorldActionDefinition[] {
  return ALL_CLASS_WORLD_ACTIONS.filter((def) => def.classId === classId);
}

export function getClassWorldActionDefinition(
  actionId: string,
): ClassWorldActionDefinition | undefined {
  return ACTION_BY_ID.get(actionId);
}

export function executeClassWorldAction(
  rng: RngCursor,
  actor: ActorState,
  actionId: string,
  options?: ClassWorldActionExecutionOptions,
): ClassWorldActionOutcome {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const def = ACTION_BY_ID.get(actionId);
  if (def === undefined) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.class_action.unknown:${actionId}`,
    );
  }
  if (actor.classId !== def.classId) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.class_action.wrong_class:${def.classId}`,
    );
  }
  const unmet = evaluateClassWorldActionRequirements(actor, def);
  if (unmet.length > 0) {
    const first = unmet[0];
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.class_action.requirement_unmet:${first?.code ?? 'UNKNOWN'}:${String(first?.param ?? '')}`,
    );
  }

  if (MARTIAL_CLASS_IDS.has(def.classId)) {
    return executeMartialOutOfCombatAction(rng, actor, def, options);
  }
  if (MYSTIC_CLASS_IDS.has(def.classId)) {
    return executeMysticOutOfCombatAction(rng, actor, def, options);
  }
  return executeHybridOutOfCombatAction(rng, actor, def, options);
}

export function registerClassWorldActionCommands(registry: CommandRegistry): void {
  registry.register<ExecuteClassWorldActionCommand>('EXECUTE_CLASS_WORLD_ACTION', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.class_action.not_allowed_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    if (actor === undefined) {
      throw new CommandRejectedError(
        'ACTOR_NOT_FOUND',
        `error.actor.not_found:${cmd.payload.actorId}`,
      );
    }
    const rng = ctx.getRng('dice');
    const outcome = executeClassWorldAction(rng, actor, cmd.payload.actionId, cmd.payload.options);

    ctx.setActor(outcome.actor);
    if (outcome.durationSeconds > 0) {
      ctx.advanceTime(outcome.durationSeconds, `class_action.${outcome.actionId.toLowerCase()}`);
    }
    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `class_action.${outcome.actionId}`,
      category: outcome.checkResult.category,
      result: outcome.checkResult,
    });
    ctx.emitEvent({
      type: 'CLASS_WORLD_ACTION_RESOLVED',
      actorId: actor.id,
      actionId: outcome.actionId,
      effectSummaryKey: outcome.effectSummaryKey,
      ...(outcome.effectParams !== undefined ? { effectParams: outcome.effectParams } : {}),
    });
  });
}
