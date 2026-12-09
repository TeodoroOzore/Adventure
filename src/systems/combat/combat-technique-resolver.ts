import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatActionCategory,
  CombatActionCategoryOverride,
  CombatEncounterState,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import {
  HYBRID_TECHNIQUE_CATALOG,
  executeHybridTechnique,
} from '../../rules/classes/hybrid/hybrid-technique-runner.js';
import type { ExecuteHybridTechniqueInput } from '../../rules/classes/hybrid/hybrid-technique-types.js';
import {
  CLASS_TECHNIQUE_CATALOG,
  executeMartialTechnique,
} from '../../rules/classes/martial/martial-technique-runner.js';
import type { ExecuteMartialTechniqueInput } from '../../rules/classes/martial/martial-technique-types.js';
import {
  MYSTIC_TECHNIQUE_CATALOG,
  executeMysticTechnique,
} from '../../rules/classes/mystic/mystic-technique-runner.js';
import type { ExecuteMysticTechniqueInput } from '../../rules/classes/mystic/mystic-technique-types.js';
import type { CombatActionOutcome } from './combat-action-types.js';
import { isActorIncapacitated, updateParticipantInEncounter } from './combat-state.js';

function isActionCategoryOverrideAuthorized(
  actor: ActorState,
  override: CombatActionCategoryOverride,
): boolean {
  if (override.from === 'MAIN_ACTION' && override.to === 'BONUS_ACTION') {
    return (
      actor.classId === 'ROGUE' ||
      actor.classId === 'MONK' ||
      actor.classId === 'SORCERER' ||
      actor.raceId === 'GOBLIN'
    );
  }
  if (override.from === 'BONUS_ACTION' && override.to === 'MAIN_ACTION') {
    return true;
  }
  return false;
}

function resolveOfficialTechniqueActionCategory(
  actor: ActorState,
  domain: 'MARTIAL' | 'MYSTIC' | 'HYBRID',
  payload: ExecuteMartialTechniqueInput | ExecuteMysticTechniqueInput | ExecuteHybridTechniqueInput,
  override?: CombatActionCategoryOverride,
): CombatActionCategory {
  let rawType: string;
  if (domain === 'MARTIAL') {
    const def = CLASS_TECHNIQUE_CATALOG[(payload as ExecuteMartialTechniqueInput).techniqueId];
    rawType = def.actionCost;
  } else if (domain === 'MYSTIC') {
    const def = MYSTIC_TECHNIQUE_CATALOG[(payload as ExecuteMysticTechniqueInput).techniqueId];
    rawType = def.actionType;
  } else {
    const def = HYBRID_TECHNIQUE_CATALOG[(payload as ExecuteHybridTechniqueInput).techniqueId];
    rawType = def.actionType;
  }

  let baseCategory: CombatActionCategory;
  if (rawType === 'ACTION') {
    baseCategory = 'MAIN_ACTION';
  } else if (rawType === 'BONUS_ACTION') {
    baseCategory = 'BONUS_ACTION';
  } else if (rawType === 'FREE' || rawType === 'FREE_TURN') {
    baseCategory = 'EXPLICIT_FREE';
  } else {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.combat.technique_not_executable_on_turn:${rawType}`,
    );
  }

  if (override !== undefined) {
    if (override.from !== baseCategory) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.combat.invalid_action_override:${override.reasonKey}`,
      );
    }
    if (!isActionCategoryOverrideAuthorized(actor, override)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.combat.unauthorized_action_override:${override.reasonKey}`,
      );
    }
    return override.to;
  }
  return baseCategory;
}

export function resolveCombatClassTechnique(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  domain: 'MARTIAL' | 'MYSTIC' | 'HYBRID',
  payload: ExecuteMartialTechniqueInput | ExecuteMysticTechniqueInput | ExecuteHybridTechniqueInput,
  currentClockSeconds: number,
  actionCategoryOverride?: CombatActionCategoryOverride,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }

  const effectiveCategory = resolveOfficialTechniqueActionCategory(
    actor,
    domain,
    payload,
    actionCategoryOverride,
  );
  if (effectiveCategory === 'MAIN_ACTION' && pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }
  if (effectiveCategory === 'BONUS_ACTION' && pActor.turnEconomy.bonusActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
  }
  if (effectiveCategory === 'REACTION') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.reaction_only');
  }

  let updatedActor = actor;
  let updatedTarget: ActorState | null = null;
  let damageDealt = 0;
  let healingDone = 0;
  const checkResults: D20CheckResult[] = [];
  let detailKey = 'combat.action.technique';

  if (domain === 'MARTIAL') {
    const mPayload = payload as ExecuteMartialTechniqueInput;
    const res = executeMartialTechnique(rng, actor, {
      ...mPayload,
      inCombat: true,
      combatRound: encounter.roundNumber,
    });
    updatedActor = res.actor;
    healingDone = res.healedHp;
    if (res.checkOrSaveResult !== null) {
      checkResults.push(res.checkOrSaveResult);
    }
    if (res.counterDamageDealt > 0 && mPayload.targetActor !== undefined) {
      const target = actors[mPayload.targetActor.id] ?? mPayload.targetActor;
      const dmg = applyDamageToActor(target, res.counterDamageDealt, {
        damageType: 'SLASHING',
        causeKey: `combat.technique:${mPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${mPayload.techniqueId}`;
  } else if (domain === 'MYSTIC') {
    const myPayload = payload as ExecuteMysticTechniqueInput;
    const res = executeMysticTechnique(rng, actor, myPayload);
    updatedActor = res.actor;
    healingDone = res.healingDone;
    if (res.checkResult !== null) {
      checkResults.push(res.checkResult);
    }
    if (res.damageDealt > 0 && myPayload.targetActor !== undefined) {
      const target = actors[myPayload.targetActor.id] ?? myPayload.targetActor;
      const dmg = applyDamageToActor(target, res.damageDealt, {
        ...(res.damageType !== null ? { damageType: res.damageType } : {}),
        causeKey: `combat.technique:${myPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${myPayload.techniqueId}`;
  } else {
    const hPayload = payload as ExecuteHybridTechniqueInput;
    const res = executeHybridTechnique(rng, actor, {
      ...hPayload,
      inCombat: true,
    });
    updatedActor = res.actor;
    healingDone = res.healingDone;
    checkResults.push(...res.checkResults);
    if (res.damageDealt > 0 && hPayload.targetActor !== undefined) {
      const target = actors[hPayload.targetActor.id] ?? hPayload.targetActor;
      const dmg = applyDamageToActor(target, res.damageDealt, {
        ...(res.damageType !== null ? { damageType: res.damageType } : {}),
        causeKey: `combat.technique:${hPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${hPayload.techniqueId}`;
  }

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: effectiveCategory === 'MAIN_ACTION' ? true : p.turnEconomy.mainActionUsed,
      bonusActionUsed: effectiveCategory === 'BONUS_ACTION' ? true : p.turnEconomy.bonusActionUsed,
    },
  }));

  // Mark owned beast/summon participants as commanded this round so they never double-act
  const techId = 'techniqueId' in payload ? payload.techniqueId : '';
  if (
    techId === 'RANGER_COMPANION_COMMAND' ||
    techId === 'SUMMONER_COMMAND_COHORT' ||
    techId === 'SUMMONER_ENTITY_OVERDRIVE' ||
    techId === 'SUMMONER_GRAND_CONVERGENCE'
  ) {
    for (const participant of Object.values(nextEncounter.participants)) {
      if (
        participant.ownerActorId === actorId &&
        (participant.controlMode === 'BEAST_HYBRID' ||
          participant.controlMode === 'SUMMON_COMMANDED')
      ) {
        nextEncounter = updateParticipantInEncounter(nextEncounter, participant.actorId, (p) => ({
          ...p,
          commandedThisRound: true,
        }));
      }
    }
  }
  if (pActor.side === 'PLAYER_PARTY' && damageDealt > 0) {
    nextEncounter = {
      ...nextEncounter,
      totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + damageDealt,
    };
  }

  const updatedActors: Record<string, ActorState> = { [actorId]: updatedActor };
  if (updatedTarget !== null) {
    updatedActors[updatedTarget.id] = updatedTarget;
  }

  return {
    encounter: nextEncounter,
    updatedActors,
    checkResults,
    damageDealt,
    healingDone,
    detailKey,
  };
}
