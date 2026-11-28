import {
  type AbilityScores,
  type ActorState,
  type ClassId,
  type ClassResourceState,
  CommandRejectedError,
  type DamageType,
  type DualClassResources,
} from '../../core/index.js';
import { getRaceCategoryDefinition, getRaceDefinition } from '../ancestries/index.js';
import { calculateAbilityModifier } from '../dice/index.js';
import { type SpellRank, calculateSpellManaCost } from '../progression/index.js';
import { getClassDefinition, getClassProgressionAtLevel } from './index.js';

function applyPercentBonus(baseMax: number, percentBonus: number): number {
  if (percentBonus <= 0) {
    return baseMax;
  }
  const bonus = Math.max(1, Math.floor((baseMax * percentBonus) / 100));
  return baseMax + bonus;
}

export function computeMaxVigor(
  classId: ClassId,
  level: number,
  effectiveAttributes: AbilityScores,
  vigorPercentBonus = 0,
): number {
  const def = getClassDefinition(classId);
  const conMod = calculateAbilityModifier(effectiveAttributes.CON);
  let base: number;
  if (def.archetype === 'MARTIAL') {
    base = 10 + level * 4 + 2 * conMod;
  } else if (def.archetype === 'HYBRID') {
    base = 6 + level * 2 + conMod;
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
): number {
  const def = getClassDefinition(classId);
  const castAbility = def.spellcastingAbility ?? 'INT';
  const castMod = calculateAbilityModifier(effectiveAttributes[castAbility]);
  let base: number;
  if (def.archetype === 'MYSTIC') {
    base = 10 + level * 5 + 2 * castMod;
  } else if (def.archetype === 'HYBRID') {
    base = 6 + level * 3 + castMod;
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
): { readonly max: number; readonly startsFull: boolean } {
  const def = getClassDefinition(classId);
  if (def.archetype === 'HYBRID') {
    return {
      max: computeMaxMana(classId, level, effectiveAttributes, manaPercentBonus),
      startsFull: true,
    };
  }

  switch (def.secondaryResourceId) {
    case 'ADRENALINE':
      return { max: Math.min(10, 3 + Math.floor(level / 3)), startsFull: false };
    case 'SUBTERFUGE':
      return { max: 2 + Math.floor(level / 2), startsFull: true };
    case 'KI': {
      const wisMod = calculateAbilityModifier(effectiveAttributes.WIS);
      return { max: Math.max(2, level + Math.max(0, wisMod)), startsFull: true };
    }
    case 'FURY':
      return { max: 10, startsFull: false };
    case 'CONCENTRATION':
      return { max: 3 + Math.floor(level / 2), startsFull: false };
    case 'FAITH':
      return { max: 2 + Math.floor(level / 2), startsFull: true };
    case 'METAMAGIC': {
      const chaMod = calculateAbilityModifier(effectiveAttributes.CHA);
      return { max: Math.max(2, level + Math.max(0, chaMod)), startsFull: true };
    }
    case 'FAVOR':
      return { max: Math.min(10, 3 + Math.floor(level / 3)), startsFull: false };
    case 'BOND':
      return { max: 3 + Math.floor(level / 2), startsFull: true };
    case 'WILD_ESSENCE':
      return { max: 2 + Math.floor(level / 2), startsFull: true };
    default:
      return { max: 0, startsFull: false };
  }
}

export function createInitialDualResources(
  classId: ClassId,
  raceId: ActorState['raceId'],
  level: number,
  effectiveAttributes: AbilityScores,
): DualClassResources {
  const def = getClassDefinition(classId);
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);

  const primaryMax =
    def.primaryResourceId === 'VIGOR'
      ? computeMaxVigor(classId, level, effectiveAttributes, categoryDef.vigorMaxPercentBonus)
      : computeMaxMana(classId, level, effectiveAttributes, raceDef.manaMaxPercentBonus);

  const secondarySpec = computeSecondaryResourceSpec(
    classId,
    level,
    effectiveAttributes,
    raceDef.manaMaxPercentBonus,
  );

  const initialSecondaryCurrent =
    def.secondaryResourceId === 'FAVOR'
      ? Math.min(1, secondarySpec.max)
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

function clampPoolToAvailable(pool: ClassResourceState, nextCurrent: number): ClassResourceState {
  const maxAvailable = Math.max(0, pool.max - pool.reserved);
  return {
    ...pool,
    current: Math.max(0, Math.min(maxAvailable, nextCurrent)),
  };
}

export function recoverDualResourcesOnRest(
  actor: ActorState,
  effectiveAttributes: AbilityScores,
  restKind: 'SHORT_REST' | 'LONG_REST',
): DualClassResources {
  const { primary, secondary } = actor.classResources;

  const recoverPool = (pool: ClassResourceState): ClassResourceState => {
    const maxAvail = Math.max(0, pool.max - pool.reserved);
    if (restKind === 'LONG_REST') {
      if (pool.id === 'ADRENALINE' || pool.id === 'FURY') {
        return { ...pool, current: 0 };
      }
      if (pool.id === 'FAVOR') {
        return clampPoolToAvailable(pool, Math.max(pool.current, 1));
      }
      return { ...pool, current: maxAvail };
    }

    switch (pool.id) {
      case 'VIGOR': {
        const gain = Math.max(1, Math.floor(pool.max * 0.5));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'MANA': {
        const gain = Math.max(actor.level, Math.floor(pool.max * 0.25));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'SUBTERFUGE':
      case 'KI':
        return { ...pool, current: maxAvail };
      case 'FAITH':
      case 'WILD_ESSENCE':
      case 'METAMAGIC': {
        const gain = Math.max(1, Math.floor(pool.max * 0.5));
        return clampPoolToAvailable(pool, pool.current + gain);
      }
      case 'ADRENALINE':
      case 'FURY':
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

export function recoverPostCombatResources(
  actor: ActorState,
  effectiveAttributes: AbilityScores,
): DualClassResources {
  const conMod = calculateAbilityModifier(effectiveAttributes.CON);
  const { primary, secondary } = actor.classResources;

  const nextPrimary =
    primary.id === 'VIGOR'
      ? clampPoolToAvailable(primary, primary.current + Math.max(1, conMod))
      : primary;

  const nextSecondary =
    secondary.id === 'ADRENALINE' || secondary.id === 'FURY'
      ? { ...secondary, current: 0 }
      : secondary.id === 'KI' && actor.classId === 'MONK' && actor.level >= 20
        ? clampPoolToAvailable(secondary, Math.max(secondary.current, 4))
        : secondary;

  return { primary: nextPrimary, secondary: nextSecondary };
}

// --- Martial Class Mechanics ---

export function triggerWarriorAdrenaline(
  actor: ActorState,
  trigger: 'HIT' | 'DAMAGED' | 'CRITICAL_HIT',
): ActorState {
  if (actor.classId !== 'WARRIOR') {
    return actor;
  }
  const gain = trigger === 'CRITICAL_HIT' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + gain,
      ),
    },
  };
}

export function triggerRogueSubterfugeGain(actor: ActorState): ActorState {
  if (actor.classId !== 'ROGUE') {
    return actor;
  }
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + 1,
      ),
    },
  };
}

export function meditateMonkVigorToKi(actor: ActorState, vigorToConvert = 2): ActorState {
  if (actor.classId !== 'MONK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_monk');
  }
  if (actor.classResources.primary.current < vigorToConvert) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  return {
    ...actor,
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - vigorToConvert,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + 1,
      ),
    },
  };
}

export function gainBarbarianFury(
  actor: ActorState,
  trigger: 'DEALT_HIT' | 'TOOK_DAMAGE' | 'BELOW_HALF_HP',
): ActorState {
  if (actor.classId !== 'BARBARIAN') {
    return actor;
  }
  const delta = trigger === 'BELOW_HALF_HP' ? 3 : trigger === 'TOOK_DAMAGE' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + delta,
      ),
    },
  };
}

export function activateBarbarianFuryState(actor: ActorState): ActorState {
  if (actor.classId !== 'BARBARIAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_barbarian');
  }
  if (actor.classResources.secondary.current < 3 && actor.level < 20) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FURY');
  }
  const cost = actor.level >= 20 ? 0 : 3;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - cost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      furyActive: true,
    },
  };
}

// --- Mystic Class Mechanics ---

export function chargeMageConcentration(
  actor: ActorState,
  source: 'CANTRIP' | 'ANALYZE_ENEMY',
): ActorState {
  if (actor.classId !== 'MAGE') {
    return actor;
  }
  const gain = source === 'ANALYZE_ENEMY' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + gain,
      ),
    },
  };
}

export function castMageSpellWithConcentration(
  actor: ActorState,
  rank: SpellRank,
  options?: {
    readonly spendConcentrationForManaDiscount?: number;
    readonly spendConcentrationForDcBoost?: number;
    readonly asRitual?: boolean;
    readonly isNativeMageSpell?: boolean;
    readonly isHealingSpell?: boolean;
  },
): { readonly actor: ActorState; readonly manaSpent: number; readonly spellDcBonus: number } {
  if (actor.classId !== 'MAGE') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_mage');
  }
  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);
  if (rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  const isNative = options?.isNativeMageSpell !== false;
  const isHealing = options?.isHealingSpell === true;
  const discountPts = options?.spendConcentrationForManaDiscount ?? 0;
  const dcPts = options?.spendConcentrationForDcBoost ?? 0;
  const totalConcSpent = discountPts + dcPts;

  if (!isNative && totalConcSpent > 0) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.mage.concentration_requires_native_spell',
    );
  }

  if (totalConcSpent > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:CONCENTRATION',
    );
  }

  const crossClassSurcharge = isNative ? 0 : rank >= 3 ? 2 : 1;
  const archmageFree = isNative && !isHealing && actor.level >= 20 && (rank === 1 || rank === 2);

  const manaCost = archmageFree
    ? 0
    : calculateSpellManaCost(rank, {
        ...(options?.asRitual !== undefined ? { asRitual: options.asRitual } : {}),
        concentrationDiscount: discountPts * 2,
      }) + crossClassSurcharge;

  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const nextPrimary = clampPoolToAvailable(
    actor.classResources.primary,
    actor.classResources.primary.current - manaCost,
  );
  // Non-Mage studied spells never charge Concentration
  const concGainFromCantrip = isNative && rank === 0 ? 1 : 0;
  const nextSecondary = clampPoolToAvailable(
    actor.classResources.secondary,
    actor.classResources.secondary.current - totalConcSpent + concGainFromCantrip,
  );

  return {
    actor: {
      ...actor,
      classResources: { primary: nextPrimary, secondary: nextSecondary },
    },
    manaSpent: manaCost,
    spellDcBonus: dcPts,
  };
}

export function gainPriestFaith(
  actor: ActorState,
  trigger: 'DOGMA_ACT' | 'SAVED_DYING' | 'PURGED_CORRUPTION',
): ActorState {
  if (actor.classId !== 'PRIEST') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_priest');
  }
  const gain = trigger === 'SAVED_DYING' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + gain,
      ),
    },
  };
}

export function channelPriestDogma(
  actor: ActorState,
  effect: 'SANCTUARY_AEGIS' | 'DOGMA_REBUKE' | 'LIFT_FROM_AGONY',
  faithCost = 2,
): {
  readonly actor: ActorState;
  readonly damageOrHealBonus: number;
  readonly damageType: DamageType;
} {
  if (actor.classId !== 'PRIEST') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_priest');
  }
  const actualCost = actor.level >= 20 && effect === 'LIFT_FROM_AGONY' ? 0 : faithCost;
  if (actualCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FAITH');
  }

  const damageType: DamageType =
    actor.subclassOrPactId === 'DOGMA_ASHEN_URN' ? 'NECROTIC' : 'RADIANT';

  return {
    actor: {
      ...actor,
      classResources: {
        ...actor.classResources,
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - actualCost,
        ),
      },
    },
    damageOrHealBonus: actor.level * 2 + 4,
    damageType,
  };
}

export type SorcererMetamagicMod =
  | 'EMPOWER_DAMAGE'
  | 'TWIN_TARGETS'
  | 'INFLICT_ALTERED_STATE'
  | 'SELF_ARCANE_BOON';

export function castSorcererSpellWithMetamagic(
  actor: ActorState,
  rank: SpellRank,
  metamagicMods: readonly SorcererMetamagicMod[],
): {
  readonly actor: ActorState;
  readonly manaSpent: number;
  readonly metamagicSpent: number;
  readonly appliedMods: readonly SorcererMetamagicMod[];
} {
  if (actor.classId !== 'SORCERER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_sorcerer');
  }
  const maxSimultaneous = actor.level >= 17 ? 2 : 1;
  if (metamagicMods.length > maxSimultaneous) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.sorcerer.too_many_metamagic');
  }

  const manaCost = calculateSpellManaCost(rank);
  const metaCost = metamagicMods.reduce((sum, mod) => sum + (mod === 'TWIN_TARGETS' ? 2 : 1), 0);

  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  if (metaCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:METAMAGIC',
    );
  }

  return {
    actor: {
      ...actor,
      classResources: {
        primary: clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - manaCost,
        ),
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - metaCost,
        ),
      },
    },
    manaSpent: manaCost,
    metamagicSpent: metaCost,
    appliedMods: metamagicMods,
  };
}

export function adjustWarlockPatronFavor(
  actor: ActorState,
  event: 'COMMUNION_RITUAL' | 'CLAUSE_FULFILLED' | 'CLAUSE_BREACHED',
): ActorState {
  if (actor.classId !== 'WARLOCK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warlock');
  }
  const delta = event === 'CLAUSE_BREACHED' ? -2 : event === 'CLAUSE_FULFILLED' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + delta,
      ),
    },
  };
}

export function reserveSummonerBondForCreature(
  actor: ActorState,
  manaCost: number,
  bondReserveCost: number,
): ActorState {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  if (bondReserveCost <= 0 || !Number.isSafeInteger(bondReserveCost)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.summoner.invalid_bond_cost');
  }
  if (actor.classResources.primary.current < manaCost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  if (actor.classResources.secondary.current < bondReserveCost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
  }

  const nextBond: ClassResourceState = {
    ...actor.classResources.secondary,
    reserved: actor.classResources.secondary.reserved + bondReserveCost,
    current: actor.classResources.secondary.current - bondReserveCost,
  };

  return {
    ...actor,
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - manaCost,
      ),
      secondary: nextBond,
    },
  };
}

export function releaseSummonerBond(
  actor: ActorState,
  releasedReserve: number,
  options?: {
    readonly spendExtraBondForUltimate?: number;
    readonly restoreFreedToCurrent?: boolean;
  },
): ActorState {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  const extraCost = options?.spendExtraBondForUltimate ?? 0;
  if (extraCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
  }

  const actualRelease = Math.min(
    actor.classResources.secondary.reserved,
    Math.max(0, releasedReserve),
  );
  const nextReserved = actor.classResources.secondary.reserved - actualRelease;
  const refund = options?.restoreFreedToCurrent !== false ? actualRelease : 0;
  const maxAvail = Math.max(0, actor.classResources.secondary.max - nextReserved);

  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: {
        ...actor.classResources.secondary,
        reserved: nextReserved,
        current: Math.min(maxAvail, actor.classResources.secondary.current - extraCost + refund),
      },
    },
  };
}

export function castDruidSpellAndChargeEssence(actor: ActorState, rank: SpellRank): ActorState {
  if (actor.classId !== 'DRUID') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_druid');
  }
  const prog = getClassProgressionAtLevel('DRUID', actor.level, actor.subclassOrPactId);
  const isFullBeastShape =
    actor.activeClassStates.wildShapeFormId !== null &&
    actor.activeClassStates.wildShapeFormId !== 'PRIMAL_ASPECT_MINOR';

  if (isFullBeastShape && !prog.canDruidCastInWildShape) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.druid.cannot_cast_in_wild_shape_yet',
    );
  }

  const manaCost = calculateSpellManaCost(rank);
  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const essenceGain = rank === 0 ? 1 : 2;
  return {
    ...actor,
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - manaCost,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + essenceGain,
      ),
    },
  };
}

export function transformDruidWildShape(
  actor: ActorState,
  formId: string | null,
  essenceCost = 2,
): ActorState {
  if (actor.classId !== 'DRUID') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_druid');
  }
  if (formId === null) {
    return {
      ...actor,
      activeClassStates: { ...actor.activeClassStates, wildShapeFormId: null },
    };
  }

  // Levels 1-2 only unlock PRIMAL_ASPECT_MINOR (1 Essence); full beast forms unlock at Level 3+
  if (actor.level < 3 && formId !== 'PRIMAL_ASPECT_MINOR') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.druid.full_wild_shape_requires_level_3',
    );
  }

  const baseCost = formId === 'PRIMAL_ASPECT_MINOR' ? 1 : essenceCost;
  const actualCost = actor.level >= 20 ? 0 : baseCost;
  if (actualCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:WILD_ESSENCE',
    );
  }

  const tempHpGrant = formId === 'PRIMAL_ASPECT_MINOR' ? actor.level + 2 : actor.level * 3;

  return {
    ...actor,
    vitality: {
      ...actor.vitality,
      tempHp: Math.max(actor.vitality.tempHp, tempHpGrant),
    },
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - actualCost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      wildShapeFormId: formId,
    },
  };
}

// --- Hybrid Dual-Resource Mechanics (Vigor + Mana) ---

export function executePaladinOathSmite(
  actor: ActorState,
  vigorCost: number,
  manaInjected: number,
): {
  readonly actor: ActorState;
  readonly bonusDamageDiceD8: number;
  readonly damageType: DamageType;
} {
  if (actor.classId !== 'PALADIN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_paladin');
  }
  if (vigorCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (manaInjected <= 0 || manaInjected > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const damageType: DamageType =
    actor.subclassOrPactId === 'OATH_ASH' || actor.subclassOrPactId === 'OATH_VENGEANCE'
      ? 'NECROTIC'
      : 'RADIANT';

  return {
    actor: {
      ...actor,
      classResources: {
        primary: clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - vigorCost,
        ),
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - manaInjected,
        ),
      },
    },
    bonusDamageDiceD8: 1 + Math.floor(manaInjected / 2),
    damageType,
  };
}

export function castRangerHuntersMark(
  actor: ActorState,
  targetId: string,
  manaCost = 2,
): ActorState {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  if (manaCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  const existing = actor.activeClassStates.markedTargetIds;
  const nextMarked = existing.includes(targetId) ? existing : [...existing, targetId];
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - manaCost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      markedTargetIds: nextMarked,
    },
  };
}

export function executeRangerMarkedAttack(
  actor: ActorState,
  targetId: string,
  vigorCost = 2,
): {
  readonly actor: ActorState;
  readonly isQuarryMarked: boolean;
  readonly bonusMarkDieSides: 6 | 8 | 10 | null;
  readonly ignoresCover: boolean;
} {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  if (vigorCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  const isMarked = actor.activeClassStates.markedTargetIds.includes(targetId);
  const bonusDie: 6 | 8 | 10 | null = !isMarked
    ? null
    : actor.level >= 17
      ? 10
      : actor.level >= 9
        ? 8
        : 6;

  return {
    actor: {
      ...actor,
      classResources: {
        ...actor.classResources,
        primary: clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - vigorCost,
        ),
      },
    },
    isQuarryMarked: isMarked,
    bonusMarkDieSides: bonusDie,
    ignoresCover: isMarked,
  };
}

export function imbueShamanWeapon(
  actor: ActorState,
  element: 'FIRE' | 'COLD' | 'LIGHTNING' | 'THUNDER',
  manaCost = 2,
): ActorState {
  if (actor.classId !== 'SHAMAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_shaman');
  }
  if (manaCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - manaCost,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      imbuedElement: element,
    },
  };
}

export function deployShamanSpiritTotem(
  actor: ActorState,
  totemId: string,
  vigorCost = 1,
  manaCost = 2,
): ActorState {
  if (actor.classId !== 'SHAMAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_shaman');
  }
  const prog = getClassProgressionAtLevel('SHAMAN', actor.level, actor.subclassOrPactId);
  if (prog.maxActiveTotems <= 0) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.shaman.totems_locked');
  }
  const actualVigor = actor.level >= 20 ? 0 : vigorCost;
  const actualMana = actor.level >= 20 ? 1 : manaCost;
  if (actualVigor > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (actualMana > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const currentTotems = [...actor.activeClassStates.activeTotemIds];
  if (!currentTotems.includes(totemId)) {
    while (currentTotems.length >= prog.maxActiveTotems) {
      currentTotems.shift();
    }
    currentTotems.push(totemId);
  }

  return {
    ...actor,
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - actualVigor,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - actualMana,
      ),
    },
    activeClassStates: {
      ...actor.activeClassStates,
      activeTotemIds: currentTotems,
    },
  };
}

export function useBardicInspirationAndFlourish(
  actor: ActorState,
  vigorCost = 2,
  manaCost = 2,
): {
  readonly actor: ActorState;
  readonly inspirationDieSides: 6 | 8 | 10 | 12;
  readonly flourishAcBonus: number;
} {
  if (actor.classId !== 'BARD') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_bard');
  }
  if (vigorCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (manaCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const prog = getClassProgressionAtLevel('BARD', actor.level, actor.subclassOrPactId);
  const die = prog.bardicInspirationDieSides ?? 6;

  return {
    actor: {
      ...actor,
      classResources: {
        primary: clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - vigorCost,
        ),
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - manaCost,
        ),
      },
    },
    inspirationDieSides: die,
    flourishAcBonus: actor.level >= 10 ? 3 : 2,
  };
}
