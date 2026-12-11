import {
  ABILITY_IDS,
  type AbilityId,
  type SkillId,
} from '../../core/contracts/abilities-and-skills.js';
import type { ActorKind, ActorState } from '../../core/contracts/actor-state.js';
import { MAX_ATTUNED_ITEMS } from '../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { validateBaseAttributes } from '../attributes/ability-scores.js';
import { getClassDefinition, getClassProgressionAtLevel } from '../classes/class-registry.js';
import { createInitialDualResources } from '../classes/dual-resource-pools.js';
import { createEmptyEquipment } from '../inventory/equipment-slots.js';
import {
  FEAT_CATALOG,
  XP_THRESHOLD_BY_LEVEL,
  isFeatEligibleForClass,
} from '../progression/level-and-feats.js';
import {
  computeHpMaxForLevel,
  resolveCapstoneAttributeBonuses,
  resolveValidatedRacialChoices,
  resolveValidatedWeaponMasteries,
} from './actor-factory-helpers.js';
import { type CreateActorInput, DEFAULT_ATTRIBUTE_CAP } from './actor-types.js';

export type { CreateActorInput };

export function createActor(input: CreateActorInput): ActorState {
  const id = input.id.trim();
  const name = input.name.trim();
  if (id.length === 0 || name.length === 0) {
    throw new RangeError('Actor id and name must be non-empty strings.');
  }

  const level = input.level ?? 1;
  if (!Number.isSafeInteger(level) || level < 1 || level > 20) {
    throw new RangeError(`Actor level must lie in [1, 20], got ${level}.`);
  }

  const attrValidation = validateBaseAttributes(input.baseAttributes, input.attributeMethod);
  if (!attrValidation.valid) {
    throw new CommandRejectedError(
      'INVALID_ATTRIBUTES',
      attrValidation.reasonKey ?? 'error.attributes.invalid',
    );
  }

  const raceDef = getRaceDefinition(input.raceId);
  const classDef = getClassDefinition(input.classId);
  const chosenRacialAttributes = resolveValidatedRacialChoices(
    input.raceId,
    input.classId,
    input.chosenRacialAttributes,
    input.baseAttributes,
  );

  let subclassOrPactId: string | null = input.subclassOrPactId ?? null;
  if (classDef.subclassChoicesAtLevelOne.length > 0) {
    if (subclassOrPactId === null) {
      subclassOrPactId = classDef.subclassChoicesAtLevelOne[0] ?? null;
    } else if (!classDef.subclassChoicesAtLevelOne.includes(subclassOrPactId)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.class.invalid_subclass_or_pact:${subclassOrPactId}`,
      );
    }
  }

  const feats = input.feats !== undefined ? [...input.feats] : [];
  const featSkills: SkillId[] = [];
  let featBonusMasterySlots = 0;
  const featAttrBonuses: Record<AbilityId, number> = {
    STR: 0,
    DEX: 0,
    CON: 0,
    INT: 0,
    WIS: 0,
    CHA: 0,
  };
  for (const featId of feats) {
    const feat = FEAT_CATALOG[featId];
    if (feat === undefined) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.feat.unknown:${featId}`);
    }
    if (!isFeatEligibleForClass(featId, classDef.spellcastingAbility !== null)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.feat.ineligible_for_class:${featId}`,
      );
    }
    featBonusMasterySlots += feat.bonusWeaponMasteries ?? 0;
    if (feat.bonusSkillProficiency !== undefined) {
      featSkills.push(feat.bonusSkillProficiency);
    }
    if (feat.abilityBonus !== undefined) {
      for (const ab of ABILITY_IDS) {
        featAttrBonuses[ab] += feat.abilityBonus[ab] ?? 0;
      }
    }
  }

  let baseClassSkills: readonly SkillId[] = classDef.defaultSkillProficiencies;
  if (input.chosenClassSkills !== undefined) {
    const uniqueSkills = new Set(input.chosenClassSkills);
    if (
      input.chosenClassSkills.length !== classDef.defaultSkillProficiencies.length ||
      uniqueSkills.size !== input.chosenClassSkills.length
    ) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.skills.invalid_class_skill_selection',
      );
    }
    baseClassSkills = input.chosenClassSkills;
  }

  const mergedSkills = new Set<SkillId>([
    ...raceDef.bonusSkillProficiencies,
    ...baseClassSkills,
    ...featSkills,
    ...(input.extraSkillProficiencies ?? []),
  ]);

  // Barbarian Level 3+ Primal Knowledge grants +1 bonus skill proficiency from eligible pool
  if (input.classId === 'BARBARIAN' && level >= 3) {
    for (const candidate of classDef.eligibleSkillPool ?? ['PERCEPTION', 'NATURE']) {
      if (!mergedSkills.has(candidate)) {
        mergedSkills.add(candidate);
        break;
      }
    }
  }

  if (
    raceDef.freeSkillProficiencyChoices > 0 &&
    (input.extraSkillProficiencies === undefined || input.extraSkillProficiencies.length === 0)
  ) {
    for (const candidate of ['PERSUASION', 'PERCEPTION', 'SURVIVAL', 'HISTORY'] as const) {
      if (!mergedSkills.has(candidate)) {
        mergedSkills.add(candidate);
        break;
      }
    }
  }

  const actorKind: ActorKind = input.kind ?? 'PROTAGONIST';
  const prog = getClassProgressionAtLevel(input.classId, level, subclassOrPactId);

  const skillList = [...mergedSkills];
  const autoFillSkillExpertise = (): readonly SkillId[] => {
    const picked: SkillId[] = [];
    if (input.classId === 'MAGE' && mergedSkills.has('ARCANA') && prog.totalExpertiseSlots > 0) {
      picked.push('ARCANA');
    } else if (
      input.classId === 'PRIEST' &&
      mergedSkills.has('RELIGION') &&
      prog.totalExpertiseSlots > 0
    ) {
      picked.push('RELIGION');
    }
    for (const sk of skillList) {
      if (picked.length >= prog.totalExpertiseSlots) {
        break;
      }
      if (!picked.includes(sk)) {
        picked.push(sk);
      }
    }
    return picked;
  };
  const skillExpertise =
    input.skillExpertise !== undefined ? [...input.skillExpertise] : autoFillSkillExpertise();

  const totalMasterySlots = prog.weaponMasterySlots + featBonusMasterySlots;
  const weaponMasteries = resolveValidatedWeaponMasteries(
    input.classId,
    totalMasterySlots,
    actorKind,
    input.weaponMasteries,
  );

  const preCapstoneRaw = {} as Record<AbilityId, number>;
  for (const ab of ABILITY_IDS) {
    const choiceBonus = chosenRacialAttributes.filter((c) => c === ab).length;
    preCapstoneRaw[ab] =
      input.baseAttributes[ab] +
      (raceDef.abilityBonuses[ab] ?? 0) +
      choiceBonus +
      featAttrBonuses[ab];
  }
  const capstoneBonuses = resolveCapstoneAttributeBonuses(input.classId, level, preCapstoneRaw);

  const initialEffectiveAttrs = {} as Record<AbilityId, number>;
  for (const ab of ABILITY_IDS) {
    const cap = prog.attributeCapOverrides[ab] ?? DEFAULT_ATTRIBUTE_CAP;
    const raw = preCapstoneRaw[ab] + capstoneBonuses[ab];
    initialEffectiveAttrs[ab] = Math.max(1, Math.min(cap, raw));
  }

  const hpBaseMax = computeHpMaxForLevel(
    input.classId,
    input.raceId,
    level,
    initialEffectiveAttrs.CON,
    feats,
  );

  const classResources = createInitialDualResources(
    input.classId,
    input.raceId,
    level,
    initialEffectiveAttrs,
  );

  const initialAttuned =
    input.attunedItemIds !== undefined ? [...new Set(input.attunedItemIds)] : [];
  if (initialAttuned.length > MAX_ATTUNED_ITEMS) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.max_slots_reached:${MAX_ATTUNED_ITEMS}`,
    );
  }

  return {
    id,
    name,
    kind: actorKind,
    ownerActorId: input.ownerActorId ?? null,
    raceCategory: raceDef.category,
    raceId: input.raceId,
    classId: input.classId,
    subclassOrPactId,
    level,
    experiencePoints: XP_THRESHOLD_BY_LEVEL[level] ?? 0,
    combatPosition: input.combatPosition ?? 'MELEE',
    baseAttributes: { ...input.baseAttributes },
    chosenRacialAttributes,
    attributeMethod: input.attributeMethod,
    skillProficiencies: skillList,
    skillExpertise,
    savingThrowProficiencies: [...classDef.savingThrowProficiencies],
    weaponMasteries,
    knownSpellIds: input.knownSpellIds !== undefined ? [...new Set(input.knownSpellIds)] : [],
    unlockedRewardSpellIds:
      input.unlockedRewardSpellIds !== undefined ? [...new Set(input.unlockedRewardSpellIds)] : [],
    attunedItemIds: initialAttuned,
    feats,
    classResources,
    racialTraitUses: {},
    activeClassStates: {
      furyActive: false,
      recklessAssaultActive: false,
      patientDefenseActive: false,
      superiorDefenseActive: false,
      wildShapeFormId: null,
      markedTargetIds: [],
      activeTotemIds: [],
      activeTotemRounds: {},
      imbuedElement: null,
      offHandImbuedElement: null,
      swiftToxinCharges: 0,
      quiveringPalmTargetId: null,
      tacticalAssessedTargetIds: [],
      combatTechniqueUses: {},
      restCycleTechniqueUses: {},
      longRestTechniqueUses: {},
      suppressedRegenUntilSecond: null,
      vexAdvantageTargetId: null,
      sappedNextAttackDisadvantage: false,
      slowedPositionLock: false,
      activeConcentrationSpellId: null,
      mageArmorActive: false,
      arcaneAegisActive: false,
      overchannelPrimed: false,
      prayerAdvantageActive: false,
      prayerDamageReduction: 0,
      activeElementalAttunement: 'FIRE',
      innateSorceryRoundsRemaining: 0,
      activePactBoon: null,
      unlockedWarlockInvocations: [],
      activeSummons: [],
      boundSummonSpellIds: [],
      pendingStudySpellIds: [],
      unmasteredBardSpellIds: [],
      seedDiscoveredSpellCount: 0,
      paladinFlameStance: 'SACRED_FLAME',
      swornEnemyTargetId: null,
      oathSteedActive: false,
      sovereignChampionActive: false,
      sovereignChampionRoundsRemaining: 0,
      activeBeastCompanion: null,
      stabledBeastCompanions: [],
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
      paladinActiveAura: 'NONE',
      prepInitiativeBonus: 0,
      prepFleeBonus: 0,
      prepSocialBonus: 0,
      prepFirstAttackAdvantage: false,
      prepFirstHitBonusDice: 0,
      prepFirstSaveAdvantage: false,
      prepCampWardActive: false,
      prepElementalResistance: null,
      rogueHiddenPocketsActive: false,
      rogueDisguiseActive: false,
    },
    vitality: {
      hpCurrent: hpBaseMax,
      hpBaseMax,
      tempHp: 0,
      hitDiceCurrent: level,
      hitDiceMax: level,
      hitDieSides: classDef.hitDie,
      lifeState: 'ALIVE',
      deathSaves: { successes: 0, failures: 0 },
      causeOfDeathKey: null,
    },
    inventory: input.initialInventory !== undefined ? [...input.initialInventory] : [],
    equipment: createEmptyEquipment(),
    conditions: [],
  };
}
