import type { AbilityId } from '../../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { healActor } from '../../../actor/actor-vitality-and-saves.js';
import { rollD20Check, rollDicePool } from '../../../dice/d20-resolution.js';
import {
  type ExecuteMartialTechniqueInput,
  type ExecuteMartialTechniqueResult,
  type MartialOutcomeBuilder,
  type MartialTechniqueDefinition,
  makeMartialTech as makeTech,
} from '../martial-technique-types.js';
import { triggerWarriorAdrenaline } from './warrior-mechanics.js';

export const WARRIOR_TECHNIQUES = {
  WARRIOR_SECOND_WIND: makeTech(
    'WARRIOR_SECOND_WIND',
    'WARRIOR',
    1,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
    1,
  ),
  WARRIOR_DEFENSIVE_PARRY: makeTech('WARRIOR_DEFENSIVE_PARRY', 'WARRIOR', 1, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  WARRIOR_ACTION_SURGE: makeTech(
    'WARRIOR_ACTION_SURGE',
    'WARRIOR',
    2,
    'FREE_TURN',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  WARRIOR_TACTICAL_ASSESSMENT: makeTech(
    'WARRIOR_TACTICAL_ASSESSMENT',
    'WARRIOR',
    3,
    'BONUS_ACTION',
    ['MELEE', 'NEAR', 'FAR'],
  ),
  WARRIOR_PRECISION_LUNGE: makeTech('WARRIOR_PRECISION_LUNGE', 'WARRIOR', 3, 'ON_ATTACK_MODIFIER', [
    'MELEE',
    'NEAR',
  ]),
  WARRIOR_MENACING_BLOW: makeTech('WARRIOR_MENACING_BLOW', 'WARRIOR', 3, 'ON_ATTACK_MODIFIER', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
  WARRIOR_SUNDERING_STRIKE: makeTech(
    'WARRIOR_SUNDERING_STRIKE',
    'WARRIOR',
    5,
    'ON_ATTACK_MODIFIER',
    ['MELEE', 'NEAR', 'FAR'],
  ),
  WARRIOR_INDOMITABLE: makeTech(
    'WARRIOR_INDOMITABLE',
    'WARRIOR',
    9,
    'REACTION',
    ['MELEE', 'NEAR', 'FAR'],
    1,
  ),
  WARRIOR_SPELLBREAKER: makeTech('WARRIOR_SPELLBREAKER', 'WARRIOR', 13, 'REACTION', [
    'MELEE',
    'NEAR',
  ]),
  WARRIOR_RELENTLESS_RIPOSTE: makeTech('WARRIOR_RELENTLESS_RIPOSTE', 'WARRIOR', 20, 'REACTION', [
    'MELEE',
    'NEAR',
    'FAR',
  ]),
} as const satisfies Record<string, MartialTechniqueDefinition>;

export function executeWarriorTechnique(
  rng: RngCursor,
  actor: ActorState,
  workingActorInput: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMartialTechniqueInput,
  baseOutcome: MartialOutcomeBuilder,
): ExecuteMartialTechniqueResult {
  let workingActor = workingActorInput;
  const martialAttackAbilityMod = Math.max(sheet.abilityModifiers.STR, sheet.abilityModifiers.DEX);
  const martialSaveDc = 8 + sheet.proficiencyBonus + martialAttackAbilityMod;

  switch (input.techniqueId) {
    case 'WARRIOR_SECOND_WIND': {
      const roll = rollDicePool(rng, {
        sides: 10,
        count: 1,
        modifiers: [
          { sourceKey: 'warrior.second_wind', value: actor.level + sheet.abilityModifiers.CON },
        ],
      });
      const healAmount = Math.max(1, roll.total);
      let healed = healActor(workingActor, healAmount);
      const reducedConditions = healed.conditions
        .map((c) =>
          c.conditionId === 'BLEEDING' || c.conditionId === 'SHAKEN'
            ? { ...c, severity: c.severity - 1 }
            : c,
        )
        .filter((c) => c.severity >= 1);
      healed = { ...healed, conditions: reducedConditions };
      return baseOutcome(healed, { healedHp: healAmount });
    }

    case 'WARRIOR_DEFENSIVE_PARRY': {
      const incoming = input.incomingDamage ?? 0;
      const offItem =
        actor.equipment.offHand !== null
          ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
          : undefined;
      const shieldBonus = offItem?.category === 'SHIELD' ? offItem.shieldAcBonus : 0;
      const roll = rollDicePool(rng, {
        sides: 8,
        count: actor.level >= 11 ? 2 : 1,
        modifiers: [{ sourceKey: 'warrior.parry', value: martialAttackAbilityMod + shieldBonus }],
      });
      const mitigated = Math.min(incoming, Math.max(0, roll.total));
      return baseOutcome(workingActor, {
        damageMitigated: mitigated,
        reducedDamageRemaining: Math.max(0, incoming - mitigated),
      });
    }

    case 'WARRIOR_ACTION_SURGE':
      return baseOutcome(workingActor, { grantedExtraMainAction: true });

    case 'WARRIOR_TACTICAL_ASSESSMENT': {
      const targetId = input.targetActor?.id ?? 'assessed_foe';
      const targetDc =
        input.targetActor !== undefined ? 10 + Math.floor(input.targetActor.level / 2) : 12;
      const bestMentalSkillMod = Math.max(
        sheet.skillModifiers.INSIGHT,
        sheet.skillModifiers.PERCEPTION,
        sheet.skillModifiers.HISTORY,
      );
      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: targetDc,
        modifiers: [{ sourceKey: 'warrior.tactical_assessment', value: bestMentalSkillMod }],
      });
      workingActor = triggerWarriorAdrenaline(workingActor, 'TACTICAL_ASSESSMENT');
      const nextTargets = workingActor.activeClassStates.tacticalAssessedTargetIds.includes(
        targetId,
      )
        ? workingActor.activeClassStates.tacticalAssessedTargetIds
        : [...workingActor.activeClassStates.tacticalAssessedTargetIds, targetId];
      workingActor = {
        ...workingActor,
        activeClassStates: {
          ...workingActor.activeClassStates,
          tacticalAssessedTargetIds: nextTargets,
        },
      };
      return baseOutcome(workingActor, { checkOrSaveResult: check });
    }

    case 'WARRIOR_INDOMITABLE': {
      const saveAbility = input.failedSaveAbility ?? 'WIS';
      const targetDc = input.failedSaveDc ?? 15;
      const baseSaveMod = sheet.savingThrowModifiers[saveAbility];
      const reroll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: targetDc,
        modifiers: [
          { sourceKey: `save.${saveAbility.toLowerCase()}`, value: baseSaveMod },
          { sourceKey: 'warrior.indomitable_level_bonus', value: actor.level },
        ],
      });
      return baseOutcome(workingActor, { checkOrSaveResult: reroll });
    }
    case 'WARRIOR_MENACING_BLOW':
    case 'WARRIOR_SUNDERING_STRIKE': {
      const condId = input.techniqueId === 'WARRIOR_MENACING_BLOW' ? 'SHAKEN' : 'BLEEDING';
      const saveAb: AbilityId = input.techniqueId === 'WARRIOR_MENACING_BLOW' ? 'WIS' : 'CON';
      const targetMod =
        input.targetActor !== undefined
          ? computeActorSheet(input.targetActor).savingThrowModifiers[saveAb]
          : 0;
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: martialSaveDc,
        modifiers: [{ sourceKey: `target.${saveAb.toLowerCase()}_save`, value: targetMod }],
      });
      return baseOutcome(workingActor, {
        checkOrSaveResult: saveRoll,
        inflictedConditionId: !saveRoll.succeeded ? condId : null,
      });
    }
    default:
      return baseOutcome(workingActor);
  }
}
