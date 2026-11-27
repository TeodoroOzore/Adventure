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
  type CommandRegistry,
  CommandRejectedError,
  type D20CheckResult,
  type EquipmentSlot,
  type GameCommand,
  type InventoryItem,
  type RaceId,
  type RngCursor,
  type RollModifier,
  SKILL_IDS,
  type SkillId,
  type TurnExecutionContext,
} from '../../core/index.js';
import { getRaceDefinition } from '../ancestries/index.js';
import {
  SKILL_GOVERNING_ABILITY,
  calculateProficiencyBonus,
  validateBaseAttributes,
} from '../attributes/index.js';
import { getClassDefinition } from '../classes/index.js';
import { createAppliedCondition, getConditionDefinition } from '../conditions/index.js';
import { calculateAbilityModifier, rollD20Check } from '../dice/index.js';
import {
  calculateMaxCarryLoad,
  calculateTotalInventoryLoad,
  canEquipInSlot,
  computeArmorClass,
  createEmptyEquipment,
  isWearingNonProficientEquipment,
} from '../inventory/index.js';

export const DEATH_SAVE_TARGET_DC = 10 as const;

export interface CreateActorInput {
  readonly id: string;
  readonly name: string;
  readonly kind?: ActorKind;
  readonly ownerActorId?: string | null;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly level?: number;
  readonly baseAttributes: AbilityScores;
  readonly attributeMethod: AttributeGenerationMethod;
  readonly extraSkillProficiencies?: readonly SkillId[];
  readonly initialInventory?: readonly InventoryItem[];
}

export interface ComputedActorSheet {
  readonly actorId: string;
  readonly effectiveAttributes: AbilityScores;
  readonly abilityModifiers: Readonly<Record<AbilityId, number>>;
  readonly proficiencyBonus: number;
  readonly maxHp: number;
  readonly armorClass: number;
  readonly initiativeModifier: number;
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
  readonly checkDcPenalty: number;
  readonly disadvantageOnChecks: boolean;
  readonly disadvantageOnAttacks: boolean;
  readonly disadvantageOnSaves: boolean;
  readonly blockedActionTags: readonly string[];
  readonly supportsTranceRest: boolean;
  readonly maxActiveSummons: number;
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

  const mergedSkills = new Set<SkillId>([
    ...raceDef.bonusSkillProficiencies,
    ...classDef.defaultSkillProficiencies,
    ...(input.extraSkillProficiencies ?? []),
  ]);

  const effectiveCon = Math.min(30, input.baseAttributes.CON + (raceDef.abilityBonuses.CON ?? 0));
  const conMod = calculateAbilityModifier(effectiveCon);
  const avgPerExtraLevel = Math.floor(classDef.hitDie / 2) + 1;
  const levelOneHp = Math.max(1, classDef.hitDie + conMod + raceDef.hpPerLevelBonus);
  const extraLevelsHp =
    (level - 1) * Math.max(1, avgPerExtraLevel + conMod + raceDef.hpPerLevelBonus);
  const hpBaseMax = Math.max(1, levelOneHp + extraLevelsHp);

  return {
    id,
    name,
    kind: input.kind ?? 'PROTAGONIST',
    ownerActorId: input.ownerActorId ?? null,
    raceCategory: raceDef.category,
    raceId: input.raceId,
    classId: input.classId,
    level,
    baseAttributes: { ...input.baseAttributes },
    attributeMethod: input.attributeMethod,
    skillProficiencies: [...mergedSkills],
    savingThrowProficiencies: [...classDef.savingThrowProficiencies],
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

/**
 * Pure declarative stat-modifier pipeline (Plan 2):
 * Base Attributes -> Race -> Class -> Equipment -> Active & Derived Conditions.
 */
export function computeActorSheet(actor: ActorState): ComputedActorSheet {
  const raceDef = getRaceDefinition(actor.raceId);
  const classDef = getClassDefinition(actor.classId);
  const proficiencyBonus = calculateProficiencyBonus(actor.level);

  // Build active conditions list, ensuring AGONY is present if lifeState === 'AGONY'
  const workingConditions: AppliedCondition[] = [...actor.conditions];
  if (
    actor.vitality.lifeState === 'AGONY' &&
    !workingConditions.some((c) => c.conditionId === 'AGONY')
  ) {
    workingConditions.push(
      createAppliedCondition({ conditionId: 'AGONY', severity: 1, sourceKey: 'vitality.zero_hp' }),
    );
  }

  // First pass: calculate strength & carry capacity before checking overload
  let preEncumbranceStr = actor.baseAttributes.STR + (raceDef.abilityBonuses.STR ?? 0);
  let carryModFromConditions = 0;
  for (const cond of workingConditions) {
    const def = getConditionDefinition(cond.conditionId);
    if (def !== undefined) {
      preEncumbranceStr += (def.abilityModifiersPerSeverity.STR ?? 0) * cond.severity;
      carryModFromConditions += def.carryCapacityModifierPerSeverity * cond.severity;
    }
  }
  preEncumbranceStr = Math.max(1, Math.min(30, preEncumbranceStr));

  const totalLoad = calculateTotalInventoryLoad(actor.inventory);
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

  // Aggregate condition modifiers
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
  let disadvantageOnAttacks = false;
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

  const effectiveAttributes = {} as Record<AbilityId, number>;
  const abilityModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const raw =
      actor.baseAttributes[ability] +
      (raceDef.abilityBonuses[ability] ?? 0) +
      condAbilityMods[ability];
    const clamped = Math.max(1, Math.min(30, raw));
    effectiveAttributes[ability] = clamped;
    abilityModifiers[ability] = calculateAbilityModifier(clamped);
  }

  const maxHp = Math.max(1, actor.vitality.hpBaseMax + conditionMaxHpMod);

  const armorClass = computeArmorClass({
    effectiveAttributes,
    inventory: actor.inventory,
    equipment: actor.equipment,
    unarmoredFormula: classDef.unarmoredDefense,
    naturalBaseAc: raceDef.naturalBaseAc,
    conditionAcModifier: conditionAcMod,
  });

  const skillModifiers = {} as Record<SkillId, number>;
  for (const skill of SKILL_IDS) {
    const governing = SKILL_GOVERNING_ABILITY[skill];
    const isProficient = actor.skillProficiencies.includes(skill);
    skillModifiers[skill] = abilityModifiers[governing] + (isProficient ? proficiencyBonus : 0);
  }

  const savingThrowModifiers = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) {
    const isProficient = actor.savingThrowProficiencies.includes(ability);
    savingThrowModifiers[ability] =
      abilityModifiers[ability] + (isProficient ? proficiencyBonus : 0);
  }

  return {
    actorId: actor.id,
    effectiveAttributes,
    abilityModifiers,
    proficiencyBonus,
    maxHp,
    armorClass,
    initiativeModifier: abilityModifiers.DEX + raceDef.initiativeBonus,
    totalLoad,
    maxCarryLoad,
    isOverloaded,
    isWearingNonProficientArmor,
    effectiveConditions: workingConditions,
    skillModifiers,
    savingThrowModifiers,
    diseaseSaveBonus: raceDef.diseaseSaveBonus,
    poisonSaveBonus: raceDef.poisonSaveBonus,
    mentalSaveBonus: raceDef.mentalSaveBonus,
    checkDcPenalty,
    disadvantageOnChecks,
    disadvantageOnAttacks,
    disadvantageOnSaves,
    blockedActionTags: [...blockedTagsSet],
    supportsTranceRest: raceDef.supportsTranceRest || classDef.supportsSpiritTrance,
    maxActiveSummons: classDef.maxActiveSummonsBase,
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
  readonly enteredAgony: boolean;
  readonly diedPermanently: boolean;
}

/**
 * Applies damage respecting the non-negotiable project rule:
 * Dropping from >0 HP to 0 HP NEVER kills instantly; the actor enters AGONY
 * and faces Death Saving Throws before permanent death can occur.
 */
export function applyDamageToActor(
  actor: ActorState,
  rawDamage: number,
  options?: { readonly isCriticalHit?: boolean; readonly causeKey?: string },
): DamageOutcome {
  if (!Number.isSafeInteger(rawDamage) || rawDamage < 0) {
    throw new RangeError(`Damage must be a non-negative integer, got ${rawDamage}.`);
  }
  if (actor.vitality.lifeState === 'DEAD' || rawDamage === 0) {
    return { actor, enteredAgony: false, diedPermanently: false };
  }

  const causeKey = options?.causeKey ?? 'damage.unknown';
  const isCriticalHit = options?.isCriticalHit ?? false;

  if (actor.vitality.hpCurrent > 0) {
    const absorbedByTemp = Math.min(actor.vitality.tempHp, rawDamage);
    const nextTempHp = actor.vitality.tempHp - absorbedByTemp;
    const remainingDamage = rawDamage - absorbedByTemp;
    const nextHp = Math.max(0, actor.vitality.hpCurrent - remainingDamage);

    if (nextHp === 0) {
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
          conditions: nextConditions,
          vitality: {
            ...actor.vitality,
            hpCurrent: 0,
            tempHp: 0,
            lifeState: 'AGONY',
            deathSaves: { successes: 0, failures: 0 },
          },
        },
        enteredAgony: true,
        diedPermanently: false,
      };
    }

    return {
      actor: {
        ...actor,
        vitality: {
          ...actor.vitality,
          hpCurrent: nextHp,
          tempHp: nextTempHp,
        },
      },
      enteredAgony: false,
      diedPermanently: false,
    };
  }

  // Actor is already at 0 HP (AGONY or STABILIZED): damage adds death save failure(s)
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

// Commands for Actor creation, checks (including Agony penalties), combat damage, inventory, and conditions

export type CreateProtagonistCommand = GameCommand<
  'CREATE_PROTAGONIST',
  {
    readonly id: string;
    readonly name: string;
    readonly raceId: RaceId;
    readonly classId: ClassId;
    readonly baseAttributes: AbilityScores;
    readonly attributeMethod: AttributeGenerationMethod;
    readonly extraSkillProficiencies?: readonly SkillId[];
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

  for (const actor of ctx.listActors()) {
    if (actor.vitality.lifeState === 'DEAD' || actor.conditions.length === 0) {
      continue;
    }

    const sheet = computeActorSheet(actor);
    const updatedConditions: AppliedCondition[] = [];
    let mutated = false;

    for (const cond of actor.conditions) {
      const def = getConditionDefinition(cond.conditionId);
      if (def === undefined) {
        continue;
      }

      // 1. Timed condition countdown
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

      // 2. Disease progression checks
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
      ...(cmd.payload.extraSkillProficiencies !== undefined
        ? { extraSkillProficiencies: cmd.payload.extraSkillProficiencies }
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
          ? sheet.savingThrowModifiers[cmd.payload.abilityId]
          : sheet.abilityModifiers[cmd.payload.abilityId];
      modifiers.push({
        sourceKey: `ability.${cmd.payload.abilityId.toLowerCase()}`,
        value: modValue,
      });
    }

    if (cmd.payload.extraModifiers !== undefined) {
      modifiers.push(...cmd.payload.extraModifiers);
    }

    const conditionDisadvantage =
      (cmd.payload.category === 'ATTACK_ROLL' && sheet.disadvantageOnAttacks) ||
      (cmd.payload.category === 'SAVING_THROW' && sheet.disadvantageOnSaves) ||
      ((cmd.payload.category === 'SKILL_CHECK' ||
        cmd.payload.category === 'ABILITY_CHECK' ||
        cmd.payload.category === 'CONTEST') &&
        sheet.disadvantageOnChecks);

    // Agony and active physical/mental states increase target DC for actions attempted by the actor
    const effectiveTarget =
      cmd.payload.category === 'ATTACK_ROLL'
        ? cmd.payload.baseDcOrAc
        : cmd.payload.baseDcOrAc + sheet.checkDcPenalty;

    const result = rollD20Check(ctx.getRng('dice'), {
      category: cmd.payload.category,
      targetDcOrAc: effectiveTarget,
      modifiers,
      advantageSources: cmd.payload.advantageSources ?? 0,
      disadvantageSources: (cmd.payload.disadvantageSources ?? 0) + (conditionDisadvantage ? 1 : 0),
    });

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
      ...(cmd.payload.isCriticalHit !== undefined
        ? { isCriticalHit: cmd.payload.isCriticalHit }
        : {}),
      causeKey: cmd.payload.causeKey,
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
