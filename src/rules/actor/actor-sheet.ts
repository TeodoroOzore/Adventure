import {
  ABILITY_IDS,
  type AbilityId,
  SKILL_IDS,
  type SkillId,
} from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type { VisionMode } from '../../core/contracts/ancestries-and-classes.js';
import { getRaceCategoryDefinition, getRaceDefinition } from '../ancestries/ancestry-registry.js';
import {
  SKILL_GOVERNING_ABILITY,
  calculateProficiencyBonus,
} from '../attributes/ability-scores.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
  resolveWarriorAdaptiveDoctrine,
} from '../classes/class-registry.js';
import { computeArmorClass } from '../inventory/carry-load-and-armor.js';
import { evaluateActorConditionsAndAttributes } from './actor-sheet-attributes.js';
import {
  aggregateEquippedEnchantmentsAndTotems,
  computeActorResistancesAndImmunities,
} from './actor-sheet-equipment.js';
import type { ComputedActorSheet } from './actor-types.js';

export type { ComputedActorSheet };

export function computeActorSheet(actor: ActorState): ComputedActorSheet {
  const raceDef = getRaceDefinition(actor.raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const classDef = getClassDefinition(actor.classId);
  const progression = getClassProgressionAtLevel(
    actor.classId,
    actor.level,
    actor.activeClassStates.activePactBoon ?? actor.subclassOrPactId,
  );
  const proficiencyBonus = calculateProficiencyBonus(actor.level);

  const attrEval = evaluateActorConditionsAndAttributes({
    actor,
    raceDef,
    classDef,
    progression,
  });
  const {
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
    blockedActionTags,
    effectiveAttributes,
    abilityModifiers,
    maxHp,
  } = attrEval;

  const warriorDoctrine = resolveWarriorAdaptiveDoctrine(
    actor.classId,
    actor.inventory,
    actor.equipment,
  );

  const equipAgg = aggregateEquippedEnchantmentsAndTotems(actor, classDef, activeWildShapeSpec);
  const {
    inventoryById,
    mysticAcModifiers,
    shamanTotemInitBonus,
    shamanTotemWisBonus,
    shamanTotemResistances,
    equipmentAttackAndDamageBonus,
    unarmedBracerAttackAndDamageBonus,
    unarmedBracerElementalDamageType,
    unarmedBracerElementalDamageSides,
    unarmedBracerOnHitConditionId,
    equipmentSpellDcBonus,
    equipmentBonusVigorMax,
    equipmentBonusManaMax,
    equipmentGrantedResistances,
  } = equipAgg;

  const humanoidArmorClass = computeArmorClass({
    effectiveAttributes,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attunedItemIds: actor.attunedItemIds,
    unarmoredFormula: classDef.unarmoredDefense,
    naturalBaseAc: raceDef.naturalBaseAc,
    conditionAcModifier: conditionAcMod + warriorDoctrine.armorClassBonus + mysticAcModifiers,
    mageArmorActive: actor.activeClassStates.mageArmorActive,
  });

  const barkskinFloor =
    actor.activeClassStates.activeConcentrationSpellId === 'BARKSKIN_CARAPACE' ? 16 : 0;
  const baseOrBeastAc =
    activeWildShapeSpec !== null && !activeWildShapeSpec.isMinorAspect
      ? Math.max(
          1,
          (activeWildShapeSpec.baseFormAc ?? 13) +
            Math.floor(proficiencyBonus / 2) +
            conditionAcMod +
            mysticAcModifiers,
        )
      : humanoidArmorClass;
  const armorClass = Math.max(barkskinFloor, baseOrBeastAc);

  const jackOfAllTradesBonus = progression.hasJackOfAllTrades
    ? Math.floor(proficiencyBonus / 2)
    : 0;

  const invocations = actor.activeClassStates.unlockedWarlockInvocations;
  const skillModifiers = {} as Record<SkillId, number>;
  for (const skill of SKILL_IDS) {
    const governing = SKILL_GOVERNING_ABILITY[skill];
    const isExpertise = actor.skillExpertise.includes(skill);
    const isProficient = actor.skillProficiencies.includes(skill);
    const profComponent = isExpertise
      ? proficiencyBonus * 2
      : isProficient
        ? proficiencyBonus
        : jackOfAllTradesBonus;
    const racialSkillBonus = raceDef.skillCheckBonuses[skill] ?? 0;
    const invocationSkillBonus =
      (skill === 'DECEPTION' && invocations.includes('INVOCATION_MASK_OF_MANY_FACES') ? 2 : 0) +
      ((skill === 'INTIMIDATION' || skill === 'RELIGION') &&
      invocations.includes('INVOCATION_WHISPERS_OF_THE_GRAVE')
        ? 2
        : 0);
    const hasFerociousCompanion =
      actor.classId === 'RANGER' &&
      actor.activeClassStates.activeBeastCompanion?.family === 'FEROCIOUS' &&
      actor.activeClassStates.activeBeastCompanion.lifeState === 'ALIVE';
    const shamanHasOmenVision =
      actor.classId === 'SHAMAN' &&
      actor.level >= 7 &&
      !workingConditions.some((c) => c.conditionId === 'STRESSED');
    const hybridSkillBonus =
      (actor.classId === 'PALADIN' &&
      actor.activeClassStates.paladinFlameStance === 'ASHEN_PYRE' &&
      skill === 'INTIMIDATION'
        ? 1
        : 0) +
      (hasFerociousCompanion && (skill === 'PERCEPTION' || skill === 'SURVIVAL') ? 2 : 0) +
      (shamanHasOmenVision && skill === 'PERCEPTION' ? 2 : 0) +
      (skill === 'PERCEPTION' || skill === 'INSIGHT' ? shamanTotemWisBonus : 0) +
      (actor.classId === 'SHAMAN' &&
      actor.level >= 3 &&
      (skill === 'RELIGION' || skill === 'INSIGHT')
        ? 2
        : 0) +
      (actor.classId === 'BARD' &&
      actor.level >= 18 &&
      (skill === 'PERSUASION' || skill === 'PERFORMANCE')
        ? 2
        : 0);
    skillModifiers[skill] =
      abilityModifiers[governing] +
      profComponent +
      racialSkillBonus +
      invocationSkillBonus +
      hybridSkillBonus;
  }

  const paladinAuraFloor = actor.level >= 18 ? 2 : 1;
  const paladinAuraBonus =
    progression.hasPaladinCharismaAura && actor.vitality.lifeState === 'ALIVE'
      ? Math.max(paladinAuraFloor, abilityModifiers.CHA)
      : 0;
  const shamanTotemicResonanceSaveBonus =
    actor.classId === 'SHAMAN' &&
    actor.level >= 18 &&
    actor.activeClassStates.activeTotemIds.length >= 2
      ? 1
      : 0;
  const rogueHasSlipperyMind = actor.classId === 'ROGUE' && actor.level >= 15;
  const rangerHasIronInstinctWis = actor.classId === 'RANGER' && actor.level >= 15;
  const equippedArmorForSaves =
    actor.equipment.armor !== null ? inventoryById.get(actor.equipment.armor) : undefined;
  const equippedOffForSaves =
    actor.equipment.offHand !== null ? inventoryById.get(actor.equipment.offHand) : undefined;
  const bardHasEvasiveTempoDex =
    actor.classId === 'BARD' &&
    actor.level >= 7 &&
    equippedOffForSaves?.category !== 'SHIELD' &&
    (equippedArmorForSaves === undefined ||
      equippedArmorForSaves.armorWeightClass === 'CLOTHING' ||
      equippedArmorForSaves.armorWeightClass === 'LIGHT');
  const warriorHasIronGuardMind =
    actor.classId === 'WARRIOR' &&
    actor.level >= 10 &&
    !isWearingNonProficientArmor &&
    (actor.equipment.armor !== null || actor.equipment.offHand !== null);

  const savingThrowModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const isProficient =
      progression.hasDiamondSoulAllSaves ||
      actor.savingThrowProficiencies.includes(ability) ||
      (rogueHasSlipperyMind && (ability === 'WIS' || ability === 'CHA')) ||
      (rangerHasIronInstinctWis && ability === 'WIS');
    const ironGuardBonus =
      warriorHasIronGuardMind && (ability === 'INT' || ability === 'WIS' || ability === 'CHA')
        ? 1
        : 0;
    const bardEvasiveDexBonus = bardHasEvasiveTempoDex && ability === 'DEX' ? 2 : 0;
    const totemWisSaveBonus = ability === 'WIS' ? shamanTotemWisBonus : 0;
    savingThrowModifiers[ability] =
      abilityModifiers[ability] +
      (isProficient ? proficiencyBonus : 0) +
      paladinAuraBonus +
      ironGuardBonus +
      bardEvasiveDexBonus +
      shamanTotemicResonanceSaveBonus +
      totemWisSaveBonus;
  }

  const mitigationLists = computeActorResistancesAndImmunities({
    actor,
    raceDef,
    progression,
    activeWildShapeSpec,
    equipmentGrantedResistances,
    shamanTotemResistances,
  });

  const hasFrozen = workingConditions.some((c) => c.conditionId === 'FROZEN');
  const coldBloodInitMod = hasFrozen ? raceDef.frozenInitiativePenalty : 0;
  const weaponMasterySlots = progression.weaponMasterySlots + featBonusMasterySlots;

  const spellAbility = classDef.spellcastingAbility;
  const innateSorceryDcBonus =
    actor.classId === 'SORCERER' && actor.activeClassStates.innateSorceryRoundsRemaining > 0
      ? 1
      : 0;
  const spellSaveDc =
    spellAbility !== null
      ? 8 +
        proficiencyBonus +
        abilityModifiers[spellAbility] +
        equipmentSpellDcBonus +
        innateSorceryDcBonus
      : null;
  const spellAttackBonus =
    spellAbility !== null
      ? proficiencyBonus + abilityModifiers[spellAbility] + equipmentSpellDcBonus
      : null;

  const cannotBeTargetedWithAdvantage =
    progression.rogueHasElusive &&
    actor.vitality.lifeState === 'ALIVE' &&
    !workingConditions.some((c) => c.conditionId === 'PARALYZED');

  const hasInitiativeAdvantage =
    progression.barbarianHasFeralInstinct ||
    (actor.classId === 'ROGUE' && actor.level >= 13) ||
    actor.activeClassStates.barbarianWarPaintPattern === 'BESTIAL';

  const baseVision = raceDef.visionOverride ?? categoryDef.sharedVision;
  const effectiveVisionMode: VisionMode =
    invocations.includes('INVOCATION_DEVILS_SIGHT') ||
    (actor.classId === 'RANGER' && actor.level >= 18)
      ? 'SUPERIOR_DARKVISION'
      : actor.classId === 'SHAMAN' && actor.level >= 7 && baseVision === 'NORMAL'
        ? 'DARKVISION'
        : baseVision;

  const rangerAmbushInitBonus =
    actor.classId === 'RANGER' && actor.level >= 3 ? Math.max(1, abilityModifiers.WIS) : 0;
  const shamanOmenInitBonus =
    actor.classId === 'SHAMAN' &&
    actor.level >= 7 &&
    !workingConditions.some((c) => c.conditionId === 'STRESSED')
      ? 2
      : 0;
  const equippedArmorForInit =
    actor.equipment.armor !== null ? inventoryById.get(actor.equipment.armor) : undefined;
  const bardDuelistInitBonus =
    actor.classId === 'BARD' &&
    actor.level >= 3 &&
    equippedOffForSaves?.category !== 'SHIELD' &&
    (equippedArmorForInit === undefined ||
      equippedArmorForInit.armorWeightClass === 'CLOTHING' ||
      equippedArmorForInit.armorWeightClass === 'LIGHT')
      ? 1
      : 0;
  const paladinDauntlessBonus = actor.classId === 'PALADIN' && actor.level >= 3 ? 2 : 0;
  const paladinSacredFlameSaveBonus =
    actor.classId === 'PALADIN' && actor.activeClassStates.paladinFlameStance === 'SACRED_FLAME'
      ? 1
      : 0;
  const rangerClimateBonus = actor.classId === 'RANGER' && actor.level >= 6 ? 2 : 0;
  const rangerFearBonus = actor.classId === 'RANGER' && actor.level >= 15 ? 2 : 0;
  const bardCharmBonus = actor.classId === 'BARD' && actor.level >= 17 ? 2 : 0;

  return {
    actorId: actor.id,
    progression,
    warriorDoctrine,
    effectiveAttributes,
    abilityModifiers,
    proficiencyBonus,
    maxHp,
    armorClass,
    initiativeModifier:
      abilityModifiers.DEX +
      raceDef.initiativeBonus +
      featInitiativeBonus +
      jackOfAllTradesBonus +
      warriorDoctrine.initiativeBonus +
      rangerAmbushInitBonus +
      shamanOmenInitBonus +
      shamanTotemInitBonus +
      bardDuelistInitBonus +
      coldBloodInitMod +
      actor.activeClassStates.prepInitiativeBonus,
    hasInitiativeAdvantage,
    cannotBeTargetedWithAdvantage,
    visionMode: effectiveVisionMode,
    naturalWeapon: raceDef.naturalWeaponOverride ?? categoryDef.baseNaturalWeapon,
    mitigationProfile: {
      immunities: mitigationLists.immunities,
      resistances: mitigationLists.resistances,
      vulnerabilities: [],
    },
    weaponMasterySlots,
    activeWeaponMasteries: actor.weaponMasteries.slice(0, weaponMasterySlots),
    equipmentAttackAndDamageBonus,
    unarmedBracerAttackAndDamageBonus,
    unarmedBracerElementalDamageType,
    unarmedBracerElementalDamageSides,
    unarmedBracerOnHitConditionId,
    equipmentSpellDcBonus,
    equipmentBonusVigorMax,
    equipmentBonusManaMax,
    spellSaveDc,
    spellAttackBonus,
    totalLoad,
    maxCarryLoad,
    isOverloaded,
    isWearingNonProficientArmor,
    effectiveConditions: workingConditions,
    skillModifiers,
    savingThrowModifiers,
    diseaseSaveBonus: raceDef.diseaseSaveBonus + paladinDauntlessBonus,
    poisonSaveBonus: raceDef.poisonSaveBonus + paladinDauntlessBonus,
    mentalSaveBonus:
      categoryDef.mentalSaveBonus +
      paladinSacredFlameSaveBonus +
      (actor.activeClassStates.barbarianWarPaintPattern === 'ANCESTRAL' ? 2 : 0),
    charmSaveBonus: categoryDef.charmSaveBonus + bardCharmBonus + paladinSacredFlameSaveBonus,
    fearSaveBonus:
      categoryDef.fearSaveBonus +
      raceDef.fearSaveBonus +
      rangerFearBonus +
      paladinSacredFlameSaveBonus +
      (actor.activeClassStates.paladinActiveAura === 'COURAGE' ? 2 : 0),
    bleedingSaveBonus: categoryDef.bleedingSaveBonus,
    climateAndExhaustionSaveBonus: raceDef.climateAndExhaustionSaveBonus + rangerClimateBonus,
    magicMentalSaveAdvantage: raceDef.magicMentalSaveAdvantage,
    xpBonusPercent: raceDef.xpBonusPercent,
    checkDcPenalty,
    disadvantageOnChecks,
    disadvantageOnAttacks,
    disadvantageOnSaves,
    blockedActionTags,
    supportsTranceRest:
      categoryDef.supportsTranceRest ||
      raceDef.supportsTranceRestOverride ||
      classDef.supportsSpiritTrance,
    maxActiveSummons: progression.maxActiveSummons,
  };
}
