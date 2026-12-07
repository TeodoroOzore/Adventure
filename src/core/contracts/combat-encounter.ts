import type { DamageType } from './combat-and-items.js';

export const COMBAT_CONTROL_MODES = [
  'PLAYER_MANUAL',
  'ALLY_AUTO_AI',
  'SUMMON_COMMANDED',
  'BEAST_HYBRID',
  'HOSTILE_AI',
] as const;
export type CombatControlMode = (typeof COMBAT_CONTROL_MODES)[number];

export const COMBAT_SIDES = ['PLAYER_PARTY', 'HOSTILE'] as const;
export type CombatSide = (typeof COMBAT_SIDES)[number];

export const COMBAT_ENCOUNTER_STATUSES = ['ACTIVE', 'VICTORY', 'DEFEAT', 'RETREATED'] as const;
export type CombatEncounterStatus = (typeof COMBAT_ENCOUNTER_STATUSES)[number];

export const COMBAT_REACTION_TRIGGERS = [
  'INCOMING_ATTACK',
  'INCOMING_HIT',
  'ENEMY_LEAVING_MELEE',
  'INCOMING_SPELL',
] as const;
export type CombatReactionTrigger = (typeof COMBAT_REACTION_TRIGGERS)[number];

export const COMBAT_REACTION_OPTION_IDS = [
  'DECLINE',
  'WARRIOR_DEFENSIVE_PARRY',
  'WARRIOR_RELENTLESS_RIPOSTE',
  'ROGUE_UNCANNY_DODGE',
  'RANGER_SLAYER_COUNTER',
  'MAGE_ARCANE_AEGIS',
  'SUMMONER_LIVING_SHIELD',
  'OPPORTUNITY_ATTACK',
] as const;
export type CombatReactionOptionId = (typeof COMBAT_REACTION_OPTION_IDS)[number];

export const COMBAT_ACTION_CATEGORIES = [
  'MAIN_ACTION',
  'BONUS_ACTION',
  'REACTION',
  'EXPLICIT_FREE',
] as const;
export type CombatActionCategory = (typeof COMBAT_ACTION_CATEGORIES)[number];

export interface CombatActionCategoryOverride {
  readonly from: CombatActionCategory;
  readonly to: CombatActionCategory;
  readonly reasonKey: string;
}

export interface CombatTurnEconomy {
  readonly mainActionUsed: boolean;
  readonly bonusActionUsed: boolean;
  readonly reactionUsed: boolean;
  readonly freeMovementRemaining: number;
  readonly freeMovementMax: number;
  readonly hasDisengaged: boolean;
  readonly isDodging: boolean;
  readonly isHidden: boolean;
}

export interface CombatParticipantState {
  readonly actorId: string;
  readonly side: CombatSide;
  readonly controlMode: CombatControlMode;
  readonly ownerActorId: string | null;
  readonly isBoss: boolean;
  readonly isSurprised: boolean;
  readonly commandedThisRound: boolean;
  readonly initiativeNaturalRoll: number;
  readonly initiativeTotal: number;
  readonly speedScore: number;
  readonly turnEconomy: CombatTurnEconomy;
}

export interface CombatReactionOption {
  readonly optionId: CombatReactionOptionId;
  readonly labelKey: string;
  readonly resourceCostSummary: string;
}

export interface PendingReactionWindow {
  readonly windowId: string;
  readonly reactorActorId: string;
  readonly triggerSourceActorId: string;
  readonly triggerKind: CombatReactionTrigger;
  readonly incomingDamage: number;
  readonly incomingDamageType: DamageType | null;
  readonly incomingAttackTotal: number | null;
  readonly incomingIsCritical: boolean;
  readonly availableOptions: readonly CombatReactionOption[];
}

export interface CombatEncounterState {
  readonly encounterId: string;
  readonly status: CombatEncounterStatus;
  readonly ambushSide: CombatSide | null;
  readonly roundNumber: number;
  readonly turnOrder: readonly string[];
  readonly activeTurnIndex: number;
  readonly participants: Readonly<Record<string, CombatParticipantState>>;
  readonly pendingReaction: PendingReactionWindow | null;
  readonly retreatAttempts: number;
  readonly totalDamageDealtByPlayer: number;
  readonly totalDamageTakenByPlayer: number;
}
