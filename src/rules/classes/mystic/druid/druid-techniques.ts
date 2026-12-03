import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { healActor } from '../../../actor/actor-vitality-and-saves.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';

export const DRUID_TECHNIQUES = {
  DRUID_MEND_IN_SHAPE: {
    id: 'DRUID_MEND_IN_SHAPE',
    classId: 'DRUID',
    minLevel: 2,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.druid_mend_in_shape',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executeDruidTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'DRUID_MEND_IN_SHAPE': {
      if (actor.activeClassStates.wildShapeFormId === null) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.druid.mend_requires_wild_shape',
        );
      }
      if (actor.classResources.primary.current < 3) {
        throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
      }
      const dice = actor.level >= 11 ? 2 : 1;
      let healRoll = 0;
      for (let i = 0; i < dice; i += 1) {
        healRoll += rng.nextInt(1, 8);
      }
      const totalHeal = healRoll + Math.max(0, sheet.abilityModifiers.WIS);
      const healed = healActor(actor, totalHeal);
      return {
        ...baseEmpty,
        actor: {
          ...healed,
          classResources: {
            ...healed.classResources,
            primary: clampPool(
              healed.classResources.primary,
              healed.classResources.primary.current - 3,
            ),
          },
        },
        healingDone: totalHeal,
      };
    }
    default:
      return baseEmpty;
  }
}
