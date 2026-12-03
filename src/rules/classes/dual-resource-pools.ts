import type { AbilityScores } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  ClassId,
  ClassResourceState,
  DualClassResources,
} from '../../core/contracts/ancestries-and-classes.js';
import { getRaceCategoryDefinition, getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { calculateAbilityModifier } from '../dice/d20-resolution.js';
import {
  MAX_EQUIPMENT_HYBRID_MANA_BONUS,
  MAX_EQUIPMENT_MANA_BONUS,
  MAX_EQUIPMENT_VIGOR_BONUS,
} from '../progression/level-and-feats.js';
import { getClassDefinition } from './class-registry.js';

function applyPercentBonus(baseMax: number, percentBonus: number): number {
  if (percentBonus === 0) {
    return baseMax;
  }
  return Math.floor((baseMax * (100 + percentBonus)) / 100);
}

export function clampPoolToAvailable(
  pool: ClassResourceState,
  nextCurrent: number,
): ClassResourceState {
  const maxAvailable = Math.max(0, pool.max - pool.reserved);
  return {
    ...pool,
    current: Math.max(0, Math.min(maxAvailable, nextCurrent)),
  };
}

export function computeMaxVigor(
  classId: ClassId,
  level: number,
  effectiveAttributes: AbilityScores,
  vigorPercentBonus = 0,
  equipmentBonusVigorMax = 0,
): number {
  const def = getClassDefinition(classId);
  const conMod = calculateAbilityModifier(effectiveAttributes.CON);
  const cappedEquipBonus = Math.min(MAX_EQUIPMENT_VIGOR_BONUS, Math.max(0, equipmentBonusVigorMax));
  let base: number;
  if (def.archetype === 'MARTIAL') {
    // Plan V1 Approved: 6 + 2 * level + CON mod (+ capped magical equipment bonus)
    base = 6 + level * 2 + conMod + cappedEquipBonus;
  } else if (def.archetype === 'HYBRID') {
    base = 4 + level + conMod + cappedEquipBonus;
  } else {
    return 0;
  }
  return applyPercentBonus(Math.max(4, base), vigorPercentBonus);
}

export function computeMaxMana(
  classId: ClassId,
  level: number,
  effectiveAttributes: AbilityScores,
  manaPercentBonus = 0,
  equipmentBonusManaMax = 0,
): number {
  const def = getClassDefinition(classId);
  const castAbility = def.spellcastingAbility ?? 'INT';
  const castMod = calculateAbilityModifier(effectiveAttributes[castAbility]);
  let base: number;
  if (def.archetype === 'MYSTIC') {
    // Plan M1 Approved: 4 + 4 * level + castMod + min(12, equipBonus)
    const cappedEquipBonus = Math.min(MAX_EQUIPMENT_MANA_BONUS, Math.max(0, equipmentBonusManaMax));
    base = 4 + level * 4 + castMod + cappedEquipBonus;
  } else if (def.archetype === 'HYBRID') {
    // Plan M1 Approved: 2 + 2 * level + castMod + min(8, equipBonus)
    const cappedEquipBonus = Math.min(
      MAX_EQUIPMENT_HYBRID_MANA_BONUS,
      Math.max(0, equipmentBonusManaMax),
    );
    base = 2 + level * 2 + castMod + cappedEquipBonus;
  } else {
    return 0;
  }
  return applyPercentBonus(Math.max(4, base), manaPercentBonus);
}

export function computeSecondaryResourceSpec(
  classId: ClassId,
  level: number,
  effectiveAttributes: AbilityScores,
  manaPercentBonus = 0,
  equipmentBonusManaMax = 0,
  vigorPercentBonus = 0,
  equipmentBonusVigorMax = 0,
): { readonly max: number; readonly startsFull: boolean } {
  const def = getClassDefinition(classId);
  if (def.archetype === 'HYBRID') {
    if (def.secondaryResourceId === 'VIGOR') {
      return {
        max: computeMaxVigor(
          classId,
          level,
          effectiveAttributes,
          vigorPercentBonus,
          equipmentBonusVigorMax,
        ),
        startsFull: true,
      };
    }
    return {
      max: computeMaxMana(
        classId,
        level,
        effectiveAttributes,
        manaPercentBonus,
        equipmentBonusManaMax,
      ),
      startsFull: true,
    };
  }

  switch (def.secondaryResourceId) {
    case 'ADRENALINE':
      // Reaches exact 10 at Level 20 (Lv 1: 3 -> Lv 20: 10)
      return { max: Math.min(10, 3 + Math.floor((level + 1) / 3)), startsFull: false };
    case 'SUBTERFUGE':
      // Compact anti-inflation curve: 2..8 across Levels 1..20
      return { max: 2 + Math.floor(level / 3), startsFull: true };
    case 'KI': {
      const wisMod = calculateAbilityModifier(effectiveAttributes.WIS);
      const wisTier = Math.min(2, Math.max(0, Math.floor(wisMod / 2)));
      return { max: Math.min(10, 2 + Math.floor(level / 3) + wisTier), startsFull: true };
    }
    case 'FURY':
      return { max: 10, startsFull: false };
    case 'ERUDITION':
      return { max: 3 + Math.floor(level / 2) + (level >= 20 ? 2 : 0), startsFull: false };
    case 'FAITH':
      return { max: 2 + Math.floor(level / 3) + (level >= 20 ? 2 : 0), startsFull: true };
    case 'METAMAGIC':
      return { max: 2 + Math.floor(level / 2) + (level >= 20 ? 2 : 0), startsFull: true };
    case 'FAVOR':
      return { max: Math.min(10, 3 + Math.floor(level / 3)), startsFull: false };
    case 'BOND':
      return { max: 3 + Math.floor(level / 2) + (level >= 20 ? 2 : 0), startsFull: true };
    case 'WILD_ESSENCE':
      return { max: 2 + Math.floor(level / 3) + (level >= 20 ? 2 : 0), startsFull: true };
    default:
      return { max: 0, startsFull: false };
  }
}

export function createInitialDualResources(
  classId: ClassId,
  raceId: ActorState['raceId'],
  level: number,
  effectiveAttributes: AbilityScores,
  equipmentBonuses?: {
    readonly bonusVigorMax?: number;
    readonly bonusManaMax?: number;
  },
): DualClassResources {
  const def = getClassDefinition(classId);
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const bonusVigorMax = equipmentBonuses?.bonusVigorMax ?? 0;
  const bonusManaMax = equipmentBonuses?.bonusManaMax ?? 0;

  const primaryMax =
    def.primaryResourceId === 'VIGOR'
      ? computeMaxVigor(
          classId,
          level,
          effectiveAttributes,
          categoryDef.vigorMaxPercentBonus,
          bonusVigorMax,
        )
      : computeMaxMana(
          classId,
          level,
          effectiveAttributes,
          raceDef.manaMaxPercentBonus,
          bonusManaMax,
        );

  const secondarySpec = computeSecondaryResourceSpec(
    classId,
    level,
    effectiveAttributes,
    raceDef.manaMaxPercentBonus,
    bonusManaMax,
    categoryDef.vigorMaxPercentBonus,
    bonusVigorMax,
  );

  const initialSecondaryCurrent =
    def.secondaryResourceId === 'FAVOR'
      ? Math.min(level >= 20 ? 4 : 2, secondarySpec.max)
      : secondarySpec.startsFull
        ? secondarySpec.max
        : 0;

  return {
    primary: {
      id: def.primaryResourceId,
      current: primaryMax,
      max: primaryMax,
      reserved: 0,
    },
    secondary: {
      id: def.secondaryResourceId,
      current: initialSecondaryCurrent,
      max: secondarySpec.max,
      reserved: 0,
    },
  };
}

export function recoverDualResourcesOnRest(
  actor: ActorState,
  effectiveAttributes: AbilityScores,
  restKind: 'SHORT_REST' | 'LONG_REST',
  options?: { readonly hitDiceSpent?: number },
): DualClassResources {
  const { primary, secondary } = actor.classResources;
  const hitDiceSpent = options?.hitDiceSpent ?? 1;

  const recoverPool = (pool: ClassResourceState): ClassResourceState => {
    if (restKind === 'LONG_REST') {
      if (pool.id === 'ADRENALINE' || pool.id === 'FURY' || pool.id === 'ERUDITION') {
        return { ...pool, reserved: 0, current: 0 };
      }
      if (pool.id === 'FAVOR') {
        const favorFloor = actor.level >= 20 ? 4 : 2;
        return clampPoolToAvailable({ ...pool, reserved: 0 }, Math.max(pool.current, favorFloor));
      }
      if (pool.id === 'BOND') {
        return { ...pool, reserved: 0, current: pool.max };
      }
      return { ...pool, reserved: 0, current: pool.max };
    }

    // Short Rest resource recovery strictly requires spending >= 1 Hit Die
    if (hitDiceSpent <= 0) {
      if (pool.id === 'ADRENALINE' || pool.id === 'FURY' || pool.id === 'ERUDITION') {
        return { ...pool, current: 0 };
      }
      return pool;
    }

    switch (pool.id) {
      case 'VIGOR': {
        const recoveryRatio = actor.classId === 'WARRIOR' && actor.level >= 7 ? 0.55 : 0.4;
        const gain = Math.max(1, Math.floor(pool.max * recoveryRatio));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'MANA': {
        const isFirstMageArcaneRecovery =
          actor.classId === 'MAGE' &&
          actor.level >= 2 &&
          (actor.racialTraitUses.mage_arcane_recovery_used ?? 0) < 1;
        const isWarlockPactCommunion = actor.classId === 'WARLOCK' && actor.level >= 2;
        const ratio = isFirstMageArcaneRecovery || isWarlockPactCommunion ? 0.35 : 0.2;
        const gain = Math.max(2, Math.floor(pool.max * ratio));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'SUBTERFUGE': {
        const gain = Math.max(1, Math.floor(pool.max / 2));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'KI': {
        const gain = Math.max(2, Math.floor(pool.max / 2));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'FAITH':
      case 'WILD_ESSENCE':
      case 'METAMAGIC':
      case 'BOND': {
        const gain = Math.max(1, Math.floor(pool.max * 0.5));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'FAVOR': {
        const gain = actor.classId === 'WARLOCK' && actor.level >= 2 ? 1 : 0;
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'ADRENALINE':
      case 'FURY':
      case 'ERUDITION':
        return { ...pool, current: 0 };
      default:
        return pool;
    }
  };

  void effectiveAttributes;
  return {
    primary: recoverPool(primary),
    secondary: recoverPool(secondary),
  };
}

/**
 * Post-combat resource cleanup (Anti-leak approved):
 * - NEVER grants free Vigor or Mana post-combat.
 * - Clears ephemeral combat momentum & scholarly focus pools (ADRENALINE, FURY, ERUDITION) to 0.
 */
export function recoverPostCombatResources(
  actor: ActorState,
  effectiveAttributes: AbilityScores,
): DualClassResources {
  void effectiveAttributes;
  const { primary, secondary } = actor.classResources;

  const nextSecondary =
    secondary.id === 'ADRENALINE' || secondary.id === 'FURY' || secondary.id === 'ERUDITION'
      ? { ...secondary, current: 0 }
      : secondary;

  return { primary, secondary: nextSecondary };
}

export function prepareActorForCombatStart(actor: ActorState): ActorState {
  let nextSecondary = actor.classResources.secondary;
  if (actor.classId === 'WARRIOR' && actor.level >= 17 && nextSecondary.id === 'ADRENALINE') {
    nextSecondary = clampPoolToAvailable(nextSecondary, Math.max(nextSecondary.current, 2));
  } else if (actor.classId === 'MONK' && actor.level >= 20 && nextSecondary.id === 'KI') {
    nextSecondary = clampPoolToAvailable(nextSecondary, Math.max(nextSecondary.current, 3));
  } else if (actor.classId === 'MAGE' && actor.level >= 20 && nextSecondary.id === 'ERUDITION') {
    nextSecondary = clampPoolToAvailable(nextSecondary, Math.max(nextSecondary.current, 4));
  } else if (actor.classId === 'PRIEST' && actor.level >= 20 && nextSecondary.id === 'FAITH') {
    nextSecondary = clampPoolToAvailable(nextSecondary, Math.max(nextSecondary.current, 3));
  } else if (
    actor.classId === 'SORCERER' &&
    actor.level >= 15 &&
    nextSecondary.id === 'METAMAGIC' &&
    nextSecondary.current === 0
  ) {
    nextSecondary = clampPoolToAvailable(nextSecondary, 2);
  } else if (
    actor.classId === 'DRUID' &&
    actor.level >= 20 &&
    nextSecondary.id === 'WILD_ESSENCE'
  ) {
    nextSecondary = clampPoolToAvailable(nextSecondary, Math.max(nextSecondary.current, 3));
  }

  let nextPrimary = actor.classResources.primary;
  if (actor.classId === 'BARD' && actor.level >= 20) {
    if (nextPrimary.current < 2) {
      nextPrimary = clampPoolToAvailable(nextPrimary, 2);
    }
    if (nextSecondary.current < 2) {
      nextSecondary = clampPoolToAvailable(nextSecondary, 2);
    }
  }

  let nextTempHp = actor.vitality.tempHp;
  if (
    actor.classId === 'WARLOCK' &&
    actor.activeClassStates.unlockedWarlockInvocations.includes('INVOCATION_FIENDISH_VIGOR')
  ) {
    const chaMod = calculateAbilityModifier(actor.baseAttributes.CHA);
    nextTempHp = Math.max(nextTempHp, actor.level + Math.max(1, chaMod));
  }

  return {
    ...actor,
    vitality: {
      ...actor.vitality,
      tempHp: nextTempHp,
    },
    classResources: {
      primary: nextPrimary,
      secondary: nextSecondary,
    },
    activeClassStates: {
      ...actor.activeClassStates,
      furyActive: false,
      recklessAssaultActive: false,
      patientDefenseActive: false,
      superiorDefenseActive: false,
      arcaneAegisActive: false,
      overchannelPrimed: false,
      prayerAdvantageActive: false,
      prayerDamageReduction: 0,
      innateSorceryRoundsRemaining: 0,
      quiveringPalmTargetId: null,
      tacticalAssessedTargetIds: [],
      combatTechniqueUses: {},
      swornEnemyTargetId: null,
      sovereignChampionActive: false,
      sovereignChampionRoundsRemaining: 0,
      activeSnareTraps: [],
      rangerNaturalVeilAdvantage: false,
      bardFlourishAcBonus: 0,
    },
  };
}

export function resetActorAfterCombat(
  actor: ActorState,
  effectiveAttributes: AbilityScores,
): ActorState {
  const nextResources = recoverPostCombatResources(actor, effectiveAttributes);
  return {
    ...actor,
    classResources: nextResources,
    activeClassStates: {
      ...actor.activeClassStates,
      furyActive: false,
      recklessAssaultActive: false,
      patientDefenseActive: false,
      superiorDefenseActive: false,
      activeConcentrationSpellId: null,
      arcaneAegisActive: false,
      overchannelPrimed: false,
      prayerAdvantageActive: false,
      prayerDamageReduction: 0,
      innateSorceryRoundsRemaining: 0,
      quiveringPalmTargetId: null,
      tacticalAssessedTargetIds: [],
      combatTechniqueUses: {},
      vexAdvantageTargetId: null,
      sappedNextAttackDisadvantage: false,
      slowedPositionLock: false,
      markedTargetIds: [],
      activeTotemIds: [],
      activeTotemRounds: {},
      imbuedElement: null,
      offHandImbuedElement: null,
      swornEnemyTargetId: null,
      sovereignChampionActive: false,
      sovereignChampionRoundsRemaining: 0,
      activeSnareTraps: [],
      rangerNaturalVeilAdvantage: false,
      bardFlourishAcBonus: 0,
    },
  };
}
