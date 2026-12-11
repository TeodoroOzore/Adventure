import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type { CombatEncounterState } from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { removeConditionById } from '../../rules/actor/actor-types.js';
import { getCombatBandDistance } from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check } from '../../rules/dice/d20-resolution.js';
import type {
  CombatActionOutcome,
  CombatMovementSource,
  CombatUtilityActionKind,
} from './combat-action-types.js';
import {
  hasAliveHostileInBand,
  isActorIncapacitated,
  updateParticipantInEncounter,
} from './combat-state.js';
import { resolveSingleWeaponStrike } from './combat-weapon-resolver.js';

export function resolveCombatMoveBand(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  targetBand: CombatPosition,
  movementSource: CombatMovementSource,
  currentClockSeconds: number,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }
  if (actor.combatPosition === targetBand) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.already_in_band');
  }

  const dist = getCombatBandDistance(actor.combatPosition, targetBand);
  const nextEconomy = { ...pActor.turnEconomy };
  let workingActor = actor;

  if (movementSource === 'FREE') {
    if (dist > 1) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.combat.move_distance_exceeds_free',
      );
    }
    if (nextEconomy.freeMovementRemaining <= 0 || actor.activeClassStates.slowedPositionLock) {
      throw new CommandRejectedError(
        'ACTION_ECONOMY_EXHAUSTED',
        'error.combat.no_free_movement_available',
      );
    }
    nextEconomy.freeMovementRemaining -= 1;
  } else if (movementSource === 'MAIN_ACTION_DASH') {
    if (nextEconomy.mainActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
    }
    nextEconomy.mainActionUsed = true;
    workingActor = {
      ...workingActor,
      conditions: removeConditionById(workingActor.conditions, 'PRONE'),
      activeClassStates: {
        ...workingActor.activeClassStates,
        slowedPositionLock: false,
      },
    };
  } else {
    if (nextEconomy.bonusActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
    }
    const hasBonusMobility =
      actor.classId === 'ROGUE' || actor.classId === 'MONK' || actor.raceId === 'GOBLIN';
    if (!hasBonusMobility) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.combat.no_bonus_mobility_feature',
      );
    }
    nextEconomy.bonusActionUsed = true;
    if (actor.raceId === 'GOBLIN' || actor.classId === 'ROGUE') {
      nextEconomy.hasDisengaged = true;
    }
  }

  const checkResults: D20CheckResult[] = [];
  let oppDamage = 0;
  let oppReactorId: string | null = null;

  // Leaving MELEE while an alive hostile is in MELEE without Disengage triggers an opportunity strike
  const leavingMelee = actor.combatPosition === 'MELEE' && targetBand !== 'MELEE';
  if (leavingMelee && !nextEconomy.hasDisengaged && actor.raceId !== 'GOBLIN') {
    const oppHostile = Object.values(encounter.participants).find((other) => {
      if (other.side === pActor.side || other.turnEconomy.reactionUsed) {
        return false;
      }
      const otherActor = actors[other.actorId];
      if (otherActor === undefined || isActorIncapacitated(otherActor)) {
        return false;
      }
      const otherSheet = computeActorSheet(otherActor);
      if (otherSheet.blockedActionTags.includes('REACTIONS')) {
        return false;
      }
      return otherActor.combatPosition === 'MELEE';
    });

    if (oppHostile !== undefined) {
      const oppActor = actors[oppHostile.actorId];
      if (oppActor !== undefined) {
        oppReactorId = oppActor.id;
        const oppMainWeapon =
          oppActor.equipment.mainHand !== null
            ? oppActor.inventory.find((i) => i.instanceId === oppActor.equipment.mainHand)
            : undefined;
        const oppStrike = resolveSingleWeaponStrike(rng, oppActor, workingActor, oppMainWeapon, {
          causeKey: `combat.opportunity:${oppActor.id}`,
          sourceKey: 'combat.opportunity_attack',
          currentClockSeconds,
          addAbilityModToDamage: true,
          disadvantageSources: nextEconomy.isDodging ? 1 : 0,
        });
        workingActor = oppStrike.target;
        oppDamage = oppStrike.damageDealt;
        checkResults.push(...oppStrike.checkResults);
      }
    }
  }

  workingActor = {
    ...workingActor,
    combatPosition: targetBand,
  };

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: nextEconomy,
  }));
  if (oppReactorId !== null) {
    nextEncounter = updateParticipantInEncounter(nextEncounter, oppReactorId, (p) => ({
      ...p,
      turnEconomy: {
        ...p.turnEconomy,
        reactionUsed: true,
      },
    }));
  }
  if (pActor.side === 'PLAYER_PARTY' && oppDamage > 0) {
    nextEncounter = {
      ...nextEncounter,
      totalDamageTakenByPlayer: nextEncounter.totalDamageTakenByPlayer + oppDamage,
    };
  }

  return {
    encounter: nextEncounter,
    updatedActors: { [actorId]: workingActor },
    checkResults,
    damageDealt: 0,
    healingDone: 0,
    detailKey: `combat.action.move:${targetBand}`,
  };
}

export function resolveCombatUtilityAction(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  actionKind: CombatUtilityActionKind,
  useBonusAction = false,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }

  const canUseBonus =
    useBonusAction &&
    (actionKind === 'DISENGAGE' || actionKind === 'HIDE') &&
    (actor.classId === 'ROGUE' || actor.raceId === 'GOBLIN');

  if (canUseBonus) {
    if (pActor.turnEconomy.bonusActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
    }
  } else if (pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }

  const checkResults: D20CheckResult[] = [];
  let nextHidden = pActor.turnEconomy.isHidden;

  if (actionKind === 'HIDE') {
    let highestPassivePerception = 10;
    for (const other of Object.values(encounter.participants)) {
      if (other.side === pActor.side) {
        continue;
      }
      const otherActor = actors[other.actorId];
      if (otherActor !== undefined && otherActor.vitality.lifeState === 'ALIVE') {
        const passive = 10 + computeActorSheet(otherActor).skillModifiers.PERCEPTION;
        if (passive > highestPassivePerception) {
          highestPassivePerception = passive;
        }
      }
    }
    const sheet = computeActorSheet(actor);
    const hideCheck = rollD20Check(rng, {
      category: 'SKILL_CHECK',
      modifiers: [{ sourceKey: 'sheet.skill.stealth', value: sheet.skillModifiers.STEALTH }],
      targetDcOrAc: highestPassivePerception,
    });
    checkResults.push(hideCheck);
    nextHidden = hideCheck.outcome === 'SUCCESS' || hideCheck.outcome === 'CRITICAL_SUCCESS';
  }

  const nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: canUseBonus ? p.turnEconomy.mainActionUsed : true,
      bonusActionUsed: canUseBonus ? true : p.turnEconomy.bonusActionUsed,
      isDodging: actionKind === 'DODGE' ? true : p.turnEconomy.isDodging,
      hasDisengaged: actionKind === 'DISENGAGE' ? true : p.turnEconomy.hasDisengaged,
      isHidden: nextHidden,
    },
  }));

  return {
    encounter: nextEncounter,
    updatedActors: {},
    checkResults,
    damageDealt: 0,
    healingDone: 0,
    detailKey: `combat.action.${actionKind.toLowerCase()}`,
  };
}

export function resolveCombatTacticalRetreat(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }
  if (pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }

  const sheet = computeActorSheet(actor);
  const bestSkillMod = Math.max(
    sheet.skillModifiers.ATHLETICS,
    sheet.skillModifiers.ACROBATICS,
    sheet.skillModifiers.STEALTH,
  );

  const hostileInSameBand = hasAliveHostileInBand(
    encounter,
    actors,
    pActor.side,
    actor.combatPosition,
  );
  let dc = actor.combatPosition === 'FAR' ? 10 : actor.combatPosition === 'NEAR' ? 14 : 18;
  if (actor.activeClassStates.slowedPositionLock) {
    dc += 3;
  }
  if (actor.conditions.some((c) => c.conditionId === 'PRONE')) {
    dc += 2;
  }

  const hasAdvantage =
    (actor.combatPosition === 'FAR' && !hostileInSameBand) || pActor.turnEconomy.isHidden;
  const hasDisadvantage =
    actor.combatPosition === 'MELEE' && hostileInSameBand && !pActor.turnEconomy.hasDisengaged;

  const fleePrepBonus = actor.activeClassStates.prepFleeBonus;
  const retreatCheck = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    modifiers: [
      { sourceKey: 'combat.retreat_evasion', value: bestSkillMod },
      ...(fleePrepBonus > 0
        ? [{ sourceKey: 'class_action.escape_routes', value: fleePrepBonus }]
        : []),
    ],
    advantageSources: hasAdvantage ? 1 : 0,
    disadvantageSources: hasDisadvantage ? 1 : 0,
    targetDcOrAc: dc,
  });

  const succeeded =
    retreatCheck.outcome === 'SUCCESS' || retreatCheck.outcome === 'CRITICAL_SUCCESS';

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: true,
      isHidden: retreatCheck.outcome === 'CRITICAL_FAILURE' ? false : p.turnEconomy.isHidden,
    },
  }));

  nextEncounter = {
    ...nextEncounter,
    retreatAttempts: nextEncounter.retreatAttempts + 1,
    status: succeeded ? 'RETREATED' : nextEncounter.status,
  };

  return {
    encounter: nextEncounter,
    updatedActors: {},
    checkResults: [retreatCheck],
    damageDealt: 0,
    healingDone: 0,
    detailKey: succeeded ? 'combat.retreat.succeeded' : 'combat.retreat.failed',
  };
}
