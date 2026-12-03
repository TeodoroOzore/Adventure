import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';
import { chargeMageErudition } from './mage-mechanics.js';

export const MAGE_TECHNIQUES = {
  MAGE_ANALYZE_WEAKNESS: {
    id: 'MAGE_ANALYZE_WEAKNESS',
    classId: 'MAGE',
    minLevel: 3,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.mage_analyze_weakness',
  },
  MAGE_PORTENT_CALCULUS: {
    id: 'MAGE_PORTENT_CALCULUS',
    classId: 'MAGE',
    minLevel: 7,
    actionType: 'REACTION',
    nameKey: 'technique.name.mage_portent_calculus',
  },
  MAGE_OVERCHANNEL: {
    id: 'MAGE_OVERCHANNEL',
    classId: 'MAGE',
    minLevel: 14,
    actionType: 'FREE',
    nameKey: 'technique.name.mage_overchannel',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executeMageTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'MAGE_ANALYZE_WEAKNESS': {
      const targetId = input.targetActor?.id ?? 'unknown_foe';
      if (actor.activeClassStates.tacticalAssessedTargetIds.includes(targetId)) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.mage.target_already_analyzed',
        );
      }
      const targetLevel = input.targetActor?.level ?? actor.level;
      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: 10 + Math.floor(targetLevel / 2),
        modifiers: [{ sourceKey: 'skill.arcana', value: sheet.skillModifiers.ARCANA }],
      });
      const updated = check.succeeded
        ? chargeMageErudition(actor, 'ANALYZE_ENEMY')
        : check.outcome !== 'CRITICAL_FAILURE'
          ? {
              ...actor,
              classResources: {
                ...actor.classResources,
                secondary: clampPool(
                  actor.classResources.secondary,
                  actor.classResources.secondary.current + 1,
                ),
              },
            }
          : actor;

      return {
        ...baseEmpty,
        actor: {
          ...updated,
          activeClassStates: {
            ...updated.activeClassStates,
            tacticalAssessedTargetIds: [
              ...updated.activeClassStates.tacticalAssessedTargetIds,
              targetId,
            ],
          },
        },
        checkResult: check,
      };
    }

    case 'MAGE_PORTENT_CALCULUS': {
      const restUses = actor.activeClassStates.restCycleTechniqueUses.MAGE_PORTENT_CALCULUS ?? 0;
      if (restUses >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.mage.portent_limit_per_rest',
        );
      }
      if (actor.classResources.secondary.current < 1) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:ERUDITION',
        );
      }
      const targetAssessed =
        input.targetActor !== undefined &&
        actor.activeClassStates.tacticalAssessedTargetIds.includes(input.targetActor.id);
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          activeClassStates: {
            ...actor.activeClassStates,
            restCycleTechniqueUses: {
              ...actor.activeClassStates.restCycleTechniqueUses,
              MAGE_PORTENT_CALCULUS: restUses + 1,
            },
          },
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 1,
            ),
          },
        },
        rollBonusGranted: Math.max(1, sheet.abilityModifiers.INT),
        enemySavePenalty: targetAssessed ? -2 : 0,
      };
    }

    case 'MAGE_OVERCHANNEL': {
      if ((actor.racialTraitUses.mage_overchannel_used ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.mage.overchannel_once_per_long_rest',
        );
      }
      if (actor.classResources.secondary.current < 3) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:ERUDITION',
        );
      }
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          racialTraitUses: { ...actor.racialTraitUses, mage_overchannel_used: 1 },
          activeClassStates: { ...actor.activeClassStates, overchannelPrimed: true },
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 3,
            ),
          },
        },
      };
    }
    default:
      return baseEmpty;
  }
}
