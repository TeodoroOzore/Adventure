import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { calculateAbilityModifier, rollD20Check } from '../../../dice/d20-resolution.js';
import { type SpellRank, calculateSpellManaCost } from '../../../progression/level-and-feats.js';
import { getClassProgressionAtLevel } from '../../class-registry.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';
import {
  DRUID_WILD_SHAPE_CATALOG,
  type DruidWildShapeFormSpec,
  getDruidWildShapeFormSpec,
} from './druid-wild-shapes.js';

export { DRUID_WILD_SHAPE_CATALOG, type DruidWildShapeFormSpec, getDruidWildShapeFormSpec };

export function castDruidSpellAndChargeEssence(
  actor: ActorState,
  rank: SpellRank,
  options?: { readonly inCombat?: boolean },
): ActorState {
  if (actor.classId !== 'DRUID') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_druid');
  }
  const prog = getClassProgressionAtLevel('DRUID', actor.level, actor.subclassOrPactId);
  const activeFormSpec = getDruidWildShapeFormSpec(actor.activeClassStates.wildShapeFormId);
  const isFullBeastShape =
    actor.activeClassStates.wildShapeFormId !== null && activeFormSpec?.isMinorAspect !== true;

  if (isFullBeastShape && !prog.canDruidCastInWildShape) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.druid.cannot_cast_in_wild_shape_yet',
    );
  }

  const manaCost = calculateSpellManaCost(rank);
  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const inCombat = options?.inCombat ?? true;
  let essenceGain = 0;
  let nextCombatUses = actor.activeClassStates.combatTechniqueUses;
  if (rank === 0) {
    const cantripEssenceUsed = nextCombatUses.druid_cantrip_essence ?? 0;
    if (inCombat && cantripEssenceUsed < 2) {
      essenceGain = 1;
      nextCombatUses = {
        ...nextCombatUses,
        druid_cantrip_essence: cantripEssenceUsed + 1,
      };
    }
  } else {
    essenceGain = rank >= 3 ? 2 : 1;
  }

  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      combatTechniqueUses: nextCombatUses,
    },
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - manaCost,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + essenceGain,
      ),
    },
  };
}

export function transformDruidWildShape(
  actor: ActorState,
  formId: string | null,
  explicitEssenceCost?: number,
): ActorState {
  if (actor.classId !== 'DRUID') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_druid');
  }
  if (formId === null) {
    return {
      ...actor,
      activeClassStates: { ...actor.activeClassStates, wildShapeFormId: null },
    };
  }

  const formSpec = DRUID_WILD_SHAPE_CATALOG[formId];
  if (formSpec === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.druid.unknown_form:${formId}`);
  }
  if (actor.level < formSpec.minLevel) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.druid.form_requires_level:${formSpec.minLevel}`,
    );
  }

  const baseCost = explicitEssenceCost ?? formSpec.baseEssenceCost;
  // Never 0 Wild Essence! At Lv 20 cost reduces by 1 with strict minimum floor of 1 WE.
  const actualCost = actor.level >= 20 ? Math.max(1, baseCost - 1) : Math.max(1, baseCost);
  if (actualCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:WILD_ESSENCE',
    );
  }

  const wisMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.WIS));
  const tempHpRefreshesUsed =
    actor.activeClassStates.combatTechniqueUses.druid_wildshape_temphp ?? 0;
  const canGrantFreshTempHp = tempHpRefreshesUsed < 2;
  const tempHpGrant = canGrantFreshTempHp
    ? actor.level * formSpec.tempHpLevelMultiplier + wisMod * formSpec.tempHpWisMultiplier
    : actor.vitality.tempHp;

  const cleanedConditions =
    actor.level >= 14
      ? actor.conditions.filter((c) => c.conditionId !== 'PRONE' && c.conditionId !== 'BLEEDING')
      : actor.conditions;

  return {
    ...actor,
    conditions: cleanedConditions,
    vitality: {
      ...actor.vitality,
      tempHp: Math.max(actor.vitality.tempHp, tempHpGrant),
    },
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - actualCost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      wildShapeFormId: formId,
      slowedPositionLock: actor.level >= 14 ? false : actor.activeClassStates.slowedPositionLock,
      combatTechniqueUses: canGrantFreshTempHp
        ? {
            ...actor.activeClassStates.combatTechniqueUses,
            druid_wildshape_temphp: tempHpRefreshesUsed + 1,
          }
        : actor.activeClassStates.combatTechniqueUses,
    },
  };
}

export interface DruidBeastStrikeRoundOutcome {
  readonly attacker: ActorState;
  readonly target: ActorState;
  readonly attackRolls: readonly D20CheckResult[];
  readonly totalDamage: number;
}

export function resolveDruidWildShapeStrikeRound(
  rng: RngCursor,
  attacker: ActorState,
  target: ActorState,
  options?: { readonly hasAllyInMelee?: boolean },
): DruidBeastStrikeRoundOutcome {
  if (attacker.classId !== 'DRUID') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_druid');
  }
  const formSpec = getDruidWildShapeFormSpec(attacker.activeClassStates.wildShapeFormId);
  if (formSpec === null) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.druid.not_in_wild_shape');
  }

  const sheet = computeActorSheet(attacker);
  const targetSheet = computeActorSheet(target);
  const wisMod = sheet.abilityModifiers.WIS;
  const strikesCount =
    !formSpec.isMinorAspect && sheet.progression.druidHasBeastMultiattack ? 2 : 1;
  const packTacticsBonus =
    formSpec.id === 'BEAST_DIRE_WOLF' && options?.hasAllyInMelee === true ? 2 : 0;

  const rolls: D20CheckResult[] = [];
  let totalDamage = 0;
  let furyAppliedThisTurn = false;
  let updatedTarget = target;

  for (let idx = 0; idx < strikesCount; idx += 1) {
    let roll = rollD20Check(rng, {
      category: 'ATTACK_ROLL',
      targetDcOrAc: targetSheet.armorClass,
      modifiers: [
        { sourceKey: 'druid.wild_shape_wis', value: wisMod },
        { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
        ...(packTacticsBonus > 0 ? [{ sourceKey: 'pack_tactics', value: packTacticsBonus }] : []),
      ],
    });
    if (attacker.level >= 18 && roll.naturalRoll === 19) {
      roll = { ...roll, outcome: 'CRITICAL_SUCCESS', succeeded: true };
    }
    rolls.push(roll);

    if (!roll.succeeded) {
      continue;
    }

    const diceMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
    let strikeDmg = Math.max(0, wisMod);
    for (let d = 0; d < formSpec.attackDiceCount * diceMult; d += 1) {
      strikeDmg += rng.nextInt(1, formSpec.attackDieSides);
    }
    if (formSpec.bonusPoisonDieSides !== null) {
      strikeDmg += rng.nextInt(1, formSpec.bonusPoisonDieSides);
    }
    if (formSpec.bonusLightningDieSides !== null) {
      strikeDmg += rng.nextInt(1, formSpec.bonusLightningDieSides);
    }
    if (!furyAppliedThisTurn && attacker.level >= 6) {
      furyAppliedThisTurn = true;
      const furyCount = attacker.level >= 11 ? 2 : 1;
      for (let f = 0; f < furyCount; f += 1) {
        strikeDmg += rng.nextInt(1, 6);
      }
    }
    totalDamage += Math.max(1, strikeDmg);

    if (formSpec.locksTargetBandOnHit) {
      updatedTarget = {
        ...updatedTarget,
        activeClassStates: { ...updatedTarget.activeClassStates, slowedPositionLock: true },
      };
    }
  }

  return {
    attacker,
    target: updatedTarget,
    attackRolls: rolls,
    totalDamage,
  };
}
