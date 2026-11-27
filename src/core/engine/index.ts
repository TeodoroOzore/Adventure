import type { ActorState, ConditionCategory, LifeState } from '../contracts/actor.js';
import type { CheckCategory, D20CheckResult, DicePoolResult } from '../contracts/dice.js';
import {
  type CreateResourcePoolInput,
  type ResourceAdjustmentResult,
  type ResourcePool,
  adjustResourceClamped,
  canSpendResource,
  createResourcePool,
} from '../resources/index.js';
import {
  RngCursor,
  type RngState,
  createRngState,
  forkRngState,
  normalizeSeed,
} from '../rng/index.js';
import {
  type CalendarSnapshot,
  type ClockAdvanceResult,
  type CreateWorldClockOptions,
  TIME_SECONDS,
  type WorldClockState,
  advanceWorldClock,
  createWorldClock,
} from '../time/index.js';

export const STANDARD_RNG_STREAMS = ['world', 'region', 'quest', 'encounter', 'dice'] as const;
export type StandardRngStream = (typeof STANDARD_RNG_STREAMS)[number];

export interface GameState {
  readonly schemaVersion: 1;
  readonly masterSeed: string;
  readonly turnNumber: number;
  readonly clock: WorldClockState;
  readonly combatRound: number | null;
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

function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object' || Object.isFrozen(obj)) {
    return obj;
  }
  Object.freeze(obj);
  for (const value of Object.values(obj as Record<string, unknown>)) {
    deepFreeze(value);
  }
  return obj;
}

export function createInitialGameState(input: CreateInitialGameStateInput): GameState {
  const masterSeed = normalizeSeed(input.seed);
  const clock = createWorldClock(input.clock);

  const rngStreams: Record<string, RngState> = {};
  for (const streamName of STANDARD_RNG_STREAMS) {
    rngStreams[streamName] = createRngState(masterSeed, streamName);
  }

  const resources: Record<string, ResourcePool> = {};
  if (input.initialResources !== undefined) {
    for (const poolDef of input.initialResources) {
      const pool = createResourcePool(poolDef);
      if (resources[pool.id] !== undefined) {
        throw new RangeError(`Duplicate initial resource id "${pool.id}".`);
      }
      resources[pool.id] = pool;
    }
  }

  const actors: Record<string, ActorState> = {};
  let protagonistId: string | null = null;
  if (input.initialProtagonist !== undefined) {
    actors[input.initialProtagonist.id] = input.initialProtagonist;
    protagonistId = input.initialProtagonist.id;
  }

  return deepFreeze({
    schemaVersion: 1,
    masterSeed,
    turnNumber: 0,
    clock,
    combatRound: null,
    rngStreams,
    resources,
    protagonistId,
    partyCompanionIds: [],
    actors,
  });
}

export type TimeAdvanceHook = (ctx: TurnExecutionContext, deltaSeconds: number) => void;

/**
 * Ephemeral transactional execution context created per command dispatch (Plan C).
 * Isolates draft mutations and RNG cursors so rejected commands leave GameState untouched.
 */
export class TurnExecutionContext {
  private readonly masterSeed: string;
  private readonly baseRngStreams: Readonly<Record<string, RngState>>;
  private readonly touchedCursors = new Map<string, RngCursor>();
  private readonly draftResources = new Map<string, ResourcePool>();
  private readonly draftActors = new Map<string, ActorState>();
  private draftProtagonistId: string | null;
  private draftCompanionIds: string[];
  private readonly emittedEvents: GameEvent[] = [];
  private draftClock: WorldClockState;
  private draftCombatRound: number | null;
  private readonly nextTurnNumber: number;
  private readonly timeHooks: readonly TimeAdvanceHook[];

  public constructor(baseState: GameState, timeHooks: readonly TimeAdvanceHook[] = []) {
    this.masterSeed = baseState.masterSeed;
    this.baseRngStreams = baseState.rngStreams;
    this.draftClock = { ...baseState.clock };
    this.draftCombatRound = baseState.combatRound;
    this.nextTurnNumber = baseState.turnNumber + 1;
    this.draftProtagonistId = baseState.protagonistId;
    this.draftCompanionIds = [...baseState.partyCompanionIds];
    this.timeHooks = timeHooks;

    for (const [id, pool] of Object.entries(baseState.resources)) {
      this.draftResources.set(id, { ...pool });
    }
    for (const [id, actor] of Object.entries(baseState.actors)) {
      this.draftActors.set(id, actor);
    }
  }

  public getMasterSeed(): string {
    return this.masterSeed;
  }

  public getRng(streamName: string): RngCursor {
    const cleanName = streamName.trim();
    if (cleanName.length === 0) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.rng.empty_stream');
    }

    const existingCursor = this.touchedCursors.get(cleanName);
    if (existingCursor !== undefined) {
      return existingCursor;
    }

    const existingState = this.baseRngStreams[cleanName];
    const initialState =
      existingState !== undefined
        ? existingState
        : forkRngState(this.masterSeed, 'dynamic', cleanName);

    const cursor = new RngCursor(initialState);
    this.touchedCursors.set(cleanName, cursor);
    return cursor;
  }

  public getClock(): WorldClockState {
    return { ...this.draftClock };
  }

  public getCombatRound(): number | null {
    return this.draftCombatRound;
  }

  public getProtagonistId(): string | null {
    return this.draftProtagonistId;
  }

  public getCompanionIds(): readonly string[] {
    return [...this.draftCompanionIds];
  }

  public listActors(): readonly ActorState[] {
    return [...this.draftActors.values()];
  }

  public hasActor(actorId: string): boolean {
    return this.draftActors.has(actorId);
  }

  public getActor(actorId: string): ActorState {
    const actor = this.draftActors.get(actorId);
    if (actor === undefined) {
      throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.actor.missing:${actorId}`);
    }
    return actor;
  }

  public registerActor(actor: ActorState, options?: { readonly asProtagonist?: boolean }): void {
    if (this.draftActors.has(actor.id)) {
      throw new CommandRejectedError('ACTOR_ALREADY_EXISTS', `error.actor.duplicate:${actor.id}`);
    }
    const asProtagonist = options?.asProtagonist ?? false;
    if (asProtagonist) {
      if (this.draftProtagonistId !== null) {
        throw new CommandRejectedError(
          'PROTAGONIST_ALREADY_CREATED',
          'error.actor.protagonist_already_exists',
        );
      }
      this.draftProtagonistId = actor.id;
    } else if (actor.kind !== 'NPC' && !this.draftCompanionIds.includes(actor.id)) {
      this.draftCompanionIds.push(actor.id);
    }

    this.draftActors.set(actor.id, actor);
    this.emittedEvents.push({
      type: 'ACTOR_CREATED',
      actorId: actor.id,
      name: actor.name,
      isProtagonist: asProtagonist,
    });
  }

  public setActor(actor: ActorState): void {
    if (!this.draftActors.has(actor.id)) {
      throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.actor.missing:${actor.id}`);
    }
    this.draftActors.set(actor.id, actor);
  }

  public advanceTime(deltaSeconds: number, reasonKey: string): ClockAdvanceResult {
    if (!Number.isSafeInteger(deltaSeconds) || deltaSeconds < 0) {
      throw new CommandRejectedError('INVALID_DURATION', 'error.time.negative_or_invalid');
    }

    const result = advanceWorldClock(this.draftClock, deltaSeconds);
    this.draftClock = result.currentClock;

    if (deltaSeconds > 0) {
      this.emittedEvents.push({
        type: 'TIME_ADVANCED',
        reasonKey,
        deltaSeconds: result.deltaSeconds,
        previousClock: result.previousClock,
        currentClock: result.currentClock,
        calendar: result.currentCalendar,
        crossedMinutes: result.crossedMinutes,
        crossedHours: result.crossedHours,
        crossedDays: result.crossedDays,
        crossedSeasons: result.crossedSeasons,
        phaseChanged: result.phaseChanged,
      });

      for (const hook of this.timeHooks) {
        hook(this, deltaSeconds);
      }
    }

    return result;
  }

  public startCombat(): void {
    if (this.draftCombatRound !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.already_active');
    }
    this.draftCombatRound = 1;
    this.emittedEvents.push({
      type: 'COMBAT_STATE_CHANGED',
      active: true,
      combatRound: 1,
    });
  }

  public nextCombatRound(): void {
    if (this.draftCombatRound === null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.not_active');
    }
    this.advanceTime(TIME_SECONDS.COMBAT_ROUND, 'combat.round_elapsed');
    this.draftCombatRound += 1;
    this.emittedEvents.push({
      type: 'COMBAT_STATE_CHANGED',
      active: true,
      combatRound: this.draftCombatRound,
    });
  }

  public endCombat(): void {
    if (this.draftCombatRound === null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.not_active');
    }
    this.draftCombatRound = null;
    this.emittedEvents.push({
      type: 'COMBAT_STATE_CHANGED',
      active: false,
      combatRound: null,
    });
  }

  public getResource(resourceId: string): ResourcePool {
    const pool = this.draftResources.get(resourceId);
    if (pool === undefined) {
      throw new CommandRejectedError('RESOURCE_NOT_FOUND', `error.resource.missing:${resourceId}`);
    }
    return pool;
  }

  public spendResource(resourceId: string, amount: number, reasonKey: string): ResourcePool {
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.resource.invalid_amount');
    }

    const pool = this.getResource(resourceId);
    if (!canSpendResource(pool, amount)) {
      throw new CommandRejectedError(
        'INSUFFICIENT_RESOURCE',
        `error.resource.insufficient:${resourceId}`,
      );
    }

    const adjusted = adjustResourceClamped(pool, -amount);
    this.draftResources.set(resourceId, adjusted.pool);

    if (amount > 0) {
      this.emittedEvents.push({
        type: 'RESOURCE_CHANGED',
        resourceId,
        reasonKey,
        previousValue: adjusted.previousPool.current,
        currentValue: adjusted.pool.current,
        appliedDelta: adjusted.appliedDelta,
        overflowDelta: adjusted.overflowDelta,
        depleted: adjusted.depleted,
        capped: adjusted.capped,
      });
    }

    return adjusted.pool;
  }

  public adjustResource(
    resourceId: string,
    delta: number,
    reasonKey: string,
  ): ResourceAdjustmentResult {
    if (!Number.isSafeInteger(delta)) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.resource.invalid_delta');
    }

    const pool = this.getResource(resourceId);
    const adjusted = adjustResourceClamped(pool, delta);
    this.draftResources.set(resourceId, adjusted.pool);

    if (adjusted.appliedDelta !== 0 || adjusted.overflowDelta !== 0) {
      this.emittedEvents.push({
        type: 'RESOURCE_CHANGED',
        resourceId,
        reasonKey,
        previousValue: adjusted.previousPool.current,
        currentValue: adjusted.pool.current,
        appliedDelta: adjusted.appliedDelta,
        overflowDelta: adjusted.overflowDelta,
        depleted: adjusted.depleted,
        capped: adjusted.capped,
      });
    }

    return adjusted;
  }

  public emitEvent(event: GameEvent): void {
    this.emittedEvents.push(event);
  }

  public commit(): EngineStepResult {
    const nextRngStreams: Record<string, RngState> = { ...this.baseRngStreams };
    for (const [streamName, cursor] of this.touchedCursors.entries()) {
      nextRngStreams[streamName] = cursor.snapshot();
    }

    const nextResources: Record<string, ResourcePool> = {};
    for (const [id, pool] of this.draftResources.entries()) {
      nextResources[id] = pool;
    }

    const nextActors: Record<string, ActorState> = {};
    for (const [id, actor] of this.draftActors.entries()) {
      nextActors[id] = actor;
    }

    const committedState: GameState = deepFreeze({
      schemaVersion: 1,
      masterSeed: this.masterSeed,
      turnNumber: this.nextTurnNumber,
      clock: this.draftClock,
      combatRound: this.draftCombatRound,
      rngStreams: nextRngStreams,
      resources: nextResources,
      protagonistId: this.draftProtagonistId,
      partyCompanionIds: [...this.draftCompanionIds],
      actors: nextActors,
    });

    const committedEvents = deepFreeze([...this.emittedEvents]);

    return {
      state: committedState,
      events: committedEvents,
      committed: true,
    };
  }
}

export type CommandHandler<TCommand extends GameCommand = GameCommand> = (
  ctx: TurnExecutionContext,
  command: TCommand,
) => void;

export class CommandRegistry {
  private readonly handlers = new Map<string, CommandHandler>();
  private readonly timeHooks: TimeAdvanceHook[] = [];

  public register<TCommand extends GameCommand>(
    commandType: TCommand['type'],
    handler: CommandHandler<TCommand>,
  ): this {
    this.handlers.set(commandType, handler as CommandHandler);
    return this;
  }

  public registerTimeHook(hook: TimeAdvanceHook): this {
    this.timeHooks.push(hook);
    return this;
  }

  public getTimeHooks(): readonly TimeAdvanceHook[] {
    return this.timeHooks;
  }

  public has(commandType: string): boolean {
    return this.handlers.has(commandType);
  }

  public get(commandType: string): CommandHandler | undefined {
    return this.handlers.get(commandType);
  }
}

export function createCoreCommandRegistry(): CommandRegistry {
  const registry = new CommandRegistry();

  registry.register<AdvanceTimeCommand>('ADVANCE_TIME', (ctx, cmd) => {
    if (cmd.payload.durationSeconds <= 0) {
      throw new CommandRejectedError('INVALID_DURATION', 'error.time.must_be_positive');
    }
    ctx.advanceTime(cmd.payload.durationSeconds, cmd.payload.reasonKey);
  });

  registry.register<SpendResourceCommand>('SPEND_RESOURCE', (ctx, cmd) => {
    if (cmd.payload.amount <= 0) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.resource.spend_must_be_positive',
      );
    }
    ctx.spendResource(cmd.payload.resourceId, cmd.payload.amount, cmd.payload.reasonKey);
    if (cmd.payload.durationSeconds !== undefined && cmd.payload.durationSeconds > 0) {
      ctx.advanceTime(cmd.payload.durationSeconds, cmd.payload.reasonKey);
    }
  });

  registry.register<AdjustResourceCommand>('ADJUST_RESOURCE', (ctx, cmd) => {
    ctx.adjustResource(cmd.payload.resourceId, cmd.payload.delta, cmd.payload.reasonKey);
    if (cmd.payload.durationSeconds !== undefined && cmd.payload.durationSeconds > 0) {
      ctx.advanceTime(cmd.payload.durationSeconds, cmd.payload.reasonKey);
    }
  });

  registry.register<StartCombatCommand>('START_COMBAT', (ctx) => {
    ctx.startCombat();
  });

  registry.register<NextCombatRoundCommand>('NEXT_COMBAT_ROUND', (ctx) => {
    ctx.nextCombatRound();
  });

  registry.register<EndCombatCommand>('END_COMBAT', (ctx) => {
    ctx.endCombat();
  });

  return registry;
}

export function dispatchCommand(
  state: GameState,
  command: GameCommand,
  registry: CommandRegistry,
): EngineStepResult {
  const handler = registry.get(command.type);
  if (handler === undefined) {
    const rejection: CommandRejectedEvent = deepFreeze({
      type: 'COMMAND_REJECTED',
      commandType: command.type,
      reasonCode: 'UNKNOWN_COMMAND',
      detailKey: `error.command.unknown:${command.type}`,
    });
    return {
      state,
      events: deepFreeze([rejection]),
      committed: false,
    };
  }

  const ctx = new TurnExecutionContext(state, registry.getTimeHooks());
  try {
    handler(ctx, command);
    return ctx.commit();
  } catch (err: unknown) {
    if (err instanceof CommandRejectedError) {
      const rejection: CommandRejectedEvent = deepFreeze({
        type: 'COMMAND_REJECTED',
        commandType: command.type,
        reasonCode: err.reasonCode,
        detailKey: err.detailKey,
      });
      return {
        state,
        events: deepFreeze([rejection]),
        committed: false,
      };
    }
    throw err;
  }
}
