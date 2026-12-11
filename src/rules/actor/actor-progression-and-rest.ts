import {
  ABILITY_IDS,
  type AbilityId,
  type SkillId,
} from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { getClassDefinition, getClassProgressionAtLevel } from '../classes/class-registry.js';
import {
  createInitialDualResources,
  recoverDualResourcesOnRest,
} from '../classes/dual-resource-pools.js';
import {
  FEAT_CATALOG,
  calculateAwardedXp,
  getClassAsiOrFeatLevels,
  isFeatEligibleForClass,
  resolveLevelFromXp,
} from '../progression/level-and-feats.js';
import { resolveValidatedWeaponMasteries } from './actor-factory-helpers.js';
import { retrainActorWeaponMasteryOnLongRest } from './actor-masteries-and-positioning.js';
import { computeActorSheet } from './actor-sheet.js';
import { removeConditionById } from './actor-types.js';
import { healActor } from './actor-vitality-and-saves.js';

export interface LevelAdvancementChoice {
  readonly abilityIncreases?: Partial<Record<AbilityId, number>>;
  readonly featId?: string;
  readonly addedWeaponMasteries?: readonly string[];
  readonly addedSkillExpertise?: readonly SkillId[];
}

export function awardActorExperience(
  actor: ActorState,
  baseXp: number,
  milestoneChoicesByLevel?: Readonly<Record<number, LevelAdvancementChoice>>,
): { readonly actor: ActorState; readonly xpAwarded: number; readonly previousLevel: number } {
  const sheet = computeActorSheet(actor);
  const xpAwarded = calculateAwardedXp(baseXp, sheet.xpBonusPercent);
  const nextXp = actor.experiencePoints + xpAwarded;
  const targetLevel = Math.max(actor.level, resolveLevelFromXp(nextXp));

  if (targetLevel === actor.level) {
    return {
      actor: { ...actor, experiencePoints: nextXp },
      xpAwarded,
      previousLevel: actor.level,
    };
  }

  const classDef = getClassDefinition(actor.classId);
  const classAsiLevels = getClassAsiOrFeatLevels(actor.classId);
  let updatedBaseAttrs = { ...actor.baseAttributes };
  const updatedFeats = [...actor.feats];
  const updatedSkills = new Set<SkillId>(actor.skillProficiencies);
  const explicitAddedMasteries: string[] = [];
  const explicitAddedExpertise: SkillId[] = [];

  for (let lvl = actor.level + 1; lvl <= targetLevel; lvl += 1) {
    const choice = milestoneChoicesByLevel?.[lvl];
    if (choice?.addedWeaponMasteries !== undefined) {
      explicitAddedMasteries.push(...choice.addedWeaponMasteries);
    }
    if (choice?.addedSkillExpertise !== undefined) {
      explicitAddedExpertise.push(...choice.addedSkillExpertise);
    }
    if (actor.classId === 'BARBARIAN' && lvl === 3) {
      for (const candidate of classDef.eligibleSkillPool ?? ['PERCEPTION', 'NATURE']) {
        if (!updatedSkills.has(candidate)) {
          updatedSkills.add(candidate);
          break;
        }
      }
    }
    if (classAsiLevels.includes(lvl)) {
      if (choice?.featId !== undefined) {
        const feat = FEAT_CATALOG[choice.featId];
        if (feat === undefined) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.feat.unknown:${choice.featId}`,
          );
        }
        if (!isFeatEligibleForClass(choice.featId, classDef.spellcastingAbility !== null)) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.feat.ineligible_for_class:${choice.featId}`,
          );
        }
        updatedFeats.push(choice.featId);
        if (feat.bonusSkillProficiency !== undefined) {
          updatedSkills.add(feat.bonusSkillProficiency);
        }
      } else if (choice?.abilityIncreases !== undefined) {
        let totalInc = 0;
        const nextAttrs = { ...updatedBaseAttrs };
        for (const ab of ABILITY_IDS) {
          const inc = choice.abilityIncreases[ab] ?? 0;
          if (inc < 0 || inc > 2) {
            throw new CommandRejectedError('INVALID_ATTRIBUTES', 'error.asi.invalid_increment');
          }
          totalInc += inc;
          nextAttrs[ab] += inc;
        }
        if (totalInc !== 2) {
          throw new CommandRejectedError('INVALID_ATTRIBUTES', 'error.asi.must_sum_to_two');
        }
        updatedBaseAttrs = nextAttrs;
      }
    }
  }

  const nextProg = getClassProgressionAtLevel(actor.classId, targetLevel, actor.subclassOrPactId);
  const nextSkillsList = [...updatedSkills];
  const nextExpertiseSet = new Set<SkillId>(actor.skillExpertise);
  for (const expSk of explicitAddedExpertise) {
    if (!updatedSkills.has(expSk)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.expertise.requires_proficiency:${expSk}`,
      );
    }
    if (nextExpertiseSet.size < nextProg.totalExpertiseSlots) {
      nextExpertiseSet.add(expSk);
    }
  }
  // Automatically grant unlocked Expertise II slots (e.g. Rogue Lv 6 -> 4, Bard Lv 10 -> 4) from proficient skills
  for (const candidateSkill of nextSkillsList) {
    if (nextExpertiseSet.size >= nextProg.totalExpertiseSlots) {
      break;
    }
    nextExpertiseSet.add(candidateSkill);
  }

  const tempConditions =
    nextProg.monkHasDiseaseImmunity || nextProg.druidHasDiseaseImmunity
      ? actor.conditions.filter((c) => c.category !== 'DISEASE')
      : actor.conditions;

  const tempActor: ActorState = {
    ...actor,
    level: targetLevel,
    experiencePoints: nextXp,
    baseAttributes: updatedBaseAttrs,
    skillProficiencies: nextSkillsList,
    skillExpertise: [...nextExpertiseSet],
    feats: updatedFeats,
    conditions: tempConditions,
  };
  const nextSheet = computeActorSheet(tempActor);

  let expandedMasteries: readonly string[] = [...actor.weaponMasteries];
  if (explicitAddedMasteries.length > 0) {
    expandedMasteries = resolveValidatedWeaponMasteries(
      actor.classId,
      nextSheet.weaponMasterySlots,
      actor.kind,
      [...actor.weaponMasteries, ...explicitAddedMasteries],
    );
  } else if (actor.kind === 'NPC') {
    const npcMasteries = [...actor.weaponMasteries];
    for (const candidate of classDef.defaultWeaponMasteryTemplates) {
      if (npcMasteries.length >= nextSheet.weaponMasterySlots) {
        break;
      }
      if (!npcMasteries.includes(candidate)) {
        npcMasteries.push(candidate);
      }
    }
    expandedMasteries = npcMasteries;
  }

  const hpGain = Math.max(0, nextSheet.maxHp - sheet.maxHp);
  const levelDelta = Math.max(0, targetLevel - actor.level);
  const freshMaxPools = createInitialDualResources(
    actor.classId,
    actor.raceId,
    targetLevel,
    nextSheet.effectiveAttributes,
    {
      bonusVigorMax: nextSheet.equipmentBonusVigorMax,
      bonusManaMax: nextSheet.equipmentBonusManaMax,
    },
  );

  return {
    actor: {
      ...tempActor,
      weaponMasteries: expandedMasteries,
      vitality: {
        ...tempActor.vitality,
        hpBaseMax: nextSheet.maxHp,
        hpCurrent:
          tempActor.vitality.lifeState === 'ALIVE'
            ? Math.min(nextSheet.maxHp, tempActor.vitality.hpCurrent + hpGain)
            : tempActor.vitality.hpCurrent,
        hitDiceMax: targetLevel,
        hitDiceCurrent: Math.min(targetLevel, actor.vitality.hitDiceCurrent + levelDelta),
        hitDieSides: classDef.hitDie,
      },
      classResources: {
        primary: {
          ...freshMaxPools.primary,
          reserved: actor.classResources.primary.reserved,
          current: Math.min(
            freshMaxPools.primary.max - actor.classResources.primary.reserved,
            actor.classResources.primary.current +
              Math.max(0, freshMaxPools.primary.max - actor.classResources.primary.max),
          ),
        },
        secondary: {
          ...freshMaxPools.secondary,
          reserved: actor.classResources.secondary.reserved,
          current: Math.min(
            freshMaxPools.secondary.max - actor.classResources.secondary.reserved,
            actor.classResources.secondary.current +
              Math.max(0, freshMaxPools.secondary.max - actor.classResources.secondary.max),
          ),
        },
      },
    },
    xpAwarded,
    previousLevel: actor.level,
  };
}

export function performActorRest(
  actor: ActorState,
  restKind: 'SHORT_REST' | 'TRANCE' | 'LONG_REST',
  options?: {
    readonly hitDiceToSpend?: number;
    readonly rng?: RngCursor;
    readonly retrainWeaponMastery?: {
      readonly replaceTemplateId: string;
      readonly withTemplateId: string;
    };
  },
): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const sheet = computeActorSheet(actor);
  if (restKind === 'TRANCE') {
    if (!sheet.supportsTranceRest) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.rest.trance_not_supported');
    }
    if (sheet.blockedActionTags.includes('SPIRIT_TRANCE')) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.rest.spirit_trance_blocked_by_condition',
      );
    }
  }

  const effectiveRest = restKind === 'TRANCE' ? 'LONG_REST' : restKind;
  if (options?.retrainWeaponMastery !== undefined && effectiveRest !== 'LONG_REST') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.weapon_mastery.retrain_requires_long_rest',
    );
  }

  const workingActor =
    options?.retrainWeaponMastery !== undefined
      ? retrainActorWeaponMasteryOnLongRest(
          actor,
          options.retrainWeaponMastery.replaceTemplateId,
          options.retrainWeaponMastery.withTemplateId,
        )
      : actor;

  const raceDef = getRaceDefinition(workingActor.raceId);

  if (effectiveRest === 'LONG_REST') {
    const nextResources = recoverDualResourcesOnRest(
      workingActor,
      sheet.effectiveAttributes,
      'LONG_REST',
    );
    const cleanedConditions = workingActor.conditions.filter(
      (c) => c.conditionId !== 'WOUNDED' && c.conditionId !== 'AGONY' && c.conditionId !== 'PRONE',
    );
    const restedCompanion =
      workingActor.activeClassStates.activeBeastCompanion !== null
        ? {
            ...workingActor.activeClassStates.activeBeastCompanion,
            hpCurrent: workingActor.activeClassStates.activeBeastCompanion.maxHp,
            lifeState: 'ALIVE' as const,
          }
        : null;

    return {
      ...workingActor,
      conditions: cleanedConditions,
      racialTraitUses: {},
      activeClassStates: {
        ...workingActor.activeClassStates,
        furyActive: false,
        recklessAssaultActive: false,
        patientDefenseActive: false,
        superiorDefenseActive: false,
        wildShapeFormId: null,
        quiveringPalmTargetId: null,
        tacticalAssessedTargetIds: [],
        combatTechniqueUses: {},
        restCycleTechniqueUses: {},
        longRestTechniqueUses: {},
        vexAdvantageTargetId: null,
        sappedNextAttackDisadvantage: false,
        slowedPositionLock: false,
        activeConcentrationSpellId: null,
        mageArmorActive: false,
        arcaneAegisActive: false,
        overchannelPrimed: false,
        prayerAdvantageActive: false,
        prayerDamageReduction: 0,
        innateSorceryRoundsRemaining: 0,
        activeSummons: [],
        markedTargetIds: [],
        activeTotemIds: [],
        activeTotemRounds: {},
        imbuedElement: null,
        offHandImbuedElement: null,
        swornEnemyTargetId: null,
        oathSteedActive: false,
        sovereignChampionActive: false,
        sovereignChampionRoundsRemaining: 0,
        activeBeastCompanion: restedCompanion,
        activeSnareTraps: [],
        rangerNaturalVeilAdvantage: false,
        bardFlourishAcBonus: 0,
        pendingInspirationDieSides: null,
        warriorSharpenTier: 0,
        warriorSharpenDamageBonus: 0,
        warriorFirstAttackAdvantage: false,
        warriorReinforcedArmorBonus: 0,
        barbarianWarPaintPattern: 'NONE',
        barbarianWarPaintResistance: null,
        barbarianWarPaintAcBonus: 0,
        sorcererDoubleMagicCharges: 0,
        prepInitiativeBonus: 0,
        prepFleeBonus: 0,
        prepSocialBonus: 0,
        prepFirstAttackAdvantage: false,
        prepFirstHitBonusDice: 0,
        prepFirstSaveAdvantage: false,
        prepCampWardActive: false,
        prepElementalResistance: null,
        rogueDisguiseActive: false,
      },
      classResources: nextResources,
      vitality: {
        ...workingActor.vitality,
        hpCurrent: sheet.maxHp,
        hitDiceCurrent: workingActor.level,
        hitDiceMax: workingActor.level,
        lifeState: 'ALIVE',
        deathSaves: { successes: 0, failures: 0 },
      },
    };
  }

  const requestedHitDice = options?.hitDiceToSpend ?? 1;
  if (!Number.isSafeInteger(requestedHitDice) || requestedHitDice < 1) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.rest.short_rest_requires_hit_die',
    );
  }
  if (workingActor.vitality.hitDiceCurrent < requestedHitDice) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.rest.insufficient_hit_dice');
  }

  const hitDieSides = workingActor.vitality.hitDieSides;
  const conMod = sheet.abilityModifiers.CON;
  let totalHitDieHeal = 0;
  for (let i = 0; i < requestedHitDice; i += 1) {
    const dieRoll =
      options?.rng !== undefined
        ? options.rng.nextInt(1, hitDieSides)
        : Math.floor(hitDieSides / 2) + 1;
    totalHitDieHeal += Math.max(1, dieRoll + conMod);
  }

  // Warrior Lv 7 Campaign Veteran & Ranger Lv 10 Tireless Stalker remove 1 severity of EXHAUSTED once per day on Short Rest
  let postShortRestConditions = workingActor.conditions;
  let nextRacialTraitUses = workingActor.racialTraitUses;
  if (
    ((workingActor.classId === 'WARRIOR' && workingActor.level >= 7) ||
      (workingActor.classId === 'RANGER' && workingActor.level >= 10)) &&
    (workingActor.racialTraitUses.campaign_veteran_exhaustion_relief ?? 0) < 1
  ) {
    const exhIdx = postShortRestConditions.findIndex((c) => c.conditionId === 'EXHAUSTED');
    if (exhIdx !== -1) {
      const exh = postShortRestConditions[exhIdx];
      if (exh !== undefined) {
        postShortRestConditions =
          exh.severity <= 1
            ? removeConditionById(postShortRestConditions, 'EXHAUSTED')
            : postShortRestConditions.map((c, idx) =>
                idx === exhIdx ? { ...c, severity: c.severity - 1 } : c,
              );
        nextRacialTraitUses = {
          ...nextRacialTraitUses,
          campaign_veteran_exhaustion_relief: 1,
        };
      }
    }
  }

  const trollBonus =
    raceDef.shortRestBonusHpPerLevel > 0
      ? workingActor.level * raceDef.shortRestBonusHpPerLevel + Math.max(0, conMod)
      : 0;
  const priestLiturgyBonus =
    workingActor.classId === 'PRIEST' && workingActor.level >= 2
      ? Math.max(1, sheet.abilityModifiers.WIS)
      : 0;
  let bardSongOfRestBonus = 0;
  let nextLongRestUses = workingActor.activeClassStates.longRestTechniqueUses;
  if (workingActor.classId === 'BARD' && workingActor.level >= 2) {
    const songSides = workingActor.level >= 15 ? 10 : workingActor.level >= 9 ? 8 : 6;
    bardSongOfRestBonus =
      options?.rng !== undefined
        ? options.rng.nextInt(1, songSides)
        : Math.floor(songSides / 2) + 1;

    // Song of Rest eases 1 severity of STRESSED once per Long Rest!
    if ((nextLongRestUses.bard_stress_song_used ?? 0) < 1) {
      const strIdx = postShortRestConditions.findIndex((c) => c.conditionId === 'STRESSED');
      if (strIdx !== -1) {
        const strCond = postShortRestConditions[strIdx];
        if (strCond !== undefined) {
          postShortRestConditions =
            strCond.severity <= 1
              ? removeConditionById(postShortRestConditions, 'STRESSED')
              : postShortRestConditions.map((c, idx) =>
                  idx === strIdx ? { ...c, severity: c.severity - 1 } : c,
                );
          nextLongRestUses = { ...nextLongRestUses, bard_stress_song_used: 1 };
        }
      }
    }
  }

  const shortRestCompanion =
    workingActor.activeClassStates.activeBeastCompanion !== null
      ? {
          ...workingActor.activeClassStates.activeBeastCompanion,
          hpCurrent: Math.min(
            workingActor.activeClassStates.activeBeastCompanion.maxHp,
            workingActor.activeClassStates.activeBeastCompanion.hpCurrent +
              Math.max(
                2,
                Math.floor(workingActor.activeClassStates.activeBeastCompanion.maxHp / 2),
              ),
          ),
          lifeState: 'ALIVE' as const,
        }
      : null;

  const actorWithSpentHitDice: ActorState = {
    ...workingActor,
    conditions: postShortRestConditions,
    racialTraitUses: nextRacialTraitUses,
    activeClassStates: {
      ...workingActor.activeClassStates,
      restCycleTechniqueUses: {},
      longRestTechniqueUses: nextLongRestUses,
      activeBeastCompanion: shortRestCompanion,
    },
    vitality: {
      ...workingActor.vitality,
      hitDiceCurrent: workingActor.vitality.hitDiceCurrent - requestedHitDice,
    },
  };

  const nextResources = recoverDualResourcesOnRest(
    actorWithSpentHitDice,
    sheet.effectiveAttributes,
    'SHORT_REST',
    { hitDiceSpent: requestedHitDice },
  );
  const postShortRestTraitUses =
    workingActor.classId === 'MAGE' &&
    workingActor.level >= 2 &&
    (nextRacialTraitUses.mage_arcane_recovery_used ?? 0) < 1
      ? { ...nextRacialTraitUses, mage_arcane_recovery_used: 1 }
      : nextRacialTraitUses;
  const healed = healActor(
    { ...actorWithSpentHitDice, racialTraitUses: postShortRestTraitUses },
    totalHitDieHeal + trollBonus + priestLiturgyBonus + bardSongOfRestBonus,
  );

  return {
    ...healed,
    classResources: nextResources,
  };
}
