/**
 * Pure domain contracts for Actors (protagonist, future companions/summons, NPCs),
 * racial categories, classes, skills, inventory load, conditions, and death saves.
 * Stored in core contracts so GameState, persistence, and i18n share strict types
 * without violating downward layer dependencies.
 */

export const ABILITY_IDS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;
export type AbilityId = (typeof ABILITY_IDS)[number];

export type AbilityScores = Readonly<Record<AbilityId, number>>;

export const ATTRIBUTE_GENERATION_METHODS = ['STANDARD_ARRAY', 'POINT_BUY'] as const;
export type AttributeGenerationMethod = (typeof ATTRIBUTE_GENERATION_METHODS)[number];

export const SKILL_IDS = [
  'ATHLETICS',
  'ACROBATICS',
  'SLEIGHT_OF_HAND',
  'STEALTH',
  'ARCANA',
  'HISTORY',
  'INVESTIGATION',
  'NATURE',
  'RELIGION',
  'ANIMAL_HANDLING',
  'INSIGHT',
  'MEDICINE',
  'PERCEPTION',
  'SURVIVAL',
  'DECEPTION',
  'INTIMIDATION',
  'PERFORMANCE',
  'PERSUASION',
] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export const RACE_CATEGORIES = ['HUME', 'ELF', 'ORCUS', 'FERAL'] as const;
export type RaceCategoryId = (typeof RACE_CATEGORIES)[number];

export const RACE_IDS = [
  // Hume
  'HUMAN',
  'DWARF',
  'GOLIATH',
  'GNOME',
  // Elfos
  'HIGH_ELF',
  'DARK_ELF',
  'SYLVAN_ELF',
  'OCEANIC_ELF',
  // Orcus
  'ORC',
  'TROLL',
  'GOBLIN',
  // Feral
  'SAURIAN',
  'RATOSH',
  'GALIK',
] as const;
export type RaceId = (typeof RACE_IDS)[number];

export const CLASS_IDS = [
  'WARRIOR',
  'MONK',
  'PALADIN',
  'PRIEST',
  'RANGER',
  'ROGUE',
  'MAGE',
  'SORCERER',
  'BARD',
  'WARLOCK',
  'BARBARIAN',
  'DRUID',
  'SUMMONER',
  'SHAMAN',
] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export const ACTOR_KINDS = [
  'PROTAGONIST',
  'COMPANION',
  'ALLY',
  'SUBORDINATE',
  'FAMILIAR',
  'SUMMON',
  'NPC',
] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const LIFE_STATES = ['ALIVE', 'AGONY', 'STABILIZED', 'DEAD'] as const;
export type LifeState = (typeof LIFE_STATES)[number];

export const CONDITION_CATEGORIES = ['PHYSICAL', 'MENTAL', 'DISEASE'] as const;
export type ConditionCategory = (typeof CONDITION_CATEGORIES)[number];

export interface AppliedCondition {
  readonly conditionId: string;
  readonly category: ConditionCategory;
  readonly severity: number;
  readonly remainingSeconds: number | null;
  readonly elapsedDiseaseSeconds: number;
  readonly consecutiveSaves: number;
  readonly sourceKey: string;
}

export const ITEM_CATEGORIES = [
  'WEAPON',
  'ARMOR',
  'BOOTS',
  'HELM',
  'GLOVES',
  'NECKLACE',
  'RING',
  'AMULET',
  'ACCESSORY',
  'CLOAK',
  'SHIELD',
  'CONSUMABLE',
  'TOOL',
  'TREASURE',
  'QUEST_ITEM',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ARMOR_WEIGHT_CLASSES = ['CLOTHING', 'LIGHT', 'MEDIUM', 'HEAVY'] as const;
export type ArmorWeightClass = (typeof ARMOR_WEIGHT_CLASSES)[number];

export const EQUIPMENT_SLOTS = [
  'mainHand',
  'offHand',
  'armor',
  'cloak',
  'feet',
  'head',
  'accessory',
  'hands',
  'neck',
  'ring1',
  'ring2',
  'amulet',
] as const;
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export interface InventoryItem {
  readonly instanceId: string;
  readonly templateId: string;
  readonly nameKey: string;
  readonly category: ItemCategory;
  readonly quantity: number;
  readonly unitsPerLoadBatch: number;
  readonly loadPerBatch: number;
  readonly equipSlot: EquipmentSlot | null;
  readonly armorClassBase: number | null;
  readonly armorWeightClass: ArmorWeightClass | null;
  readonly shieldAcBonus: number;
  readonly weaponDamageSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly weaponDamageCount: number;
  readonly isFinesseWeapon: boolean;
}

export type EquippedItems = Readonly<Record<EquipmentSlot, string | null>>;

export interface DeathSaveCounters {
  readonly successes: number;
  readonly failures: number;
}

export interface ActorVitalityState {
  readonly hpCurrent: number;
  readonly hpBaseMax: number;
  readonly tempHp: number;
  readonly lifeState: LifeState;
  readonly deathSaves: DeathSaveCounters;
  readonly causeOfDeathKey: string | null;
}

export interface ActorState {
  readonly id: string;
  readonly name: string;
  readonly kind: ActorKind;
  readonly ownerActorId: string | null;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly level: number;
  readonly baseAttributes: AbilityScores;
  readonly attributeMethod: AttributeGenerationMethod;
  readonly skillProficiencies: readonly SkillId[];
  readonly savingThrowProficiencies: readonly AbilityId[];
  readonly vitality: ActorVitalityState;
  readonly inventory: readonly InventoryItem[];
  readonly equipment: EquippedItems;
  readonly conditions: readonly AppliedCondition[];
}

export interface FallenHeroMemorial {
  readonly memorialVersion: 1;
  readonly characterId: string;
  readonly name: string;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly level: number;
  readonly masterSeed: string;
  readonly finalTurnNumber: number;
  readonly finalTotalSeconds: number;
  readonly causeOfDeathKey: string;
  readonly baseAttributes: AbilityScores;
  readonly activeConditionIdsAtDeath: readonly string[];
  readonly integritySha256: string;
}
