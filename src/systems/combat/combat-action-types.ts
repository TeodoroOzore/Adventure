import type { ActorState } from '../../core/contracts/actor-state.js';
import type { CombatEncounterState } from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';

export type CombatMovementSource = 'FREE' | 'MAIN_ACTION_DASH' | 'BONUS_ACTION_FEATURE';
export type CombatUtilityActionKind = 'DODGE' | 'DISENGAGE' | 'HIDE';

export interface CombatActionOutcome {
  readonly encounter: CombatEncounterState;
  readonly updatedActors: Readonly<Record<string, ActorState>>;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly healingDone: number;
  readonly detailKey: string;
}
