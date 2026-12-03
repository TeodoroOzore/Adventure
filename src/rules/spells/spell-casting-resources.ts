import type { ActiveSummonedEntity, ActorState } from '../../core/contracts/actor-state.js';
import type {
  ClassResourceState,
  SummonEntityFamily,
} from '../../core/contracts/ancestries-and-classes.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { calculateProficiencyBonus } from '../attributes/ability-scores.js';
import type { ClassProgressionSnapshot } from '../classes/class-registry.js';
import { clampPoolToAvailable as clampPool } from '../classes/dual-resource-pools.js';
import {
  type SorcererMetamagicMod,
  calculateMetamagicCost,
} from '../classes/mystic/sorcerer/sorcerer-mechanics.js';
import { calculateSpellManaCost } from '../progression/level-and-feats.js';
import { calculateCrossClassMageManaSurcharge } from './mage-external-study.js';
import {
  type CastSpellOptions,
  type CastSpellOutcome,
  validateSpellCastEligibility,
} from './spell-casting-validation.js';
import { isNativeClassSpell } from './spell-catalog.js';
import type { SpellDefinition, SpellVariantDefinition } from './spell-types.js';
import { SUMMON_ENTITY_PROFILES } from './summon-entity-profiles.js';

export type { CastSpellOptions, CastSpellOutcome };

export interface PreparedSpellCastResources {
  readonly spell: SpellDefinition;
  readonly variant: SpellVariantDefinition | null;
  readonly prog: ClassProgressionSnapshot;
  readonly asRitual: boolean;
  readonly isSubtle: boolean;
  readonly metamagicMods: readonly SorcererMetamagicMod[];
  readonly isCrossClassMageCast: boolean;
  readonly erudDcPts: number;
  readonly useMageSovereignSurge: boolean;
  readonly faithSpent: number;
  readonly metamagicSpent: number;
  readonly favorSpent: number;
  readonly warlockFavorDcBonus: number;
  readonly warlockFavorBonusDice: number;
  readonly totalManaCost: number;
  readonly manaReservedForSummon: number;
  readonly bondReserved: number;
  readonly nextPrimary: ClassResourceState;
  readonly nextSecondary: ClassResourceState;
  readonly nextActiveSummons: ActiveSummonedEntity[];
  readonly nextCombatUses: Record<string, number>;
  readonly nextRacialUses: Record<string, number>;
}

export function prepareSpellCastResources(
  actor: ActorState,
  spellId: string,
  options?: CastSpellOptions,
): PreparedSpellCastResources {
  const { spell, variant, prog, asRitual, inCombat, isSubtle, metamagicMods } =
    validateSpellCastEligibility(actor, spellId, options);

  const isCrossClassMageCast = actor.classId === 'MAGE' && !isNativeClassSpell(spell, 'MAGE');
  const erudDiscountPts = options?.spendMageEruditionForManaDiscount ?? 0;
  const erudDcPts = options?.spendMageEruditionForDcBoost ?? 0;
  const totalErudSpent = erudDiscountPts + erudDcPts;

  if (totalErudSpent > 0) {
    if (actor.classId !== 'MAGE') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_mage');
    }
    if (isCrossClassMageCast) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.mage.erudition_requires_native_spell',
      );
    }
    if (erudDiscountPts > prog.mageMaxEruditionManaDiscountPts) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.mage.erudition_discount_cap_exceeded:${prog.mageMaxEruditionManaDiscountPts}`,
      );
    }
    if (erudDcPts > prog.mageMaxEruditionDcBoost) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.mage.erudition_dc_cap_exceeded:${prog.mageMaxEruditionDcBoost}`,
      );
    }
    if (totalErudSpent > actor.classResources.secondary.current) {
      throw new CommandRejectedError(
        'INSUFFICIENT_RESOURCE',
        'error.resource.insufficient:ERUDITION',
      );
    }
  }

  // Priest Exclusive Spells strictly require and consume 1 FAITH in addition to MANA!
  const faithSpent = actor.classId === 'PRIEST' && spell.exclusiveToClass === 'PRIEST' ? 1 : 0;
  if (faithSpent > 0 && actor.classResources.secondary.current < faithSpent) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.priest.exclusive_requires_faith',
    );
  }

  // Sorcerer Metamagic validation & cost
  let metamagicSpent = 0;
  let usedSorcererCapstoneDiscount = false;
  if (metamagicMods.length > 0) {
    if (actor.classId !== 'SORCERER') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_sorcerer');
    }
    if (metamagicMods.includes('TWINNED_SPELL') && spell.areaPattern !== 'SINGLE') {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.sorcerer.twinned_requires_single_target',
      );
    }
    const alreadyDiscounted =
      (actor.activeClassStates.combatTechniqueUses.sorc_capstone_meta_discount ?? 0) >= 1;
    metamagicSpent = calculateMetamagicCost(
      actor.level,
      spell.rank,
      metamagicMods,
      alreadyDiscounted,
    );
    if (metamagicSpent > actor.classResources.secondary.current) {
      throw new CommandRejectedError(
        'INSUFFICIENT_RESOURCE',
        'error.resource.insufficient:METAMAGIC',
      );
    }
    if (actor.level >= 20 && metamagicMods.length === 2 && !alreadyDiscounted) {
      usedSorcererCapstoneDiscount = true;
    }
  }

  // Warlock Patron Favor spend
  let favorSpent = 0;
  let warlockFavorDcBonus = 0;
  let warlockFavorBonusDice = 0;
  if (options?.spendWarlockFavorMode !== undefined) {
    if (actor.classId !== 'WARLOCK') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warlock');
    }
    favorSpent = options.spendWarlockFavorMode === 'APEX_OVERRIDE' ? 2 : 1;
    if (options.spendWarlockFavorMode === 'APEX_OVERRIDE' && actor.level < 14) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.warlock.apex_override_locked',
      );
    }
    if (actor.classResources.secondary.current < favorSpent) {
      throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FAVOR');
    }
    warlockFavorDcBonus = options.spendWarlockFavorMode === 'APEX_OVERRIDE' ? 2 : 1;
    warlockFavorBonusDice = options.spendWarlockFavorMode === 'APEX_OVERRIDE' ? 2 : 0;
  }

  const useMageSovereignSurge =
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    actor.level >= 20 &&
    spell.rank >= 3 &&
    options?.useArchmageSovereignSurge === true &&
    (actor.activeClassStates.combatTechniqueUses.mage_sovereign_surge ?? 0) < 1;

  const mageGrimoireMasteryReduction =
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    actor.level >= 18 &&
    (spell.rank === 1 || spell.rank === 2)
      ? 1
      : 0;

  const warlockDarkArcanum4Discount =
    actor.classId === 'WARLOCK' &&
    actor.level >= 13 &&
    spell.rank === 4 &&
    (actor.racialTraitUses.warlock_dark_arcanum_4_discount ?? 0) < 1
      ? 5
      : 0;

  // Strict global rule: NO leveled spell passively costs 0 Mana! Only Erudition discount can reach 0.
  const baseManaCost = calculateSpellManaCost(spell.rank, {
    asRitual,
    passiveCostReduction:
      mageGrimoireMasteryReduction + (useMageSovereignSurge ? 2 : 0) + warlockDarkArcanum4Discount,
    eruditionDiscount: erudDiscountPts * 2,
  });

  const crossSurcharge = isCrossClassMageCast
    ? calculateCrossClassMageManaSurcharge(spell.rank)
    : 0;
  const variantDelta =
    spell.rank === 0 && !isCrossClassMageCast ? 0 : (variant?.manaCostDelta ?? 0);
  const totalManaCost = Math.max(0, baseManaCost + crossSurcharge + variantDelta);

  const manaReservedForSummon =
    isCrossClassMageCast && spell.bondReserveCost > 0 ? spell.bondReserveCost * 5 : 0;

  const usesPrimaryMana = actor.classResources.primary.id === 'MANA';
  const usesSecondaryMana = actor.classResources.secondary.id === 'MANA';
  if (!usesPrimaryMana && !usesSecondaryMana) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.no_mana_pool');
  }

  const activeManaPool = usesPrimaryMana
    ? actor.classResources.primary
    : actor.classResources.secondary;
  if (totalManaCost + manaReservedForSummon > activeManaPool.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  let nextPrimary = usesPrimaryMana
    ? {
        ...actor.classResources.primary,
        reserved: actor.classResources.primary.reserved + manaReservedForSummon,
        current: actor.classResources.primary.current - totalManaCost - manaReservedForSummon,
      }
    : actor.classResources.primary;

  let nextSecondary = usesSecondaryMana
    ? clampPool(
        actor.classResources.secondary,
        actor.classResources.secondary.current - totalManaCost,
      )
    : actor.classResources.secondary;

  let bondReserved = 0;
  const nextActiveSummons = [...actor.activeClassStates.activeSummons];
  let nextCombatUses = { ...actor.activeClassStates.combatTechniqueUses };
  let nextRacialUses = { ...actor.racialTraitUses };

  if (warlockDarkArcanum4Discount > 0) {
    nextRacialUses = { ...nextRacialUses, warlock_dark_arcanum_4_discount: 1 };
  }
  if (useMageSovereignSurge) {
    nextCombatUses = { ...nextCombatUses, mage_sovereign_surge: 1 };
  }
  if (usedSorcererCapstoneDiscount) {
    nextCombatUses = { ...nextCombatUses, sorc_capstone_meta_discount: 1 };
  }

  if (actor.classId === 'SUMMONER' && spell.bondReserveCost > 0) {
    const efficientTetherDiscount =
      actor.level >= 18 && nextActiveSummons.length === 0 && spell.rank <= 3 ? 1 : 0;
    const requiredBond = Math.max(1, spell.bondReserveCost - efficientTetherDiscount);

    // If summon slots are full, peacefully replace oldest summon first
    if (nextActiveSummons.length >= prog.maxActiveSummons && nextActiveSummons.length > 0) {
      const oldest = nextActiveSummons.shift();
      if (oldest !== undefined) {
        const nextRes = Math.max(0, nextSecondary.reserved - oldest.bondReserved);
        nextSecondary = {
          ...nextSecondary,
          reserved: nextRes,
          current: Math.min(
            nextSecondary.max - nextRes,
            nextSecondary.current + oldest.bondReserved,
          ),
        };
      }
    }

    if (nextSecondary.current < requiredBond) {
      throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
    }
    bondReserved = requiredBond;
    nextSecondary = {
      ...nextSecondary,
      reserved: nextSecondary.reserved + bondReserved,
      current: nextSecondary.current - bondReserved,
    };

    const profile = SUMMON_ENTITY_PROFILES[spell.id];
    const entityRank = (spell.rank >= 1 ? spell.rank : 1) as 1 | 2 | 3 | 4 | 5;
    const entityFamily: SummonEntityFamily = profile?.family ?? 'CREATURE';
    const constructHpBonus = entityFamily === 'CONSTRUCT' ? actor.level * 2 : 0;
    const reinforcedHpBonus = actor.level >= 10 ? actor.level : 0;
    const entityHpMax = 6 + 6 * entityRank + 3 * actor.level + constructHpBonus + reinforcedHpBonus;
    const profBonus = calculateProficiencyBonus(actor.level);
    const entityAc =
      11 + entityRank + Math.floor(profBonus / 2) + (entityFamily === 'CONSTRUCT' ? 2 : 0);

    const entityInstance: ActiveSummonedEntity = {
      instanceId: `summon_${spell.id.toLowerCase()}_${nextActiveSummons.length + 1}`,
      spellId: spell.id,
      family: entityFamily,
      rank: entityRank,
      hpCurrent: entityHpMax,
      hpMax: entityHpMax,
      tempHp: 0,
      armorClass: entityAc,
      position: options?.summonPosition ?? actor.combatPosition,
      bondReserved,
    };
    nextActiveSummons.push(entityInstance);
  } else if (actor.classId === 'MAGE') {
    const cantripErudGain =
      !isCrossClassMageCast && spell.rank === 0 ? (actor.level >= 18 ? 2 : 1) : 0;
    const matrixRecallErudGain =
      !isCrossClassMageCast && spell.id === 'ARCANE_MATRIX_RECALL' ? 4 : 0;
    nextSecondary = clampPool(
      nextSecondary,
      nextSecondary.current - totalErudSpent + cantripErudGain + matrixRecallErudGain,
    );
  } else if (actor.classId === 'PRIEST') {
    nextSecondary = clampPool(nextSecondary, nextSecondary.current - faithSpent);
  } else if (actor.classId === 'SORCERER') {
    const supercellGain = spell.id === 'PRIMORDIAL_SUPERCELL_CONVERGENCE' ? 2 : 0;
    nextSecondary = clampPool(
      nextSecondary,
      nextSecondary.current - metamagicSpent + supercellGain,
    );
  } else if (actor.classId === 'WARLOCK') {
    nextSecondary = clampPool(nextSecondary, nextSecondary.current - favorSpent);
  } else if (actor.classId === 'DRUID') {
    let essenceGain = 0;
    if (spell.rank === 0) {
      const used = nextCombatUses.druid_cantrip_essence ?? 0;
      if (inCombat && used < 2) {
        essenceGain = 1;
        nextCombatUses = { ...nextCombatUses, druid_cantrip_essence: used + 1 };
      }
    } else {
      essenceGain = spell.rank >= 3 ? 2 : 1;
    }
    nextSecondary = clampPool(nextSecondary, nextSecondary.current + essenceGain);
  }

  if (usesPrimaryMana && manaReservedForSummon === 0) {
    nextPrimary = clampPool(
      actor.classResources.primary,
      actor.classResources.primary.current - totalManaCost,
    );
  }

  return {
    spell,
    variant,
    prog,
    asRitual,
    isSubtle,
    metamagicMods,
    isCrossClassMageCast,
    erudDcPts,
    useMageSovereignSurge,
    faithSpent,
    metamagicSpent,
    favorSpent,
    warlockFavorDcBonus,
    warlockFavorBonusDice,
    totalManaCost,
    manaReservedForSummon,
    bondReserved,
    nextPrimary,
    nextSecondary,
    nextActiveSummons,
    nextCombatUses,
    nextRacialUses,
  };
}
