/**
 * Pure domain contracts for Actors (protagonist, companions/summons, NPCs),
 * racial categories, classes, dual resources, 13 damage types, 5.5e weapon masteries,
 * 5-tier equipment evolution (Base -> Legendary), attunement (max 3), and spells.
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

export const DAMAGE_TYPES = [
  'SLASHING',
  'PIERCING',
  'BLUDGEONING',
  'FIRE',
  'COLD',
  'LIGHTNING',
  'THUNDER',
  'POISON',
  'ACID',
  'NECROTIC',
  'RADIANT',
  'PSYCHIC',
  'ARCANE',
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const PHYSICAL_DAMAGE_TYPES: readonly DamageType[] = [
  'SLASHING',
  'PIERCING',
  'BLUDGEONING',
] as const;

export const WEAPON_CATEGORIES = [
  'SIMPLE_MELEE',
  'SIMPLE_RANGED',
  'MARTIAL_MELEE',
  'MARTIAL_RANGED',
  'ARCANE_FOCUS_STAFF',
  'NATURAL',
] as const;
export type WeaponCategory = (typeof WEAPON_CATEGORIES)[number];

export const WEAPON_PROPERTIES = [
  'LIGHT',
  'FINESSE',
  'HEAVY',
  'TWO_HANDED',
  'VERSATILE',
  'REACH',
  'THROWN',
  'RANGED',
  'LOADING',
  'FIREARM',
] as const;
export type WeaponProperty = (typeof WEAPON_PROPERTIES)[number];

export const WEAPON_MASTERIES = [
  'CLEAVE',
  'GRAZE',
  'NICK',
  'PUSH',
  'SAP',
  'SLOW',
  'TOPPLE',
  'VEX',
] as const;
export type WeaponMasteryId = (typeof WEAPON_MASTERIES)[number];

export const VISION_MODES = [
  'NORMAL',
  'LOW_LIGHT',
  'DARKVISION',
  'SUPERIOR_DARKVISION',
  'MARINE_DARKVISION',
] as const;
export type VisionMode = (typeof VISION_MODES)[number];

export const RACE_CATEGORIES = ['HUME', 'ELF', 'ORCUS', 'FERAL'] as const;
export type RaceCategoryId = (typeof RACE_CATEGORIES)[number];

export const RACE_IDS = [
  'HUMAN',
  'DWARF',
  'GOLIATH',
  'GNOME',
  'HIGH_ELF',
  'DARK_ELF',
  'SYLVAN_ELF',
  'OCEANIC_ELF',
  'ORC',
  'TROLL',
  'GOBLIN',
  'SAURIAN',
  'RATOSH',
  'GALIK',
] as const;
export type RaceId = (typeof RACE_IDS)[number];

export const CLASS_ARCHETYPES = ['MARTIAL', 'MYSTIC', 'HYBRID'] as const;
export type ClassArchetype = (typeof CLASS_ARCHETYPES)[number];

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

export const CLASS_RESOURCE_IDS = [
  'VIGOR',
  'MANA',
  'ADRENALINE',
  'SUBTERFUGE',
  'KI',
  'FURY',
  'CONCENTRATION',
  'FAITH',
  'METAMAGIC',
  'FAVOR',
  'BOND',
  'WILD_ESSENCE',
] as const;
export type ClassResourceId = (typeof CLASS_RESOURCE_IDS)[number];

export interface ClassResourceState {
  readonly id: ClassResourceId;
  readonly current: number;
  readonly max: number;
  readonly reserved: number;
}

export interface DualClassResources {
  readonly primary: ClassResourceState;
  readonly secondary: ClassResourceState;
}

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
  'FOCUS',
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

export const ITEM_RARITY_TIERS = ['BASE', 'ADVANCED', 'MAGIC', 'EPIC', 'LEGENDARY'] as const;
export type ItemRarityTier = (typeof ITEM_RARITY_TIERS)[number];

export const ITEM_MATERIAL_IDS = [
  // Base materials
  'IRON',
  'COMMON_STEEL',
  'ASH_WOOD',
  'CURED_LEATHER',
  'LINEN_CLOTH',
  'BRONZE',
  'CRYSTAL_GLASS',
  // Rare / Advanced materials
  'DEEPFORGE_STEEL',
  'ALCHEMICAL_SILVER',
  'COLD_IRON',
  'PRIMAL_BONE',
  'HARDENED_SCALE',
  'UMBRAL_SILK',
  'LUNAR_STEEL',
] as const;
export type ItemMaterialId = (typeof ITEM_MATERIAL_IDS)[number];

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

export const MAX_ATTUNED_ITEMS = 3 as const;

export const COMBAT_POSITIONS = ['MELEE', 'NEAR', 'FAR'] as const;
export type CombatPosition = (typeof COMBAT_POSITIONS)[number];

export const SPELL_CASTING_TIMES = ['ACTION', 'BONUS_ACTION', 'REACTION', 'RITUAL_ONLY'] as const;
export type SpellCastingTime = (typeof SPELL_CASTING_TIMES)[number];

export const SPELL_RANGE_MODES = [
  'SELF',
  'MELEE_TOUCH',
  'SHORT_NEAR',
  'LONG_FAR',
  'ALL_BANDS',
] as const;
export type SpellRangeMode = (typeof SPELL_RANGE_MODES)[number];

export const SPELL_AREA_PATTERNS = [
  'SINGLE',
  'CLEAVE_2',
  'CONE_MELEE',
  'BAND_BLAST',
  'LINE_PIERCE',
  'BARRIER_BETWEEN_BANDS',
  'ALL_ENEMIES',
  'REPOSITION',
] as const;
export type SpellAreaPattern = (typeof SPELL_AREA_PATTERNS)[number];

export const SPELL_TRADITIONS = [
  'EVOCATION',
  'ABJURATION',
  'CONJURATION',
  'DIVINATION',
  'ENCHANTMENT',
  'NECROMANCY',
  'TRANSMUTATION',
  'PRIMAL',
] as const;
export type SpellTradition = (typeof SPELL_TRADITIONS)[number];

export const SPELL_ACQUISITION_MODES = ['LEVEL_PROGRESSION', 'QUEST_OR_FACTION_REWARD'] as const;
export type SpellAcquisitionMode = (typeof SPELL_ACQUISITION_MODES)[number];

export interface ItemEnchantmentBonuses {
  readonly attackAndDamageBonus: number;
  readonly armorClassBonus: number;
  readonly spellDcBonus: number;
  readonly bonusElementalDamageType: DamageType | null;
  readonly bonusElementalDamageSides: 4 | 6 | 8 | null;
  readonly grantedResistance: DamageType | null;
  readonly bonusVigorMax: number;
  readonly bonusManaMax: number;
  readonly onHitConditionId: string | null;
}

export interface InventoryItem {
  readonly instanceId: string;
  readonly templateId: string;
  readonly nameKey: string;
  readonly customProperNameKey?: string | null;
  readonly loreHistoryKey?: string | null;
  readonly uniqueWorldKey?: string | null;
  readonly rarityTier?: ItemRarityTier;
  readonly materialId?: ItemMaterialId | null;
  readonly requiresAttunement?: boolean;
  readonly enchantmentBonuses?: ItemEnchantmentBonuses | null;
  readonly category: ItemCategory;
  readonly quantity: number;
  readonly unitsPerLoadBatch: number;
  readonly loadPerBatch: number;
  readonly equipSlot: EquipmentSlot | null;
  readonly armorClassBase: number | null;
  readonly armorWeightClass: ArmorWeightClass | null;
  readonly shieldAcBonus: number;
  readonly weaponCategory?: WeaponCategory | null;
  readonly weaponProperties?: readonly WeaponProperty[];
  readonly weaponMastery?: WeaponMasteryId | null;
  readonly weaponDamageSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly weaponDamageCount: number;
  readonly weaponVersatileDamageSides?: 6 | 8 | 10 | 12 | null;
  readonly weaponDamageType?: DamageType | null;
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

export interface ActorActiveClassStates {
  readonly furyActive: boolean;
  readonly wildShapeFormId: string | null;
  readonly markedTargetIds: readonly string[];
  readonly activeTotemIds: readonly string[];
  readonly imbuedElement: DamageType | null;
  readonly suppressedRegenUntilSecond: number | null;
  readonly vexAdvantageTargetId: string | null;
  readonly sappedNextAttackDisadvantage: boolean;
  readonly slowedPositionLock: boolean;
}

export interface ActorState {
  readonly id: string;
  readonly name: string;
  readonly kind: ActorKind;
  readonly ownerActorId: string | null;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly subclassOrPactId: string | null;
  readonly level: number;
  readonly experiencePoints: number;
  readonly combatPosition: CombatPosition;
  readonly baseAttributes: AbilityScores;
  readonly chosenRacialAttributes: readonly AbilityId[];
  readonly attributeMethod: AttributeGenerationMethod;
  readonly skillProficiencies: readonly SkillId[];
  readonly skillExpertise: readonly SkillId[];
  readonly savingThrowProficiencies: readonly AbilityId[];
  readonly weaponMasteries: readonly string[];
  readonly knownSpellIds: readonly string[];
  readonly unlockedRewardSpellIds: readonly string[];
  readonly attunedItemIds: readonly string[];
  readonly feats: readonly string[];
  readonly classResources: DualClassResources;
  readonly racialTraitUses: Readonly<Record<string, number>>;
  readonly activeClassStates: ActorActiveClassStates;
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
