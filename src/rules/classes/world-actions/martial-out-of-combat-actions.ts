import type {
  ActorState,
  BarbarianWarPaintPatternId,
} from '../../../core/contracts/actor-state.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../core/time/world-clock.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { clampPoolToAvailable } from '../dual-resource-pools.js';
import {
  type ClassWorldActionDefinition,
  type ClassWorldActionExecutionOptions,
  type ClassWorldActionOutcome,
  WAR_PAINT_PIGMENT_TEMPLATE_IDS,
  WAR_PAINT_PIGMENT_TO_ELEMENT,
  addTemplateToInventory,
  consumeTemplateFromInventory,
  countTemplateInInventory,
  inflictActionCondition,
  reduceConditionSeverity,
  rollWorldActionCheck,
  spendActionResourcesAndMaterials,
} from './class-world-action-types.js';

const M = TIME_SECONDS.MINUTE;
const H = TIME_SECONDS.HOUR;

export const MARTIAL_OUT_OF_COMBAT_ACTIONS: readonly ClassWorldActionDefinition[] = [
  // === WARRIOR ===
  {
    id: 'WARRIOR_PREPARE_BATTLE',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_prepare_battle.name',
    descriptionKey: 'class_action.warrior_prepare_battle.desc',
    durationSeconds: 30 * M,
    checkAbilityId: 'CON',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1 },
  },
  {
    id: 'WARRIOR_SHARPEN_WEAPONS',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_sharpen_weapons.name',
    descriptionKey: 'class_action.warrior_sharpen_weapons.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ATHLETICS',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['ARMORER_TOOLS'],
      requiresEquippedWeapon: true,
    },
  },
  {
    id: 'WARRIOR_APPLY_BLADE_OIL',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_apply_blade_oil.name',
    descriptionKey: 'class_action.warrior_apply_blade_oil.desc',
    durationSeconds: 10 * M,
    checkSkillId: 'ATHLETICS',
    baseDc: 11,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      consumedItems: [{ templateId: 'ELEMENTAL_BLADE_OIL', quantity: 1 }],
      requiresEquippedWeapon: true,
    },
  },
  {
    id: 'WARRIOR_FORCE_BREACH',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_force_breach.name',
    descriptionKey: 'class_action.warrior_force_breach.desc',
    durationSeconds: M,
    checkSkillId: 'ATHLETICS',
    baseDc: 14,
    noiseLevel: 'LOUD_ALERT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 2,
    },
  },
  {
    id: 'WARRIOR_MASTER_HONE',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_master_hone.name',
    descriptionKey: 'class_action.warrior_master_hone.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ATHLETICS',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 3,
      requiredTemplateIds: ['ARMORER_TOOLS', 'WHETSTONE'],
      requiresEquippedWeapon: true,
    },
  },
  {
    id: 'WARRIOR_TEMPER_ARMOR',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_temper_armor.name',
    descriptionKey: 'class_action.warrior_temper_armor.desc',
    durationSeconds: 45 * M,
    checkSkillId: 'ATHLETICS',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 3,
      requiredTemplateIds: ['ARMORER_TOOLS'],
      consumedItems: [{ templateId: 'SCRAP_METAL', quantity: 1 }],
      requiresEquippedArmorOrShield: true,
    },
  },
  {
    id: 'WARRIOR_TACTICAL_PLANNING',
    classId: 'WARRIOR',
    nameKey: 'class_action.warrior_tactical_planning.name',
    descriptionKey: 'class_action.warrior_tactical_planning.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'HISTORY',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      requiredTemplateIds: ['TACTICAL_MAP'],
    },
  },

  // === ROGUE ===
  {
    id: 'ROGUE_ESCAPE_ROUTES',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_escape_routes.name',
    descriptionKey: 'class_action.rogue_escape_routes.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'PERCEPTION',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'ROGUE_UNDERWORLD_ESPIONAGE',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_underworld_espionage.name',
    descriptionKey: 'class_action.rogue_underworld_espionage.desc',
    durationSeconds: H,
    checkSkillId: 'INVESTIGATION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'ROGUE_PICK_LOCK',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_pick_lock.name',
    descriptionKey: 'class_action.rogue_pick_lock.desc',
    durationSeconds: 5 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      requiredTemplateIds: ['THIEVES_TOOLS'],
    },
  },
  {
    id: 'ROGUE_ENTER_STEALTH',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_enter_stealth.name',
    descriptionKey: 'class_action.rogue_enter_stealth.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'STEALTH',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['HEAVY'],
    },
  },
  {
    id: 'ROGUE_DISGUISE',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_disguise.name',
    descriptionKey: 'class_action.rogue_disguise.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'DECEPTION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      primaryResourceCost: 1,
      requiredTemplateIds: ['DISGUISE_KIT'],
    },
  },
  {
    id: 'ROGUE_PREPARE_CALTROPS',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_prepare_caltrops.name',
    descriptionKey: 'class_action.rogue_prepare_caltrops.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      primaryResourceCost: 1,
      requiredTemplateIds: ['THIEVES_TOOLS'],
      consumedItems: [{ templateId: 'SCRAP_METAL', quantity: 1 }],
    },
  },
  {
    id: 'ROGUE_PREPARE_POISON',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_prepare_poison.name',
    descriptionKey: 'class_action.rogue_prepare_poison.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiredTemplateIds: ['ALCHEMIST_POISON_KIT'],
      consumedItems: [{ templateId: 'ALCHEMICAL_REAGENTS', quantity: 1 }],
    },
  },
  {
    id: 'ROGUE_PREPARE_SMOKE_BOMB',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_prepare_smoke_bomb.name',
    descriptionKey: 'class_action.rogue_prepare_smoke_bomb.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiredTemplateIds: ['ALCHEMIST_POISON_KIT'],
      consumedItems: [{ templateId: 'ALCHEMICAL_REAGENTS', quantity: 1 }],
    },
  },
  {
    id: 'ROGUE_HIDDEN_POCKETS',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_hidden_pockets.name',
    descriptionKey: 'class_action.rogue_hidden_pockets.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiredTemplateIds: ['THIEVES_TOOLS'],
      forbiddenArmorWeightClasses: ['MEDIUM', 'HEAVY'],
    },
  },
  {
    id: 'ROGUE_FORGE_DOCUMENTS',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_forge_documents.name',
    descriptionKey: 'class_action.rogue_forge_documents.desc',
    durationSeconds: H,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 4,
      primaryResourceCost: 1,
      requiredTemplateIds: ['FORGERY_KIT'],
    },
  },
  {
    id: 'ROGUE_WAX_KEY',
    classId: 'ROGUE',
    nameKey: 'class_action.rogue_wax_key.name',
    descriptionKey: 'class_action.rogue_wax_key.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'SLEIGHT_OF_HAND',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 5,
      primaryResourceCost: 1,
      requiredTemplateIds: ['THIEVES_TOOLS'],
      consumedItems: [{ templateId: 'WAX_IMPRESSION_KIT', quantity: 1 }],
    },
  },

  // === MONK ===
  {
    id: 'MONK_MEDITATE_KI',
    classId: 'MONK',
    nameKey: 'class_action.monk_meditate_ki.name',
    descriptionKey: 'class_action.monk_meditate_ki.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 4,
      requiresMonkDiscipline: true,
      maxUsesPerRestCycle: 1,
    },
  },
  {
    id: 'MONK_VERTICAL_TRAVERSE',
    classId: 'MONK',
    nameKey: 'class_action.monk_vertical_traverse.name',
    descriptionKey: 'class_action.monk_vertical_traverse.desc',
    durationSeconds: M,
    checkSkillId: 'ACROBATICS',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      requiresMonkDiscipline: true,
    },
  },
  {
    id: 'MONK_SENSE_AURAS',
    classId: 'MONK',
    nameKey: 'class_action.monk_sense_auras.name',
    descriptionKey: 'class_action.monk_sense_auras.desc',
    durationSeconds: 10 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      secondaryResourceCost: 1,
      requiresMonkDiscipline: true,
    },
  },
  {
    id: 'MONK_PROJECT_KI_ENERGY',
    classId: 'MONK',
    nameKey: 'class_action.monk_project_ki_energy.name',
    descriptionKey: 'class_action.monk_project_ki_energy.desc',
    durationSeconds: M,
    checkSkillId: 'ACROBATICS',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 5,
      secondaryResourceCost: 1,
      requiresMonkDiscipline: true,
    },
  },
  {
    id: 'MONK_PURIFY_BODY',
    classId: 'MONK',
    nameKey: 'class_action.monk_purify_body.name',
    descriptionKey: 'class_action.monk_purify_body.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'MEDICINE',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 7,
      secondaryResourceCost: 2,
      requiresMonkDiscipline: true,
    },
  },

  // === BARBARIAN ===
  {
    id: 'BARBARIAN_WAR_PAINT_TRIBAL',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_war_paint_tribal.name',
    descriptionKey: 'class_action.barbarian_war_paint_tribal.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'NATURE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      requiresWarPaintPigment: true,
    },
  },
  {
    id: 'BARBARIAN_HUNT_PREY',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_hunt_prey.name',
    descriptionKey: 'class_action.barbarian_hunt_prey.desc',
    durationSeconds: H,
    checkSkillId: 'SURVIVAL',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'BARBARIAN_SMASH_OBSTACLE',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_smash_obstacle.name',
    descriptionKey: 'class_action.barbarian_smash_obstacle.desc',
    durationSeconds: M,
    checkSkillId: 'ATHLETICS',
    baseDc: 14,
    noiseLevel: 'LOUD_ALERT',
    requirements: { minLevel: 1, primaryResourceCost: 2 },
  },
  {
    id: 'BARBARIAN_WAR_PAINT_BERSERKER',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_war_paint_berserker.name',
    descriptionKey: 'class_action.barbarian_war_paint_berserker.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      requiresWarPaintPigment: true,
    },
  },
  {
    id: 'BARBARIAN_PRIMAL_KNOWLEDGE',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_primal_knowledge.name',
    descriptionKey: 'class_action.barbarian_primal_knowledge.desc',
    durationSeconds: M,
    checkSkillId: 'SURVIVAL',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 3, primaryResourceCost: 2 },
  },
  {
    id: 'BARBARIAN_CARVE_TROPHY',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_carve_trophy.name',
    descriptionKey: 'class_action.barbarian_carve_trophy.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SURVIVAL',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 4,
      primaryResourceCost: 1,
      requiredTemplateIds: ['HUNTING_SKINNING_KNIFE'],
      consumedItems: [{ templateId: 'BEAST_TROPHY_REMAINS', quantity: 1 }],
    },
  },
  {
    id: 'BARBARIAN_WAR_PAINT_BESTIAL',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_war_paint_bestial.name',
    descriptionKey: 'class_action.barbarian_war_paint_bestial.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 5,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      requiresWarPaintPigment: true,
    },
  },
  {
    id: 'BARBARIAN_WAR_PAINT_ANCESTRAL',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_war_paint_ancestral.name',
    descriptionKey: 'class_action.barbarian_war_paint_ancestral.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'NATURE',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 7,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      requiresWarPaintPigment: true,
    },
  },
  {
    id: 'BARBARIAN_DANGER_SENSE_SCAN',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_danger_sense_scan.name',
    descriptionKey: 'class_action.barbarian_danger_sense_scan.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'PERCEPTION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 7, primaryResourceCost: 1 },
  },
  {
    id: 'BARBARIAN_WAR_PAINT_PRIMORDIAL_ROOT',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_war_paint_primordial_root.name',
    descriptionKey: 'class_action.barbarian_war_paint_primordial_root.desc',
    durationSeconds: 25 * M,
    checkSkillId: 'NATURE',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 9,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      requiresWarPaintPigment: true,
    },
  },
  {
    id: 'BARBARIAN_TERRIFYING_ROAR_WORLD',
    classId: 'BARBARIAN',
    nameKey: 'class_action.barbarian_terrifying_roar_world.name',
    descriptionKey: 'class_action.barbarian_terrifying_roar_world.desc',
    durationSeconds: M,
    checkSkillId: 'INTIMIDATION',
    baseDc: 14,
    noiseLevel: 'LOUD_ALERT',
    requirements: { minLevel: 10, primaryResourceCost: 2 },
  },
];

function resolveWarPaintExecution(
  rng: RngCursor,
  actor: ActorState,
  def: ClassWorldActionDefinition,
  pattern: BarbarianWarPaintPatternId,
  options?: ClassWorldActionExecutionOptions,
): ClassWorldActionOutcome {
  const chosenPigment =
    options?.warPaintTemplateId !== undefined &&
    WAR_PAINT_PIGMENT_TO_ELEMENT[options.warPaintTemplateId] !== undefined &&
    countTemplateInInventory(actor.inventory, options.warPaintTemplateId) >= 1
      ? options.warPaintTemplateId
      : WAR_PAINT_PIGMENT_TEMPLATE_IDS.find(
          (id) => countTemplateInInventory(actor.inventory, id) >= 1,
        );

  if (chosenPigment === undefined) {
    throw new CommandRejectedError(
      'ITEM_NOT_FOUND',
      'error.class_action.requires_war_paint_pigment',
    );
  }

  const element: DamageType = WAR_PAINT_PIGMENT_TO_ELEMENT[chosenPigment] ?? 'FIRE';
  let working = spendActionResourcesAndMaterials(actor, def);
  working = {
    ...working,
    inventory: consumeTemplateFromInventory(working.inventory, chosenPigment, 1),
  };

  const check = rollWorldActionCheck(rng, working, def);
  if (!check.succeeded) {
    if (check.outcome === 'CRITICAL_FAILURE') {
      working = inflictActionCondition(working, 'SHAKEN', `class_action.${def.id.toLowerCase()}`);
    }
    return {
      actor: working,
      actionId: def.id,
      durationSeconds: def.durationSeconds,
      noiseLevel: def.noiseLevel,
      checkResult: check,
      effectSummaryKey:
        check.outcome === 'CRITICAL_FAILURE'
          ? 'class_action.outcome.barbarian_war_paint.crit_fail'
          : 'class_action.outcome.generic.failure',
    };
  }

  const sheet = computeActorSheet(working);
  const isHighTier = pattern === 'ANCESTRAL' || pattern === 'PRIMORDIAL_ROOT';
  const acBonus = (isHighTier ? 2 : 1) + (check.outcome === 'CRITICAL_SUCCESS' ? 1 : 0);
  const rootTempHp =
    pattern === 'PRIMORDIAL_ROOT'
      ? Math.max(4, working.level + Math.max(0, sheet.abilityModifiers.CON))
      : 0;
  const berserkerDmg = pattern === 'BERSERKER' ? 2 : 0;

  working = {
    ...working,
    vitality:
      rootTempHp > 0
        ? { ...working.vitality, tempHp: Math.max(working.vitality.tempHp, rootTempHp) }
        : working.vitality,
    activeClassStates: {
      ...working.activeClassStates,
      barbarianWarPaintPattern: pattern,
      barbarianWarPaintResistance: element,
      barbarianWarPaintAcBonus: acBonus,
      warriorSharpenDamageBonus: Math.max(
        working.activeClassStates.warriorSharpenDamageBonus,
        berserkerDmg,
      ),
    },
  };

  return {
    actor: working,
    actionId: def.id,
    durationSeconds: def.durationSeconds,
    noiseLevel: def.noiseLevel,
    checkResult: check,
    effectSummaryKey: 'class_action.outcome.barbarian_war_paint.success',
    effectParams: { ac: acBonus, element },
  };
}

export function executeMartialOutOfCombatAction(
  rng: RngCursor,
  actor: ActorState,
  def: ClassWorldActionDefinition,
  options?: ClassWorldActionExecutionOptions,
): ClassWorldActionOutcome {
  if (def.id === 'BARBARIAN_WAR_PAINT_TRIBAL') {
    return resolveWarPaintExecution(rng, actor, def, 'TRIBAL', options);
  }
  if (def.id === 'BARBARIAN_WAR_PAINT_BERSERKER') {
    return resolveWarPaintExecution(rng, actor, def, 'BERSERKER', options);
  }
  if (def.id === 'BARBARIAN_WAR_PAINT_BESTIAL') {
    return resolveWarPaintExecution(rng, actor, def, 'BESTIAL', options);
  }
  if (def.id === 'BARBARIAN_WAR_PAINT_ANCESTRAL') {
    return resolveWarPaintExecution(rng, actor, def, 'ANCESTRAL', options);
  }
  if (def.id === 'BARBARIAN_WAR_PAINT_PRIMORDIAL_ROOT') {
    return resolveWarPaintExecution(rng, actor, def, 'PRIMORDIAL_ROOT', options);
  }

  let working = spendActionResourcesAndMaterials(actor, def);
  const sheet = computeActorSheet(working);

  switch (def.id) {
    case 'WARRIOR_PREPARE_BATTLE': {
      const hasMentalCond = working.conditions.some((c) => c.category === 'MENTAL');
      const check = rollWorldActionCheck(rng, working, def, {
        dcOffset: hasMentalCond ? 2 : 0,
        disadvantageSources: hasMentalCond ? 1 : 0,
      });
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
        };
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: check,
          effectSummaryKey: 'class_action.outcome.warrior_prepare_battle.success',
          effectParams: { adrenaline: gain },
        };
      }
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current - 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey:
          check.outcome === 'CRITICAL_FAILURE'
            ? 'class_action.outcome.warrior_prepare_battle.crit_fail'
            : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_SHARPEN_WEAPONS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tier: 1 | 2 | 3 = working.level >= 9 ? 3 : working.level >= 5 ? 2 : 1;
        const baseDmg = tier === 1 ? 1 : 2;
        const dmgBonus = check.outcome === 'CRITICAL_SUCCESS' ? baseDmg + 1 : baseDmg;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            warriorSharpenTier: tier,
            warriorSharpenDamageBonus: Math.max(
              working.activeClassStates.warriorSharpenDamageBonus,
              dmgBonus,
            ),
            warriorFirstAttackAdvantage:
              working.activeClassStates.warriorFirstAttackAdvantage || tier >= 2,
          },
        };
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: check,
          effectSummaryKey: 'class_action.outcome.warrior_sharpen.success',
          effectParams: { bonus: dmgBonus, tier },
        };
      }
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current - 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey:
          check.outcome === 'CRITICAL_FAILURE'
            ? 'class_action.outcome.warrior_sharpen.crit_fail'
            : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_MASTER_HONE': {
      const check = rollWorldActionCheck(rng, working, def, {
        bonusModifier: 1,
        bonusSourceKey: 'item.whetstone',
      });
      if (check.succeeded) {
        const dmgBonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            warriorSharpenTier: 3,
            warriorSharpenDamageBonus: Math.max(
              working.activeClassStates.warriorSharpenDamageBonus,
              dmgBonus,
            ),
            warriorFirstAttackAdvantage: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLEEDING', 'class_action.warrior_master_hone');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.warrior_master_hone.success'
          : check.outcome === 'CRITICAL_FAILURE'
            ? 'class_action.outcome.warrior_master_hone.crit_fail'
            : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_TEMPER_ARMOR': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tempHpGrant = Math.max(
          3,
          working.level +
            Math.max(0, sheet.abilityModifiers.CON) +
            (check.outcome === 'CRITICAL_SUCCESS' ? 3 : 0),
        );
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempHpGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            warriorReinforcedArmorBonus: Math.max(
              working.activeClassStates.warriorReinforcedArmorBonus,
              1,
            ),
          },
        };
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: check,
          effectSummaryKey: 'class_action.outcome.warrior_temper_armor.success',
          effectParams: { tempHp: tempHpGrant },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_APPLY_BLADE_OIL': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const element: DamageType = options?.element ?? 'FIRE';
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            imbuedElement: element,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BURNED', 'class_action.warrior_apply_blade_oil');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.warrior_blade_oil.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_TACTICAL_PLANNING': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, bonus),
          },
        };
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: check,
          effectSummaryKey: 'class_action.outcome.prep_initiative.success',
          effectParams: { bonus },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: 'class_action.outcome.generic.failure',
      };
    }

    case 'WARRIOR_FORCE_BREACH': {
      const check = rollWorldActionCheck(rng, working, def, {
        bonusModifier: 2,
        bonusSourceKey: 'warrior.force_breach',
        advantageSources: 1,
      });
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.warrior_force_breach');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: 'LOUD_ALERT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.breach.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === ROGUE ===
    case 'ROGUE_ESCAPE_ROUTES': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const fleeBonus = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFleeBonus: Math.max(working.activeClassStates.prepFleeBonus, fleeBonus),
          },
        };
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: check,
          effectSummaryKey: 'class_action.outcome.rogue_escape.success',
          effectParams: { bonus: fleeBonus },
        };
      }
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'PARANOID', 'class_action.rogue_escape_routes');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_UNDERWORLD_ESPIONAGE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonusDice = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstHitBonusDice: Math.max(
              working.activeClassStates.prepFirstHitBonusDice,
              bonusDice,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'PARANOID', 'class_action.rogue_espionage');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_espionage.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_PICK_LOCK': {
      const check = rollWorldActionCheck(rng, working, def, {
        bonusModifier: 2,
        bonusSourceKey: 'item.thieves_tools',
      });
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_pick_lock.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_ENTER_STEALTH': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          classResources:
            check.outcome === 'CRITICAL_SUCCESS'
              ? {
                  ...working.classResources,
                  secondary: clampPoolToAvailable(
                    working.classResources.secondary,
                    working.classResources.secondary.current + 1,
                  ),
                }
              : working.classResources,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstAttackAdvantage: true,
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_stealth.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_DISGUISE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const social = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            rogueDisguiseActive: true,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, social),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.social_prep.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_PREPARE_CALTROPS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const qty = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'CALTROPS',
            qty,
            `caltrops_${rng.nextInt(100, 999)}`,
          ),
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLEEDING', 'class_action.rogue_caltrops');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_PREPARE_POISON': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const charges = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 3;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            swiftToxinCharges: Math.max(working.activeClassStates.swiftToxinCharges, charges),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'POISONED', 'class_action.rogue_prepare_poison');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_poison.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_PREPARE_SMOKE_BOMB': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const qty = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'SMOKE_BOMB',
            qty,
            `smoke_${rng.nextInt(100, 999)}`,
          ),
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLINDED', 'class_action.rogue_smoke_bomb');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_HIDDEN_POCKETS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            rogueHiddenPocketsActive: true,
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_hidden_pockets.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'ROGUE_FORGE_DOCUMENTS':
    case 'ROGUE_WAX_KEY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_trick.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === MONK ===
    case 'MONK_MEDITATE_KI': {
      const check = rollWorldActionCheck(rng, working, def);
      let kiGain = 0;
      if (check.outcome === 'CRITICAL_SUCCESS') {
        kiGain = 3;
        working = reduceConditionSeverity(working, ['STRESSED'], 1);
      } else if (check.outcome === 'SUCCESS') {
        kiGain = 2;
        working = reduceConditionSeverity(working, ['STRESSED'], 1);
      } else if (check.outcome === 'FAILURE') {
        kiGain = 1;
      } else {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.monk_meditate_ki');
      }
      if (kiGain > 0) {
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + kiGain,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.monk_meditate.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { ki: kiGain },
      };
    }

    case 'MONK_VERTICAL_TRAVERSE': {
      const stepBonus = working.level >= 9 ? 4 : 2;
      const check = rollWorldActionCheck(rng, working, def, {
        bonusModifier: stepBonus,
        bonusSourceKey: 'monk.vertical_traverse',
      });
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current - 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'NORMAL' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.monk_traverse.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MONK_SENSE_AURAS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, bonus),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.monk_sense_auras');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.monk_auras.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MONK_PROJECT_KI_ENERGY': {
      const check = rollWorldActionCheck(rng, working, def);
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.monk_project.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MONK_PURIFY_BODY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const targets = ['POISONED', 'STRESSED', 'SHAKEN', 'PARANOID'];
        working = reduceConditionSeverity(
          working,
          targets,
          check.outcome === 'CRITICAL_SUCCESS' ? 99 : 1,
          check.outcome === 'CRITICAL_SUCCESS',
        );
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.monk_purify_body');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.purify.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === BARBARIAN ===
    case 'BARBARIAN_HUNT_PREY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const rationsQty = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 2;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'RATIONS',
            rationsQty,
            `hunt_${rng.nextInt(100, 999)}`,
          ),
        };
        if (check.outcome === 'CRITICAL_SUCCESS') {
          working = {
            ...working,
            inventory: addTemplateToInventory(
              working.inventory,
              'BEAST_TROPHY_REMAINS',
              1,
              `trophy_${rng.nextInt(100, 999)}`,
            ),
          };
        }
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLEEDING', 'class_action.barbarian_hunt');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.barbarian_hunt.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'BARBARIAN_SMASH_OBSTACLE': {
      const check = rollWorldActionCheck(rng, working, def, { advantageSources: 1 });
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.barbarian_smash');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: 'LOUD_ALERT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.breach.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'BARBARIAN_PRIMAL_KNOWLEDGE': {
      const isProf = working.skillProficiencies.includes('SURVIVAL');
      const strChannel = sheet.abilityModifiers.STR + (isProf ? sheet.proficiencyBonus : 0);
      const effectiveMod = Math.max(sheet.skillModifiers.SURVIVAL, strChannel);
      const check = rollWorldActionCheck(rng, working, def, {
        overrideModifierValue: effectiveMod,
        advantageSources: 1,
      });
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.prep_initiative.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { bonus: 2 },
      };
    }

    case 'BARBARIAN_CARVE_TROPHY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'BEAST_TROPHY_TOTEM',
            1,
            `totem_${rng.nextInt(100, 999)}`,
          ),
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
          },
        };
        if (check.outcome === 'CRITICAL_SUCCESS') {
          const tempGrant = Math.max(3, working.level + Math.max(0, sheet.abilityModifiers.CON));
          working = {
            ...working,
            vitality: {
              ...working.vitality,
              tempHp: Math.max(working.vitality.tempHp, tempGrant),
            },
          };
        }
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'BARBARIAN_DANGER_SENSE_SCAN': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, bonus),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.prep_initiative.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { bonus: check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2 },
      };
    }

    case 'BARBARIAN_TERRIFYING_ROAR_WORLD': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: 'LOUD_ALERT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.social_prep.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    default:
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.class_action.unknown:${def.id}`,
      );
  }
}
