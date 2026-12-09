/**
 * Pure immutable Finite State Machine (FSM) engine for scenarios, puzzles,
 * mechanisms, and multi-stage narrative/world states.
 */

export interface StateTransitionRule<TState extends string, TEvent extends string, TContext> {
  readonly from: TState;
  readonly event: TEvent;
  readonly to: TState;
  readonly guard?: (context: TContext) => boolean;
  readonly effect?: (context: TContext) => TContext;
}

export interface StateMachineDefinition<TState extends string, TEvent extends string, TContext> {
  readonly id: string;
  readonly initialState: TState;
  readonly terminalStates?: readonly TState[];
  readonly transitions: readonly StateTransitionRule<TState, TEvent, TContext>[];
}

export interface StateMachineInstance<TState extends string, TContext> {
  readonly machineId: string;
  readonly currentState: TState;
  readonly context: TContext;
  readonly stepCount: number;
  readonly history: readonly TState[];
}

export interface StateTransitionResult<TState extends string, TEvent extends string, TContext> {
  readonly transitioned: boolean;
  readonly previousState: TState;
  readonly nextState: TState;
  readonly event: TEvent;
  readonly isTerminal: boolean;
  readonly instance: StateMachineInstance<TState, TContext>;
}

export function createStateMachineInstance<TState extends string, TEvent extends string, TContext>(
  definition: StateMachineDefinition<TState, TEvent, TContext>,
  initialContext: TContext,
): StateMachineInstance<TState, TContext> {
  return {
    machineId: definition.id,
    currentState: definition.initialState,
    context: initialContext,
    stepCount: 0,
    history: [definition.initialState],
  };
}

export function isTerminalMachineState<TState extends string, TEvent extends string, TContext>(
  definition: StateMachineDefinition<TState, TEvent, TContext>,
  state: TState,
): boolean {
  return definition.terminalStates?.includes(state) ?? false;
}

export function getAvailableMachineEvents<TState extends string, TEvent extends string, TContext>(
  definition: StateMachineDefinition<TState, TEvent, TContext>,
  instance: StateMachineInstance<TState, TContext>,
): readonly TEvent[] {
  if (isTerminalMachineState(definition, instance.currentState)) {
    return [];
  }

  const events: TEvent[] = [];
  const seen = new Set<TEvent>();
  for (const rule of definition.transitions) {
    if (rule.from !== instance.currentState) {
      continue;
    }
    if (rule.guard !== undefined && !rule.guard(instance.context)) {
      continue;
    }
    if (!seen.has(rule.event)) {
      seen.add(rule.event);
      events.push(rule.event);
    }
  }
  return events;
}

export function stepStateMachine<TState extends string, TEvent extends string, TContext>(
  definition: StateMachineDefinition<TState, TEvent, TContext>,
  instance: StateMachineInstance<TState, TContext>,
  event: TEvent,
): StateTransitionResult<TState, TEvent, TContext> {
  if (isTerminalMachineState(definition, instance.currentState)) {
    return {
      transitioned: false,
      previousState: instance.currentState,
      nextState: instance.currentState,
      event,
      isTerminal: true,
      instance,
    };
  }

  const matchedRule = definition.transitions.find(
    (rule) =>
      rule.from === instance.currentState &&
      rule.event === event &&
      (rule.guard === undefined || rule.guard(instance.context)),
  );

  if (matchedRule === undefined) {
    return {
      transitioned: false,
      previousState: instance.currentState,
      nextState: instance.currentState,
      event,
      isTerminal: false,
      instance,
    };
  }

  const nextContext =
    matchedRule.effect !== undefined ? matchedRule.effect(instance.context) : instance.context;
  const nextInstance: StateMachineInstance<TState, TContext> = {
    machineId: instance.machineId,
    currentState: matchedRule.to,
    context: nextContext,
    stepCount: instance.stepCount + 1,
    history: [...instance.history, matchedRule.to],
  };

  return {
    transitioned: true,
    previousState: instance.currentState,
    nextState: matchedRule.to,
    event,
    isTerminal: isTerminalMachineState(definition, matchedRule.to),
    instance: nextInstance,
  };
}
