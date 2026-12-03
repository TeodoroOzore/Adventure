import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { getClassProgressionAtLevel } from '../../class-registry.js';
import { type BardBladeFlourishKind, spendHybridResources } from '../hybrid-technique-types.js';

export type { BardBladeFlourishKind };

export function useBardicInspirationAndFlourish(
  actor: ActorState,
  vigorCost = 2,
  manaCost = 1,
): {
  readonly actor: ActorState;
  readonly inspirationDieSides: 6 | 8 | 10 | 12;
  readonly flourishAcBonus: number;
} {
  if (actor.classId !== 'BARD') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_bard');
  }
  const nextRes = spendHybridResources(actor, vigorCost, manaCost);
  const prog = getClassProgressionAtLevel('BARD', actor.level, actor.subclassOrPactId);
  const die = prog.bardicInspirationDieSides ?? 6;

  return {
    actor: {
      ...actor,
      classResources: nextRes,
    },
    inspirationDieSides: die,
    flourishAcBonus: actor.level >= 10 ? 3 : 2,
  };
}
