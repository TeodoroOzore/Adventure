/**
 * Core contracts for base ability scores, generation methods, skills, and tactical bands.
 */

export const ABILITY_IDS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;
export type AbilityId = (typeof ABILITY_IDS)[number];

export type AbilityScores = Readonly<Record<AbilityId, number>>;

export const ATTRIBUTE_GENERATION_METHODS = [
  'STANDARD_ARRAY',
  'POINT_BUY',
  'ROLLED_4D6_DROP_LOWEST',
] as const;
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

export const COMBAT_POSITIONS = ['MELEE', 'NEAR', 'FAR'] as const;
export type CombatPosition = (typeof COMBAT_POSITIONS)[number];
