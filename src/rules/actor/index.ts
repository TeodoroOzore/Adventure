import {
  ABILITY_IDS,
  type AbilityId,
  type AbilityScores,
  type ActorKind,
  type ActorState,
  type AppliedCondition,
  type AttributeGenerationMethod,
  type CheckCategory,
  type ClassId,
  type CombatPosition,
  type CommandRegistry,
  CommandRejectedError,
  type D20CheckResult,
  type DamageType,
  EQUIPMENT_SLOTS,
  type EquipmentSlot,
  type GameCommand,
  type InventoryItem,
  MAX_ATTUNED_ITEMS,
  PHYSICAL_DAMAGE_TYPES,
  type RaceId,
  type RngCursor,
  type RollModifier,
  SKILL_IDS,
  type SkillId,
  TIME_SECONDS,
  type TurnExecutionContext,
  type VisionMode,
} from '../../core/index.js';
import {
  type NaturalWeaponProfile,
  getRaceCategoryDefinition,
  getRaceDefinition,
} from '../ancestries/index.js';
import {
  SKILL_GOVERNING_ABILITY,
  calculateProficiencyBonus,
  validateBaseAttributes,
} from '../attributes/index.js';
import {
  type ClassProgressionSnapshot,
  getClassDefinition,
  getClassProgressionAtLevel,
} from '../classes/index.js';
import {
  createInitialDualResources,
  recoverDualResourcesOnRest,
} from '../classes/resources-and-mechanics.js';
import { createAppliedCondition, getConditionDefinition } from '../conditions/index.js';
import {
  type DamageMitigationProfile,
  getCombatBandDistance,
  hasMasteredWeaponFamily,
  isWeaponProficientForClass,
  resolveDamageMitigation,
} from '../damage-and-weapons/index.js';
import { calculateAbilityModifier, evaluateD20Outcome, rollD20Check } from '../dice/index.js';
import {
  BASE_ITEM_TEMPLATES,
  calculateMaxCarryLoad,
  calculateTotalInventoryLoad,
  canEquipInSlot,
  computeArmorClass,
  createEmptyEquipment,
  instantiateItemTemplate,
  isItemEnchantmentActive,
  isWearingNonProficientEquipment,
} from '../inventory/index.js';
import {
  ASI_OR_FEAT_LEVELS,
  FEAT_CATALOG,
  XP_THRESHOLD_BY_LEVEL,
  calculateAwardedXp,
  resolveLevelFromXp,
} from '../progression/index.js';
import {
  learnSpellForActor,
  resolveActorSpellCast,
  studyExternalSpellForMage,
  unlockRewardSpellForActor,
} from '../spells/index.js';

export const DEATH_SAVE_TARGET_DC = 10 as const;
const DEFAULT_ATTRIBUTE_CAP = 20 as const;

export interface CreateActorInput {
  readonly id: string;
  readonly name: string;
  readonly kind?: ActorKind;
  readonly ownerActorId?: string | null;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly subclassOrPactId?: string | null;
  readonly level?: number;
  readonly combatPosition?: CombatPosition;
  readonly baseAttributes: AbilityScores;
  readonly chosenRacialAttributes?: readonly AbilityId[];
  readonly attributeMethod: AttributeGenerationMethod;
  readonly extraSkillProficiencies?: readonly SkillId[];
  readonly skillExpertise?: readonly SkillId[];
  readonly weaponMasteries?: readonly string[];
  readonly knownSpellIds?: readonly string[];
  readonly unlockedRewardSpellIds?: readonly string[];
  readonly attunedItemIds?: readonly string[];
  readonly feats?: readonly string[];
  readonly initialInventory?: readonly InventoryItem[];
}

export interface ComputedActorSheet {
  readonly actorId: string;
  readonly progression: ClassProgressionSnapshot;
  readonly effectiveAttributes: AbilityScores;
  readonly abilityModifiers: Readonly<Record<AbilityId, number>>;
  readonly proficiencyBonus: number;
  readonly maxHp: number;
  readonly armorClass: number;
  readonly initiativeModifier: number;
  readonly visionMode: VisionMode;
  readonly naturalWeapon: NaturalWeaponProfile | null;
  readonly mitigationProfile: DamageMitigationProfile;
  readonly weaponMasterySlots: number;
  readonly activeWeaponMasteries: readonly string[];
  readonly equipmentAttackAndDamageBonus: number;
  readonly equipmentSpellDcBonus: number;
  readonly equipmentBonusVigorMax: number;
  readonly equipmentBonusManaMax: number;
  readonly spellSaveDc: number | null;
  readonly spellAttackBonus: number | null;
  readonly totalLoad: number;
  readonly maxCarryLoad: number;
  readonly isOverloaded: boolean;
  readonly isWearingNonProficientArmor: boolean;
  readonly effectiveConditions: readonly AppliedCondition[];
  readonly skillModifiers: Readonly<Record<SkillId, number>>;
  readonly savingThrowModifiers: Readonly<Record<AbilityId, number>>;
  readonly diseaseSaveBonus: number;
  readonly poisonSaveBonus: number;
  readonly mentalSaveBonus: number;
  readonly charmSaveBonus: number;
  readonly fearSaveBonus: number;
  readonly bleedingSaveBonus: number;
  readonly climateAndExhaustionSaveBonus: number;
  readonly magicMentalSaveAdvantage: boolean;
  readonly xpBonusPercent: number;
  readonly checkDcPenalty: number;
  readonly disadvantageOnChecks: boolean;
  readonly disadvantageOnAttacks: boolean;
  readonly disadvantageOnSaves: boolean;
  readonly blockedActionTags: readonly string[];
  readonly supportsTranceRest: boolean;
  readonly maxActiveSummons: number;
}

function resolveValidatedRacialChoices(
  raceId: RaceId,
  classId: ClassId,
  explicitChoices?: readonly AbilityId[],
): readonly AbilityId[] {
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const classDef = getClassDefinition(classId);

  const totalFreeChoices =
    categoryDef.freeAttributeChoicesCount + raceDef.extraFreeAttributeChoicesCount;

  if (totalFreeChoices > 0) {
    if (explicitChoices === undefined) {
      const defaults: AbilityId[] = [...classDef.primaryAbilities];
      for (const fallback of ['CON', 'DEX', 'WIS', 'STR', 'INT', 'CHA'] as const) {
        if (defaults.length >= totalFreeChoices) {
          break;
        }
        if (!defaults.includes(fallback)) {
          defaults.push(fallback);
        }
      }
      return defaults.slice(0, totalFreeChoices);
    }

    const unique = new Set(explicitChoices);
    if (explicitChoices.length !== totalFreeChoices || unique.size !== totalFreeChoices) {
      throw new CommandRejectedError(
        'INVALID_ATTRIBUTES',
        `error.attributes.requires_distinct_choices:${totalFreeChoices}`,
      );
    }
    return [...explicitChoices];
  }

  if (raceDef.optionalAbilityChoicePool.length > 0) {
    if (explicitChoices === undefined || explicitChoices.length === 0) {
      const fallback = raceDef.optionalAbilityChoicePool[0];
      return fallback !== undefined ? [fallback] : [];
    }
    const chosen = explicitChoices[0];
    if (
      explicitChoices.length !== 1 ||
      chosen === undefined ||
      !raceDef.optionalAbilityChoicePool.includes(chosen)
    ) {
      throw new CommandRejectedError(
        'INVALID_ATTRIBUTES',
        'error.attributes.invalid_subrace_ability_choice',
      );
    }
    return [chosen];
  }

  return [];
}

function computeHpMaxForLevel(
  classId: ClassId,
  raceId: RaceId,
  level: number,
  effectiveConScore: number,
  feats: readonly string[],
): number {
  const classDef = getClassDefinition(classId);
  const raceDef = getRaceDefinition(raceId);
  const conMod = calculateAbilityModifier(effectiveConScore);

  let featHpPerLevel = 0;
  for (const featId of feats) {
    const feat = FEAT_CATALOG[featId];
    if (feat !== undefined) {
      featHpPerLevel += feat.hpPerLevelBonus;
    }
  }

  const perLevelBonus = conMod + raceDef.hpPerLevelBonus + featHpPerLevel;
  const avgPerExtraLevel = Math.floor(classDef.hitDie / 2) + 1;
  const levelOneHp = Math.max(1, classDef.hitDie + perLevelBonus);
  const extraLevelsHp = (level - 1) * Math.max(1, avgPerExtraLevel + perLevelBonus);
  return Math.max(1, levelOneHp + extraLevelsHp);
}

function resolveValidatedWeaponMasteries(
  classId: ClassId,
  maxSlots: number,
  actorKind: ActorKind,
  explicitMasteries?: readonly string[],
): readonly string[] {
  const classDef = getClassDefinition(classId);
  if (maxSlots <= 0) {
    if (explicitMasteries !== undefined && explicitMasteries.length > 0) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.weapon_mastery.no_slots_available',
      );
    }
    return [];
  }

  if (explicitMasteries === undefined) {
    // Eliminate silent auto-fill for players; preserve preset defaults strictly for NPCs
    return actorKind === 'NPC' ? classDef.defaultWeaponMasteryTemplates.slice(0, maxSlots) : [];
  }

  const unique = new Set(explicitMasteries);
  if (explicitMasteries.length > maxSlots || unique.size !== explicitMasteries.length) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.weapon_mastery.exceeds_slots_or_duplicate',
    );
  }

  for (const tplId of explicitMasteries) {
    if (BASE_ITEM_TEMPLATES[tplId] === undefined) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.weapon_mastery.unknown_template:${tplId}`,
      );
    }
    const sampleItem = instantiateItemTemplate(tplId, `check_${tplId}`);
    if (
      sampleItem.category !== 'WEAPON' ||
      sampleItem.weaponMastery === null ||
      sampleItem.weaponMastery === undefined ||
      !isWeaponProficientForClass(sampleItem, classDef.weaponProficiencyRule)
    ) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.weapon_mastery.not_proficient_or_eligible:${tplId}`,
      );
    }
  }

  return [...explicitMasteries];
}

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

  const mergedSkills = new Set<SkillId>([
    ...raceDef.bonusSkillProficiencies,
    ...classDef.defaultSkillProficiencies,
    ...featSkills,
    ...(input.extraSkillProficiencies ?? []),
  ]);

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

  const skillList = [...mergedSkills];
  const skillExpertise =
    input.skillExpertise !== undefined
      ? [...input.skillExpertise]
      : skillList.slice(0, classDef.initialExpertiseCount);

  const actorKind: ActorKind = input.kind ?? 'PROTAGONIST';
  const prog = getClassProgressionAtLevel(input.classId, level, subclassOrPactId);
  const totalMasterySlots = prog.weaponMasterySlots + featBonusMasterySlots;
  const weaponMasteries = resolveValidatedWeaponMasteries(
    input.classId,
    totalMasterySlots,
    actorKind,
    input.weaponMasteries,
  );

  const initialEffectiveAttrs = {} as Record<AbilityId, number>;
  for (const ab of ABILITY_IDS) {
    const cap = prog.attributeCapOverrides[ab] ?? DEFAULT_ATTRIBUTE_CAP;
    const choiceBonus = chosenRacialAttributes.filter((c) => c === ab).length;
    const raw =
      input.baseAttributes[ab] +
      (raceDef.abilityBonuses[ab] ?? 0) +
      choiceBonus +
      featAttrBonuses[ab];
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
      wildShapeFormId: null,
      markedTargetIds: [],
      activeTotemIds: [],
      imbuedElement: null,
      suppressedRegenUntilSecond: null,
      vexAdvantageTargetId: null,
      sappedNextAttackDisadvantage: false,
      slowedPositionLock: false,
    },
    vitality: {
      hpCurrent: hpBaseMax,
      hpBaseMax,
      tempHp: 0,
      lifeState: 'ALIVE',
      deathSaves: { successes: 0, failures: 0 },
      causeOfDeathKey: null,
    },
    inventory: input.initialInventory !== undefined ? [...input.initialInventory] : [],
    equipment: createEmptyEquipment(),
    conditions: [],
  };
}

export function assignActorWeaponMasteries(
  actor: ActorState,
  templateIds: readonly string[],
): ActorState {
  const sheet = computeActorSheet(actor);
  const validated = resolveValidatedWeaponMasteries(
    actor.classId,
    sheet.weaponMasterySlots,
    actor.kind,
    templateIds,
  );
  return {
    ...actor,
    weaponMasteries: validated,
  };
}

export function hasActorMasteredWeapon(actor: ActorState, weapon: InventoryItem): boolean {
  const sheet = computeActorSheet(actor);
  const classDef = getClassDefinition(actor.classId);
  return hasMasteredWeaponFamily(
    weapon,
    sheet.activeWeaponMasteries,
    classDef.weaponProficiencyRule,
  );
}

export function retrainActorWeaponMasteryOnLongRest(
  actor: ActorState,
  replaceTemplateId: string,
  withTemplateId: string,
): ActorState {
  if (!actor.weaponMasteries.includes(replaceTemplateId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.weapon_mastery.not_currently_mastered:${replaceTemplateId}`,
    );
  }
  if (replaceTemplateId === withTemplateId) {
    return actor;
  }
  const nextList = actor.weaponMasteries.map((tpl) =>
    tpl === replaceTemplateId ? withTemplateId : tpl,
  );
  return assignActorWeaponMasteries(actor, nextList);
}

export function moveActorCombatPosition(
  actor: ActorState,
  targetPosition: CombatPosition,
  options?: {
    readonly viaFreeSpellReposition?: boolean;
    readonly maxBandsAllowed?: 1 | 2;
    readonly spendFullMainActionWhenSlowed?: boolean;
  },
): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (actor.combatPosition === targetPosition) {
    return actor;
  }

  const dist = getCombatBandDistance(actor.combatPosition, targetPosition);
  const maxAllowed = options?.viaFreeSpellReposition === true ? (options.maxBandsAllowed ?? 1) : 1;
  if (dist > maxAllowed) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.position.too_far_in_single_move:${dist}`,
    );
  }

  if (
    actor.activeClassStates.slowedPositionLock &&
    options?.viaFreeSpellReposition !== true &&
    options?.spendFullMainActionWhenSlowed !== true
  ) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.position.locked_by_slow');
  }

  return {
    ...actor,
    combatPosition: targetPosition,
    activeClassStates: {
      ...actor.activeClassStates,
      slowedPositionLock: false,
    },
  };
}

function resolveSorcererBloodlineElement(subclassId: string | null): DamageType | null {
  switch (subclassId) {
    case 'BLOOD_IGNIS':
      return 'FIRE';
    case 'BLOOD_FROST':
      return 'COLD';
    case 'BLOOD_STORM':
      return 'LIGHTNING';
    case 'BLOOD_ACID':
      return 'ACID';
    default:
      return null;
  }
}

/**
 * Pure declarative stat-modifier pipeline (Plan 2):
 * Base Attributes -> Race Category & Subrace -> Class & Level Progression -> Feats -> Equipment -> Conditions.
 */
export function computeActorSheet(actor: ActorState): ComputedActorSheet {
  const raceDef = getRaceDefinition(actor.raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const classDef = getClassDefinition(actor.classId);
  const progression = getClassProgressionAtLevel(
    actor.classId,
    actor.level,
    actor.subclassOrPactId,
  );
  const proficiencyBonus = calculateProficiencyBonus(actor.level);

  const workingConditions: AppliedCondition[] = [...actor.conditions];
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

  const strCap = progression.attributeCapOverrides.STR ?? DEFAULT_ATTRIBUTE_CAP;
  let preEncumbranceStr = Math.min(
    strCap,
    actor.baseAttributes.STR +
      (raceDef.abilityBonuses.STR ?? 0) +
      choiceBonusFor('STR') +
      featAttrBonuses.STR,
  );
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
  const maxCarryLoad = calculateMaxCarryLoad(
    preEncumbranceStr,
    raceDef.carryCapacityBonus,
    carryModFromConditions,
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

  if (actor.activeClassStates.furyActive) {
    blockedTagsSet.add('CAST_SPELL');
    blockedTagsSet.add('RITUAL_CASTING');
  }

  const effectiveAttributes = {} as Record<AbilityId, number>;
  const abilityModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const statCap = progression.attributeCapOverrides[ability] ?? DEFAULT_ATTRIBUTE_CAP;
    const preCondition = Math.min(
      statCap,
      actor.baseAttributes[ability] +
        (raceDef.abilityBonuses[ability] ?? 0) +
        choiceBonusFor(ability) +
        featAttrBonuses[ability],
    );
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

  const armorClass = computeArmorClass({
    effectiveAttributes,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attunedItemIds: actor.attunedItemIds,
    unarmoredFormula: classDef.unarmoredDefense,
    naturalBaseAc: raceDef.naturalBaseAc,
    conditionAcModifier: conditionAcMod,
  });

  const inventoryById = new Map<string, InventoryItem>();
  for (const item of actor.inventory) {
    inventoryById.set(item.instanceId, item);
  }

  let equipmentAttackAndDamageBonus = 0;
  let equipmentSpellDcBonus = 0;
  let equipmentBonusVigorMax = 0;
  let equipmentBonusManaMax = 0;
  const equipmentGrantedResistances: DamageType[] = [];
  const countedEquippedIds = new Set<string>();

  for (const slot of EQUIPMENT_SLOTS) {
    const equippedId = actor.equipment[slot];
    if (equippedId === null || countedEquippedIds.has(equippedId)) {
      continue;
    }
    countedEquippedIds.add(equippedId);
    const item = inventoryById.get(equippedId);
    if (
      item !== undefined &&
      item.enchantmentBonuses !== undefined &&
      item.enchantmentBonuses !== null &&
      isItemEnchantmentActive(item, actor.attunedItemIds)
    ) {
      const bonuses = item.enchantmentBonuses;
      equipmentAttackAndDamageBonus += bonuses.attackAndDamageBonus;
      equipmentSpellDcBonus += bonuses.spellDcBonus;
      equipmentBonusVigorMax += bonuses.bonusVigorMax;
      equipmentBonusManaMax += bonuses.bonusManaMax;
      if (bonuses.grantedResistance !== null) {
        equipmentGrantedResistances.push(bonuses.grantedResistance);
      }
    }
  }

  const jackOfAllTradesBonus = progression.hasJackOfAllTrades
    ? Math.floor(proficiencyBonus / 2)
    : 0;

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
    skillModifiers[skill] = abilityModifiers[governing] + profComponent + racialSkillBonus;
  }

  const paladinAuraBonus = progression.hasPaladinCharismaAura
    ? Math.max(0, abilityModifiers.CHA)
    : 0;
  const rogueHasSlipperyMind = actor.classId === 'ROGUE' && actor.level >= 15;

  const savingThrowModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const isProficient =
      progression.hasDiamondSoulAllSaves ||
      actor.savingThrowProficiencies.includes(ability) ||
      (rogueHasSlipperyMind && ability === 'WIS');
    savingThrowModifiers[ability] =
      abilityModifiers[ability] + (isProficient ? proficiencyBonus : 0) + paladinAuraBonus;
  }

  const resistancesSet = new Set<DamageType>([
    ...raceDef.resistances,
    ...equipmentGrantedResistances,
  ]);
  const immunitiesSet = new Set<DamageType>();

  if (actor.activeClassStates.furyActive) {
    for (const phys of PHYSICAL_DAMAGE_TYPES) {
      resistancesSet.add(phys);
    }
  }
  if (actor.classId === 'SORCERER') {
    const bloodElem = resolveSorcererBloodlineElement(actor.subclassOrPactId);
    if (bloodElem !== null) {
      if (actor.level >= 20) {
        immunitiesSet.add(bloodElem);
      } else {
        resistancesSet.add(bloodElem);
      }
    }
  }
  if (
    (actor.classId === 'MONK' && actor.level >= 10) ||
    (actor.classId === 'DRUID' && actor.level >= 17)
  ) {
    immunitiesSet.add('POISON');
  }

  const hasFrozen = workingConditions.some((c) => c.conditionId === 'FROZEN');
  const coldBloodInitMod = hasFrozen ? raceDef.frozenInitiativePenalty : 0;
  const weaponMasterySlots = progression.weaponMasterySlots + featBonusMasterySlots;

  const spellAbility = classDef.spellcastingAbility;
  const spellSaveDc =
    spellAbility !== null
      ? 8 + proficiencyBonus + abilityModifiers[spellAbility] + equipmentSpellDcBonus
      : null;
  const spellAttackBonus =
    spellAbility !== null
      ? proficiencyBonus + abilityModifiers[spellAbility] + equipmentSpellDcBonus
      : null;

  return {
    actorId: actor.id,
    progression,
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
      coldBloodInitMod,
    visionMode: raceDef.visionOverride ?? categoryDef.sharedVision,
    naturalWeapon: raceDef.naturalWeaponOverride ?? categoryDef.baseNaturalWeapon,
    mitigationProfile: {
      immunities: [...immunitiesSet],
      resistances: [...resistancesSet],
      vulnerabilities: [],
    },
    weaponMasterySlots,
    activeWeaponMasteries: actor.weaponMasteries.slice(0, weaponMasterySlots),
    equipmentAttackAndDamageBonus,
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
    diseaseSaveBonus: raceDef.diseaseSaveBonus,
    poisonSaveBonus: raceDef.poisonSaveBonus,
    mentalSaveBonus: categoryDef.mentalSaveBonus,
    charmSaveBonus: categoryDef.charmSaveBonus,
    fearSaveBonus: categoryDef.fearSaveBonus + raceDef.fearSaveBonus,
    bleedingSaveBonus: categoryDef.bleedingSaveBonus,
    climateAndExhaustionSaveBonus: raceDef.climateAndExhaustionSaveBonus,
    magicMentalSaveAdvantage: raceDef.magicMentalSaveAdvantage,
    xpBonusPercent: raceDef.xpBonusPercent,
    checkDcPenalty,
    disadvantageOnChecks,
    disadvantageOnAttacks,
    disadvantageOnSaves,
    blockedActionTags: [...blockedTagsSet],
    supportsTranceRest:
      categoryDef.supportsTranceRest ||
      raceDef.supportsTranceRestOverride ||
      classDef.supportsSpiritTrance,
    maxActiveSummons: progression.maxActiveSummons,
  };
}

function upsertConditionList(
  conditions: readonly AppliedCondition[],
  incoming: AppliedCondition,
): readonly AppliedCondition[] {
  const existingIdx = conditions.findIndex((c) => c.conditionId === incoming.conditionId);
  if (existingIdx === -1) {
    return [...conditions, incoming];
  }
  const existing = conditions[existingIdx];
  if (existing === undefined) {
    return [...conditions, incoming];
  }
  const def = getConditionDefinition(incoming.conditionId);
  const maxSev = def?.maxSeverity ?? 5;
  const merged: AppliedCondition = {
    ...existing,
    severity: Math.min(maxSev, Math.max(existing.severity, incoming.severity)),
    remainingSeconds: incoming.remainingSeconds,
    sourceKey: incoming.sourceKey,
  };
  return conditions.map((c, idx) => (idx === existingIdx ? merged : c));
}

function removeConditionById(
  conditions: readonly AppliedCondition[],
  conditionId: string,
): readonly AppliedCondition[] {
  return conditions.filter((c) => c.conditionId !== conditionId);
}

export interface DamageOutcome {
  readonly actor: ActorState;
  readonly effectiveDamage: number;
  readonly triggeredRelentlessEndurance: boolean;
  readonly enteredAgony: boolean;
  readonly diedPermanently: boolean;
}

export function applyDamageToActor(
  actor: ActorState,
  rawDamage: number,
  options?: {
    readonly damageType?: DamageType;
    readonly isCriticalHit?: boolean;
    readonly causeKey?: string;
    readonly currentClockSeconds?: number;
  },
): DamageOutcome {
  if (!Number.isSafeInteger(rawDamage) || rawDamage < 0) {
    throw new RangeError(`Damage must be a non-negative integer, got ${rawDamage}.`);
  }
  if (actor.vitality.lifeState === 'DEAD' || rawDamage === 0) {
    return {
      actor,
      effectiveDamage: 0,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
    };
  }

  const sheet = computeActorSheet(actor);
  const damageType = options?.damageType ?? 'SLASHING';
  const mitigated = resolveDamageMitigation(rawDamage, damageType, sheet.mitigationProfile);
  const effectiveDamage = mitigated.effectiveDamage;

  const nextActiveClassStates =
    damageType === 'FIRE' || damageType === 'ACID'
      ? {
          ...actor.activeClassStates,
          suppressedRegenUntilSecond: (options?.currentClockSeconds ?? 0) + TIME_SECONDS.MINUTE,
        }
      : actor.activeClassStates;

  if (effectiveDamage === 0) {
    return {
      actor: { ...actor, activeClassStates: nextActiveClassStates },
      effectiveDamage: 0,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
    };
  }

  const causeKey = options?.causeKey ?? 'damage.unknown';
  const isCriticalHit = options?.isCriticalHit ?? false;
  const raceDef = getRaceDefinition(actor.raceId);

  if (actor.vitality.hpCurrent > 0) {
    const absorbedByTemp = Math.min(actor.vitality.tempHp, effectiveDamage);
    const nextTempHp = actor.vitality.tempHp - absorbedByTemp;
    const remainingDamage = effectiveDamage - absorbedByTemp;
    const nextHp = Math.max(0, actor.vitality.hpCurrent - remainingDamage);

    if (nextHp === 0) {
      const usedRelentless = actor.racialTraitUses.relentless_endurance ?? 0;
      if (usedRelentless < raceDef.relentlessEnduranceUsesPerLongRest) {
        return {
          actor: {
            ...actor,
            activeClassStates: nextActiveClassStates,
            racialTraitUses: {
              ...actor.racialTraitUses,
              relentless_endurance: usedRelentless + 1,
            },
            vitality: {
              ...actor.vitality,
              hpCurrent: 1,
              tempHp: 0,
              lifeState: 'ALIVE',
            },
          },
          effectiveDamage,
          triggeredRelentlessEndurance: true,
          enteredAgony: false,
          diedPermanently: false,
        };
      }

      const nextConditions = upsertConditionList(
        actor.conditions,
        createAppliedCondition({
          conditionId: 'AGONY',
          severity: 1,
          sourceKey: causeKey,
        }),
      );
      return {
        actor: {
          ...actor,
          activeClassStates: nextActiveClassStates,
          conditions: nextConditions,
          vitality: {
            ...actor.vitality,
            hpCurrent: 0,
            tempHp: 0,
            lifeState: 'AGONY',
            deathSaves: { successes: 0, failures: 0 },
          },
        },
        effectiveDamage,
        triggeredRelentlessEndurance: false,
        enteredAgony: true,
        diedPermanently: false,
      };
    }

    return {
      actor: {
        ...actor,
        activeClassStates: nextActiveClassStates,
        vitality: {
          ...actor.vitality,
          hpCurrent: nextHp,
          tempHp: nextTempHp,
        },
      },
      effectiveDamage,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
    };
  }

  const addedFailures = isCriticalHit ? 2 : 1;
  const totalFailures = Math.min(3, actor.vitality.deathSaves.failures + addedFailures);
  const diedPermanently = totalFailures >= 3;

  const nextConditions = diedPermanently
    ? removeConditionById(actor.conditions, 'AGONY')
    : upsertConditionList(
        actor.conditions,
        createAppliedCondition({ conditionId: 'AGONY', severity: 1, sourceKey: causeKey }),
      );

  return {
    actor: {
      ...actor,
      activeClassStates: nextActiveClassStates,
      conditions: nextConditions,
      vitality: {
        ...actor.vitality,
        lifeState: diedPermanently ? 'DEAD' : 'AGONY',
        deathSaves: {
          successes: actor.vitality.deathSaves.successes,
          failures: totalFailures,
        },
        causeOfDeathKey: diedPermanently ? causeKey : null,
      },
    },
    effectiveDamage,
    triggeredRelentlessEndurance: false,
    enteredAgony: actor.vitality.lifeState === 'STABILIZED' && !diedPermanently,
    diedPermanently,
  };
}

export interface DeathSaveResolution {
  readonly actor: ActorState;
  readonly roll: D20CheckResult;
  readonly revivedWithOneHp: boolean;
  readonly stabilized: boolean;
  readonly diedPermanently: boolean;
}

export function rollActorDeathSave(
  rng: RngCursor,
  actor: ActorState,
  options?: { readonly causeKey?: string },
): DeathSaveResolution {
  if (actor.vitality.lifeState !== 'AGONY') {
    throw new CommandRejectedError('ACTOR_NOT_DYING', `error.actor.not_in_agony:${actor.id}`);
  }

  const sheet = computeActorSheet(actor);
  const roll = rollD20Check(rng, {
    category: 'DEATH_SAVE',
    targetDcOrAc: DEATH_SAVE_TARGET_DC,
    disadvantageSources: sheet.disadvantageOnSaves ? 1 : 0,
  });

  const causeKey = options?.causeKey ?? 'death.succumbed_to_wounds';

  if (roll.outcome === 'CRITICAL_SUCCESS') {
    const conditionsWithoutAgony = removeConditionById(actor.conditions, 'AGONY');
    const conditionsWithAftermath = upsertConditionList(
      conditionsWithoutAgony,
      createAppliedCondition({ conditionId: 'WOUNDED', severity: 1, sourceKey: 'agony.recovery' }),
    );
    return {
      actor: {
        ...actor,
        conditions: conditionsWithAftermath,
        vitality: {
          ...actor.vitality,
          hpCurrent: 1,
          lifeState: 'ALIVE',
          deathSaves: { successes: 0, failures: 0 },
          causeOfDeathKey: null,
        },
      },
      roll,
      revivedWithOneHp: true,
      stabilized: false,
      diedPermanently: false,
    };
  }

  if (roll.outcome === 'SUCCESS') {
    const nextSuccesses = Math.min(3, actor.vitality.deathSaves.successes + 1);
    const stabilized = nextSuccesses >= 3;
    const nextConditions = stabilized
      ? upsertConditionList(
          removeConditionById(actor.conditions, 'AGONY'),
          createAppliedCondition({
            conditionId: 'WOUNDED',
            severity: 1,
            sourceKey: 'agony.stabilized',
          }),
        )
      : actor.conditions;

    return {
      actor: {
        ...actor,
        conditions: nextConditions,
        vitality: {
          ...actor.vitality,
          lifeState: stabilized ? 'STABILIZED' : 'AGONY',
          deathSaves: {
            successes: nextSuccesses,
            failures: actor.vitality.deathSaves.failures,
          },
        },
      },
      roll,
      revivedWithOneHp: false,
      stabilized,
      diedPermanently: false,
    };
  }

  const failureDelta = roll.outcome === 'CRITICAL_FAILURE' ? 2 : 1;
  const nextFailures = Math.min(3, actor.vitality.deathSaves.failures + failureDelta);
  const diedPermanently = nextFailures >= 3;
  const nextConditions = diedPermanently
    ? removeConditionById(actor.conditions, 'AGONY')
    : actor.conditions;

  return {
    actor: {
      ...actor,
      conditions: nextConditions,
      vitality: {
        ...actor.vitality,
        lifeState: diedPermanently ? 'DEAD' : 'AGONY',
        deathSaves: {
          successes: actor.vitality.deathSaves.successes,
          failures: nextFailures,
        },
        causeOfDeathKey: diedPermanently ? causeKey : null,
      },
    },
    roll,
    revivedWithOneHp: false,
    stabilized: false,
    diedPermanently,
  };
}

export function healActor(actor: ActorState, amount: number): ActorState {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError(`Heal amount must be a positive integer, got ${amount}.`);
  }
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.cannot_heal_dead:${actor.id}`);
  }

  const sheet = computeActorSheet(actor);
  const nextHp = Math.min(sheet.maxHp, actor.vitality.hpCurrent + amount);
  const nextConditions = removeConditionById(actor.conditions, 'AGONY');

  return {
    ...actor,
    conditions: nextConditions,
    vitality: {
      ...actor.vitality,
      hpCurrent: nextHp,
      lifeState: 'ALIVE',
      deathSaves: { successes: 0, failures: 0 },
      causeOfDeathKey: null,
    },
  };
}

export interface LevelAdvancementChoice {
  readonly abilityIncreases?: Partial<Record<AbilityId, number>>;
  readonly featId?: string;
  readonly addedWeaponMasteries?: readonly string[];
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

  let updatedBaseAttrs = { ...actor.baseAttributes };
  const updatedFeats = [...actor.feats];
  const explicitAddedMasteries: string[] = [];

  for (let lvl = actor.level + 1; lvl <= targetLevel; lvl += 1) {
    const choice = milestoneChoicesByLevel?.[lvl];
    if (choice?.addedWeaponMasteries !== undefined) {
      explicitAddedMasteries.push(...choice.addedWeaponMasteries);
    }
    if ((ASI_OR_FEAT_LEVELS as readonly number[]).includes(lvl)) {
      if (choice?.featId !== undefined) {
        if (FEAT_CATALOG[choice.featId] === undefined) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.feat.unknown:${choice.featId}`,
          );
        }
        updatedFeats.push(choice.featId);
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

  const classDef = getClassDefinition(actor.classId);
  const tempActor: ActorState = {
    ...actor,
    level: targetLevel,
    experiencePoints: nextXp,
    baseAttributes: updatedBaseAttrs,
    feats: updatedFeats,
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
  const freshMaxPools = createInitialDualResources(
    actor.classId,
    actor.raceId,
    targetLevel,
    nextSheet.effectiveAttributes,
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
  if (restKind === 'TRANCE' && !sheet.supportsTranceRest) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.rest.trance_not_supported');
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
  const nextResources = recoverDualResourcesOnRest(
    workingActor,
    sheet.effectiveAttributes,
    effectiveRest,
  );

  if (effectiveRest === 'LONG_REST') {
    const cleanedConditions = workingActor.conditions.filter(
      (c) => c.conditionId !== 'WOUNDED' && c.conditionId !== 'AGONY' && c.conditionId !== 'PRONE',
    );
    return {
      ...workingActor,
      conditions: cleanedConditions,
      racialTraitUses: {},
      activeClassStates: {
        ...workingActor.activeClassStates,
        furyActive: false,
        vexAdvantageTargetId: null,
        sappedNextAttackDisadvantage: false,
        slowedPositionLock: false,
      },
      classResources: nextResources,
      vitality: {
        ...workingActor.vitality,
        hpCurrent: sheet.maxHp,
        lifeState: 'ALIVE',
        deathSaves: { successes: 0, failures: 0 },
      },
    };
  }

  const trollBonus =
    raceDef.shortRestBonusHpPerLevel > 0
      ? workingActor.level * raceDef.shortRestBonusHpPerLevel +
        Math.max(0, sheet.abilityModifiers.CON)
      : 0;
  const baseShortRestHeal = Math.max(1, Math.floor(sheet.maxHp * 0.25)) + trollBonus;
  const healed = healActor(workingActor, baseShortRestHeal);

  return {
    ...healed,
    classResources: nextResources,
  };
}

export function attuneActorToItem(actor: ActorState, instanceId: string): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const item = actor.inventory.find((i) => i.instanceId === instanceId);
  if (item === undefined) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', `error.inventory.missing:${instanceId}`);
  }
  if (item.requiresAttunement !== true) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.not_required:${instanceId}`,
    );
  }
  if (actor.attunedItemIds.includes(instanceId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.already_attuned:${instanceId}`,
    );
  }
  if (actor.attunedItemIds.length >= MAX_ATTUNED_ITEMS) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.max_slots_reached:${MAX_ATTUNED_ITEMS}`,
    );
  }

  return {
    ...actor,
    attunedItemIds: [...actor.attunedItemIds, instanceId],
  };
}

export function unattuneActorFromItem(actor: ActorState, instanceId: string): ActorState {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (!actor.attunedItemIds.includes(instanceId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.attunement.not_attuned:${instanceId}`,
    );
  }
  return {
    ...actor,
    attunedItemIds: actor.attunedItemIds.filter((id) => id !== instanceId),
  };
}

// Commands

export type CreateProtagonistCommand = GameCommand<
  'CREATE_PROTAGONIST',
  {
    readonly id: string;
    readonly name: string;
    readonly raceId: RaceId;
    readonly classId: ClassId;
    readonly subclassOrPactId?: string | null;
    readonly baseAttributes: AbilityScores;
    readonly chosenRacialAttributes?: readonly AbilityId[];
    readonly attributeMethod: AttributeGenerationMethod;
    readonly extraSkillProficiencies?: readonly SkillId[];
    readonly skillExpertise?: readonly SkillId[];
    readonly weaponMasteries?: readonly string[];
    readonly initialInventory?: readonly InventoryItem[];
  }
>;

export type PerformActorCheckCommand = GameCommand<
  'PERFORM_ACTOR_CHECK',
  {
    readonly actorId: string;
    readonly checkKey: string;
    readonly category: CheckCategory;
    readonly baseDcOrAc: number;
    readonly skillId?: SkillId;
    readonly abilityId?: AbilityId;
    readonly isMagicalMentalEffect?: boolean;
    readonly extraModifiers?: readonly RollModifier[];
    readonly advantageSources?: number;
    readonly disadvantageSources?: number;
    readonly durationSeconds?: number;
  }
>;

export type ApplyActorDamageCommand = GameCommand<
  'APPLY_ACTOR_DAMAGE',
  {
    readonly actorId: string;
    readonly amount: number;
    readonly damageType?: DamageType;
    readonly isCriticalHit?: boolean;
    readonly causeKey: string;
  }
>;

export type HealActorCommand = GameCommand<
  'HEAL_ACTOR',
  {
    readonly actorId: string;
    readonly amount: number;
    readonly reasonKey: string;
  }
>;

export type RollActorDeathSaveCommand = GameCommand<
  'ROLL_ACTOR_DEATH_SAVE',
  {
    readonly actorId: string;
    readonly causeKey?: string;
  }
>;

export type EquipActorItemCommand = GameCommand<
  'EQUIP_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
    readonly slot: EquipmentSlot;
  }
>;

export type AttuneActorItemCommand = GameCommand<
  'ATTUNE_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
  }
>;

export type UnattuneActorItemCommand = GameCommand<
  'UNATTUNE_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
    readonly durationSeconds?: number;
  }
>;

export type UnlockActorRewardSpellCommand = GameCommand<
  'UNLOCK_ACTOR_REWARD_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type LearnActorSpellCommand = GameCommand<
  'LEARN_ACTOR_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type CastActorSpellCommand = GameCommand<
  'CAST_ACTOR_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
    readonly asRitual?: boolean;
    readonly variantId?: string;
    readonly repositionToBand?: CombatPosition;
    readonly spendMageConcentrationForManaDiscount?: number;
    readonly spendMageConcentrationForDcBoost?: number;
  }
>;

export type MoveActorPositionCommand = GameCommand<
  'MOVE_ACTOR_POSITION',
  {
    readonly actorId: string;
    readonly targetPosition: CombatPosition;
    readonly spendFullMainActionWhenSlowed?: boolean;
  }
>;

export type PerformActorRestCommand = GameCommand<
  'PERFORM_ACTOR_REST',
  {
    readonly actorId: string;
    readonly restKind: 'SHORT_REST' | 'TRANCE' | 'LONG_REST';
    readonly retrainWeaponMastery?: {
      readonly replaceTemplateId: string;
      readonly withTemplateId: string;
    };
  }
>;

export type StudyMageExternalSpellCommand = GameCommand<
  'STUDY_MAGE_EXTERNAL_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
    readonly hasScrollOrTomeSource?: boolean;
  }
>;

export type ApplyActorConditionCommand = GameCommand<
  'APPLY_ACTOR_CONDITION',
  {
    readonly actorId: string;
    readonly conditionId: string;
    readonly severity?: number;
    readonly durationSeconds?: number | null;
    readonly sourceKey: string;
  }
>;

function advanceActorConditionsOnTimeHook(ctx: TurnExecutionContext, deltaSeconds: number): void {
  const diceRng = ctx.getRng('dice');
  const currentTotalSeconds = ctx.getClock().totalSeconds;
  const previousTotalSeconds = currentTotalSeconds - deltaSeconds;
  const crossedMinutes =
    Math.floor(currentTotalSeconds / TIME_SECONDS.MINUTE) -
    Math.floor(previousTotalSeconds / TIME_SECONDS.MINUTE);

  for (let actor of ctx.listActors()) {
    if (actor.vitality.lifeState === 'DEAD') {
      continue;
    }

    const raceDef = getRaceDefinition(actor.raceId);
    const sheet = computeActorSheet(actor);

    // Out-of-combat Troll blood regeneration capped at outOfCombatRegenMaxHpPercent (50% maxHp)
    if (
      ctx.getCombatRound() === null &&
      crossedMinutes > 0 &&
      raceDef.outOfCombatRegenHpPerMinute > 0 &&
      actor.vitality.hpCurrent > 0 &&
      !actor.conditions.some((c) => c.conditionId === 'BURNED') &&
      currentTotalSeconds >= (actor.activeClassStates.suppressedRegenUntilSecond ?? 0)
    ) {
      const regenCap = Math.ceil((sheet.maxHp * raceDef.outOfCombatRegenMaxHpPercent) / 100);
      if (actor.vitality.hpCurrent < regenCap) {
        const potentialHeal = crossedMinutes * raceDef.outOfCombatRegenHpPerMinute;
        const allowedHeal = Math.min(potentialHeal, regenCap - actor.vitality.hpCurrent);
        if (allowedHeal > 0) {
          actor = healActor(actor, allowedHeal);
          ctx.setActor(actor);
        }
      }
    }

    if (actor.conditions.length === 0) {
      continue;
    }

    const updatedConditions: AppliedCondition[] = [];
    let mutated = false;

    for (const cond of actor.conditions) {
      const def = getConditionDefinition(cond.conditionId);
      if (def === undefined) {
        continue;
      }

      if (cond.remainingSeconds !== null) {
        const left = cond.remainingSeconds - deltaSeconds;
        if (left <= 0) {
          mutated = true;
          ctx.emitEvent({
            type: 'ACTOR_CONDITION_CHANGED',
            actorId: actor.id,
            conditionId: cond.conditionId,
            category: cond.category,
            change: 'EXPIRED',
            severity: 0,
          });
          continue;
        }
        mutated = true;
        updatedConditions.push({ ...cond, remainingSeconds: left });
        continue;
      }

      if (def.diseaseProgression !== undefined) {
        const prog = def.diseaseProgression;
        let totalElapsed = cond.elapsedDiseaseSeconds + deltaSeconds;
        let currentSeverity = cond.severity;
        let currentConsecutiveSaves = cond.consecutiveSaves;
        let cured = false;

        while (totalElapsed >= prog.intervalSeconds && !cured) {
          totalElapsed -= prog.intervalSeconds;
          mutated = true;

          const saveBonus = sheet.savingThrowModifiers[prog.saveAbility] + sheet.diseaseSaveBonus;
          const saveRoll = rollD20Check(diceRng, {
            category: 'SAVING_THROW',
            targetDcOrAc: prog.baseSaveDc + sheet.checkDcPenalty,
            modifiers: [{ sourceKey: `save.disease.${cond.conditionId}`, value: saveBonus }],
            disadvantageSources: sheet.disadvantageOnSaves ? 1 : 0,
          });

          ctx.emitEvent({
            type: 'DICE_CHECK_ROLLED',
            checkKey: `disease.save.${cond.conditionId}`,
            category: 'SAVING_THROW',
            result: saveRoll,
          });

          if (saveRoll.succeeded) {
            currentConsecutiveSaves += saveRoll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
            if (currentConsecutiveSaves >= prog.savesToCure) {
              cured = true;
              ctx.emitEvent({
                type: 'ACTOR_CONDITION_CHANGED',
                actorId: actor.id,
                conditionId: cond.conditionId,
                category: cond.category,
                change: 'REMOVED',
                severity: 0,
              });
            }
          } else {
            currentConsecutiveSaves = 0;
            const nextSev = Math.min(def.maxSeverity, currentSeverity + 1);
            if (nextSev > currentSeverity) {
              currentSeverity = nextSev;
              ctx.emitEvent({
                type: 'ACTOR_CONDITION_CHANGED',
                actorId: actor.id,
                conditionId: cond.conditionId,
                category: cond.category,
                change: 'WORSENED',
                severity: currentSeverity,
              });
            }
          }
        }

        if (!cured) {
          if (totalElapsed !== cond.elapsedDiseaseSeconds) {
            mutated = true;
          }
          updatedConditions.push({
            ...cond,
            severity: currentSeverity,
            elapsedDiseaseSeconds: totalElapsed,
            consecutiveSaves: currentConsecutiveSaves,
          });
        }
        continue;
      }

      updatedConditions.push(cond);
    }

    if (mutated) {
      ctx.setActor({
        ...actor,
        conditions: updatedConditions,
      });
    }
  }
}

export function registerActorCommands(registry: CommandRegistry): CommandRegistry {
  registry.registerTimeHook(advanceActorConditionsOnTimeHook);

  registry.register<CreateProtagonistCommand>('CREATE_PROTAGONIST', (ctx, cmd) => {
    const actor = createActor({
      id: cmd.payload.id,
      name: cmd.payload.name,
      kind: 'PROTAGONIST',
      raceId: cmd.payload.raceId,
      classId: cmd.payload.classId,
      baseAttributes: cmd.payload.baseAttributes,
      attributeMethod: cmd.payload.attributeMethod,
      ...(cmd.payload.subclassOrPactId !== undefined
        ? { subclassOrPactId: cmd.payload.subclassOrPactId }
        : {}),
      ...(cmd.payload.chosenRacialAttributes !== undefined
        ? { chosenRacialAttributes: cmd.payload.chosenRacialAttributes }
        : {}),
      ...(cmd.payload.extraSkillProficiencies !== undefined
        ? { extraSkillProficiencies: cmd.payload.extraSkillProficiencies }
        : {}),
      ...(cmd.payload.skillExpertise !== undefined
        ? { skillExpertise: cmd.payload.skillExpertise }
        : {}),
      ...(cmd.payload.weaponMasteries !== undefined
        ? { weaponMasteries: cmd.payload.weaponMasteries }
        : {}),
      ...(cmd.payload.initialInventory !== undefined
        ? { initialInventory: cmd.payload.initialInventory }
        : {}),
    });
    ctx.registerActor(actor, { asProtagonist: true });
  });

  registry.register<PerformActorCheckCommand>('PERFORM_ACTOR_CHECK', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    if (actor.vitality.lifeState === 'DEAD') {
      throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
    }

    const sheet = computeActorSheet(actor);
    const modifiers: RollModifier[] = [];

    if (cmd.payload.skillId !== undefined) {
      modifiers.push({
        sourceKey: `skill.${cmd.payload.skillId.toLowerCase()}`,
        value: sheet.skillModifiers[cmd.payload.skillId],
      });
    } else if (cmd.payload.abilityId !== undefined) {
      const modValue =
        cmd.payload.category === 'SAVING_THROW'
          ? sheet.savingThrowModifiers[cmd.payload.abilityId] +
            (cmd.payload.isMagicalMentalEffect === true ? sheet.mentalSaveBonus : 0)
          : sheet.abilityModifiers[cmd.payload.abilityId];
      modifiers.push({
        sourceKey: `ability.${cmd.payload.abilityId.toLowerCase()}`,
        value: modValue,
      });
    }

    if (cmd.payload.extraModifiers !== undefined) {
      modifiers.push(...cmd.payload.extraModifiers);
    }

    const gnomishMagicAdv =
      cmd.payload.category === 'SAVING_THROW' &&
      cmd.payload.isMagicalMentalEffect === true &&
      sheet.magicMentalSaveAdvantage &&
      cmd.payload.abilityId !== undefined &&
      ['INT', 'WIS', 'CHA'].includes(cmd.payload.abilityId);

    const conditionDisadvantage =
      (cmd.payload.category === 'ATTACK_ROLL' && sheet.disadvantageOnAttacks) ||
      (cmd.payload.category === 'SAVING_THROW' && sheet.disadvantageOnSaves) ||
      ((cmd.payload.category === 'SKILL_CHECK' ||
        cmd.payload.category === 'ABILITY_CHECK' ||
        cmd.payload.category === 'CONTEST') &&
        sheet.disadvantageOnChecks);

    const effectiveTarget =
      cmd.payload.category === 'ATTACK_ROLL'
        ? cmd.payload.baseDcOrAc
        : cmd.payload.baseDcOrAc + sheet.checkDcPenalty;

    let result = rollD20Check(ctx.getRng('dice'), {
      category: cmd.payload.category,
      targetDcOrAc: effectiveTarget,
      modifiers,
      advantageSources: (cmd.payload.advantageSources ?? 0) + (gnomishMagicAdv ? 1 : 0),
      disadvantageSources: (cmd.payload.disadvantageSources ?? 0) + (conditionDisadvantage ? 1 : 0),
    });

    if (
      cmd.payload.skillId !== undefined &&
      actor.skillProficiencies.includes(cmd.payload.skillId) &&
      sheet.progression.hasReliableTalent &&
      result.naturalRoll >= 2 &&
      result.naturalRoll < 10
    ) {
      const elevatedTotal = 10 + result.modifiersTotal;
      const evaluated = evaluateD20Outcome(10, elevatedTotal, effectiveTarget);
      result = {
        ...result,
        naturalRoll: 10,
        total: elevatedTotal,
        outcome: evaluated.outcome,
        succeeded: evaluated.succeeded,
      };
    }

    if (
      cmd.payload.category === 'ATTACK_ROLL' &&
      result.naturalRoll >= sheet.progression.criticalHitMinNaturalRoll &&
      result.naturalRoll < 20
    ) {
      result = {
        ...result,
        outcome: 'CRITICAL_SUCCESS',
        succeeded: true,
      };
    }

    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: cmd.payload.checkKey,
      category: cmd.payload.category,
      result,
    });

    if (cmd.payload.durationSeconds !== undefined && cmd.payload.durationSeconds > 0) {
      ctx.advanceTime(cmd.payload.durationSeconds, `actor_check:${cmd.payload.checkKey}`);
    }
  });

  registry.register<ApplyActorDamageCommand>('APPLY_ACTOR_DAMAGE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    if (actor.vitality.lifeState === 'DEAD') {
      throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
    }

    const outcome = applyDamageToActor(actor, cmd.payload.amount, {
      ...(cmd.payload.damageType !== undefined ? { damageType: cmd.payload.damageType } : {}),
      ...(cmd.payload.isCriticalHit !== undefined
        ? { isCriticalHit: cmd.payload.isCriticalHit }
        : {}),
      causeKey: cmd.payload.causeKey,
      currentClockSeconds: ctx.getClock().totalSeconds,
    });
    ctx.setActor(outcome.actor);

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: outcome.actor.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: outcome.actor.vitality.lifeState,
      deathSaveSuccesses: outcome.actor.vitality.deathSaves.successes,
      deathSaveFailures: outcome.actor.vitality.deathSaves.failures,
      reasonKey: cmd.payload.causeKey,
    });

    if (outcome.enteredAgony) {
      ctx.emitEvent({
        type: 'ACTOR_CONDITION_CHANGED',
        actorId: actor.id,
        conditionId: 'AGONY',
        category: 'PHYSICAL',
        change: 'APPLIED',
        severity: 1,
      });
    }

    if (outcome.diedPermanently) {
      ctx.emitEvent({
        type: 'ACTOR_DIED_PERMANENTLY',
        actorId: actor.id,
        isProtagonist: ctx.getProtagonistId() === actor.id,
        causeOfDeathKey: cmd.payload.causeKey,
      });
    }
  });

  registry.register<HealActorCommand>('HEAL_ACTOR', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const healed = healActor(actor, cmd.payload.amount);
    ctx.setActor(healed);

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: healed.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: healed.vitality.lifeState,
      deathSaveSuccesses: 0,
      deathSaveFailures: 0,
      reasonKey: cmd.payload.reasonKey,
    });
  });

  registry.register<RollActorDeathSaveCommand>('ROLL_ACTOR_DEATH_SAVE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const resolution = rollActorDeathSave(
      ctx.getRng('dice'),
      actor,
      cmd.payload.causeKey !== undefined ? { causeKey: cmd.payload.causeKey } : undefined,
    );
    ctx.setActor(resolution.actor);

    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `death_save:${actor.id}`,
      category: 'DEATH_SAVE',
      result: resolution.roll,
    });

    ctx.emitEvent({
      type: 'ACTOR_VITALITY_CHANGED',
      actorId: actor.id,
      previousHp: actor.vitality.hpCurrent,
      currentHp: resolution.actor.vitality.hpCurrent,
      previousLifeState: actor.vitality.lifeState,
      currentLifeState: resolution.actor.vitality.lifeState,
      deathSaveSuccesses: resolution.actor.vitality.deathSaves.successes,
      deathSaveFailures: resolution.actor.vitality.deathSaves.failures,
      reasonKey: 'vitality.death_save',
    });

    if (resolution.diedPermanently) {
      ctx.emitEvent({
        type: 'ACTOR_DIED_PERMANENTLY',
        actorId: actor.id,
        isProtagonist: ctx.getProtagonistId() === actor.id,
        causeOfDeathKey: resolution.actor.vitality.causeOfDeathKey ?? 'death.succumbed_to_wounds',
      });
    }
  });

  registry.register<EquipActorItemCommand>('EQUIP_ACTOR_ITEM', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const item = actor.inventory.find((i) => i.instanceId === cmd.payload.instanceId);
    if (item === undefined) {
      throw new CommandRejectedError(
        'ITEM_NOT_FOUND',
        `error.inventory.missing:${cmd.payload.instanceId}`,
      );
    }
    if (!canEquipInSlot(item, cmd.payload.slot)) {
      throw new CommandRejectedError(
        'INVALID_EQUIPMENT_SLOT',
        `error.inventory.invalid_slot:${cmd.payload.slot}`,
      );
    }

    ctx.setActor({
      ...actor,
      equipment: {
        ...actor.equipment,
        [cmd.payload.slot]: item.instanceId,
      },
    });
  });

  registry.register<AttuneActorItemCommand>('ATTUNE_ACTOR_ITEM', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.attunement.cannot_attune_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const attuned = attuneActorToItem(actor, cmd.payload.instanceId);
    ctx.setActor(attuned);
    ctx.advanceTime(TIME_SECONDS.ATTUNEMENT, `attunement:${cmd.payload.instanceId}`);
  });

  registry.register<UnattuneActorItemCommand>('UNATTUNE_ACTOR_ITEM', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.attunement.cannot_unattune_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const unattuned = unattuneActorFromItem(actor, cmd.payload.instanceId);
    ctx.setActor(unattuned);
    const elapsed = cmd.payload.durationSeconds ?? TIME_SECONDS.ATTUNEMENT;
    if (elapsed > 0) {
      ctx.advanceTime(elapsed, `unattunement:${cmd.payload.instanceId}`);
    }
  });

  registry.register<UnlockActorRewardSpellCommand>('UNLOCK_ACTOR_REWARD_SPELL', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(unlockRewardSpellForActor(actor, cmd.payload.spellId));
  });

  registry.register<LearnActorSpellCommand>('LEARN_ACTOR_SPELL', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(learnSpellForActor(actor, cmd.payload.spellId));
  });

  registry.register<CastActorSpellCommand>('CAST_ACTOR_SPELL', (ctx, cmd) => {
    if (cmd.payload.asRitual === true && ctx.getCombatRound() !== null) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.spell.cannot_cast_ritual_in_combat',
      );
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const sheet = computeActorSheet(actor);
    const outcome = resolveActorSpellCast(actor, cmd.payload.spellId, {
      ...(cmd.payload.asRitual !== undefined ? { asRitual: cmd.payload.asRitual } : {}),
      ...(cmd.payload.variantId !== undefined ? { variantId: cmd.payload.variantId } : {}),
      ...(cmd.payload.repositionToBand !== undefined
        ? { repositionToBand: cmd.payload.repositionToBand }
        : {}),
      ...(cmd.payload.spendMageConcentrationForManaDiscount !== undefined
        ? {
            spendMageConcentrationForManaDiscount:
              cmd.payload.spendMageConcentrationForManaDiscount,
          }
        : {}),
      ...(cmd.payload.spendMageConcentrationForDcBoost !== undefined
        ? { spendMageConcentrationForDcBoost: cmd.payload.spendMageConcentrationForDcBoost }
        : {}),
      blockedActionTags: sheet.blockedActionTags,
    });
    ctx.setActor(outcome.actor);
    if (ctx.getCombatRound() === null && outcome.durationSeconds > 0) {
      ctx.advanceTime(outcome.durationSeconds, `cast_spell:${cmd.payload.spellId}`);
    }
  });

  registry.register<MoveActorPositionCommand>('MOVE_ACTOR_POSITION', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const moved = moveActorCombatPosition(actor, cmd.payload.targetPosition, {
      ...(cmd.payload.spendFullMainActionWhenSlowed !== undefined
        ? { spendFullMainActionWhenSlowed: cmd.payload.spendFullMainActionWhenSlowed }
        : {}),
    });
    ctx.setActor(moved);
  });

  registry.register<PerformActorRestCommand>('PERFORM_ACTOR_REST', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.rest.cannot_rest_in_combat');
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const rested = performActorRest(
      actor,
      cmd.payload.restKind,
      cmd.payload.retrainWeaponMastery !== undefined
        ? { retrainWeaponMastery: cmd.payload.retrainWeaponMastery }
        : undefined,
    );
    ctx.setActor(rested);
    const restSeconds =
      cmd.payload.restKind === 'SHORT_REST'
        ? TIME_SECONDS.SHORT_REST
        : cmd.payload.restKind === 'TRANCE'
          ? TIME_SECONDS.TRANCE
          : TIME_SECONDS.LONG_REST;
    ctx.advanceTime(restSeconds, `rest:${cmd.payload.restKind.toLowerCase()}`);
  });

  registry.register<StudyMageExternalSpellCommand>('STUDY_MAGE_EXTERNAL_SPELL', (ctx, cmd) => {
    if (ctx.getCombatRound() !== null) {
      throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.spell.cannot_study_in_combat');
    }
    const actor = ctx.getActor(cmd.payload.actorId);
    const sheet = computeActorSheet(actor);
    const res = studyExternalSpellForMage(ctx.getRng('dice'), actor, cmd.payload.spellId, {
      ...(cmd.payload.hasScrollOrTomeSource !== undefined
        ? { hasScrollOrTomeSource: cmd.payload.hasScrollOrTomeSource }
        : {}),
      effectiveIntScore: sheet.effectiveAttributes.INT,
    });
    ctx.setActor(res.actor);
    ctx.emitEvent({
      type: 'DICE_CHECK_ROLLED',
      checkKey: `study_spell:${cmd.payload.spellId}`,
      category: 'SKILL_CHECK',
      result: res.checkResult,
    });
    ctx.advanceTime(res.studyDurationSeconds, `study_spell:${cmd.payload.spellId}`);
  });

  registry.register<ApplyActorConditionCommand>('APPLY_ACTOR_CONDITION', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    let applied: AppliedCondition;
    try {
      applied = createAppliedCondition({
        conditionId: cmd.payload.conditionId,
        sourceKey: cmd.payload.sourceKey,
        ...(cmd.payload.severity !== undefined ? { severity: cmd.payload.severity } : {}),
        ...(cmd.payload.durationSeconds !== undefined
          ? { durationSeconds: cmd.payload.durationSeconds }
          : {}),
      });
    } catch (err: unknown) {
      if (err instanceof RangeError) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.condition.invalid');
      }
      throw err;
    }

    const nextConditions = upsertConditionList(actor.conditions, applied);
    ctx.setActor({
      ...actor,
      conditions: nextConditions,
    });

    ctx.emitEvent({
      type: 'ACTOR_CONDITION_CHANGED',
      actorId: actor.id,
      conditionId: applied.conditionId,
      category: applied.category,
      change: 'APPLIED',
      severity: applied.severity,
    });
  });

  return registry;
}
