import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { moveActorCombatPosition } from '../../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import {
  type ExecuteMartialTechniqueInput,
  type ExecuteMartialTechniqueResult,
  type MartialOutcomeBuilder,
  type MartialTechniqueDefinition,
  makeMartialTech as makeTech,
} from '../martial-technique-types.js';

export const ROGUE_TECHNIQUES = {
  ROGUE_DIRTY_FEINT: makeTech('ROGUE_DIRTY_FEINT', 'ROGUE', 1, 'BONUS_ACTION', ['MELEE', 'NEAR']),
  ROGUE_CUNNING_MANEUVER: makeTech('ROGUE_CUNNING_MANEUVER', 'ROGUE', 2, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  ROGUE_STEADY_AIM: makeTech('ROGUE_STEADY_AIM', 'ROGUE', 3, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  ROGUE_SWIFT_TOXIN: makeTech('ROGUE_SWIFT_TOXIN', 'ROGUE', 3, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  ROGUE_UNCANNY_DODGE: makeTech('ROGUE_UNCANNY_DODGE', 'ROGUE', 5, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  ROGUE_SMOKE_SHROUD: makeTech(
    'ROGUE_SMOKE_SHROUD',
    'ROGUE',
    13,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  ROGUE_AMBUSH_ASSAULT: makeTech(
    'ROGUE_AMBUSH_ASSAULT',
    'ROGUE',
    17,
    'FREE_TURN',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  ROGUE_LETHAL_MASTERSTROKE: makeTech(
    'ROGUE_LETHAL_MASTERSTROKE',
    'ROGUE',
    20,
    'ON_ATTACK_MODIFIER',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
} as const satisfies Record<string, MartialTechniqueDefinition>;

export function executeRogueTechnique(
  rng: RngCursor,
  workingActorInput: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMartialTechniqueInput,
  baseOutcome: MartialOutcomeBuilder,
): ExecuteMartialTechniqueResult {
  let workingActor = workingActorInput;

  switch (input.techniqueId) {
    case 'ROGUE_DIRTY_FEINT': {
      const bestMentalMod = Math.max(
        sheet.abilityModifiers.INT,
        sheet.abilityModifiers.WIS,
        sheet.abilityModifiers.CHA,
      );
      const feintDc = 8 + sheet.proficiencyBonus + bestMentalMod;
      const foeWisMod =
        input.targetActor !== undefined
          ? computeActorSheet(input.targetActor).savingThrowModifiers.WIS
          : 0;
      const foeSave = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: feintDc,
        modifiers: [{ sourceKey: 'target.wis_save', value: foeWisMod }],
      });
      const feintSucceeded = !foeSave.succeeded;
      if (feintSucceeded && input.targetActor !== undefined) {
        workingActor = {
          ...workingActor,
          activeClassStates: {
            ...workingActor.activeClassStates,
            vexAdvantageTargetId: input.targetActor.id,
          },
        };
      }
      return baseOutcome(workingActor, {
        grantedAdvantageNextAttack: feintSucceeded,
        checkOrSaveResult: foeSave,
      });
    }

    case 'ROGUE_CUNNING_MANEUVER': {
      if (input.moveToPosition !== undefined) {
        workingActor = moveActorCombatPosition(workingActor, input.moveToPosition, {
          viaFreeSpellReposition: true,
          maxBandsAllowed: 1,
        });
      }
      return baseOutcome(workingActor);
    }

    case 'ROGUE_STEADY_AIM': {
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          vexAdvantageTargetId: input.targetActor?.id ?? 'steady_aim_any',
        },
      };
      return baseOutcome(workingActor, { grantedAdvantageNextAttack: true });
    }

    case 'ROGUE_SWIFT_TOXIN': {
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          swiftToxinCharges: 3,
        },
      };
      return baseOutcome(workingActor);
    }

    case 'ROGUE_UNCANNY_DODGE': {
      const incoming = input.incomingDamage ?? 0;
      const remaining = Math.floor(incoming / 2);
      return baseOutcome(workingActor, {
        damageMitigated: incoming - remaining,
        reducedDamageRemaining: remaining,
      });
    }

    case 'ROGUE_SMOKE_SHROUD': {
      if (input.moveToPosition !== undefined) {
        workingActor = moveActorCombatPosition(workingActor, input.moveToPosition, {
          viaFreeSpellReposition: true,
          maxBandsAllowed: 1,
        });
      }
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          vexAdvantageTargetId: input.targetActor?.id ?? 'smoke_hidden',
        },
      };
      return baseOutcome(workingActor, { grantedAdvantageNextAttack: true });
    }

    case 'ROGUE_AMBUSH_ASSAULT': {
      if ((input.combatRound ?? 1) !== 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.rogue.ambush_assault_round_one_only',
        );
      }
      return baseOutcome(workingActor, { grantedExtraMainAction: true });
    }
    default:
      return baseOutcome(workingActor);
  }
}
