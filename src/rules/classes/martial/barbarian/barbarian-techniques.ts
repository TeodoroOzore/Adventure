import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../../core/time/world-clock.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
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

export const BARBARIAN_TECHNIQUES = {
  BARBARIAN_ENTER_FURY: makeTech('BARBARIAN_ENTER_FURY', 'BARBARIAN', 1, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  BARBARIAN_RECKLESS_ASSAULT: makeTech(
    'BARBARIAN_RECKLESS_ASSAULT',
    'BARBARIAN',
    2,
    'ON_ATTACK_MODIFIER',
    ['MELEE', 'NEAR'],
  ),
  BARBARIAN_PRIMAL_VIGOR: makeTech(
    'BARBARIAN_PRIMAL_VIGOR',
    'BARBARIAN',
    3,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  BARBARIAN_FRENZIED_STRIKE: makeTech('BARBARIAN_FRENZIED_STRIKE', 'BARBARIAN', 3, 'BONUS_ACTION', [
    'MELEE',
    'NEAR',
  ]),
  BARBARIAN_MINDLESS_RESOLVE: makeTech('BARBARIAN_MINDLESS_RESOLVE', 'BARBARIAN', 7, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  BARBARIAN_BRUTAL_STRIKE: makeTech(
    'BARBARIAN_BRUTAL_STRIKE',
    'BARBARIAN',
    9,
    'ON_ATTACK_MODIFIER',
    ['MELEE', 'NEAR'],
  ),
  BARBARIAN_TERRIFYING_ROAR: makeTech(
    'BARBARIAN_TERRIFYING_ROAR',
    'BARBARIAN',
    10,
    'BONUS_ACTION',
    ['MELEE', 'NEAR'],
    1,
  ),
  BARBARIAN_RELENTLESS_RAGE: makeTech('BARBARIAN_RELENTLESS_RAGE', 'BARBARIAN', 11, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  BARBARIAN_VENGEFUL_RETALIATION: makeTech(
    'BARBARIAN_VENGEFUL_RETALIATION',
    'BARBARIAN',
    14,
    'REACTION',
    ['MELEE', 'NEAR'],
  ),
} as const satisfies Record<string, MartialTechniqueDefinition>;

export function executeBarbarianTechnique(
  rng: RngCursor,
  actor: ActorState,
  workingActorInput: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMartialTechniqueInput,
  baseOutcome: MartialOutcomeBuilder,
): ExecuteMartialTechniqueResult {
  let workingActor = workingActorInput;
  let workingStates = workingActor.activeClassStates;

  switch (input.techniqueId) {
    case 'BARBARIAN_RECKLESS_ASSAULT': {
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          recklessAssaultActive: true,
        },
      };
      return baseOutcome(workingActor, { grantedAdvantageNextAttack: true });
    }

    case 'BARBARIAN_PRIMAL_VIGOR': {
      const pool = rollDicePool(rng, {
        sides: 12,
        count: 1,
        modifiers: [
          {
            sourceKey: 'barbarian.primal_vigor',
            value: sheet.abilityModifiers.CON + Math.floor(actor.level / 2),
          },
        ],
      });
      const grant = Math.max(1, pool.total);
      workingActor = {
        ...workingActor,
        vitality: {
          ...workingActor.vitality,
          tempHp: Math.max(workingActor.vitality.tempHp, grant),
        },
      };
      return baseOutcome(workingActor, { tempHpGranted: grant });
    }

    case 'BARBARIAN_MINDLESS_RESOLVE': {
      if (!workingActor.activeClassStates.furyActive) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.barbarian.requires_active_fury',
        );
      }
      const purged = workingActor.conditions.filter(
        (c) => c.conditionId !== 'SHAKEN' && c.conditionId !== 'PARANOID',
      );
      workingActor = { ...workingActor, conditions: purged };
      const saveAbility = input.failedSaveAbility ?? 'WIS';
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: input.failedSaveDc ?? 14,
        modifiers: [
          {
            sourceKey: `save.${saveAbility.toLowerCase()}`,
            value:
              sheet.savingThrowModifiers[saveAbility] + Math.max(0, sheet.abilityModifiers.CON),
          },
        ],
      });
      return baseOutcome(workingActor, { checkOrSaveResult: saveRoll });
    }

    case 'BARBARIAN_TERRIFYING_ROAR': {
      const roarDc = 8 + sheet.proficiencyBonus + sheet.abilityModifiers.STR;
      const targetWis =
        input.targetActor !== undefined
          ? computeActorSheet(input.targetActor).savingThrowModifiers.WIS
          : 0;
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: roarDc,
        modifiers: [{ sourceKey: 'target.wis_save', value: targetWis }],
      });
      let updatedTarget = input.targetActor;
      let cond: string | null = null;
      if (!saveRoll.succeeded) {
        cond = 'SHAKEN';
        if (updatedTarget !== undefined) {
          updatedTarget = {
            ...updatedTarget,
            conditions: [
              ...updatedTarget.conditions.filter((c) => c.conditionId !== 'SHAKEN'),
              createAppliedCondition({
                conditionId: 'SHAKEN',
                severity: 1,
                durationSeconds: TIME_SECONDS.MINUTE,
                sourceKey: 'technique.barbarian_terrifying_roar',
              }),
            ],
          };
        }
      }
      return baseOutcome(workingActor, {
        ...(updatedTarget !== undefined ? { targetActor: updatedTarget } : {}),
        checkOrSaveResult: saveRoll,
        inflictedConditionId: cond,
      });
    }

    case 'BARBARIAN_RELENTLESS_RAGE': {
      if (!workingActor.activeClassStates.furyActive) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.barbarian.requires_active_fury',
        );
      }
      const priorTriggers =
        actor.activeClassStates.combatTechniqueUses.BARBARIAN_RELENTLESS_RAGE_STEP ?? 0;
      const targetDc = 10 + priorTriggers * 5;
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: targetDc,
        modifiers: [{ sourceKey: 'save.con', value: sheet.savingThrowModifiers.CON }],
      });
      workingStates = incrementCombatUse(
        workingActor.activeClassStates,
        'BARBARIAN_RELENTLESS_RAGE_STEP',
      );
      workingActor = { ...workingActor, activeClassStates: workingStates };

      if (saveRoll.succeeded) {
        const restoredHp = Math.min(sheet.maxHp, actor.level * 2);
        const withoutAgony = workingActor.conditions.filter((c) => c.conditionId !== 'AGONY');
        workingActor = {
          ...workingActor,
          conditions: withoutAgony,
          vitality: {
            ...workingActor.vitality,
            hpCurrent: restoredHp,
            lifeState: 'ALIVE',
            deathSaves: { successes: 0, failures: 0 },
            causeOfDeathKey: null,
          },
          ...(actor.level >= 15 && priorTriggers === 0
            ? {
                classResources: {
                  ...workingActor.classResources,
                  secondary: {
                    ...workingActor.classResources.secondary,
                    current: Math.min(
                      workingActor.classResources.secondary.max,
                      workingActor.classResources.secondary.current + 2,
                    ),
                  },
                },
              }
            : {}),
        };
      }
      return baseOutcome(workingActor, {
        checkOrSaveResult: saveRoll,
        preventedAgonyViaRelentlessRage: saveRoll.succeeded,
        healedHp: saveRoll.succeeded ? Math.min(sheet.maxHp, actor.level * 2) : 0,
      });
    }
    default:
      return baseOutcome(workingActor);
  }
}
