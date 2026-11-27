import {
  type AbilityScores,
  type ActorState,
  type ClassId,
  type ClassResourceState,
  CommandRejectedError,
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
      // Builds dynamically in combat: 3 at Lv1 up to 10 at Lv20
      return { max: Math.min(10, 3 + Math.floor(level / 3)), startsFull: false };
    case 'SUBTERFUGE':
      // Starts full, refills on short rest & advantage/dodge: 2 + floor(level / 2)
      return { max: 2 + Math.floor(level / 2), startsFull: true };
    case 'KI': {
      const wisMod = calculateAbilityModifier(effectiveAttributes.WIS);
      return { max: Math.max(2, level + Math.max(0, wisMod)), startsFull: true };
    }
    case 'FURY':
      // Accumulates 0..10 in combat
      return { max: 10, startsFull: false };
    case 'CONCENTRATION':
      // Charges via cantrips/analysis: 3 at Lv1 up to 12 at Lv20
      return { max: 3 + Math.floor(level / 2), startsFull: false };
    case 'FAITH':
      return { max: 2 + Math.floor(level / 2), startsFull: true };
    case 'METAMAGIC': {
      const chaMod = calculateAbilityModifier(effectiveAttributes.CHA);
      return { max: Math.max(2, level + Math.max(0, chaMod)), startsFull: true };
    }
    case 'FAVOR':
      // Contract favor with Patron: scales 3..10, starts at 2 initial pact credit
      return { max: Math.min(10, 3 + Math.floor(level / 3)), startsFull: false };
    case 'BOND':
      // Symbiotic capacity for permanent/active summons & ultimates: scales 3..12
      return { max: 3 + Math.floor(level / 2), startsFull: true };
    case 'WILD_ESSENCE':
      // Charges via cantrips/spells & rests: scales 2..12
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
        // Warlock Favor persists as contract balance (does not wipe or magically max out without clauses)
        return clampPoolToAvailable(pool, Math.max(pool.current, 1));
      }
      return { ...pool, current: maxAvail };
    }

    // SHORT_REST (1h)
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

// --- Specific Class Mechanics ---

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
  },
): { readonly actor: ActorState; readonly manaSpent: number; readonly spellDcBonus: number } {
  if (actor.classId !== 'MAGE') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_mage');
  }
  const prog = getClassProgressionAtLevel(actor.classId, actor.level);
  if (rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  const discountPts = options?.spendConcentrationForManaDiscount ?? 0;
  const dcPts = options?.spendConcentrationForDcBoost ?? 0;
  const totalConcSpent = discountPts + dcPts;

  if (totalConcSpent > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:CONCENTRATION',
    );
  }

  const manaCost =
    actor.level >= 20 && (rank === 1 || rank === 2)
      ? 0
      : calculateSpellManaCost(rank, {
          ...(options?.asRitual !== undefined ? { asRitual: options.asRitual } : {}),
          concentrationDiscount: discountPts * 2,
        });

  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const nextPrimary = clampPoolToAvailable(
    actor.classResources.primary,
    actor.classResources.primary.current - manaCost,
  );
  const concGainFromCantrip = rank === 0 ? 1 : 0;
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
  const prog = getClassProgressionAtLevel('DRUID', actor.level);
  if (actor.activeClassStates.wildShapeFormId !== null && !prog.canDruidCastInWildShape) {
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

  const actualCost = actor.level >= 20 ? 0 : essenceCost;
  if (actualCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:WILD_ESSENCE',
    );
  }

  return {
    ...actor,
    vitality: {
      ...actor.vitality,
      tempHp: Math.max(actor.vitality.tempHp, actor.level * 3),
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

export function executePaladinOathSmite(
  actor: ActorState,
  vigorCost: number,
  manaInjected: number,
): { readonly actor: ActorState; readonly bonusDamageDiceD8: number } {
  if (actor.classId !== 'PALADIN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_paladin');
  }
  if (vigorCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (manaInjected <= 0 || manaInjected > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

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
  };
}
