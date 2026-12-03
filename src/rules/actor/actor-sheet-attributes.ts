import {
  ABILITY_IDS,
  type AbilityId,
  type AbilityScores,
} from '../../core/contracts/abilities-and-skills.js';
import type { ActorState, AppliedCondition } from '../../core/contracts/actor-state.js';
import type { RaceDefinition } from '../ancestries/ancestry-types.js';
import type { ClassDefinition, ClassProgressionSnapshot } from '../classes/class-registry.js';
import { getDruidWildShapeFormSpec } from '../classes/mystic/druid/druid-wild-shapes.js';
import { createAppliedCondition, getConditionDefinition } from '../conditions/condition-catalog.js';
import { calculateAbilityModifier } from '../dice/d20-resolution.js';
import {
  calculateMaxCarryLoad,
  calculateTotalInventoryLoad,
  isWearingNonProficientEquipment,
} from '../inventory/carry-load-and-armor.js';
import { FEAT_CATALOG } from '../progression/level-and-feats.js';
import { computeHpMaxForLevel, resolveCapstoneAttributeBonuses } from './actor-factory-helpers.js';
import { DEFAULT_ATTRIBUTE_CAP } from './actor-types.js';

export function evaluateActorConditionsAndAttributes(params: {
  readonly actor: ActorState;
  readonly raceDef: RaceDefinition;
  readonly classDef: ClassDefinition;
  readonly progression: ClassProgressionSnapshot;
}) {
  const { actor, raceDef, classDef, progression } = params;

  const hasDiseaseImmunity =
    progression.monkHasDiseaseImmunity || progression.druidHasDiseaseImmunity;

  const paladinHasAuraOfCourage =
    actor.classId === 'PALADIN' && actor.level >= 10 && actor.vitality.lifeState === 'ALIVE';
  const bardHasPsychicBastionCharmImmunity =
    actor.classId === 'BARD' && actor.level >= 17 && actor.vitality.lifeState === 'ALIVE';
  const workingConditions: AppliedCondition[] = actor.conditions.filter(
    (c) =>
      !(hasDiseaseImmunity && c.category === 'DISEASE') &&
      !(paladinHasAuraOfCourage && c.conditionId === 'SHAKEN') &&
      !(bardHasPsychicBastionCharmImmunity && c.conditionId === 'CHARMED'),
  );
  if (
    actor.vitality.lifeState === 'AGONY' &&
    !workingConditions.some((c) => c.conditionId === 'AGONY')
  ) {
    workingConditions.push(
      createAppliedCondition({ conditionId: 'AGONY', severity: 1, sourceKey: 'vitality.zero_hp' }),
    );
  }

  const featAttrBonuses: Record<AbilityId, number> = {
    STR: 0,
    DEX: 0,
    CON: 0,
    INT: 0,
    WIS: 0,
    CHA: 0,
  };
  let featInitiativeBonus = 0;
  let featBonusMasterySlots = 0;
  for (const featId of actor.feats) {
    const feat = FEAT_CATALOG[featId];
    if (feat !== undefined) {
      featInitiativeBonus += feat.initiativeBonus;
      featBonusMasterySlots += feat.bonusWeaponMasteries ?? 0;
      if (feat.abilityBonus !== undefined) {
        for (const ab of ABILITY_IDS) {
          featAttrBonuses[ab] += feat.abilityBonus[ab] ?? 0;
        }
      }
    }
  }

  const choiceBonusFor = (ab: AbilityId): number =>
    actor.chosenRacialAttributes.filter((c) => c === ab).length;

  const preCapstoneRaw = {} as Record<AbilityId, number>;
  for (const ab of ABILITY_IDS) {
    preCapstoneRaw[ab] =
      actor.baseAttributes[ab] +
      (raceDef.abilityBonuses[ab] ?? 0) +
      choiceBonusFor(ab) +
      featAttrBonuses[ab];
  }
  const capstoneBonuses = resolveCapstoneAttributeBonuses(
    actor.classId,
    actor.level,
    preCapstoneRaw,
  );

  const strCap = progression.attributeCapOverrides.STR ?? DEFAULT_ATTRIBUTE_CAP;
  let preEncumbranceStr = Math.min(strCap, preCapstoneRaw.STR + capstoneBonuses.STR);
  let carryModFromConditions = 0;
  for (const cond of workingConditions) {
    const def = getConditionDefinition(cond.conditionId);
    if (def !== undefined) {
      preEncumbranceStr += (def.abilityModifiersPerSeverity.STR ?? 0) * cond.severity;
      carryModFromConditions += def.carryCapacityModifierPerSeverity * cond.severity;
    }
  }
  preEncumbranceStr = Math.max(1, Math.min(30, preEncumbranceStr));

  const totalLoad = calculateTotalInventoryLoad(actor.inventory, {
    equippedArmorId: actor.equipment.armor,
    ignoreEquippedHeavyArmorPenalty: raceDef.ignoresHeavyArmorLoadPenalty,
  });
  const oathSteedCarryBonus = actor.activeClassStates.oathSteedActive ? 4 : 0;
  const colossalBeastCarryBonus =
    actor.activeClassStates.activeBeastCompanion?.family === 'COLOSSAL' &&
    actor.activeClassStates.activeBeastCompanion.lifeState === 'ALIVE'
      ? 3
      : 0;
  const maxCarryLoad = calculateMaxCarryLoad(
    preEncumbranceStr,
    raceDef.carryCapacityBonus,
    carryModFromConditions,
    (classDef.heavyGearCarryBonus ?? 0) + oathSteedCarryBonus + colossalBeastCarryBonus,
  );
  const isOverloaded = totalLoad > maxCarryLoad;

  if (isOverloaded && !workingConditions.some((c) => c.conditionId === 'ENCUMBERED')) {
    workingConditions.push(
      createAppliedCondition({
        conditionId: 'ENCUMBERED',
        severity: 1,
        sourceKey: 'inventory.overloaded',
      }),
    );
  }

  const isWearingNonProficientArmor = isWearingNonProficientEquipment(
    actor.inventory,
    actor.equipment,
    classDef.armorProficiencies,
    classDef.shieldProficiency,
  );

  if (
    isWearingNonProficientArmor &&
    !workingConditions.some((c) => c.conditionId === 'NON_PROFICIENT_ARMOR')
  ) {
    workingConditions.push(
      createAppliedCondition({
        conditionId: 'NON_PROFICIENT_ARMOR',
        severity: 1,
        sourceKey: 'equipment.non_proficient_armor',
      }),
    );
  }

  const condAbilityMods: Record<AbilityId, number> = {
    STR: 0,
    DEX: 0,
    CON: 0,
    INT: 0,
    WIS: 0,
    CHA: 0,
  };
  let conditionAcMod = 0;
  let conditionMaxHpMod = 0;
  let checkDcPenalty = 0;
  let disadvantageOnChecks = false;
  let disadvantageOnAttacks = actor.activeClassStates.sappedNextAttackDisadvantage;
  let disadvantageOnSaves = false;
  const blockedTagsSet = new Set<string>();

  for (const cond of workingConditions) {
    const def = getConditionDefinition(cond.conditionId);
    if (def === undefined) {
      continue;
    }
    for (const ability of ABILITY_IDS) {
      condAbilityMods[ability] += (def.abilityModifiersPerSeverity[ability] ?? 0) * cond.severity;
    }
    conditionAcMod += def.acModifierPerSeverity * cond.severity;
    conditionMaxHpMod += def.maxHpModifierPerSeverity * cond.severity;
    checkDcPenalty += def.checkDcPenaltyPerSeverity * cond.severity;
    if (def.disadvantageOnChecks) {
      disadvantageOnChecks = true;
    }
    if (def.disadvantageOnAttacks) {
      disadvantageOnAttacks = true;
    }
    if (def.disadvantageOnSaves) {
      disadvantageOnSaves = true;
    }
    for (const tag of def.blockedActionTags) {
      blockedTagsSet.add(tag);
    }
  }

  const activeWildShapeSpec = getDruidWildShapeFormSpec(actor.activeClassStates.wildShapeFormId);
  if (actor.activeClassStates.furyActive) {
    blockedTagsSet.add('CAST_SPELL');
    blockedTagsSet.add('RITUAL_CASTING');
  }
  if (
    activeWildShapeSpec !== null &&
    !activeWildShapeSpec.isMinorAspect &&
    !progression.canDruidCastInWildShape
  ) {
    blockedTagsSet.add('RITUAL_CASTING');
  }

  const effectiveAttributes = {} as Record<AbilityId, number>;
  const abilityModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const statCap = progression.attributeCapOverrides[ability] ?? DEFAULT_ATTRIBUTE_CAP;
    const preCondition = Math.min(statCap, preCapstoneRaw[ability] + capstoneBonuses[ability]);
    const withCond = Math.max(1, Math.min(30, preCondition + condAbilityMods[ability]));
    effectiveAttributes[ability] = withCond;
    abilityModifiers[ability] = calculateAbilityModifier(withCond);
  }

  const recalculatedBaseMaxHp = computeHpMaxForLevel(
    actor.classId,
    actor.raceId,
    actor.level,
    effectiveAttributes.CON,
    actor.feats,
  );
  const maxHp = Math.max(
    1,
    Math.max(actor.vitality.hpBaseMax, recalculatedBaseMaxHp) + conditionMaxHpMod,
  );

  return {
    workingConditions,
    activeWildShapeSpec,
    featInitiativeBonus,
    featBonusMasterySlots,
    totalLoad,
    maxCarryLoad,
    isOverloaded,
    isWearingNonProficientArmor,
    conditionAcMod,
    checkDcPenalty,
    disadvantageOnChecks,
    disadvantageOnAttacks,
    disadvantageOnSaves,
    blockedActionTags: [...blockedTagsSet],
    effectiveAttributes: effectiveAttributes as AbilityScores,
    abilityModifiers: abilityModifiers as Readonly<Record<AbilityId, number>>,
    maxHp,
  };
}
