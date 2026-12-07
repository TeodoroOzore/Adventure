import type { ActorState } from '../contracts/actor-state.js';
import type { CombatEncounterState } from '../contracts/combat-encounter.js';
import {
  type ResourceAdjustmentResult,
  type ResourcePool,
  adjustResourceClamped,
  canSpendResource,
  createResourcePool,
} from '../resources/resource-pool.js';
import {
  RngCursor,
  type RngState,
  createRngState,
  forkRngState,
  normalizeSeed,
} from '../rng/seeded-rng.js';
import {
  type ClockAdvanceResult,
  TIME_SECONDS,
  type WorldClockState,
  advanceWorldClock,
  createWorldClock,
} from '../time/world-clock.js';
import {
  CommandRejectedError,
  type CreateInitialGameStateInput,
  type EngineStepResult,
  type GameEvent,
  type GameState,
  STANDARD_RNG_STREAMS,
  type TimeAdvanceHook,
} from './engine-types.js';

export function deepFreeze<T>(obj: T): T {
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
    combatEncounter: null,
    rngStreams,
    resources,
    protagonistId,
    partyCompanionIds: [],
    actors,
  });
}

/**
 * Ephemeral transactional execution context created per command dispatch.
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
  private draftCombatEncounter: CombatEncounterState | null;
  private readonly nextTurnNumber: number;
  private readonly timeHooks: readonly TimeAdvanceHook[];

  public constructor(baseState: GameState, timeHooks: readonly TimeAdvanceHook[] = []) {
    this.masterSeed = baseState.masterSeed;
    this.baseRngStreams = baseState.rngStreams;
    this.draftClock = { ...baseState.clock };
    this.draftCombatRound = baseState.combatRound;
    this.draftCombatEncounter = baseState.combatEncounter;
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

  public getCombatEncounter(): CombatEncounterState | null {
    return this.draftCombatEncounter;
  }

  public setCombatEncounter(encounter: CombatEncounterState | null): void {
    this.draftCombatEncounter = encounter;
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
      combatEncounter: this.draftCombatEncounter,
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
