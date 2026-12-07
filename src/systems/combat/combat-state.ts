import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatControlMode,
  CombatEncounterState,
  CombatEncounterStatus,
  CombatParticipantState,
  CombatSide,
  CombatTurnEconomy,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { rollD20Check } from '../../rules/dice/d20-resolution.js';

export interface StartCombatParticipantInput {
  readonly actorId: string;
  readonly side: CombatSide;
  readonly controlMode?: CombatControlMode;
  readonly ownerActorId?: string | null;
  readonly isBoss?: boolean;
}

export function inferDefaultControlMode(side: CombatSide, actor: ActorState): CombatControlMode {
  if (side === 'HOSTILE') {
    return 'HOSTILE_AI';
  }
  if (actor.kind === 'PROTAGONIST') {
    return 'PLAYER_MANUAL';
  }
  if (actor.kind === 'SUMMON') {
    return 'SUMMON_COMMANDED';
  }
  if (actor.kind === 'FAMILIAR') {
    return 'BEAST_HYBRID';
  }
  return 'ALLY_AUTO_AI';
}

export const INCAPACITATING_CONDITION_IDS = new Set([
  'PARALYZED',
  'STUNNED',
  'PETRIFIED',
  'UNCONSCIOUS',
]);

export function isActorIncapacitated(actor: ActorState): boolean {
  if (actor.vitality.lifeState !== 'ALIVE') {
    return true;
  }
  return actor.conditions.some((c) => INCAPACITATING_CONDITION_IDS.has(c.conditionId));
}

const IMMOBILIZING_CONDITION_IDS = new Set([
  'RESTRAINED',
  'PARALYZED',
  'STUNNED',
  'PETRIFIED',
  'UNCONSCIOUS',
]);

/**
 * Computes a deterministic tactical speed score used both as a turn-order tiebreaker
 * alongside initiative and to determine mobility capacity.
 */
export function computeActorSpeedScore(actor: ActorState): number {
  const sheet = computeActorSheet(actor);
  let speed = 30 + sheet.abilityModifiers.DEX * 2;

  if (actor.raceId === 'SYLVAN_ELF' || actor.raceId === 'GALIK') {
    speed += 5;
  } else if (actor.raceId === 'GOBLIN' || actor.raceId === 'TROLL') {
    speed += 3;
  } else if (actor.raceId === 'DWARF' || actor.raceId === 'GNOME') {
    speed -= 3;
  }

  if (actor.classId === 'MONK') {
    speed += 5 + Math.floor(actor.level / 4) * 5;
  } else if (actor.classId === 'ROGUE' || actor.classId === 'RANGER') {
    speed += 4;
  } else if (actor.classId === 'BARBARIAN' && actor.level >= 5) {
    speed += 5;
  }

  if (sheet.isOverloaded) {
    speed -= 10;
  }
  if (actor.activeClassStates.slowedPositionLock) {
    speed -= 10;
  }

  const condIds = new Set(actor.conditions.map((c) => c.conditionId));
  if (condIds.has('PRONE') || condIds.has('FROZEN')) {
    speed -= 10;
  }
  for (const immob of IMMOBILIZING_CONDITION_IDS) {
    if (condIds.has(immob)) {
      return 0;
    }
  }

  return Math.max(5, speed);
}

/**
 * Computes how many free band movements an actor gets at the start of their turn
 * based on class, race, speed, and active movement-restricting conditions.
 */
export function computeFreeMovementSlots(actor: ActorState): number {
  if (actor.vitality.lifeState !== 'ALIVE') {
    return 0;
  }
  const condIds = new Set(actor.conditions.map((c) => c.conditionId));
  for (const immob of IMMOBILIZING_CONDITION_IDS) {
    if (condIds.has(immob)) {
      return 0;
    }
  }
  if (actor.activeClassStates.slowedPositionLock || condIds.has('PRONE')) {
    return 0;
  }
  const speed = computeActorSpeedScore(actor);
  if (speed <= 10) {
    return 0;
  }
  return 1;
}

export function createFreshTurnEconomy(
  actor: ActorState,
  options?: {
    readonly keepHidden?: boolean;
    readonly reactionUsed?: boolean;
  },
): CombatTurnEconomy {
  const freeMovementMax = computeFreeMovementSlots(actor);
  return {
    mainActionUsed: false,
    bonusActionUsed: false,
    reactionUsed: options?.reactionUsed ?? false,
    freeMovementRemaining: freeMovementMax,
    freeMovementMax,
    hasDisengaged: false,
    isDodging: false,
    isHidden: options?.keepHidden ?? false,
  };
}

export interface InitiativeCreationResult {
  readonly encounter: CombatEncounterState;
  readonly initiativeChecks: ReadonlyArray<{
    readonly actorId: string;
    readonly check: D20CheckResult;
  }>;
}

export function createCombatEncounterState(
  rng: RngCursor,
  encounterId: string,
  participantInputs: readonly StartCombatParticipantInput[],
  actors: Readonly<Record<string, ActorState>>,
  options?: {
    readonly ambushSide?: CombatSide | null;
    readonly surprisedActorIds?: readonly string[];
  },
): InitiativeCreationResult {
  const ambushSide = options?.ambushSide ?? null;
  const explicitSurprised = new Set(options?.surprisedActorIds ?? []);
  const participants: Record<string, CombatParticipantState> = {};
  const initiativeChecks: Array<{ readonly actorId: string; readonly check: D20CheckResult }> = [];

  for (const entry of participantInputs) {
    const actor = actors[entry.actorId];
    if (actor === undefined) {
      continue;
    }
    const isSurprised =
      explicitSurprised.has(actor.id) || (ambushSide !== null && entry.side !== ambushSide);
    const startsHiddenFromAmbush = ambushSide !== null && entry.side === ambushSide;

    const sheet = computeActorSheet(actor);
    const speedScore = computeActorSpeedScore(actor);
    const speedBonus = Math.floor((speedScore - 30) / 5);
    const check = rollD20Check(rng, {
      category: 'ABILITY_CHECK',
      modifiers: [
        { sourceKey: 'sheet.initiative', value: sheet.initiativeModifier },
        ...(speedBonus !== 0 ? [{ sourceKey: 'combat.speed_factor', value: speedBonus }] : []),
      ],
      advantageSources: sheet.hasInitiativeAdvantage ? 1 : 0,
      disadvantageSources: isSurprised ? 1 : 0,
      targetDcOrAc: 10,
    });
    initiativeChecks.push({ actorId: actor.id, check });

    participants[actor.id] = {
      actorId: actor.id,
      side: entry.side,
      controlMode: entry.controlMode ?? inferDefaultControlMode(entry.side, actor),
      ownerActorId: entry.ownerActorId ?? actor.ownerActorId ?? null,
      isBoss: entry.isBoss ?? false,
      isSurprised,
      commandedThisRound: false,
      initiativeNaturalRoll: check.naturalRoll,
      initiativeTotal: check.total,
      speedScore,
      turnEconomy: createFreshTurnEconomy(actor, {
        keepHidden: startsHiddenFromAmbush,
        reactionUsed: isSurprised,
      }),
    };
  }

  const controlPriority = (mode: CombatControlMode): number => {
    switch (mode) {
      case 'PLAYER_MANUAL':
        return 0;
      case 'ALLY_AUTO_AI':
        return 1;
      case 'BEAST_HYBRID':
        return 2;
      case 'SUMMON_COMMANDED':
        return 3;
      case 'HOSTILE_AI':
        return 4;
    }
  };

  const turnOrder = Object.values(participants)
    .sort((a, b) => {
      if (b.initiativeTotal !== a.initiativeTotal) {
        return b.initiativeTotal - a.initiativeTotal;
      }
      if (b.speedScore !== a.speedScore) {
        return b.speedScore - a.speedScore;
      }
      const prioDiff = controlPriority(a.controlMode) - controlPriority(b.controlMode);
      if (prioDiff !== 0) {
        return prioDiff;
      }
      return a.actorId.localeCompare(b.actorId);
    })
    .map((p) => p.actorId);

  return {
    encounter: {
      encounterId,
      status: 'ACTIVE',
      ambushSide,
      roundNumber: 1,
      turnOrder,
      activeTurnIndex: 0,
      participants,
      pendingReaction: null,
      retreatAttempts: 0,
      totalDamageDealtByPlayer: 0,
      totalDamageTakenByPlayer: 0,
    },
    initiativeChecks,
  };
}

export function getActiveParticipant(
  encounter: CombatEncounterState,
): CombatParticipantState | null {
  const actorId = encounter.turnOrder[encounter.activeTurnIndex];
  if (actorId === undefined) {
    return null;
  }
  return encounter.participants[actorId] ?? null;
}

export function updateParticipantInEncounter(
  encounter: CombatEncounterState,
  actorId: string,
  updater: (p: CombatParticipantState) => CombatParticipantState,
): CombatEncounterState {
  const existing = encounter.participants[actorId];
  if (existing === undefined) {
    return encounter;
  }
  return {
    ...encounter,
    participants: {
      ...encounter.participants,
      [actorId]: updater(existing),
    },
  };
}

export function hasAliveHostileInBand(
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  mySide: CombatSide,
  band: CombatPosition,
): boolean {
  for (const p of Object.values(encounter.participants)) {
    if (p.side === mySide) {
      continue;
    }
    const actor = actors[p.actorId];
    if (
      actor !== undefined &&
      actor.vitality.lifeState === 'ALIVE' &&
      actor.combatPosition === band
    ) {
      return true;
    }
  }
  return false;
}

export function isTargetProtectedByFrontline(
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  attackerSide: CombatSide,
  targetBand: CombatPosition,
): boolean {
  if (targetBand === 'MELEE') {
    return false;
  }
  return hasAliveHostileInBand(encounter, actors, attackerSide, 'MELEE');
}

export function evaluateEncounterStatus(
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
): CombatEncounterStatus {
  if (encounter.status === 'RETREATED') {
    return 'RETREATED';
  }
  let aliveHostiles = 0;
  let alivePlayerPrincipals = 0;

  for (const p of Object.values(encounter.participants)) {
    const actor = actors[p.actorId];
    if (actor === undefined || actor.vitality.lifeState !== 'ALIVE') {
      continue;
    }
    if (p.side === 'HOSTILE') {
      aliveHostiles += 1;
    } else if (p.ownerActorId === null) {
      alivePlayerPrincipals += 1;
    }
  }

  if (aliveHostiles === 0) {
    return 'VICTORY';
  }
  if (alivePlayerPrincipals === 0) {
    return 'DEFEAT';
  }
  return 'ACTIVE';
}
