import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { DieSides } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../../core/time/world-clock.js';
import { applyDamageToActor } from '../../../actor/actor-damage.js';
import { moveActorCombatPosition } from '../../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { healActor } from '../../../actor/actor-vitality-and-saves.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check, rollDicePool } from '../../../dice/d20-resolution.js';
import {
  type ExecuteMartialTechniqueInput,
  type ExecuteMartialTechniqueResult,
  type MartialOutcomeBuilder,
  type MartialTechniqueDefinition,
  incrementCombatUse,
  makeMartialTech as makeTech,
} from '../martial-technique-types.js';

export const MONK_TECHNIQUES = {
  MONK_FLURRY_OF_BLOWS: makeTech('MONK_FLURRY_OF_BLOWS', 'MONK', 2, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
  ]),
  MONK_PATIENT_DEFENSE: makeTech('MONK_PATIENT_DEFENSE', 'MONK', 2, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  MONK_STEP_OF_THE_WIND: makeTech('MONK_STEP_OF_THE_WIND', 'MONK', 2, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  MONK_DEFLECT_ATTACKS: makeTech('MONK_DEFLECT_ATTACKS', 'MONK', 3, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  MONK_KI_MEDITATION: makeTech(
    'MONK_KI_MEDITATION',
    'MONK',
    3,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
    1,
  ),
  MONK_STUNNING_STRIKE: makeTech('MONK_STUNNING_STRIKE', 'MONK', 5, 'ON_ATTACK_MODIFIER', [
    'MELEE',
    'NEAR',
  ]),
  MONK_WHOLENESS_AND_STILLNESS: makeTech(
    'MONK_WHOLENESS_AND_STILLNESS',
    'MONK',
    7,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  MONK_DIAMOND_REROLL: makeTech('MONK_DIAMOND_REROLL', 'MONK', 14, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  MONK_QUIVERING_PALM: makeTech('MONK_QUIVERING_PALM', 'MONK', 17, 'ACTION', ['MELEE', 'NEAR'], 1),
  MONK_SUPERIOR_DEFENSE: makeTech(
    'MONK_SUPERIOR_DEFENSE',
    'MONK',
    18,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
} as const satisfies Record<string, MartialTechniqueDefinition>;

export function executeMonkTechnique(
  rng: RngCursor,
  actor: ActorState,
  workingActorInput: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMartialTechniqueInput,
  baseOutcome: MartialOutcomeBuilder,
): ExecuteMartialTechniqueResult {
  let workingActor = workingActorInput;

  switch (input.techniqueId) {
    case 'MONK_PATIENT_DEFENSE': {
      const timelessTempHp = actor.level >= 15 ? Math.max(0, sheet.abilityModifiers.WIS) : 0;
      workingActor = {
        ...workingActor,
        vitality: {
          ...workingActor.vitality,
          tempHp: Math.max(workingActor.vitality.tempHp, timelessTempHp),
        },
        activeClassStates: {
          ...workingActor.activeClassStates,
          patientDefenseActive: true,
        },
      };
      return baseOutcome(workingActor, { tempHpGranted: timelessTempHp });
    }

    case 'MONK_STEP_OF_THE_WIND': {
      if (input.moveToPosition !== undefined) {
        const maxBands: 1 | 2 = actor.level >= 9 ? 2 : 1;
        workingActor = moveActorCombatPosition(workingActor, input.moveToPosition, {
          viaFreeSpellReposition: true,
          maxBandsAllowed: maxBands,
        });
      }
      return baseOutcome(workingActor);
    }

    case 'MONK_DEFLECT_ATTACKS': {
      const incoming = input.incomingDamage ?? 0;
      const dmgType = input.incomingDamageType ?? 'SLASHING';
      const isPhysical =
        dmgType === 'SLASHING' || dmgType === 'PIERCING' || dmgType === 'BLUDGEONING';
      if (!isPhysical && actor.level < 13) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          'error.monk.deflect_energy_requires_level_13',
        );
      }
      const deflectRoll = rollDicePool(rng, {
        sides: 10,
        count: 1,
        modifiers: [
          {
            sourceKey: 'monk.deflect_attacks',
            value: sheet.abilityModifiers.DEX + actor.level,
          },
        ],
      });
      const mitigated = Math.min(incoming, Math.max(0, deflectRoll.total));
      const remaining = Math.max(0, incoming - mitigated);
      let counterDmg = 0;
      let nextTarget = input.targetActor;
      if (remaining === 0 && input.deflectCounterstrike === true) {
        const dieSides = (sheet.progression.martialArtsDieSides ?? 6) as DieSides;
        const counterPool = rollDicePool(rng, {
          sides: dieSides,
          count: 1,
          modifiers: [{ sourceKey: 'monk.deflect_counter', value: sheet.abilityModifiers.DEX }],
        });
        counterDmg = Math.max(1, counterPool.total);
        if (nextTarget !== undefined) {
          nextTarget = applyDamageToActor(nextTarget, counterDmg, {
            damageType: actor.level >= 6 ? 'ARCANE' : 'BLUDGEONING',
            causeKey: 'technique.monk_deflect_counter',
          }).actor;
        }
      }
      return baseOutcome(workingActor, {
        ...(nextTarget !== undefined ? { targetActor: nextTarget } : {}),
        damageMitigated: mitigated,
        reducedDamageRemaining: remaining,
        counterDamageDealt: counterDmg,
      });
    }

    case 'MONK_STUNNING_STRIKE': {
      const usedTurn = actor.activeClassStates.combatTechniqueUses.MONK_STUNNING_STRIKE_TURN ?? 0;
      if (usedTurn >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.monk.stunning_strike_once_per_turn',
        );
      }
      workingActor = {
        ...workingActor,
        activeClassStates: incrementCombatUse(
          workingActor.activeClassStates,
          'MONK_STUNNING_STRIKE_TURN',
        ),
      };
      const monkDc = 8 + sheet.proficiencyBonus + sheet.abilityModifiers.WIS;
      const targetConMod =
        input.targetActor !== undefined
          ? computeActorSheet(input.targetActor).savingThrowModifiers.CON
          : 0;
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: monkDc,
        modifiers: [{ sourceKey: 'target.con_save', value: targetConMod }],
      });
      let updatedTarget = input.targetActor;
      let conditionApplied: string | null = null;
      if (!saveRoll.succeeded) {
        conditionApplied = 'PARALYZED';
        if (updatedTarget !== undefined) {
          updatedTarget = {
            ...updatedTarget,
            conditions: [
              ...updatedTarget.conditions.filter((c) => c.conditionId !== 'PARALYZED'),
              createAppliedCondition({
                conditionId: 'PARALYZED',
                severity: 1,
                durationSeconds: TIME_SECONDS.COMBAT_ROUND,
                sourceKey: 'technique.monk_stunning_strike',
              }),
            ],
          };
        }
      } else if (updatedTarget !== undefined) {
        // 5.5e rule: even on a successful save, target suffers position lock and grants Advantage on next strike!
        updatedTarget = {
          ...updatedTarget,
          activeClassStates: {
            ...updatedTarget.activeClassStates,
            slowedPositionLock: true,
          },
        };
        workingActor = {
          ...workingActor,
          activeClassStates: {
            ...workingActor.activeClassStates,
            vexAdvantageTargetId: updatedTarget.id,
          },
        };
      }
      return baseOutcome(workingActor, {
        ...(updatedTarget !== undefined ? { targetActor: updatedTarget } : {}),
        checkOrSaveResult: saveRoll,
        inflictedConditionId: conditionApplied,
        grantedAdvantageNextAttack: saveRoll.succeeded,
      });
    }

    case 'MONK_WHOLENESS_AND_STILLNESS': {
      const cleaned = workingActor.conditions.filter(
        (c) =>
          c.conditionId !== 'SHAKEN' &&
          c.conditionId !== 'PARANOID' &&
          c.conditionId !== 'STRESSED',
      );
      const dieSides = (sheet.progression.martialArtsDieSides ?? 8) as DieSides;
      const healPool = rollDicePool(rng, {
        sides: dieSides,
        count: actor.level >= 13 ? 2 : 1,
        modifiers: [
          { sourceKey: 'monk.wholeness', value: Math.max(0, sheet.abilityModifiers.WIS) },
        ],
      });
      const healAmt = Math.max(1, healPool.total);
      const healed = healActor({ ...workingActor, conditions: cleaned }, healAmt);
      return baseOutcome(healed, { healedHp: healAmt });
    }

    case 'MONK_DIAMOND_REROLL': {
      const saveAbility = input.failedSaveAbility ?? 'WIS';
      const targetDc = input.failedSaveDc ?? 15;
      const reroll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: targetDc,
        modifiers: [
          {
            sourceKey: `save.${saveAbility.toLowerCase()}`,
            value: sheet.savingThrowModifiers[saveAbility],
          },
        ],
      });
      return baseOutcome(workingActor, { checkOrSaveResult: reroll });
    }

    case 'MONK_QUIVERING_PALM': {
      const monkDc = 8 + sheet.proficiencyBonus + sheet.abilityModifiers.WIS;
      const targetConMod =
        input.targetActor !== undefined
          ? computeActorSheet(input.targetActor).savingThrowModifiers.CON
          : 0;
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: monkDc,
        modifiers: [{ sourceKey: 'target.con_save', value: targetConMod }],
      });
      const diceCount = saveRoll.succeeded ? 5 : 10;
      const palmDamage = rollDicePool(rng, { sides: 12, count: diceCount }).total;
      let updatedTarget = input.targetActor;
      if (updatedTarget !== undefined) {
        updatedTarget = applyDamageToActor(updatedTarget, palmDamage, {
          damageType: 'ARCANE',
          causeKey: 'technique.monk_quivering_palm',
        }).actor;
      }
      return baseOutcome(workingActor, {
        ...(updatedTarget !== undefined ? { targetActor: updatedTarget } : {}),
        checkOrSaveResult: saveRoll,
        counterDamageDealt: palmDamage,
      });
    }

    case 'MONK_SUPERIOR_DEFENSE': {
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          superiorDefenseActive: true,
        },
      };
      return baseOutcome(workingActor);
    }
    default:
      return baseOutcome(workingActor);
  }
}
