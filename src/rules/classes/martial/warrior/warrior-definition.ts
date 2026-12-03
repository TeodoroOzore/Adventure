import type { ClassId } from '../../../../core/contracts/ancestries-and-classes.js';
import type { EquippedItems, InventoryItem } from '../../../../core/contracts/combat-and-items.js';
import type { ClassDefinition, ClassWorldInteractionProfile } from '../../class-types.js';

export const WARRIOR_ADAPTIVE_DOCTRINES = [
  'NONE',
  'DUELIST',
  'SHIELD_WALL',
  'GREAT_WEAPON',
  'DUAL_WIELD',
  'MARKSMAN',
] as const;
export type WarriorAdaptiveDoctrineId = (typeof WARRIOR_ADAPTIVE_DOCTRINES)[number];

export interface WarriorDoctrineModifiers {
  readonly doctrineId: WarriorAdaptiveDoctrineId;
  readonly armorClassBonus: number;
  readonly initiativeBonus: number;
  readonly oneHandedDamageBonus: number;
  readonly rangedAttackBonus: number;
  readonly weaponDamageDieMinimum: 1 | 3;
  readonly addsAbilityModToOffHandLightStrike: boolean;
  readonly allowsAllyParryInterception: boolean;
}

/**
 * Resolves the Warrior's dynamic Adaptive Combat Doctrine from currently equipped hands.
 * NOTE: `weaponDamageDieMinimum: 3` on GREAT_WEAPON applies EXCLUSIVELY to weapon base damage dice
 * AFTER a confirmed hit (`SUCCESS` or `CRITICAL_SUCCESS`), NEVER to the d20 attack roll.
 */
export function resolveWarriorAdaptiveDoctrine(
  classId: ClassId,
  inventory: readonly InventoryItem[],
  equipment: EquippedItems,
): WarriorDoctrineModifiers {
  const none: WarriorDoctrineModifiers = {
    doctrineId: 'NONE',
    armorClassBonus: 0,
    initiativeBonus: 0,
    oneHandedDamageBonus: 0,
    rangedAttackBonus: 0,
    weaponDamageDieMinimum: 1,
    addsAbilityModToOffHandLightStrike: false,
    allowsAllyParryInterception: false,
  };

  if (classId !== 'WARRIOR') {
    return none;
  }

  const byId = new Map<string, InventoryItem>();
  for (const item of inventory) {
    byId.set(item.instanceId, item);
  }

  const mainItem = equipment.mainHand !== null ? byId.get(equipment.mainHand) : undefined;
  const offItem = equipment.offHand !== null ? byId.get(equipment.offHand) : undefined;

  if (mainItem === undefined || mainItem.category !== 'WEAPON') {
    if (offItem?.category === 'SHIELD') {
      return {
        ...none,
        doctrineId: 'SHIELD_WALL',
        armorClassBonus: 1,
        allowsAllyParryInterception: true,
      };
    }
    return none;
  }

  const mainProps = mainItem.weaponProperties ?? [];
  if (mainProps.includes('RANGED')) {
    return {
      ...none,
      doctrineId: 'MARKSMAN',
      rangedAttackBonus: 2,
    };
  }

  if (offItem?.category === 'SHIELD') {
    return {
      ...none,
      doctrineId: 'SHIELD_WALL',
      armorClassBonus: 1,
      allowsAllyParryInterception: true,
    };
  }

  if (
    mainProps.includes('LIGHT') &&
    offItem !== undefined &&
    offItem.category === 'WEAPON' &&
    (offItem.weaponProperties ?? []).includes('LIGHT')
  ) {
    return {
      ...none,
      doctrineId: 'DUAL_WIELD',
      addsAbilityModToOffHandLightStrike: true,
    };
  }

  if (
    mainProps.includes('TWO_HANDED') ||
    (mainProps.includes('VERSATILE') && offItem === undefined)
  ) {
    return {
      ...none,
      doctrineId: 'GREAT_WEAPON',
      weaponDamageDieMinimum: 3,
    };
  }

  if (offItem === undefined) {
    return {
      ...none,
      doctrineId: 'DUELIST',
      initiativeBonus: 1,
      oneHandedDamageBonus: 2,
    };
  }

  return none;
}

export const WARRIOR_CLASS: ClassDefinition = {
  id: 'WARRIOR',
  archetype: 'MARTIAL',
  hitDie: 10,
  primaryAbilities: ['STR', 'CON'],
  spellcastingAbility: null,
  primaryResourceId: 'VIGOR',
  secondaryResourceId: 'ADRENALINE',
  savingThrowProficiencies: ['STR', 'CON'],
  defaultSkillProficiencies: ['ATHLETICS', 'INTIMIDATION', 'PERCEPTION'],
  eligibleSkillPool: [
    'ATHLETICS',
    'ACROBATICS',
    'INTIMIDATION',
    'PERCEPTION',
    'SURVIVAL',
    'INSIGHT',
    'HISTORY',
  ],
  initialExpertiseCount: 0,
  heavyGearCarryBonus: 3,
  weaponProficiencyRule: {
    categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'MARTIAL_MELEE', 'MARTIAL_RANGED', 'NATURAL'],
    allowsMartialFinesseOrLight: true,
    specificTemplateIds: ['QUARTERSTAFF'],
  },
  defaultWeaponMasteryTemplates: [
    'LONGSWORD',
    'GREATSWORD',
    'LONGBOW',
    'BATTLEAXE',
    'HALBERD',
    'WARHAMMER',
  ],
  armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM', 'HEAVY'],
  preferredArmorClass: 'HEAVY',
  shieldProficiency: true,
  unarmoredDefense: 'STANDARD_DEX',
  subclassChoicesAtLevelOne: [],
  supportsRitualCasting: false,
  supportsSpiritTrance: false,
  milestoneFeaturesByLevel: {
    1: [
      'warrior.adaptive_combat_doctrine',
      'warrior.weapon_mastery_3',
      'warrior.second_wind',
      'warrior.defensive_parry',
      'warrior.gear_conditioning',
    ],
    2: ['warrior.action_surge'],
    3: ['warrior.tactical_analysis', 'warrior.maneuvers_tier_1'],
    4: ['warrior.weapon_mastery_4'],
    5: ['warrior.extra_attack_2', 'warrior.sundering_strike', 'warrior.rapid_loading'],
    6: ['warrior.bonus_martial_asi_1'],
    7: ['warrior.campaign_veteran'],
    9: ['warrior.tactical_master', 'warrior.indomitable_save_1'],
    10: ['warrior.weapon_mastery_5', 'warrior.iron_guard_mind'],
    11: ['warrior.extra_attack_3', 'warrior.maneuvers_tier_2'],
    13: ['warrior.spellbreaker', 'warrior.indomitable_save_2'],
    14: ['warrior.bonus_martial_asi_2'],
    15: ['warrior.superior_critical_19', 'warrior.veteran_poise'],
    16: ['warrior.weapon_mastery_6'],
    17: [
      'warrior.action_surge_2',
      'warrior.relentless_surge',
      'warrior.maneuvers_tier_3',
      'warrior.indomitable_save_3',
    ],
    18: ['warrior.steel_survivor'],
    20: ['warrior.capstone_warlord_4_attacks'],
  },
};

export const WARRIOR_WORLD_PROFILE: ClassWorldInteractionProfile = {
  classId: 'WARRIOR',
  sleepsInHeavyArmorWithoutPenalty: true,
  ignoresClimbingRigRequirement: false,
  stealthHeavyArmorPenalty: -2,
  vectors: {
    GUILD_CONTRACTS: {
      vectorId: 'GUILD_CONTRACTS',
      specialtyKey: 'world.warrior.military_contract_assessor',
      drawbackKey: 'world.warrior.no_espionage_leverage',
      checkBonus: 2,
      contextTags: ['ESCORT', 'DEFENSE', 'EXTERMINATION', 'SIEGE'],
    },
    PREP_AND_ANALYSIS: {
      vectorId: 'PREP_AND_ANALYSIS',
      specialtyKey: 'world.warrior.field_recon_and_gear_temper',
      drawbackKey: 'world.warrior.requires_maintenance_time',
      checkBonus: 2,
      contextTags: ['CHOOSE_INITIAL_BAND', 'GEAR_MAINTENANCE'],
    },
    TRAVEL_AND_CAMP: {
      vectorId: 'TRAVEL_AND_CAMP',
      specialtyKey: 'world.warrior.armored_sentry_and_forced_march',
      drawbackKey: 'world.warrior.heavy_kit_caloric_load',
      checkBonus: 2,
      contextTags: ['ARMORED_WATCH', 'FORCED_MARCH_ENDURANCE'],
    },
    EXPLORATION_AND_INFILTRATION: {
      vectorId: 'EXPLORATION_AND_INFILTRATION',
      specialtyKey: 'world.warrior.martial_breach_demolition',
      drawbackKey: 'world.warrior.high_noise_alert_risk',
      checkBonus: 2,
      contextTags: ['FORCE_BREACH', 'NOISY_ENTRY'],
    },
    SOCIAL_AND_FACTIONS: {
      vectorId: 'SOCIAL_AND_FACTIONS',
      specialtyKey: 'world.warrior.garrison_and_mercenary_authority',
      drawbackKey: 'world.warrior.courtly_armed_friction',
      checkBonus: 2,
      contextTags: ['GARRISON', 'MERCENARIES', 'SMITHS', 'MILITIA'],
    },
    CLASS_OBLIGATIONS_AND_REPUTATION: {
      vectorId: 'CLASS_OBLIGATIONS_AND_REPUTATION',
      specialtyKey: 'world.warrior.contract_honor_standing',
      drawbackKey: 'world.warrior.deserter_stigma_on_abandonment',
      checkBonus: 2,
      contextTags: ['PROFESSIONAL_CONTRACT_CODE'],
    },
  },
};
