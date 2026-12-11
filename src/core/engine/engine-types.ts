import type { ActorState, ConditionCategory, LifeState } from '../contracts/actor-state.js';
import type {
  CombatEncounterState,
  CombatReactionOptionId,
  CombatReactionTrigger,
} from '../contracts/combat-encounter.js';
import type { CheckCategory, D20CheckResult, DicePoolResult } from '../contracts/dice-contracts.js';
import type { CreateResourcePoolInput, ResourcePool } from '../resources/resource-pool.js';
import type { RngState } from '../rng/seeded-rng.js';
import type {
  CalendarSnapshot,
  CreateWorldClockOptions,
  WorldClockState,
} from '../time/world-clock.js';
import type { TurnExecutionContext } from './turn-execution-context.js';

export const STANDARD_RNG_STREAMS = ['world', 'region', 'quest', 'encounter', 'dice'] as const;
export type StandardRngStream = (typeof STANDARD_RNG_STREAMS)[number];

export interface GameState {
  readonly schemaVersion: 1;
  readonly masterSeed: string;
  readonly turnNumber: number;
  readonly clock: WorldClockState;
  readonly combatRound: number | null;
  readonly combatEncounter: CombatEncounterState | null;
  readonly rngStreams: Readonly<Record<string, RngState>>;
  readonly resources: Readonly<Record<string, ResourcePool>>;
  readonly protagonistId: string | null;
  readonly partyCompanionIds: readonly string[];
  readonly actors: Readonly<Record<string, ActorState>>;
}

export interface CreateInitialGameStateInput {
  readonly seed: string;
  readonly clock?: CreateWorldClockOptions;
  readonly initialResources?: readonly CreateResourcePoolInput[];
  readonly initialProtagonist?: ActorState;
}

export type CommandRejectionCode =
  | 'UNKNOWN_COMMAND'
  | 'INVALID_COMMAND_PAYLOAD'
  | 'INVALID_DURATION'
  | 'RESOURCE_NOT_FOUND'
  | 'INSUFFICIENT_RESOURCE'
  | 'COMBAT_STATE_CONFLICT'
  | 'COMBAT_REACTION_PENDING'
  | 'ACTION_ECONOMY_EXHAUSTED'
  | 'ACTOR_NOT_FOUND'
  | 'ACTOR_ALREADY_EXISTS'
  | 'PROTAGONIST_ALREADY_CREATED'
  | 'ACTOR_DEAD'
  | 'ACTOR_NOT_DYING'
  | 'INVALID_ATTRIBUTES'
  | 'ITEM_NOT_FOUND'
  | 'INVALID_EQUIPMENT_SLOT';

export class CommandRejectedError extends Error {
  public readonly reasonCode: CommandRejectionCode;
  public readonly detailKey: string;

  public constructor(reasonCode: CommandRejectionCode, detailKey: string, message?: string) {
    super(message ?? `${reasonCode}: ${detailKey}`);
    this.name = 'CommandRejectedError';
    this.reasonCode = reasonCode;
    this.detailKey = detailKey;
  }
}

export interface TimeAdvancedEvent {
  readonly type: 'TIME_ADVANCED';
  readonly reasonKey: string;
  readonly deltaSeconds: number;
  readonly previousClock: WorldClockState;
  readonly currentClock: WorldClockState;
  readonly calendar: CalendarSnapshot;
  readonly crossedMinutes: number;
  readonly crossedHours: number;
  readonly crossedDays: number;
  readonly crossedSeasons: number;
  readonly phaseChanged: boolean;
}

export interface ResourceChangedEvent {
  readonly type: 'RESOURCE_CHANGED';
  readonly resourceId: string;
  readonly reasonKey: string;
  readonly previousValue: number;
  readonly currentValue: number;
  readonly appliedDelta: number;
  readonly overflowDelta: number;
  readonly depleted: boolean;
  readonly capped: boolean;
}

export interface CombatStateChangedEvent {
  readonly type: 'COMBAT_STATE_CHANGED';
  readonly active: boolean;
  readonly combatRound: number | null;
}

export interface DiceCheckRolledEvent {
  readonly type: 'DICE_CHECK_ROLLED';
  readonly checkKey: string;
  readonly category: CheckCategory;
  readonly result: D20CheckResult;
}

export interface DicePoolRolledEvent {
  readonly type: 'DICE_POOL_ROLLED';
  readonly poolKey: string;
  readonly result: DicePoolResult;
}

export interface ActorCreatedEvent {
  readonly type: 'ACTOR_CREATED';
  readonly actorId: string;
  readonly name: string;
  readonly isProtagonist: boolean;
}

export interface ActorVitalityChangedEvent {
  readonly type: 'ACTOR_VITALITY_CHANGED';
  readonly actorId: string;
  readonly previousHp: number;
  readonly currentHp: number;
  readonly previousLifeState: LifeState;
  readonly currentLifeState: LifeState;
  readonly deathSaveSuccesses: number;
  readonly deathSaveFailures: number;
  readonly reasonKey: string;
}

export interface ActorConditionChangedEvent {
  readonly type: 'ACTOR_CONDITION_CHANGED';
  readonly actorId: string;
  readonly conditionId: string;
  readonly category: ConditionCategory;
  readonly change: 'APPLIED' | 'UPDATED' | 'REMOVED' | 'EXPIRED' | 'WORSENED';
  readonly severity: number;
}

export interface ActorDiedPermanentlyEvent {
  readonly type: 'ACTOR_DIED_PERMANENTLY';
  readonly actorId: string;
  readonly isProtagonist: boolean;
  readonly causeOfDeathKey: string;
}

export interface CombatActionResolvedEvent {
  readonly type: 'COMBAT_ACTION_RESOLVED';
  readonly encounterId: string;
  readonly roundNumber: number;
  readonly actorId: string;
  readonly targetActorId: string | null;
  readonly actionKind: string;
  readonly detailKey: string;
  readonly damageDealt: number;
  readonly healingDone: number;
}

export interface CombatReactionPromptedEvent {
  readonly type: 'COMBAT_REACTION_PROMPTED';
  readonly encounterId: string;
  readonly windowId: string;
  readonly reactorActorId: string;
  readonly triggerSourceActorId: string;
  readonly triggerKind: CombatReactionTrigger;
  readonly optionIds: readonly CombatReactionOptionId[];
}

export interface ClassWorldActionResolvedEvent {
  readonly type: 'CLASS_WORLD_ACTION_RESOLVED';
  readonly actorId: string;
  readonly actionId: string;
  readonly effectSummaryKey: string;
  readonly effectParams?: Readonly<Record<string, string | number>>;
}

export interface CommandRejectedEvent {
  readonly type: 'COMMAND_REJECTED';
  readonly commandType: string;
  readonly reasonCode: CommandRejectionCode;
  readonly detailKey: string;
}

export type GameEvent =
  | TimeAdvancedEvent
  | ResourceChangedEvent
  | CombatStateChangedEvent
  | DiceCheckRolledEvent
  | DicePoolRolledEvent
  | ActorCreatedEvent
  | ActorVitalityChangedEvent
  | ActorConditionChangedEvent
  | ActorDiedPermanentlyEvent
  | CombatActionResolvedEvent
  | CombatReactionPromptedEvent
  | ClassWorldActionResolvedEvent
  | CommandRejectedEvent;

export interface GameCommand<
  TType extends string = string,
  TPayload extends Readonly<Record<string, unknown>> = Readonly<Record<string, unknown>>,
> {
  readonly type: TType;
  readonly payload: TPayload;
}

export type AdvanceTimeActivity =
  | 'WAIT'
  | 'EXPLORATION'
  | 'RITUAL'
  | 'ATTUNEMENT'
  | 'SHORT_REST'
  | 'TRANCE'
  | 'LONG_REST'
  | 'TRAVEL';

export type AdvanceTimeCommand = GameCommand<
  'ADVANCE_TIME',
  {
    readonly durationSeconds: number;
    readonly activity: AdvanceTimeActivity;
    readonly reasonKey: string;
  }
>;

export type SpendResourceCommand = GameCommand<
  'SPEND_RESOURCE',
  {
    readonly resourceId: string;
    readonly amount: number;
    readonly reasonKey: string;
    readonly durationSeconds?: number;
  }
>;

export type AdjustResourceCommand = GameCommand<
  'ADJUST_RESOURCE',
  {
    readonly resourceId: string;
    readonly delta: number;
    readonly reasonKey: string;
    readonly durationSeconds?: number;
  }
>;

export type StartCombatCommand = GameCommand<'START_COMBAT', Record<string, never>>;
export type NextCombatRoundCommand = GameCommand<'NEXT_COMBAT_ROUND', Record<string, never>>;
export type EndCombatCommand = GameCommand<'END_COMBAT', Record<string, never>>;

export type CoreCommand =
  | AdvanceTimeCommand
  | SpendResourceCommand
  | AdjustResourceCommand
  | StartCombatCommand
  | NextCombatRoundCommand
  | EndCombatCommand;

export interface EngineStepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly committed: boolean;
}

export type TimeAdvanceHook = (ctx: TurnExecutionContext, deltaSeconds: number) => void;

export type CommandHandler<TCommand extends GameCommand = GameCommand> = (
  ctx: TurnExecutionContext,
  command: TCommand,
) => void;
