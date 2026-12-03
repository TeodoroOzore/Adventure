import type { AbilityId, AbilityScores } from '../../core/contracts/abilities-and-skills.js';
import type { ActorKind } from '../../core/contracts/actor-state.js';
import type { ClassId, RaceId } from '../../core/contracts/ancestries-and-classes.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { getRaceCategoryDefinition, getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { getClassDefinition } from '../classes/class-registry.js';
import { isWeaponProficientForClass } from '../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { calculateAbilityModifier } from '../dice/d20-resolution.js';
import { BASE_ITEM_TEMPLATES, instantiateItemTemplate } from '../inventory/item-catalog.js';
import { FEAT_CATALOG } from '../progression/level-and-feats.js';

export function resolveCapstoneAttributeBonuses(
  classId: ClassId,
  level: number,
  preCapstoneAttrs: Record<AbilityId, number>,
): Record<AbilityId, number> {
  const bonuses: Record<AbilityId, number> = {
    STR: 0,
    DEX: 0,
    CON: 0,
    INT: 0,
    WIS: 0,
    CHA: 0,
  };
  if (level < 20) {
    return bonuses;
  }
  switch (classId) {
    case 'BARBARIAN':
      bonuses.STR = 4;
      bonuses.CON = 4;
      break;
    case 'MONK':
      bonuses.DEX = 2;
      bonuses.WIS = 2;
      break;
    case 'ROGUE':
      bonuses.DEX = 2;
      break;
    case 'WARRIOR':
      if (preCapstoneAttrs.DEX > preCapstoneAttrs.STR) {
        bonuses.DEX = 2;
      } else {
        bonuses.STR = 2;
      }
      break;
    case 'MAGE':
    case 'SUMMONER':
      bonuses.INT = 2;
      break;
    case 'PRIEST':
    case 'DRUID':
      bonuses.WIS = 2;
      break;
    case 'SORCERER':
    case 'WARLOCK':
      bonuses.CHA = 2;
      break;
    case 'PALADIN':
      if (preCapstoneAttrs.DEX > preCapstoneAttrs.STR) {
        bonuses.DEX = 2;
      } else {
        bonuses.STR = 2;
      }
      bonuses.CHA = 2;
      break;
    case 'RANGER':
      if (preCapstoneAttrs.STR > preCapstoneAttrs.DEX) {
        bonuses.STR = 2;
      } else {
        bonuses.DEX = 2;
      }
      bonuses.WIS = 2;
      break;
    case 'SHAMAN':
      bonuses.WIS = 2;
      bonuses.CON = 2;
      break;
    case 'BARD':
      bonuses.CHA = 2;
      bonuses.DEX = 2;
      break;
    default:
      break;
  }
  return bonuses;
}

export function resolveValidatedRacialChoices(
  raceId: RaceId,
  classId: ClassId,
  explicitChoices?: readonly AbilityId[],
  baseAttributes?: AbilityScores,
): readonly AbilityId[] {
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const classDef = getClassDefinition(classId);

  const totalFreeChoices =
    categoryDef.freeAttributeChoicesCount + raceDef.extraFreeAttributeChoicesCount;

  if (totalFreeChoices > 0) {
    if (explicitChoices === undefined) {
      const defaults: AbilityId[] =
        classId === 'WARRIOR' &&
        baseAttributes !== undefined &&
        baseAttributes.DEX > baseAttributes.STR
          ? ['DEX', 'CON']
          : [...classDef.primaryAbilities];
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

export function computeHpMaxForLevel(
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

  const classHpPerLevelBonus = classId === 'SORCERER' ? 1 : 0;
  const perLevelBonus = conMod + raceDef.hpPerLevelBonus + featHpPerLevel + classHpPerLevelBonus;
  const avgPerExtraLevel = Math.floor(classDef.hitDie / 2) + 1;
  const levelOneHp = Math.max(1, classDef.hitDie + perLevelBonus);
  const extraLevelsHp = (level - 1) * Math.max(1, avgPerExtraLevel + perLevelBonus);
  return Math.max(1, levelOneHp + extraLevelsHp);
}

export function resolveValidatedWeaponMasteries(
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
