import type {
  AbilityId,
  ArmorWeightClass,
  ClassArchetype,
  ClassId,
  ClassResourceId,
  SkillId,
} from '../../core/index.js';
import type { ClassWeaponProficiencyRule } from '../damage-and-weapons/index.js';
import type { SpellRank } from '../progression/index.js';

export type UnarmoredDefenseFormula = 'STANDARD_DEX' | 'BARBARIAN_DEX_CON' | 'MONK_DEX_WIS';

export interface ClassProgressionSnapshot {
  readonly classId: ClassId;
  readonly level: number;
  readonly attacksPerAction: 1 | 2 | 3 | 4;
  readonly criticalHitMinNaturalRoll: 19 | 20;
  readonly weaponMasterySlots: number;
  readonly hasTacticalMaster: boolean;
  readonly maxSpellRank: SpellRank;
  readonly sneakAttackDiceCount: number;
  readonly martialArtsDieSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly brutalCriticalExtraDice: number;
  readonly bardicInspirationDieSides: 6 | 8 | 10 | 12 | null;
  readonly maxActiveSummons: number;
  readonly maxActiveTotems: number;
  readonly hasReliableTalent: boolean;
  readonly hasEvasion: boolean;
  readonly hasDiamondSoulAllSaves: boolean;
  readonly hasPaladinCharismaAura: boolean;
  readonly hasJackOfAllTrades: boolean;
  readonly canDruidCastInWildShape: boolean;
  readonly attributeCapOverrides: Partial<Record<AbilityId, number>>;
  readonly unlockedFeatureKeys: readonly string[];
}

export interface ClassDefinition {
  readonly id: ClassId;
  readonly archetype: ClassArchetype;
  readonly hitDie: 6 | 8 | 10 | 12;
  readonly primaryAbilities: readonly [AbilityId, AbilityId];
  readonly spellcastingAbility: AbilityId | null;
  readonly primaryResourceId: 'VIGOR' | 'MANA';
  readonly secondaryResourceId: ClassResourceId;
  readonly savingThrowProficiencies: readonly [AbilityId, AbilityId];
  readonly defaultSkillProficiencies: readonly SkillId[];
  readonly initialExpertiseCount: number;
  readonly weaponProficiencyRule: ClassWeaponProficiencyRule;
  readonly defaultWeaponMasteryTemplates: readonly string[];
  readonly armorProficiencies: readonly ArmorWeightClass[];
  readonly preferredArmorClass: ArmorWeightClass;
  readonly shieldProficiency: boolean;
  readonly unarmoredDefense: UnarmoredDefenseFormula;
  readonly subclassChoicesAtLevelOne: readonly string[];
  readonly supportsRitualCasting: boolean;
  readonly supportsSpiritTrance: boolean;
  readonly milestoneFeaturesByLevel: Readonly<Record<number, readonly string[]>>;
}

export const CLASS_CATALOG: Readonly<Record<ClassId, ClassDefinition>> = {
  WARRIOR: {
    id: 'WARRIOR',
    archetype: 'MARTIAL',
    hitDie: 10,
    primaryAbilities: ['STR', 'CON'],
    spellcastingAbility: null,
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'ADRENALINE',
    savingThrowProficiencies: ['STR', 'CON'],
    defaultSkillProficiencies: ['ATHLETICS', 'INTIMIDATION', 'PERCEPTION'],
    initialExpertiseCount: 0,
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
    subclassChoicesAtLevelOne: [
      'STYLE_DUELIST',
      'STYLE_GREAT_WEAPON',
      'STYLE_DEFENSE',
      'STYLE_ARCHERY',
    ],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['warrior.fighting_style', 'warrior.weapon_mastery_3', 'warrior.second_wind'],
      3: ['warrior.tactical_analysis', 'warrior.action_surge'],
      4: ['warrior.weapon_mastery_4'],
      5: ['warrior.extra_attack_2', 'warrior.maneuvers_tier_2'],
      9: ['warrior.indomitable_save', 'warrior.tactical_master'],
      10: ['warrior.weapon_mastery_5'],
      11: ['warrior.extra_attack_3', 'warrior.maneuvers_tier_3'],
      15: ['warrior.superior_critical_19', 'warrior.veteran_poise'],
      16: ['warrior.weapon_mastery_6'],
      17: ['warrior.maneuvers_tier_4', 'warrior.relentless_surge'],
      20: ['warrior.capstone_warlord_4_attacks'],
    },
  },
  ROGUE: {
    id: 'ROGUE',
    archetype: 'MARTIAL',
    hitDie: 8,
    primaryAbilities: ['DEX', 'INT'],
    spellcastingAbility: null,
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'SUBTERFUGE',
    savingThrowProficiencies: ['DEX', 'INT'],
    defaultSkillProficiencies: ['STEALTH', 'INVESTIGATION', 'SLEIGHT_OF_HAND', 'DECEPTION'],
    initialExpertiseCount: 2,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED'],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: ['QUARTERSTAFF', 'HAND_CROSSBOW', 'PISTOL'],
    },
    defaultWeaponMasteryTemplates: ['DAGGER', 'RAPIER', 'SHORTBOW'],
    armorProficiencies: ['CLOTHING', 'LIGHT'],
    preferredArmorClass: 'LIGHT',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['rogue.sneak_attack', 'rogue.weapon_mastery_2', 'rogue.expertise_1', 'rogue.dirty_feint'],
      3: ['rogue.swift_toxins', 'rogue.blinding_powder'],
      5: ['rogue.uncanny_dodge'],
      7: ['rogue.evasion', 'rogue.expertise_2'],
      10: ['rogue.weapon_mastery_3'],
      11: ['rogue.reliable_talent'],
      15: ['rogue.slippery_mind_wis'],
      17: ['rogue.ambush_supremacy'],
      20: ['rogue.capstone_lethal_masterstroke'],
    },
  },
  MONK: {
    id: 'MONK',
    archetype: 'MARTIAL',
    hitDie: 8,
    primaryAbilities: ['DEX', 'WIS'],
    spellcastingAbility: null,
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'KI',
    savingThrowProficiencies: ['STR', 'DEX'],
    defaultSkillProficiencies: ['ACROBATICS', 'INSIGHT', 'STEALTH'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'NATURAL'],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: ['QUARTERSTAFF'],
    },
    defaultWeaponMasteryTemplates: ['QUARTERSTAFF', 'SHORTSWORD'],
    armorProficiencies: ['CLOTHING'],
    preferredArmorClass: 'CLOTHING',
    shieldProficiency: false,
    unarmoredDefense: 'MONK_DEX_WIS',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: false,
    supportsSpiritTrance: true,
    milestoneFeaturesByLevel: {
      1: [
        'monk.martial_arts',
        'monk.weapon_mastery_2',
        'monk.unarmored_discipline',
        'monk.ki_meditation',
      ],
      3: ['monk.deflect_missiles', 'monk.step_of_the_wind'],
      5: ['monk.extra_attack_2', 'monk.stunning_paralyzing_strike'],
      7: ['monk.evasion', 'monk.stillness_of_mind'],
      10: ['monk.purity_of_body'],
      14: ['monk.diamond_soul_all_saves'],
      17: ['monk.quivering_palm'],
      20: ['monk.capstone_perfect_self'],
    },
  },
  BARBARIAN: {
    id: 'BARBARIAN',
    archetype: 'MARTIAL',
    hitDie: 12,
    primaryAbilities: ['STR', 'CON'],
    spellcastingAbility: null,
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'FURY',
    savingThrowProficiencies: ['STR', 'CON'],
    defaultSkillProficiencies: ['ATHLETICS', 'SURVIVAL', 'INTIMIDATION'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'MARTIAL_MELEE', 'MARTIAL_RANGED', 'NATURAL'],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: ['QUARTERSTAFF'],
    },
    defaultWeaponMasteryTemplates: ['GREATAXE', 'MAUL', 'HANDAXE', 'BATTLEAXE'],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM'],
    preferredArmorClass: 'CLOTHING',
    shieldProficiency: true,
    unarmoredDefense: 'BARBARIAN_DEX_CON',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['barbarian.blood_fury', 'barbarian.weapon_mastery_2', 'barbarian.unarmored_fortitude'],
      2: ['barbarian.reckless_attack', 'barbarian.danger_sense'],
      3: ['barbarian.primal_knowledge'],
      4: ['barbarian.weapon_mastery_3'],
      5: ['barbarian.extra_attack_2', 'barbarian.fast_movement'],
      9: ['barbarian.brutal_critical_1'],
      10: ['barbarian.weapon_mastery_4'],
      11: ['barbarian.relentless_fury_save'],
      13: ['barbarian.brutal_critical_2'],
      15: ['barbarian.persistent_fury'],
      17: ['barbarian.brutal_critical_3'],
      20: ['barbarian.capstone_primal_champion'],
    },
  },
  MAGE: {
    id: 'MAGE',
    archetype: 'MYSTIC',
    hitDie: 6,
    primaryAbilities: ['INT', 'WIS'],
    spellcastingAbility: 'INT',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'CONCENTRATION',
    savingThrowProficiencies: ['INT', 'WIS'],
    defaultSkillProficiencies: ['ARCANA', 'HISTORY', 'INVESTIGATION'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: ['DAGGER', 'LIGHT_CROSSBOW', 'QUARTERSTAFF'],
    },
    defaultWeaponMasteryTemplates: [],
    armorProficiencies: ['CLOTHING'],
    preferredArmorClass: 'CLOTHING',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['mage.scholar_grimoire', 'mage.concentration_recall', 'mage.spells_rank_1'],
      3: ['mage.analytical_warding'],
      5: ['mage.sculpt_spells', 'mage.spells_rank_2'],
      9: ['mage.counterspell_dispel', 'mage.spells_rank_3'],
      13: ['mage.deep_concentration', 'mage.spells_rank_4'],
      15: ['mage.arcane_resistance'],
      17: ['mage.spells_rank_5'],
      20: ['mage.capstone_archmage_sovereign'],
    },
  },
  PRIEST: {
    id: 'PRIEST',
    archetype: 'MYSTIC',
    hitDie: 8,
    primaryAbilities: ['WIS', 'CHA'],
    spellcastingAbility: 'WIS',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'FAITH',
    savingThrowProficiencies: ['WIS', 'CHA'],
    defaultSkillProficiencies: ['MEDICINE', 'RELIGION', 'INSIGHT'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: ['WARHAMMER', 'FLAIL', 'MORNINGSTAR'],
    },
    defaultWeaponMasteryTemplates: [],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM'],
    preferredArmorClass: 'MEDIUM',
    shieldProficiency: true,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: ['DOGMA_AUSTERE_LIGHT', 'DOGMA_ASHEN_URN'],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['priest.dogma_domain', 'priest.channel_faith', 'priest.spells_rank_1'],
      3: ['priest.affliction_purifier'],
      5: ['priest.dogmatic_rebuke', 'priest.spells_rank_2'],
      9: ['priest.blessed_or_ashen_strike', 'priest.spells_rank_3'],
      13: ['priest.death_ward_faith', 'priest.spells_rank_4'],
      17: ['priest.supreme_healing', 'priest.spells_rank_5'],
      20: ['priest.capstone_dogma_avatar'],
    },
  },
  SORCERER: {
    id: 'SORCERER',
    archetype: 'MYSTIC',
    hitDie: 6,
    primaryAbilities: ['CHA', 'CON'],
    spellcastingAbility: 'CHA',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'METAMAGIC',
    savingThrowProficiencies: ['CON', 'CHA'],
    defaultSkillProficiencies: ['ARCANA', 'PERSUASION', 'INTIMIDATION'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: ['DAGGER', 'LIGHT_CROSSBOW', 'QUARTERSTAFF'],
    },
    defaultWeaponMasteryTemplates: [],
    armorProficiencies: ['CLOTHING'],
    preferredArmorClass: 'CLOTHING',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: ['BLOOD_IGNIS', 'BLOOD_FROST', 'BLOOD_STORM', 'BLOOD_ACID'],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['sorcerer.elemental_bloodline', 'sorcerer.metamagic_shaping', 'sorcerer.spells_rank_1'],
      3: ['sorcerer.subtle_and_status_metamagic'],
      5: ['sorcerer.elemental_affinity_damage', 'sorcerer.spells_rank_2'],
      9: ['sorcerer.heightened_metamagic', 'sorcerer.spells_rank_3'],
      13: ['sorcerer.bloodline_aura', 'sorcerer.spells_rank_4'],
      17: ['sorcerer.dual_metamagic', 'sorcerer.spells_rank_5'],
      20: ['sorcerer.capstone_primordial_immunity'],
    },
  },
  WARLOCK: {
    id: 'WARLOCK',
    archetype: 'MYSTIC',
    hitDie: 8,
    primaryAbilities: ['CHA', 'WIS'],
    spellcastingAbility: 'CHA',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'FAVOR',
    savingThrowProficiencies: ['WIS', 'CHA'],
    defaultSkillProficiencies: ['ARCANA', 'INTIMIDATION', 'DECEPTION'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: ['LONGSWORD'],
    },
    defaultWeaponMasteryTemplates: ['RAPIER'],
    armorProficiencies: ['CLOTHING', 'LIGHT'],
    preferredArmorClass: 'LIGHT',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [
      'PATRON_ABYSS',
      'PATRON_ASH_COURT',
      'PATRON_VOID',
      'PATRON_SECRETS',
      'PATRON_BLADE_PACT',
    ],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['warlock.patron_contract', 'warlock.eldritch_discharge', 'warlock.spells_rank_1'],
      3: ['warlock.pact_boon', 'warlock.occult_invocations'],
      5: ['warlock.ravenous_hex', 'warlock.spells_rank_2'],
      9: ['warlock.omen_shield', 'warlock.spells_rank_3'],
      13: ['warlock.dark_arcanum_4', 'warlock.spells_rank_4'],
      17: ['warlock.dark_arcanum_5', 'warlock.spells_rank_5'],
      20: ['warlock.capstone_pact_herald'],
    },
  },
  SUMMONER: {
    id: 'SUMMONER',
    archetype: 'MYSTIC',
    hitDie: 6,
    primaryAbilities: ['INT', 'CHA'],
    spellcastingAbility: 'INT',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'BOND',
    savingThrowProficiencies: ['CON', 'INT'],
    defaultSkillProficiencies: ['ARCANA', 'INSIGHT', 'HISTORY'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: ['DAGGER', 'LIGHT_CROSSBOW', 'QUARTERSTAFF'],
    },
    defaultWeaponMasteryTemplates: [],
    armorProficiencies: ['CLOTHING'],
    preferredArmorClass: 'CLOTHING',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['summoner.permanent_bond_reserve', 'summoner.summon_slot_1', 'summoner.spells_rank_1'],
      3: ['summoner.shared_senses', 'summoner.command_ultimate'],
      5: ['summoner.empowered_entities', 'summoner.spells_rank_2'],
      9: ['summoner.summon_slot_2', 'summoner.spells_rank_3'],
      13: ['summoner.sacrificial_transposition', 'summoner.spells_rank_4'],
      17: ['summoner.summon_slot_3', 'summoner.spells_rank_5'],
      20: ['summoner.capstone_threshold_master'],
    },
  },
  DRUID: {
    id: 'DRUID',
    archetype: 'MYSTIC',
    hitDie: 8,
    primaryAbilities: ['WIS', 'CON'],
    spellcastingAbility: 'WIS',
    primaryResourceId: 'MANA',
    secondaryResourceId: 'WILD_ESSENCE',
    savingThrowProficiencies: ['INT', 'WIS'],
    defaultSkillProficiencies: ['NATURE', 'MEDICINE', 'SURVIVAL'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'ARCANE_FOCUS_STAFF', 'NATURAL'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: ['SCIMITAR', 'TRIDENT'],
    },
    defaultWeaponMasteryTemplates: [],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM'],
    preferredArmorClass: 'MEDIUM',
    shieldProficiency: true,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['druid.druidic_herbalism', 'druid.primal_aspect_minor', 'druid.spells_rank_1'],
      3: ['druid.wild_shape_terrestrial'],
      5: ['druid.aquatic_and_primal_strikes', 'druid.spells_rank_2'],
      9: ['druid.aerial_and_elemental_forms', 'druid.spells_rank_3'],
      13: ['druid.beast_spellcasting_and_recharge', 'druid.spells_rank_4'],
      17: ['druid.timeless_toxin_immunity', 'druid.spells_rank_5'],
      20: ['druid.capstone_archdruid'],
    },
  },
  PALADIN: {
    id: 'PALADIN',
    archetype: 'HYBRID',
    hitDie: 10,
    primaryAbilities: ['STR', 'CHA'],
    spellcastingAbility: 'CHA',
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'MANA',
    savingThrowProficiencies: ['WIS', 'CHA'],
    defaultSkillProficiencies: ['PERSUASION', 'RELIGION', 'ATHLETICS'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: [
        'SIMPLE_MELEE',
        'SIMPLE_RANGED',
        'MARTIAL_MELEE',
        'MARTIAL_RANGED',
        'ARCANE_FOCUS_STAFF',
      ],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: [],
    },
    defaultWeaponMasteryTemplates: ['LONGSWORD', 'WARHAMMER'],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM', 'HEAVY'],
    preferredArmorClass: 'HEAVY',
    shieldProficiency: true,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: ['OATH_VIGIL', 'OATH_VENGEANCE', 'OATH_IRON_CROWN', 'OATH_ASH'],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['paladin.gray_oath', 'paladin.weapon_mastery_2', 'paladin.lay_on_hands'],
      2: ['paladin.oath_smite', 'paladin.spells_rank_1'],
      5: ['paladin.extra_attack_2'],
      6: ['paladin.aura_of_presence_saves'],
      7: ['paladin.spells_rank_2'],
      11: ['paladin.improved_oath_strikes_d8'],
      13: ['paladin.spells_rank_3', 'paladin.cleansing_touch'],
      20: ['paladin.capstone_oath_champion'],
    },
  },
  RANGER: {
    id: 'RANGER',
    archetype: 'HYBRID',
    hitDie: 10,
    primaryAbilities: ['DEX', 'WIS'],
    spellcastingAbility: 'WIS',
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'MANA',
    savingThrowProficiencies: ['STR', 'DEX'],
    defaultSkillProficiencies: ['SURVIVAL', 'PERCEPTION', 'NATURE'],
    initialExpertiseCount: 1,
    weaponProficiencyRule: {
      categories: [
        'SIMPLE_MELEE',
        'SIMPLE_RANGED',
        'MARTIAL_MELEE',
        'MARTIAL_RANGED',
        'ARCANE_FOCUS_STAFF',
      ],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: [],
    },
    defaultWeaponMasteryTemplates: ['LONGBOW', 'SHORTSWORD'],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM'],
    preferredArmorClass: 'MEDIUM',
    shieldProficiency: true,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [
      'CONCLAVE_STALKER',
      'CONCLAVE_BEAST_COMPANION',
      'CONCLAVE_GIANT_SLAYER',
    ],
    supportsRitualCasting: false,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['ranger.born_explorer', 'ranger.weapon_mastery_2', 'ranger.deft_expertise_1'],
      2: ['ranger.hunters_mark', 'ranger.spells_rank_1'],
      3: ['ranger.hunter_conclave'],
      5: ['ranger.extra_attack_2'],
      7: ['ranger.spells_rank_2', 'ranger.natural_camouflage'],
      11: ['ranger.volley_whirlwind'],
      13: ['ranger.spells_rank_3', 'ranger.evasion'],
      20: ['ranger.capstone_frontier_scourge'],
    },
  },
  SHAMAN: {
    id: 'SHAMAN',
    archetype: 'HYBRID',
    hitDie: 8,
    primaryAbilities: ['WIS', 'CHA'],
    spellcastingAbility: 'WIS',
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'MANA',
    savingThrowProficiencies: ['WIS', 'CON'],
    defaultSkillProficiencies: ['NATURE', 'INSIGHT', 'RELIGION'],
    initialExpertiseCount: 0,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: false,
      specificTemplateIds: [
        'BATTLEAXE',
        'WARHAMMER',
        'LONGSWORD',
        'FLAIL',
        'MORNINGSTAR',
        'TRIDENT',
      ],
    },
    defaultWeaponMasteryTemplates: ['BATTLEAXE', 'QUARTERSTAFF'],
    armorProficiencies: ['CLOTHING', 'LIGHT', 'MEDIUM'],
    preferredArmorClass: 'MEDIUM',
    shieldProficiency: true,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: true,
    supportsSpiritTrance: true,
    milestoneFeaturesByLevel: {
      1: ['shaman.ancestral_medium', 'shaman.weapon_mastery_1', 'shaman.imbue_weapon'],
      2: ['shaman.spirit_totems_1', 'shaman.spells_rank_1'],
      5: ['shaman.extra_attack_2', 'shaman.weapon_mastery_2', 'shaman.spirit_totems_2'],
      7: ['shaman.spells_rank_2', 'shaman.omen_vision'],
      11: ['shaman.elemental_chain_overload'],
      13: ['shaman.spells_rank_3', 'shaman.ancestral_rebirth_ward'],
      20: ['shaman.capstone_ascendant_4_totems'],
    },
  },
  BARD: {
    id: 'BARD',
    archetype: 'HYBRID',
    hitDie: 8,
    primaryAbilities: ['CHA', 'DEX'],
    spellcastingAbility: 'CHA',
    primaryResourceId: 'VIGOR',
    secondaryResourceId: 'MANA',
    savingThrowProficiencies: ['DEX', 'CHA'],
    defaultSkillProficiencies: ['PERSUASION', 'DECEPTION', 'PERFORMANCE', 'INSIGHT'],
    initialExpertiseCount: 2,
    weaponProficiencyRule: {
      categories: ['SIMPLE_MELEE', 'SIMPLE_RANGED', 'ARCANE_FOCUS_STAFF'],
      allowsMartialFinesseOrLight: true,
      specificTemplateIds: ['LONGSWORD', 'HAND_CROSSBOW', 'PISTOL'],
    },
    defaultWeaponMasteryTemplates: ['RAPIER', 'SCIMITAR'],
    armorProficiencies: ['CLOTHING', 'LIGHT'],
    preferredArmorClass: 'LIGHT',
    shieldProficiency: false,
    unarmoredDefense: 'STANDARD_DEX',
    subclassChoicesAtLevelOne: [],
    supportsRitualCasting: true,
    supportsSpiritTrance: false,
    milestoneFeaturesByLevel: {
      1: ['bard.bardic_inspiration', 'bard.weapon_mastery_1', 'bard.psychic_echo'],
      2: ['bard.jack_of_all_trades', 'bard.song_of_rest', 'bard.spells_rank_1'],
      3: ['bard.blade_flourishes', 'bard.expertise_1'],
      5: ['bard.extra_attack_2', 'bard.weapon_mastery_2', 'bard.countercharm'],
      7: ['bard.spells_rank_2'],
      10: ['bard.magical_secrets_1', 'bard.expertise_2'],
      13: ['bard.spells_rank_3', 'bard.unfailing_inspiration'],
      20: ['bard.capstone_voice_of_fate'],
    },
  },
} as const;

export function getClassDefinition(classId: ClassId): ClassDefinition {
  return CLASS_CATALOG[classId];
}

export function getClassProgressionAtLevel(
  classId: ClassId,
  level: number,
  subclassOrPactId: string | null = null,
): ClassProgressionSnapshot {
  if (!Number.isSafeInteger(level) || level < 1 || level > 20) {
    throw new RangeError(`Level must be in [1, 20], got ${level}.`);
  }

  const def = CLASS_CATALOG[classId];
  const unlockedFeatures: string[] = [];
  for (let lvl = 1; lvl <= level; lvl += 1) {
    const features = def.milestoneFeaturesByLevel[lvl];
    if (features !== undefined) {
      unlockedFeatures.push(...features);
    }
  }

  let attacksPerAction: 1 | 2 | 3 | 4 = 1;
  if (classId === 'WARRIOR') {
    if (level >= 20) {
      attacksPerAction = 4;
    } else if (level >= 11) {
      attacksPerAction = 3;
    } else if (level >= 5) {
      attacksPerAction = 2;
    }
  } else if (
    ['MONK', 'BARBARIAN', 'PALADIN', 'RANGER', 'SHAMAN', 'BARD'].includes(classId) &&
    level >= 5
  ) {
    attacksPerAction = 2;
  }

  // 5.5e Weapon Masteries Known Scaling (Plan 1)
  let weaponMasterySlots = 0;
  switch (classId) {
    case 'WARRIOR':
      weaponMasterySlots = level >= 16 ? 6 : level >= 10 ? 5 : level >= 4 ? 4 : 3;
      break;
    case 'BARBARIAN':
      weaponMasterySlots = level >= 10 ? 4 : level >= 4 ? 3 : 2;
      break;
    case 'ROGUE':
      weaponMasterySlots = level >= 10 ? 3 : 2;
      break;
    case 'MONK':
    case 'PALADIN':
    case 'RANGER':
      weaponMasterySlots = 2;
      break;
    case 'SHAMAN':
    case 'BARD':
      weaponMasterySlots = level >= 5 ? 2 : 1;
      break;
    case 'WARLOCK':
      weaponMasterySlots = subclassOrPactId === 'PATRON_BLADE_PACT' ? 1 : 0;
      break;
    default:
      weaponMasterySlots = 0;
      break;
  }

  let maxSpellRank: SpellRank = 0;
  if (def.archetype === 'MYSTIC') {
    maxSpellRank = level >= 17 ? 5 : level >= 13 ? 4 : level >= 9 ? 3 : level >= 5 ? 2 : 1;
  } else if (def.archetype === 'HYBRID') {
    maxSpellRank = level >= 13 ? 3 : level >= 7 ? 2 : level >= 2 ? 1 : 0;
  }

  let martialArtsDieSides: 4 | 6 | 8 | 10 | 12 | null = null;
  if (classId === 'MONK') {
    martialArtsDieSides =
      level >= 20 ? 12 : level >= 17 ? 10 : level >= 11 ? 8 : level >= 5 ? 6 : 4;
  }

  let bardicInspirationDieSides: 6 | 8 | 10 | 12 | null = null;
  if (classId === 'BARD') {
    bardicInspirationDieSides = level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6;
  }

  let brutalCriticalExtraDice = 0;
  if (classId === 'BARBARIAN') {
    brutalCriticalExtraDice = level >= 17 ? 3 : level >= 13 ? 2 : level >= 9 ? 1 : 0;
  }

  let maxActiveSummons = 0;
  if (classId === 'SUMMONER') {
    maxActiveSummons = level >= 17 ? 3 : level >= 9 ? 2 : 1;
  }

  let maxActiveTotems = 0;
  if (classId === 'SHAMAN') {
    maxActiveTotems = level >= 20 ? 4 : level >= 5 ? 2 : level >= 2 ? 1 : 0;
  }

  const attributeCapOverrides: Partial<Record<AbilityId, number>> = {};
  if (level >= 20) {
    if (classId === 'BARBARIAN') {
      attributeCapOverrides.STR = 24;
      attributeCapOverrides.CON = 24;
    } else if (classId === 'MONK') {
      attributeCapOverrides.DEX = 22;
      attributeCapOverrides.WIS = 22;
    } else if (classId === 'MAGE') {
      attributeCapOverrides.INT = 22;
    }
  }

  return {
    classId,
    level,
    attacksPerAction,
    criticalHitMinNaturalRoll: classId === 'WARRIOR' && level >= 15 ? 19 : 20,
    weaponMasterySlots,
    hasTacticalMaster: classId === 'WARRIOR' && level >= 9,
    maxSpellRank,
    sneakAttackDiceCount: classId === 'ROGUE' ? Math.ceil(level / 2) : 0,
    martialArtsDieSides,
    brutalCriticalExtraDice,
    bardicInspirationDieSides,
    maxActiveSummons,
    maxActiveTotems,
    hasReliableTalent: classId === 'ROGUE' && level >= 11,
    hasEvasion:
      (classId === 'ROGUE' && level >= 7) ||
      (classId === 'MONK' && level >= 7) ||
      (classId === 'RANGER' && level >= 13),
    hasDiamondSoulAllSaves: classId === 'MONK' && level >= 14,
    hasPaladinCharismaAura: classId === 'PALADIN' && level >= 6,
    hasJackOfAllTrades: classId === 'BARD' && level >= 2,
    canDruidCastInWildShape: classId === 'DRUID' && level >= 13,
    attributeCapOverrides,
    unlockedFeatureKeys: unlockedFeatures,
  };
}
