import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';
import { spendWarlockPatronFavor } from './warlock-mechanics.js';

export const WARLOCK_TECHNIQUES = {
  WARLOCK_PACT_EXACTION: {
    id: 'WARLOCK_PACT_EXACTION',
    classId: 'WARLOCK',
    minLevel: 2,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.warlock_pact_exaction',
  },
  WARLOCK_OMEN_SHIELD: {
    id: 'WARLOCK_OMEN_SHIELD',
    classId: 'WARLOCK',
    minLevel: 9,
    actionType: 'REACTION',
    nameKey: 'technique.name.warlock_omen_shield',
  },
  WARLOCK_PACT_HERALD_COMMUNION: {
    id: 'WARLOCK_PACT_HERALD_COMMUNION',
    classId: 'WARLOCK',
    minLevel: 20,
    actionType: 'ACTION',
    nameKey: 'technique.name.warlock_pact_herald_communion',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executeWarlockTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'WARLOCK_PACT_EXACTION': {
      const res = spendWarlockPatronFavor(actor, 'PACT_EXACTION');
      return { ...baseEmpty, actor: res.actor };
    }

    case 'WARLOCK_OMEN_SHIELD': {
      const res = spendWarlockPatronFavor(actor, 'OMEN_SHIELD');
      const retaliation =
        rng.nextInt(1, 8) + rng.nextInt(1, 8) + Math.max(0, sheet.abilityModifiers.CHA);
      return {
        ...baseEmpty,
        actor: res.actor,
        damageDealt: retaliation,
        damageType: 'NECROTIC',
      };
    }

    case 'WARLOCK_PACT_HERALD_COMMUNION': {
      if ((actor.racialTraitUses.warlock_herald_communion_used ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.warlock.herald_communion_once_per_long_rest',
        );
      }
      const manaGain = Math.floor(actor.classResources.primary.max * 0.5);
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          racialTraitUses: { ...actor.racialTraitUses, warlock_herald_communion_used: 1 },
          classResources: {
            primary: clampPool(
              actor.classResources.primary,
              actor.classResources.primary.current + manaGain,
            ),
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current + 3,
            ),
          },
        },
      };
    }
    default:
      return baseEmpty;
  }
}
