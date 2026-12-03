import type { AbilityId } from '../../core/contracts/abilities-and-skills.js';
import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';
import { type SpellRank, getClassAsiOrFeatLevels } from '../progression/level-and-feats.js';
import { CLASS_CATALOG } from './class-registry.js';
import type { ClassProgressionSnapshot, SpellLearningQuota } from './class-types.js';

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
      weaponMasterySlots = 2;
      break;
    case 'PALADIN':
    case 'RANGER':
      weaponMasterySlots = level >= 9 ? 3 : 2;
      break;
    case 'SHAMAN':
    case 'BARD':
      weaponMasterySlots = level >= 5 ? 2 : 1;
      break;
    case 'WARLOCK':
      weaponMasterySlots =
        level >= 3 &&
        (subclassOrPactId === 'PACT_BLADE' || subclassOrPactId === 'PATRON_BLADE_PACT')
          ? 1
          : 0;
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

  let martialArtsDieSides: 6 | 8 | 10 | 12 | null = null;
  if (classId === 'MONK') {
    martialArtsDieSides = level >= 17 ? 12 : level >= 11 ? 10 : level >= 5 ? 8 : 6;
  }

  let warriorManeuverDieSides: 8 | 10 | 12 | null = null;
  let warriorActionSurgeMaxUses: 0 | 1 | 2 = 0;
  let warriorIndomitableMaxUses: 0 | 1 | 2 | 3 = 0;
  if (classId === 'WARRIOR') {
    warriorManeuverDieSides = level >= 17 ? 12 : level >= 11 ? 10 : level >= 3 ? 8 : null;
    warriorActionSurgeMaxUses = level >= 17 ? 2 : level >= 2 ? 1 : 0;
    warriorIndomitableMaxUses = level >= 17 ? 3 : level >= 13 ? 2 : level >= 9 ? 1 : 0;
  }

  let bardicInspirationDieSides: 6 | 8 | 10 | 12 | null = null;
  if (classId === 'BARD') {
    bardicInspirationDieSides = level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6;
  }

  let brutalCriticalExtraDice = 0;
  let barbarianFuryDamageBonus = 0;
  let barbarianBrutalStrikeDiceCount: 0 | 1 | 2 | 3 = 0;
  if (classId === 'BARBARIAN') {
    brutalCriticalExtraDice = level >= 17 ? 3 : level >= 13 ? 2 : level >= 9 ? 1 : 0;
    barbarianFuryDamageBonus = level >= 16 ? 4 : level >= 9 ? 3 : 2;
    barbarianBrutalStrikeDiceCount = level >= 17 ? 3 : level >= 13 ? 2 : level >= 9 ? 1 : 0;
  }

  let totalExpertiseSlots = def.initialExpertiseCount;
  if (classId === 'ROGUE' && level >= 6) {
    totalExpertiseSlots = 4;
  } else if (classId === 'BARD' && level >= 10) {
    totalExpertiseSlots = 4;
  } else if (classId === 'RANGER' && level >= 9) {
    totalExpertiseSlots = 2;
  }

  let maxActiveSummons = 0;
  if (classId === 'SUMMONER') {
    maxActiveSummons = level >= 17 ? 3 : level >= 9 ? 2 : 1;
  }

  let maxActiveTotems = 0;
  if (classId === 'SHAMAN') {
    maxActiveTotems = level >= 20 ? 4 : level >= 14 ? 3 : level >= 5 ? 2 : level >= 2 ? 1 : 0;
  }

  const bardMaxMagicalSecrets = classId === 'BARD' ? (level >= 14 ? 4 : level >= 10 ? 2 : 0) : 0;

  let warlockSpellEvolutionTier: 1 | 2 | 3 = 1;
  let warlockMaxInvocations = 0;
  if (classId === 'WARLOCK') {
    warlockSpellEvolutionTier = level >= 14 ? 3 : level >= 6 ? 2 : 1;
    warlockMaxInvocations =
      level >= 18
        ? 7
        : level >= 15
          ? 6
          : level >= 11
            ? 5
            : level >= 7
              ? 4
              : level >= 5
                ? 3
                : level >= 2
                  ? 2
                  : 0;
  }

  const attributeCapOverrides: Partial<Record<AbilityId, number>> = {};
  if (level >= 20) {
    if (classId === 'BARBARIAN') {
      attributeCapOverrides.STR = 24;
      attributeCapOverrides.CON = 24;
    } else if (classId === 'MONK') {
      attributeCapOverrides.DEX = 22;
      attributeCapOverrides.WIS = 22;
    } else if (classId === 'WARRIOR') {
      attributeCapOverrides.STR = 22;
      attributeCapOverrides.DEX = 22;
    } else if (classId === 'ROGUE') {
      attributeCapOverrides.DEX = 22;
    } else if (classId === 'MAGE' || classId === 'SUMMONER') {
      attributeCapOverrides.INT = 22;
    } else if (classId === 'PRIEST' || classId === 'DRUID') {
      attributeCapOverrides.WIS = 22;
    } else if (classId === 'SORCERER' || classId === 'WARLOCK') {
      attributeCapOverrides.CHA = 22;
    } else if (classId === 'PALADIN') {
      attributeCapOverrides.STR = 22;
      attributeCapOverrides.DEX = 22;
      attributeCapOverrides.CHA = 22;
    } else if (classId === 'RANGER') {
      attributeCapOverrides.STR = 22;
      attributeCapOverrides.DEX = 22;
      attributeCapOverrides.WIS = 22;
    } else if (classId === 'SHAMAN') {
      attributeCapOverrides.WIS = 22;
      attributeCapOverrides.CON = 22;
    } else if (classId === 'BARD') {
      attributeCapOverrides.CHA = 22;
      attributeCapOverrides.DEX = 22;
    }
  }

  return {
    classId,
    level,
    asiOrFeatLevels: getClassAsiOrFeatLevels(classId),
    totalExpertiseSlots,
    attacksPerAction,
    criticalHitMinNaturalRoll: classId === 'WARRIOR' && level >= 15 ? 19 : 20,
    weaponMasterySlots,
    hasTacticalMaster: classId === 'WARRIOR' && level >= 9,
    ignoresLoadingProperty:
      (classId === 'WARRIOR' && level >= 5) ||
      (classId === 'ROGUE' && level >= 5) ||
      (classId === 'RANGER' && level >= 6),
    maxSpellRank,
    warriorManeuverDieSides,
    warriorActionSurgeMaxUses,
    warriorIndomitableMaxUses,
    sneakAttackDiceCount: classId === 'ROGUE' ? Math.ceil(level / 2) : 0,
    rogueVitalAnatomyBonus: classId === 'ROGUE' && level >= 9 ? level : 0,
    rogueHasCunningStrike: classId === 'ROGUE' && level >= 5,
    rogueHasDeviousStrike: classId === 'ROGUE' && level >= 14,
    rogueHasElusive: classId === 'ROGUE' && level >= 18,
    martialArtsDieSides,
    monkFlurryStrikesCount: classId === 'MONK' ? (level >= 10 ? 3 : level >= 2 ? 2 : 0) : 0,
    monkHasKiEmpoweredStrikes: classId === 'MONK' && level >= 6,
    monkHasDiseaseImmunity: classId === 'MONK' && level >= 10,
    brutalCriticalExtraDice,
    barbarianFuryDamageBonus,
    barbarianBrutalStrikeDiceCount,
    barbarianHasTotemElementalResistances: classId === 'BARBARIAN' && level >= 6,
    barbarianHasFeralInstinct: classId === 'BARBARIAN' && level >= 7,
    barbarianHasIndomitableMight: classId === 'BARBARIAN' && level >= 18,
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
    druidHasBeastMultiattack: classId === 'DRUID' && level >= 5,
    druidHasDiseaseImmunity: classId === 'DRUID' && level >= 17,
    mageHasSculptSpells: classId === 'MAGE' && level >= 5,
    mageHasPotentEvocation: classId === 'MAGE' && level >= 6,
    mageMaxEruditionDcBoost: level >= 11 ? 2 : 1,
    mageMaxEruditionManaDiscountPts: level >= 11 ? 3 : 2,
    warlockSpellEvolutionTier,
    warlockMaxInvocations,
    bardMaxMagicalSecrets,
    attributeCapOverrides,
    unlockedFeatureKeys: unlockedFeatures,
  };
}

/**
 * Returns the approved thematic spell acquisition quota (without daily preparation)
 * for any class and level [1..20]. Rank V spells are unlocked via QUEST_OR_FACTION_REWARD.
 */
export function getSpellLearningQuotaAtLevel(classId: ClassId, level: number): SpellLearningQuota {
  const def = CLASS_CATALOG[classId];
  if (def.spellcastingAbility === null) {
    return {
      maxCantrips: 0,
      maxLeveledSpells: 0,
      maxSeedBonusSpells: 0,
      requiresMageGrimoireStudy: false,
      requiresBardRehearsal: false,
      requiresSummonerEntityBinding: false,
    };
  }

  switch (classId) {
    case 'MAGE':
      return {
        maxCantrips: level >= 10 ? 5 : level >= 4 ? 4 : 3,
        maxLeveledSpells: 4 + Math.max(0, (level - 1) * 2), // 4 at Lv 1 -> 42 capacity (38+ theses)
        maxSeedBonusSpells: null, // Unlimited scroll/grimoire transcription!
        requiresMageGrimoireStudy: true,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'PRIEST':
      return {
        maxCantrips: level >= 10 ? 5 : level >= 4 ? 4 : 3,
        maxLeveledSpells: Math.min(20, 2 + level),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'SORCERER':
      return {
        maxCantrips: level >= 10 ? 6 : level >= 4 ? 5 : 4,
        maxLeveledSpells: Math.min(16, 2 + Math.floor((level * 3) / 4)),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'DRUID':
      return {
        maxCantrips: level >= 10 ? 5 : level >= 4 ? 4 : 3,
        maxLeveledSpells: Math.min(15, 2 + Math.floor((level * 2) / 3)),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'SUMMONER':
      return {
        maxCantrips: level >= 10 ? 3 : 2,
        maxLeveledSpells: Math.min(12, 2 + Math.floor(level / 2)),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: true,
      };
    case 'WARLOCK':
      return {
        maxCantrips: level >= 10 ? 3 : 2, // + innate ARCANE_DISCHARGE
        maxLeveledSpells: Math.min(8, 1 + Math.floor((level + 1) / 2.5)),
        maxSeedBonusSpells: 2, // Strict compact pool (max +2 Patron clauses per seed)
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'BARD':
      return {
        maxCantrips: level >= 10 ? 4 : level >= 4 ? 3 : 2,
        maxLeveledSpells: level < 2 ? 0 : Math.min(13, 1 + Math.floor((level * 2) / 3)),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: true,
        requiresSummonerEntityBinding: false,
      };
    case 'SHAMAN':
      return {
        maxCantrips: level >= 10 ? 4 : level >= 4 ? 3 : 2,
        maxLeveledSpells: level < 2 ? 0 : Math.min(12, 1 + Math.floor((level * 3) / 5)),
        maxSeedBonusSpells: 3,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'PALADIN':
      return {
        maxCantrips: level < 2 ? 0 : 2,
        maxLeveledSpells: level < 2 ? 0 : Math.min(11, 1 + Math.floor(level / 2)),
        maxSeedBonusSpells: 2,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    case 'RANGER':
      return {
        maxCantrips: level < 2 ? 0 : level >= 10 ? 2 : 1,
        maxLeveledSpells: level < 2 ? 0 : Math.min(10, 1 + Math.floor(level / 2)),
        maxSeedBonusSpells: 2,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
    default:
      return {
        maxCantrips: 0,
        maxLeveledSpells: 0,
        maxSeedBonusSpells: 0,
        requiresMageGrimoireStudy: false,
        requiresBardRehearsal: false,
        requiresSummonerEntityBinding: false,
      };
  }
}
