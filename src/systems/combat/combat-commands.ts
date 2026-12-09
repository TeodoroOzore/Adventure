import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatActionCategoryOverride,
  CombatEncounterState,
  CombatReactionOptionId,
  CombatSide,
} from '../../core/contracts/combat-encounter.js';
import type { CommandRegistry } from '../../core/engine/command-bus.js';
import { CommandRejectedError, type GameCommand } from '../../core/engine/engine-types.js';
import type { TurnExecutionContext } from '../../core/engine/turn-execution-context.js';
import type { ExecuteHybridTechniqueInput } from '../../rules/classes/hybrid/hybrid-technique-types.js';
import type { ExecuteMartialTechniqueInput } from '../../rules/classes/martial/martial-technique-types.js';
import type { ExecuteMysticTechniqueInput } from '../../rules/classes/mystic/mystic-technique-types.js';
import type { CastSpellOptions } from '../../rules/spells/spell-casting-validation.js';
import type {
  CombatActionOutcome,
  CombatMovementSource,
  CombatUtilityActionKind,
} from './combat-action-types.js';
import { resolveCombatUseItem } from './combat-consumables.js';
import {
  resolveCombatMoveBand,
  resolveCombatTacticalRetreat,
  resolveCombatUtilityAction,
} from './combat-movement-and-utility.js';
import { resolveCombatSpellCast } from './combat-spell-resolver.js';
import { type StartCombatParticipantInput, getActiveParticipant } from './combat-state.js';
import { resolveCombatClassTechnique } from './combat-technique-resolver.js';
import {
  advanceCombatUntilPlayerDecision,
  emitDiceChecks,
  finalizeEncounterIfEnded,
  resolvePendingReactionAndContinue,
  startCombatEncounter,
} from './combat-turn-engine.js';
import { resolveCombatWeaponAttack } from './combat-weapon-resolver.js';

export type CombatStartCommand = GameCommand<
  'COMBAT_START',
  {
    readonly encounterId: string;
    readonly participants: readonly StartCombatParticipantInput[];
    readonly ambushSide?: CombatSide | null;
    readonly surprisedActorIds?: readonly string[];
  }
>;

export type CombatAttackWeaponCommand = GameCommand<
  'COMBAT_ATTACK_WEAPON',
  {
    readonly actorId: string;
    readonly targetId: string;
    readonly offHandBonusStrike?: boolean;
    readonly useRecklessAssault?: boolean;
    readonly usePrecisionLunge?: boolean;
    readonly useMenacingBlow?: boolean;
    readonly useSunderingStrike?: boolean;
    readonly useCunningStrike?:
      | 'ARTERIAL_BLEED'
      | 'SWEEP_PRONE'
      | 'ELUSIVE_WITHDRAW'
      | 'BLINDING_DUST'
      | 'CONCUSSIVE_DAZE';
  }
>;

export type CombatCastSpellCommand = GameCommand<
  'COMBAT_CAST_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
    readonly targetId?: string | null;
    readonly options?: CastSpellOptions;
  }
>;

export type CombatUseTechniqueCommand = GameCommand<
  'COMBAT_USE_TECHNIQUE',
  {
    readonly actorId: string;
    readonly domain: 'MARTIAL' | 'MYSTIC' | 'HYBRID';
    readonly actionCategoryOverride?: CombatActionCategoryOverride;
    readonly payload:
      | ExecuteMartialTechniqueInput
      | ExecuteMysticTechniqueInput
      | ExecuteHybridTechniqueInput;
  }
>;

export type CombatUseItemCommand = GameCommand<
  'COMBAT_USE_ITEM',
  {
    readonly actorId: string;
    readonly itemInstanceId: string;
    readonly targetActorId?: string | null;
  }
>;

export type CombatMoveBandCommand = GameCommand<
  'COMBAT_MOVE_BAND',
  {
    readonly actorId: string;
    readonly targetBand: CombatPosition;
    readonly movementSource?: CombatMovementSource;
  }
>;

export type CombatUtilityCommand = GameCommand<
  'COMBAT_UTILITY_ACTION',
  {
    readonly actorId: string;
    readonly actionKind: CombatUtilityActionKind;
    readonly useBonusAction?: boolean;
  }
>;

export type CombatRetreatCommand = GameCommand<
  'COMBAT_RETREAT',
  {
    readonly actorId: string;
  }
>;

export type CombatEndTurnCommand = GameCommand<
  'COMBAT_END_TURN',
  {
    readonly actorId: string;
  }
>;

export type CombatResolveReactionCommand = GameCommand<
  'COMBAT_RESOLVE_REACTION',
  {
    readonly optionId: CombatReactionOptionId;
  }
>;

function requireActivePlayerTurn(
  ctx: TurnExecutionContext,
  actorId: string,
): { readonly encounter: CombatEncounterState; readonly actors: Record<string, ActorState> } {
  const encounter = ctx.getCombatEncounter();
  if (encounter === null || encounter.status !== 'ACTIVE') {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.not_active');
  }
  if (encounter.pendingReaction !== null) {
    throw new CommandRejectedError(
      'COMBAT_REACTION_PENDING',
      `error.combat.reaction_pending:${encounter.pendingReaction.windowId}`,
    );
  }
  const active = getActiveParticipant(encounter);
  if (active === null || active.actorId !== actorId || active.side !== 'PLAYER_PARTY') {
    throw new CommandRejectedError(
      'COMBAT_STATE_CONFLICT',
      `error.combat.not_actors_turn:${actorId}`,
    );
  }

  const actors: Record<string, ActorState> = {};
  for (const id of Object.keys(encounter.participants)) {
    const a = ctx.getActor(id);
    if (a !== undefined) {
      actors[id] = a;
    }
  }
  return { encounter, actors };
}

function commitCombatActionOutcome(
  ctx: TurnExecutionContext,
  actorId: string,
  targetActorId: string | null,
  actionKind: string,
  outcome: CombatActionOutcome,
): void {
  for (const updated of Object.values(outcome.updatedActors)) {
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
  emitDiceChecks(ctx, outcome.detailKey, outcome.checkResults);
  ctx.emitEvent({
    type: 'COMBAT_ACTION_RESOLVED',
    encounterId: outcome.encounter.encounterId,
    roundNumber: outcome.encounter.roundNumber,
    actorId,
    targetActorId,
    actionKind,
    detailKey: outcome.detailKey,
    damageDealt: outcome.damageDealt,
    healingDone: outcome.healingDone,
  });
  finalizeEncounterIfEnded(ctx, outcome.encounter);
}

export function registerCombatCommands(registry: CommandRegistry): void {
  registry.register<CombatStartCommand>('COMBAT_START', (ctx, cmd) => {
    startCombatEncounter(ctx, cmd.payload.encounterId, cmd.payload.participants, {
      ...(cmd.payload.ambushSide !== undefined ? { ambushSide: cmd.payload.ambushSide } : {}),
      ...(cmd.payload.surprisedActorIds !== undefined
        ? { surprisedActorIds: cmd.payload.surprisedActorIds }
        : {}),
    });
  });

  registry.register<CombatAttackWeaponCommand>('COMBAT_ATTACK_WEAPON', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatWeaponAttack(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.targetId,
      ctx.getClock().totalSeconds,
      {
        ...(cmd.payload.offHandBonusStrike !== undefined
          ? { offHandBonusStrike: cmd.payload.offHandBonusStrike }
          : {}),
        ...(cmd.payload.useRecklessAssault !== undefined
          ? { useRecklessAssault: cmd.payload.useRecklessAssault }
          : {}),
        ...(cmd.payload.usePrecisionLunge !== undefined
          ? { usePrecisionLunge: cmd.payload.usePrecisionLunge }
          : {}),
        ...(cmd.payload.useMenacingBlow !== undefined
          ? { useMenacingBlow: cmd.payload.useMenacingBlow }
          : {}),
        ...(cmd.payload.useSunderingStrike !== undefined
          ? { useSunderingStrike: cmd.payload.useSunderingStrike }
          : {}),
        ...(cmd.payload.useCunningStrike !== undefined
          ? { useCunningStrike: cmd.payload.useCunningStrike }
          : {}),
      },
    );
    commitCombatActionOutcome(
      ctx,
      cmd.payload.actorId,
      cmd.payload.targetId,
      'WEAPON_ATTACK',
      outcome,
    );
  });

  registry.register<CombatCastSpellCommand>('COMBAT_CAST_SPELL', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatSpellCast(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.spellId,
      cmd.payload.targetId ?? null,
      ctx.getClock().totalSeconds,
      cmd.payload.options,
    );
    commitCombatActionOutcome(
      ctx,
      cmd.payload.actorId,
      cmd.payload.targetId ?? null,
      'CAST_SPELL',
      outcome,
    );
  });

  registry.register<CombatUseTechniqueCommand>('COMBAT_USE_TECHNIQUE', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatClassTechnique(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.domain,
      cmd.payload.payload,
      ctx.getClock().totalSeconds,
      cmd.payload.actionCategoryOverride,
    );
    const targetId =
      'targetActor' in cmd.payload.payload && cmd.payload.payload.targetActor !== undefined
        ? cmd.payload.payload.targetActor.id
        : null;
    commitCombatActionOutcome(ctx, cmd.payload.actorId, targetId, 'CLASS_TECHNIQUE', outcome);
  });

  registry.register<CombatUseItemCommand>('COMBAT_USE_ITEM', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatUseItem(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.itemInstanceId,
      cmd.payload.targetActorId ?? null,
    );
    commitCombatActionOutcome(
      ctx,
      cmd.payload.actorId,
      cmd.payload.targetActorId ?? cmd.payload.actorId,
      'USE_ITEM',
      outcome,
    );
  });

  registry.register<CombatMoveBandCommand>('COMBAT_MOVE_BAND', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatMoveBand(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.targetBand,
      cmd.payload.movementSource ?? 'FREE',
      ctx.getClock().totalSeconds,
    );
    commitCombatActionOutcome(ctx, cmd.payload.actorId, null, 'MOVE_BAND', outcome);
  });

  registry.register<CombatUtilityCommand>('COMBAT_UTILITY_ACTION', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatUtilityAction(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
      cmd.payload.actionKind,
      cmd.payload.useBonusAction ?? false,
    );
    commitCombatActionOutcome(ctx, cmd.payload.actorId, null, cmd.payload.actionKind, outcome);
  });

  registry.register<CombatRetreatCommand>('COMBAT_RETREAT', (ctx, cmd) => {
    const { encounter, actors } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    const outcome = resolveCombatTacticalRetreat(
      ctx.getRng('dice'),
      encounter,
      actors,
      cmd.payload.actorId,
    );
    commitCombatActionOutcome(ctx, cmd.payload.actorId, null, 'TACTICAL_RETREAT', outcome);
  });

  registry.register<CombatEndTurnCommand>('COMBAT_END_TURN', (ctx, cmd) => {
    const { encounter } = requireActivePlayerTurn(ctx, cmd.payload.actorId);
    advanceCombatUntilPlayerDecision(ctx, encounter, true);
  });

  registry.register<CombatResolveReactionCommand>('COMBAT_RESOLVE_REACTION', (ctx, cmd) => {
    resolvePendingReactionAndContinue(ctx, cmd.payload.optionId);
  });
}
