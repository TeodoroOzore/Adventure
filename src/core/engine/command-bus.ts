import {
  type AdjustResourceCommand,
  type AdvanceTimeCommand,
  type CommandHandler,
  CommandRejectedError,
  type CommandRejectedEvent,
  type EndCombatCommand,
  type EngineStepResult,
  type GameCommand,
  type GameState,
  type NextCombatRoundCommand,
  type SpendResourceCommand,
  type StartCombatCommand,
  type TimeAdvanceHook,
} from './engine-types.js';
import { TurnExecutionContext, deepFreeze } from './turn-execution-context.js';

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
