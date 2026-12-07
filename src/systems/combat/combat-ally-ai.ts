import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type { CombatEncounterState } from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { resolveMartialStrikeRound } from '../../rules/classes/martial/martial-strike-round.js';
import {
  evaluateWeaponAttackPositioning,
  getCombatBandDistance,
} from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check } from '../../rules/dice/d20-resolution.js';
import { hasAliveHostileInBand, updateParticipantInEncounter } from './combat-state.js';

export interface AllyTurnExecutionResult {
  readonly encounter: CombatEncounterState;
  readonly updatedActors: Readonly<Record<string, ActorState>>;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly targetActorId: string | null;
  readonly detailKey: string;
}

function stepTowardsBand(current: CombatPosition, goal: CombatPosition): CombatPosition {
  if (current === goal) {
    return current;
  }
  if (current === 'MELEE' || current === 'FAR') {
    return 'NEAR';
  }
  return goal;
}

function selectHostileTargetForAlly(
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  ally: ActorState,
  preferredTargetIds: readonly string[] = [],
): ActorState | null {
  const candidates: ActorState[] = [];
  for (const p of Object.values(encounter.participants)) {
    if (p.side !== 'HOSTILE') {
      continue;
    }
    const actor = actors[p.actorId];
    if (actor !== undefined && actor.vitality.lifeState === 'ALIVE') {
      candidates.push(actor);
    }
  }
  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    const aPref = preferredTargetIds.includes(a.id) ? 0 : 1;
    const bPref = preferredTargetIds.includes(b.id) ? 0 : 1;
    if (aPref !== bPref) {
      return aPref - bPref;
    }
    const distA = getCombatBandDistance(ally.combatPosition, a.combatPosition);
    const distB = getCombatBandDistance(ally.combatPosition, b.combatPosition);
    if (distA !== distB) {
      return distA - distB;
    }
    return a.id.localeCompare(b.id);
  });
  return candidates[0] ?? null;
}

function executeAllyStrikeAgainstHostile(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  ally: ActorState,
  target: ActorState,
  currentClockSeconds: number,
  grantAdvantage: boolean,
  detailPrefix: string,
): AllyTurnExecutionResult {
  let workingEncounter = encounter;
  let workingAlly = ally;
  const pAlly = workingEncounter.participants[ally.id];

  const mainWeapon =
    workingAlly.equipment.mainHand !== null
      ? workingAlly.inventory.find((i) => i.instanceId === workingAlly.equipment.mainHand)
      : undefined;
  const wProps = mainWeapon?.weaponProperties ?? [];
  const isRanged = wProps.includes('RANGED') || wProps.includes('THROWN');

  if (
    pAlly !== undefined &&
    pAlly.turnEconomy.freeMovementRemaining > 0 &&
    !workingAlly.activeClassStates.slowedPositionLock
  ) {
    const desiredBand: CombatPosition = isRanged ? 'NEAR' : 'MELEE';
    if (workingAlly.combatPosition !== desiredBand) {
      workingAlly = {
        ...workingAlly,
        combatPosition: stepTowardsBand(workingAlly.combatPosition, desiredBand),
      };
      workingEncounter = updateParticipantInEncounter(workingEncounter, ally.id, (p) => ({
        ...p,
        turnEconomy: {
          ...p.turnEconomy,
          freeMovementRemaining: Math.max(0, p.turnEconomy.freeMovementRemaining - 1),
        },
      }));
    }
  }

  const hostileInMelee = hasAliveHostileInBand(workingEncounter, actors, 'PLAYER_PARTY', 'MELEE');
  if (mainWeapon !== undefined) {
    const posEval = evaluateWeaponAttackPositioning({
      weapon: mainWeapon,
      attackerPosition: workingAlly.combatPosition,
      targetPosition: target.combatPosition,
      hasHostileInMeleeWithAttacker: workingAlly.combatPosition === 'MELEE' && hostileInMelee,
    });
    if (!posEval.inRange) {
      return {
        encounter: workingEncounter,
        updatedActors: { [ally.id]: workingAlly },
        checkResults: [],
        damageDealt: 0,
        targetActorId: target.id,
        detailKey: `${detailPrefix}.reposition`,
      };
    }
  } else if (workingAlly.combatPosition !== 'MELEE' || target.combatPosition !== 'MELEE') {
    return {
      encounter: workingEncounter,
      updatedActors: { [ally.id]: workingAlly },
      checkResults: [],
      damageDealt: 0,
      targetActorId: target.id,
      detailKey: `${detailPrefix}.reposition`,
    };
  }

  const preparedAlly: ActorState = grantAdvantage
    ? {
        ...workingAlly,
        activeClassStates: {
          ...workingAlly.activeClassStates,
          vexAdvantageTargetId: target.id,
        },
      }
    : workingAlly;

  const targetSheet = computeActorSheet(target);
  const strikeRound = resolveMartialStrikeRound(rng, preparedAlly, {
    targetActorId: target.id,
    targetArmorClass: targetSheet.armorClass,
    targetPosition: target.combatPosition,
    combatRound: workingEncounter.roundNumber,
    hasHostileInMeleeWithAttacker: workingAlly.combatPosition === 'MELEE' && hostileInMelee,
  });

  workingAlly = strikeRound.attacker;
  let workingTarget = target;
  let totalDamageDealt = 0;
  const checkResults: D20CheckResult[] = [];

  for (const strike of strikeRound.strikes) {
    checkResults.push(strike.attackRoll);
    if (strike.damageDealt > 0 && workingTarget.vitality.lifeState !== 'DEAD') {
      const dmgRes = applyDamageToActor(workingTarget, strike.damageDealt, {
        damageType: strike.damageType,
        isCriticalHit: strike.isCriticalHit,
        causeKey: `${detailPrefix}:${ally.id}`,
        currentClockSeconds,
        rng,
      });
      workingTarget = dmgRes.actor;
      totalDamageDealt += dmgRes.effectiveDamage;
      if (
        dmgRes.concentrationCheckResult !== null &&
        dmgRes.concentrationCheckResult !== undefined
      ) {
        checkResults.push(dmgRes.concentrationCheckResult);
      }
    }
  }

  workingEncounter = {
    ...workingEncounter,
    totalDamageDealtByPlayer: workingEncounter.totalDamageDealtByPlayer + totalDamageDealt,
  };

  return {
    encounter: workingEncounter,
    updatedActors: {
      [ally.id]: workingAlly,
      [target.id]: workingTarget,
    },
    checkResults,
    damageDealt: totalDamageDealt,
    targetActorId: target.id,
    detailKey: totalDamageDealt > 0 ? `${detailPrefix}.hit` : `${detailPrefix}.miss`,
  };
}

/**
 * Automatic tactical AI for NPC adventure allies (`ALLY_AUTO_AI`), strictly following
 * combat bands, action economy, and d20 resolution rules.
 */
export function executeAutoAllyTurn(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  allyId: string,
  currentClockSeconds: number,
): AllyTurnExecutionResult {
  const ally = actors[allyId];
  if (ally === undefined || ally.vitality.lifeState !== 'ALIVE') {
    return {
      encounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.ally_ai.skip',
    };
  }
  const target = selectHostileTargetForAlly(encounter, actors, ally);
  if (target === null) {
    return {
      encounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.ally_ai.no_target',
    };
  }

  return executeAllyStrikeAgainstHostile(
    rng,
    encounter,
    actors,
    ally,
    target,
    currentClockSeconds,
    false,
    'combat.ally_ai',
  );
}

/**
 * Hybrid autonomous instinct turn for the Ranger's animal companion (`BEAST_HYBRID`).
 * If the owner already commanded the beast this round via Bonus Action, skips duplicate action.
 * Otherwise rolls a deterministic willpower/instinct d20 check based on WIS + proficiency:
 * - CRITICAL_SUCCESS: Predatory surge (attacks with Advantage)
 * - SUCCESS: Autonomous strike (prioritizing owner's marked target)
 * - FAILURE: Defensive instinct (enters Dodge stance)
 * - CRITICAL_FAILURE: Startled / hesitates this round
 */
export function executeHybridBeastTurn(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  beastId: string,
  currentClockSeconds: number,
): AllyTurnExecutionResult {
  const beast = actors[beastId];
  const pBeast = encounter.participants[beastId];
  if (beast === undefined || pBeast === undefined || beast.vitality.lifeState !== 'ALIVE') {
    return {
      encounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.beast_hybrid.skip',
    };
  }

  if (pBeast.commandedThisRound) {
    return {
      encounter: updateParticipantInEncounter(encounter, beastId, (p) => ({
        ...p,
        commandedThisRound: false,
      })),
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.beast_hybrid.already_commanded',
    };
  }

  const owner = pBeast.ownerActorId !== null ? actors[pBeast.ownerActorId] : undefined;
  const preferredTargets = owner?.activeClassStates.markedTargetIds ?? [];
  const target = selectHostileTargetForAlly(encounter, actors, beast, preferredTargets);
  if (target === null) {
    return {
      encounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.beast_hybrid.no_target',
    };
  }

  const beastSheet = computeActorSheet(beast);
  const instinctCheck = rollD20Check(rng, {
    category: 'ABILITY_CHECK',
    modifiers: [
      { sourceKey: 'sheet.wis', value: beastSheet.abilityModifiers.WIS },
      { sourceKey: 'sheet.proficiency', value: beastSheet.proficiencyBonus },
    ],
    targetDcOrAc: 10,
  });

  if (instinctCheck.outcome === 'CRITICAL_FAILURE') {
    return {
      encounter,
      updatedActors: {},
      checkResults: [instinctCheck],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.beast_hybrid.hesitated',
    };
  }

  if (instinctCheck.outcome === 'FAILURE') {
    const guardedEncounter = updateParticipantInEncounter(encounter, beastId, (p) => ({
      ...p,
      turnEconomy: {
        ...p.turnEconomy,
        isDodging: true,
        mainActionUsed: true,
      },
    }));
    return {
      encounter: guardedEncounter,
      updatedActors: {},
      checkResults: [instinctCheck],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.beast_hybrid.defensive_instinct',
    };
  }

  const strikeRes = executeAllyStrikeAgainstHostile(
    rng,
    encounter,
    actors,
    beast,
    target,
    currentClockSeconds,
    instinctCheck.outcome === 'CRITICAL_SUCCESS',
    'combat.beast_hybrid',
  );

  return {
    ...strikeRes,
    checkResults: [instinctCheck, ...strikeRes.checkResults],
  };
}
