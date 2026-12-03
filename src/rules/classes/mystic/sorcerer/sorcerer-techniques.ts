import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';
import { convertSorcererFontOfMagic } from './sorcerer-mechanics.js';

export const SORCERER_TECHNIQUES = {
  SORCERER_FONT_OF_MAGIC: {
    id: 'SORCERER_FONT_OF_MAGIC',
    classId: 'SORCERER',
    minLevel: 2,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.sorcerer_font_of_magic',
  },
  SORCERER_INNATE_SORCERY: {
    id: 'SORCERER_INNATE_SORCERY',
    classId: 'SORCERER',
    minLevel: 7,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.sorcerer_innate_sorcery',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executeSorcererTechnique(
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'SORCERER_FONT_OF_MAGIC': {
      const converted = convertSorcererFontOfMagic(
        actor,
        input.fontDirection ?? 'MANA_TO_METAMAGIC',
      );
      return { ...baseEmpty, actor: converted };
    }

    case 'SORCERER_INNATE_SORCERY': {
      const maxUses = actor.level >= 18 ? 2 : 1;
      const uses = actor.activeClassStates.combatTechniqueUses.SORCERER_INNATE_SORCERY ?? 0;
      if (uses >= maxUses) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.sorcerer.innate_sorcery_limit_reached',
        );
      }
      if (actor.classResources.secondary.current < 2) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:METAMAGIC',
        );
      }
      const soulTempHp =
        actor.level >= 18 ? actor.level + Math.max(0, sheet.abilityModifiers.CHA) : 0;
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          vitality:
            soulTempHp > 0
              ? { ...actor.vitality, tempHp: Math.max(actor.vitality.tempHp, soulTempHp) }
              : actor.vitality,
          activeClassStates: {
            ...actor.activeClassStates,
            innateSorceryRoundsRemaining: 3,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              SORCERER_INNATE_SORCERY: uses + 1,
            },
          },
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 2,
            ),
          },
        },
      };
    }
    default:
      return baseEmpty;
  }
}
