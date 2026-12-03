import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';
import type { ClassDefinition, ClassWorldInteractionProfile } from './class-types.js';
import { BARD_CLASS, BARD_WORLD_PROFILE } from './hybrid/bard/bard-definition.js';
import { PALADIN_CLASS, PALADIN_WORLD_PROFILE } from './hybrid/paladin/paladin-definition.js';
import { RANGER_CLASS, RANGER_WORLD_PROFILE } from './hybrid/ranger/ranger-definition.js';
import { SHAMAN_CLASS, SHAMAN_WORLD_PROFILE } from './hybrid/shaman/shaman-definition.js';
import {
  BARBARIAN_CLASS,
  BARBARIAN_WORLD_PROFILE,
} from './martial/barbarian/barbarian-definition.js';
import { MONK_CLASS, MONK_WORLD_PROFILE } from './martial/monk/monk-definition.js';
import { ROGUE_CLASS, ROGUE_WORLD_PROFILE } from './martial/rogue/rogue-definition.js';
import { WARRIOR_CLASS, WARRIOR_WORLD_PROFILE } from './martial/warrior/warrior-definition.js';
import { DRUID_CLASS, DRUID_WORLD_PROFILE } from './mystic/druid/druid-definition.js';
import { MAGE_CLASS, MAGE_WORLD_PROFILE } from './mystic/mage/mage-definition.js';
import { PRIEST_CLASS, PRIEST_WORLD_PROFILE } from './mystic/priest/priest-definition.js';
import { SORCERER_CLASS, SORCERER_WORLD_PROFILE } from './mystic/sorcerer/sorcerer-definition.js';
import { SUMMONER_CLASS, SUMMONER_WORLD_PROFILE } from './mystic/summoner/summoner-definition.js';
import { WARLOCK_CLASS, WARLOCK_WORLD_PROFILE } from './mystic/warlock/warlock-definition.js';

export type {
  ClassDefinition,
  ClassProgressionSnapshot,
  ClassWorldInteractionProfile,
  ClassWorldVectorSpec,
  SpellLearningQuota,
  UnarmoredDefenseFormula,
  WorldInteractionVectorId,
} from './class-types.js';
export { WORLD_INTERACTION_VECTORS } from './class-types.js';
export {
  WARRIOR_ADAPTIVE_DOCTRINES,
  type WarriorAdaptiveDoctrineId,
  type WarriorDoctrineModifiers,
  resolveWarriorAdaptiveDoctrine,
} from './martial/warrior/warrior-definition.js';

export const CLASS_CATALOG: Readonly<Record<ClassId, ClassDefinition>> = {
  WARRIOR: WARRIOR_CLASS,
  ROGUE: ROGUE_CLASS,
  MONK: MONK_CLASS,
  BARBARIAN: BARBARIAN_CLASS,
  MAGE: MAGE_CLASS,
  PRIEST: PRIEST_CLASS,
  SORCERER: SORCERER_CLASS,
  WARLOCK: WARLOCK_CLASS,
  SUMMONER: SUMMONER_CLASS,
  DRUID: DRUID_CLASS,
  PALADIN: PALADIN_CLASS,
  RANGER: RANGER_CLASS,
  SHAMAN: SHAMAN_CLASS,
  BARD: BARD_CLASS,
} as const;

export const MARTIAL_WORLD_PROFILES: Readonly<
  Record<'WARRIOR' | 'ROGUE' | 'MONK' | 'BARBARIAN', ClassWorldInteractionProfile>
> = {
  WARRIOR: WARRIOR_WORLD_PROFILE,
  ROGUE: ROGUE_WORLD_PROFILE,
  MONK: MONK_WORLD_PROFILE,
  BARBARIAN: BARBARIAN_WORLD_PROFILE,
} as const;

export const MYSTIC_WORLD_PROFILES: Readonly<
  Record<
    'MAGE' | 'PRIEST' | 'SORCERER' | 'WARLOCK' | 'SUMMONER' | 'DRUID',
    ClassWorldInteractionProfile
  >
> = {
  MAGE: MAGE_WORLD_PROFILE,
  PRIEST: PRIEST_WORLD_PROFILE,
  SORCERER: SORCERER_WORLD_PROFILE,
  WARLOCK: WARLOCK_WORLD_PROFILE,
  SUMMONER: SUMMONER_WORLD_PROFILE,
  DRUID: DRUID_WORLD_PROFILE,
} as const;

export const HYBRID_WORLD_PROFILES: Readonly<
  Record<'PALADIN' | 'RANGER' | 'SHAMAN' | 'BARD', ClassWorldInteractionProfile>
> = {
  PALADIN: PALADIN_WORLD_PROFILE,
  RANGER: RANGER_WORLD_PROFILE,
  SHAMAN: SHAMAN_WORLD_PROFILE,
  BARD: BARD_WORLD_PROFILE,
} as const;

export function getMartialWorldProfile(classId: ClassId): ClassWorldInteractionProfile | null {
  if (
    classId === 'WARRIOR' ||
    classId === 'ROGUE' ||
    classId === 'MONK' ||
    classId === 'BARBARIAN'
  ) {
    return MARTIAL_WORLD_PROFILES[classId];
  }
  return null;
}

export function getClassWorldProfile(classId: ClassId): ClassWorldInteractionProfile | null {
  if (
    classId === 'WARRIOR' ||
    classId === 'ROGUE' ||
    classId === 'MONK' ||
    classId === 'BARBARIAN'
  ) {
    return MARTIAL_WORLD_PROFILES[classId];
  }
  if (
    classId === 'MAGE' ||
    classId === 'PRIEST' ||
    classId === 'SORCERER' ||
    classId === 'WARLOCK' ||
    classId === 'SUMMONER' ||
    classId === 'DRUID'
  ) {
    return MYSTIC_WORLD_PROFILES[classId];
  }
  if (classId === 'PALADIN' || classId === 'RANGER' || classId === 'SHAMAN' || classId === 'BARD') {
    return HYBRID_WORLD_PROFILES[classId];
  }
  return null;
}

export function getClassDefinition(classId: ClassId): ClassDefinition {
  return CLASS_CATALOG[classId];
}
export {
  getClassProgressionAtLevel,
  getSpellLearningQuotaAtLevel,
} from './class-progression-resolver.js';
