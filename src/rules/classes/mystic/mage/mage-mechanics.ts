import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { type SpellRank, calculateSpellManaCost } from '../../../progression/level-and-feats.js';
import { getClassProgressionAtLevel } from '../../class-registry.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function chargeMageErudition(
  actor: ActorState,
  source: 'CANTRIP' | 'ANALYZE_ENEMY' | 'COUNTERSPELL',
): ActorState {
  if (actor.classId !== 'MAGE') {
    return actor;
  }
  const cantripGain = actor.level >= 18 ? 2 : 1;
  const gain = source === 'CANTRIP' ? cantripGain : 2;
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

export function castMageSpellWithErudition(
  actor: ActorState,
  rank: SpellRank,
  options?: {
    readonly spendEruditionForManaDiscount?: number;
    readonly spendEruditionForDcBoost?: number;
    readonly asRitual?: boolean;
    readonly isNativeMageSpell?: boolean;
    readonly useArchmageSovereignSurge?: boolean;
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
  const discountPts = options?.spendEruditionForManaDiscount ?? 0;
  const dcPts = options?.spendEruditionForDcBoost ?? 0;
  const totalEruditionSpent = discountPts + dcPts;

  if (!isNative && totalEruditionSpent > 0) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.mage.erudition_requires_native_spell',
    );
  }
  if (discountPts > prog.mageMaxEruditionManaDiscountPts) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.mage.erudition_discount_cap_exceeded:${prog.mageMaxEruditionManaDiscountPts}`,
    );
  }
  if (dcPts > prog.mageMaxEruditionDcBoost) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.mage.erudition_dc_cap_exceeded:${prog.mageMaxEruditionDcBoost}`,
    );
  }
  if (totalEruditionSpent > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:ERUDITION',
    );
  }

  const useSovereignSurge =
    options?.useArchmageSovereignSurge === true &&
    isNative &&
    actor.level >= 20 &&
    rank >= 3 &&
    (actor.activeClassStates.combatTechniqueUses.mage_sovereign_surge ?? 0) < 1;

  const grimoireMasteryReduction =
    isNative && actor.level >= 18 && (rank === 1 || rank === 2) ? 1 : 0;
  const sovereignPassiveReduction = useSovereignSurge ? 2 : 0;
  const crossClassSurcharge = isNative ? 0 : rank >= 3 ? 2 : 1;

  // Strict rule: passive reductions NEVER drop a leveled spell below 1 Mana; ONLY Erudition discount can reach 0!
  const manaCost =
    calculateSpellManaCost(rank, {
      ...(options?.asRitual !== undefined ? { asRitual: options.asRitual } : {}),
      passiveCostReduction: grimoireMasteryReduction + sovereignPassiveReduction,
      eruditionDiscount: discountPts * 2,
    }) + crossClassSurcharge;

  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const nextPrimary = clampPoolToAvailable(
    actor.classResources.primary,
    actor.classResources.primary.current - manaCost,
  );
  const eruditionGainFromCantrip = isNative && rank === 0 ? (actor.level >= 18 ? 2 : 1) : 0;
  const nextSecondary = clampPoolToAvailable(
    actor.classResources.secondary,
    actor.classResources.secondary.current - totalEruditionSpent + eruditionGainFromCantrip,
  );

  return {
    actor: {
      ...actor,
      activeClassStates: useSovereignSurge
        ? {
            ...actor.activeClassStates,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              mage_sovereign_surge: 1,
            },
          }
        : actor.activeClassStates,
      classResources: { primary: nextPrimary, secondary: nextSecondary },
    },
    manaSpent: manaCost,
    spellDcBonus: dcPts + (useSovereignSurge ? 1 : 0),
  };
}
