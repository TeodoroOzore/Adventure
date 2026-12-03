import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { SorcererNaturalElement } from '../../../../core/contracts/ancestries-and-classes.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import { type SpellRank, calculateSpellManaCost } from '../../../progression/level-and-feats.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export type SorcererMetamagicMod =
  | 'EMPOWERED_SPELL'
  | 'TRANSMUTED_SPELL'
  | 'CAREFUL_OR_DISTANT_SPELL'
  | 'SUBTLE_SPELL'
  | 'CATALYTIC_STATUS_SPELL'
  | 'QUICKENED_SPELL'
  | 'TWINNED_SPELL'
  | 'HEIGHTENED_SPELL';

export function convertSorcererFontOfMagic(
  actor: ActorState,
  direction: 'MANA_TO_METAMAGIC' | 'METAMAGIC_TO_MANA',
): ActorState {
  if (actor.classId !== 'SORCERER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_sorcerer');
  }
  if (actor.level < 2) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.sorcerer.font_locked');
  }
  const uses = actor.activeClassStates.combatTechniqueUses.SORCERER_FONT_OF_MAGIC ?? 0;
  if (uses >= 2) {
    throw new CommandRejectedError(
      'COMBAT_STATE_CONFLICT',
      'error.sorcerer.font_combat_limit_reached',
    );
  }

  if (direction === 'MANA_TO_METAMAGIC') {
    if (actor.classResources.primary.current < 4) {
      throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
    }
    return {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        combatTechniqueUses: {
          ...actor.activeClassStates.combatTechniqueUses,
          SORCERER_FONT_OF_MAGIC: uses + 1,
        },
      },
      classResources: {
        primary: clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - 4,
        ),
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current + 2,
        ),
      },
    };
  }

  if (actor.classResources.secondary.current < 2) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:METAMAGIC',
    );
  }
  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      combatTechniqueUses: {
        ...actor.activeClassStates.combatTechniqueUses,
        SORCERER_FONT_OF_MAGIC: uses + 1,
      },
    },
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current + 3,
      ),
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current - 2,
      ),
    },
  };
}

export function calculateMetamagicCost(
  actorLevel: number,
  rank: SpellRank,
  metamagicMods: readonly SorcererMetamagicMod[],
  alreadyUsedCapstoneDiscountThisTurn = false,
): number {
  const uniqueMods = new Set(metamagicMods);
  if (uniqueMods.size !== metamagicMods.length) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.sorcerer.duplicate_metamagic');
  }
  const maxSimultaneous = actorLevel >= 17 ? 2 : 1;
  if (metamagicMods.length > maxSimultaneous) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.sorcerer.too_many_metamagic');
  }

  let total = 0;
  for (const mod of metamagicMods) {
    if ((mod === 'SUBTLE_SPELL' || mod === 'CATALYTIC_STATUS_SPELL') && actorLevel < 3) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.sorcerer.metamagic_locked:${mod}`,
      );
    }
    if (mod === 'QUICKENED_SPELL' && actorLevel < 6) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.sorcerer.metamagic_locked:QUICKENED_SPELL',
      );
    }
    if (mod === 'TWINNED_SPELL' && actorLevel < 9) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.sorcerer.metamagic_locked:TWINNED_SPELL',
      );
    }
    if (mod === 'HEIGHTENED_SPELL' && actorLevel < 11) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.sorcerer.metamagic_locked:HEIGHTENED_SPELL',
      );
    }

    if (mod === 'TWINNED_SPELL') {
      total += rank >= 3 ? 3 : 2;
    } else if (mod === 'QUICKENED_SPELL' || mod === 'HEIGHTENED_SPELL') {
      total += 2;
    } else {
      total += 1;
    }
  }

  if (actorLevel >= 20 && metamagicMods.length === 2 && !alreadyUsedCapstoneDiscountThisTurn) {
    total = Math.max(1, total - 1);
  }
  return total;
}

export function castSorcererSpellWithMetamagic(
  actor: ActorState,
  rank: SpellRank,
  metamagicMods: readonly SorcererMetamagicMod[],
  transmutedElement?: SorcererNaturalElement,
): {
  readonly actor: ActorState;
  readonly manaSpent: number;
  readonly metamagicSpent: number;
  readonly appliedMods: readonly SorcererMetamagicMod[];
} {
  if (actor.classId !== 'SORCERER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_sorcerer');
  }

  const manaCost = calculateSpellManaCost(rank);
  const metaCost = calculateMetamagicCost(actor.level, rank, metamagicMods);

  if (manaCost > actor.classResources.primary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  if (metaCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError(
      'INSUFFICIENT_RESOURCE',
      'error.resource.insufficient:METAMAGIC',
    );
  }

  const nextAttunement =
    metamagicMods.includes('TRANSMUTED_SPELL') && transmutedElement !== undefined
      ? transmutedElement
      : actor.activeClassStates.activeElementalAttunement;

  return {
    actor: {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        activeElementalAttunement: nextAttunement,
      },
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
