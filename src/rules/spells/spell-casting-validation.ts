import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  SorcererNaturalElement,
  SpellCastingTime,
} from '../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import {
  type ClassProgressionSnapshot,
  getClassDefinition,
  getClassProgressionAtLevel,
} from '../classes/class-registry.js';
import { getDruidWildShapeFormSpec } from '../classes/mystic/druid/druid-wild-shapes.js';
import type { SorcererMetamagicMod } from '../classes/mystic/sorcerer/sorcerer-mechanics.js';
import { getCombatBandDistance } from '../damage-and-weapons/combat-positioning.js';
import { SPELL_CATALOG, SPELL_VARIANTS } from './spell-catalog.js';
import type { SpellDefinition, SpellVariantDefinition } from './spell-types.js';

export interface CastSpellOptions {
  readonly asRitual?: boolean;
  readonly inCombat?: boolean;
  readonly variantId?: string;
  readonly blockedActionTags?: readonly string[];
  readonly spendMageEruditionForManaDiscount?: number;
  readonly spendMageEruditionForDcBoost?: number;
  readonly useArchmageSovereignSurge?: boolean;
  readonly sorcererMetamagicMods?: readonly SorcererMetamagicMod[];
  readonly sorcererTransmutedElement?: SorcererNaturalElement;
  readonly spendWarlockFavorMode?: 'SPELL_IMPOSITION' | 'APEX_OVERRIDE';
  readonly targetIsHexed?: boolean;
  readonly summonPosition?: CombatPosition;
  readonly repositionToBand?: CombatPosition;
}

export interface CastSpellOutcome {
  readonly actor: ActorState;
  readonly spell: SpellDefinition;
  readonly isCrossClassMageCast: boolean;
  readonly manaSpent: number;
  readonly faithSpent: number;
  readonly metamagicSpent: number;
  readonly favorSpent: number;
  readonly manaReservedForSummon: number;
  readonly bondReserved: number;
  readonly spellDcBonusFromErudition: number;
  readonly totalBonusSpellDc: number;
  readonly warlockEvolutionTier: 1 | 2 | 3;
  readonly durationSeconds: number;
  readonly effectiveCastingTime: SpellCastingTime;
  readonly effectiveDamageType: DamageType | null;
  readonly effectiveDiceCount: number;
  readonly effectiveDieSides: 4 | 6 | 8 | 10 | 12 | null;
  readonly effectiveFlatBonus: number;
  readonly overchannelMaximized: boolean;
  readonly healingMaximized: boolean;
  readonly replicatedElementalDiceCount: number;
  readonly isSubtleUncounterable: boolean;
  readonly isTwinnedTarget: boolean;
  readonly imposesHeightenedSaveDisadvantage: boolean;
  readonly grantsSpellAttackAdvantage: boolean;
  readonly effectiveInflictsConditionId: string | null;
}

export function validateSpellCastEligibility(
  actor: ActorState,
  spellId: string,
  options?: CastSpellOptions,
): {
  readonly spell: SpellDefinition;
  readonly variant: SpellVariantDefinition | null;
  readonly prog: ClassProgressionSnapshot;
  readonly asRitual: boolean;
  readonly inCombat: boolean;
  readonly isSubtle: boolean;
  readonly metamagicMods: readonly SorcererMetamagicMod[];
} {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }

  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }

  if (!actor.knownSpellIds.includes(spellId)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.not_known:${spellId}`);
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spellId)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.quest_or_faction_unlock_required:${spellId}`,
    );
  }

  const asRitual = options?.asRitual === true || spell.castingTime === 'RITUAL_ONLY';
  const inCombat = options?.inCombat ?? !asRitual;
  const blockedTags = options?.blockedActionTags ?? [];
  const metamagicMods = options?.sorcererMetamagicMods ?? [];
  const isSubtle = actor.classId === 'SORCERER' && metamagicMods.includes('SUBTLE_SPELL');

  if (actor.activeClassStates.furyActive || (blockedTags.includes('CAST_SPELL') && !isSubtle)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.casting_blocked');
  }

  const classDef = getClassDefinition(actor.classId);
  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);

  if (spell.rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  if (actor.classId === 'DRUID' && spell.id !== 'SAVAGE_FANG_SURGE') {
    const activeFormSpec = getDruidWildShapeFormSpec(actor.activeClassStates.wildShapeFormId);
    const isFullBeastShape =
      actor.activeClassStates.wildShapeFormId !== null && activeFormSpec?.isMinorAspect !== true;
    if (isFullBeastShape && !prog.canDruidCastInWildShape) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.druid.cannot_cast_in_wild_shape_yet',
      );
    }
  }

  if (
    actor.classId === 'SUMMONER' &&
    spell.resolutionMode === 'SUMMON_ENTITY' &&
    actor.activeClassStates.boundSummonSpellIds.length > 0 &&
    !actor.activeClassStates.boundSummonSpellIds.includes(spell.id)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.summoner.entity_requires_contract_binding:${spell.id}`,
    );
  }

  if (asRitual) {
    if (blockedTags.includes('RITUAL_CASTING')) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.ritual_blocked');
    }
    const hasRitualFeat = actor.feats.includes('RITUAL_ADEPT');
    if (!spell.isRitual || (!classDef.supportsRitualCasting && !hasRitualFeat)) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.not_ritual_capable');
    }
  }

  if (options?.repositionToBand !== undefined) {
    if (spell.grantsFreeRepositionBands <= 0) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.does_not_reposition:${spell.id}`,
      );
    }
    const dist = getCombatBandDistance(actor.combatPosition, options.repositionToBand);
    if (dist > spell.grantsFreeRepositionBands) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.reposition_exceeds_range:${dist}`,
      );
    }
  }

  let variant: SpellVariantDefinition | null = null;
  if (options?.variantId !== undefined) {
    const found = SPELL_VARIANTS[options.variantId];
    if (found === undefined || found.baseSpellId !== spell.id) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.invalid_variant:${options.variantId}`,
      );
    }
    if (found.requiresQuestUnlock && !actor.unlockedRewardSpellIds.includes(found.id)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.variant_unlock_required:${found.id}`,
      );
    }
    variant = found;
  }

  return {
    spell,
    variant,
    prog,
    asRitual,
    inCombat,
    isSubtle,
    metamagicMods,
  };
}
