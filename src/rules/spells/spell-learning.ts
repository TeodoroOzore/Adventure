import type { ActorState } from '../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
  getSpellLearningQuotaAtLevel,
} from '../classes/class-registry.js';
import { SPELL_CATALOG, getSpellDefinition, isNativeClassSpell } from './spell-catalog.js';

export function canActorLearnSpell(actor: ActorState, spellId: string): boolean {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    return false;
  }

  const classDef = getClassDefinition(actor.classId);
  if (classDef.spellcastingAbility === null) {
    return false;
  }

  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);
  if (spell.rank > prog.maxSpellRank) {
    return false;
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spell.id)
  ) {
    return false;
  }

  if (isNativeClassSpell(spell, actor.classId)) {
    return true;
  }

  // Exclusive class spells cannot be learned through normal progression (only MAGE external study can transcribe them)
  if (spell.exclusiveToClass !== null) {
    return false;
  }

  // Bard Magical Secrets (Lv 10+: 2 shared spells; Lv 14+: 4 shared spells <= maxSpellRank)
  if (actor.classId === 'BARD' && prog.bardMaxMagicalSecrets > 0) {
    const currentCrossCount = actor.knownSpellIds.filter((knownId) => {
      const known = SPELL_CATALOG[knownId];
      return known !== undefined && !isNativeClassSpell(known, 'BARD');
    }).length;
    return currentCrossCount < prog.bardMaxMagicalSecrets;
  }

  return false;
}

export function unlockRewardSpellForActor(actor: ActorState, spellId: string): ActorState {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }
  if (actor.unlockedRewardSpellIds.includes(spellId)) {
    return actor;
  }
  return {
    ...actor,
    unlockedRewardSpellIds: [...actor.unlockedRewardSpellIds, spellId],
  };
}

export interface LearnSpellOptions {
  readonly viaSeedDiscovery?: boolean;
  readonly replaceSpellId?: string;
  readonly enforceQuota?: boolean;
}

export function learnSpellForActor(
  actor: ActorState,
  spellId: string,
  options?: LearnSpellOptions,
): ActorState {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }
  if (actor.knownSpellIds.includes(spellId)) {
    return actor;
  }
  if (!canActorLearnSpell(actor, spellId)) {
    const reason =
      spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
      !actor.unlockedRewardSpellIds.includes(spellId)
        ? `error.spell.quest_or_faction_unlock_required:${spellId}`
        : `error.spell.ineligible_for_actor:${spellId}`;
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', reason);
  }

  let workingKnown = [...actor.knownSpellIds];
  if (options?.replaceSpellId !== undefined) {
    if (!workingKnown.includes(options.replaceSpellId)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.spell.replace_target_not_known:${options.replaceSpellId}`,
      );
    }
    workingKnown = workingKnown.filter((id) => id !== options.replaceSpellId);
  }

  const quota = getSpellLearningQuotaAtLevel(actor.classId, actor.level);
  const enforceQuota = options?.enforceQuota !== false;
  let nextSeedDiscoveredCount = actor.activeClassStates.seedDiscoveredSpellCount;

  if (enforceQuota) {
    if (actor.classId === 'BARD' && !isNativeClassSpell(spell, 'BARD')) {
      const prog = getClassProgressionAtLevel('BARD', actor.level, actor.subclassOrPactId);
      const currentSecrets = workingKnown.filter((id) => {
        const s = SPELL_CATALOG[id];
        return s !== undefined && !isNativeClassSpell(s, 'BARD');
      }).length;
      if (currentSecrets >= prog.bardMaxMagicalSecrets) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          `error.bard.magical_secrets_cap_reached:${prog.bardMaxMagicalSecrets}`,
        );
      }
    }

    if (spell.rank === 0) {
      const isFreeWarlockDischarge = actor.classId === 'WARLOCK' && spell.id === 'ARCANE_DISCHARGE';
      if (!isFreeWarlockDischarge) {
        const currentCantrips = workingKnown.filter((id) => {
          if (actor.classId === 'WARLOCK' && id === 'ARCANE_DISCHARGE') {
            return false;
          }
          return SPELL_CATALOG[id]?.rank === 0;
        }).length;
        if (currentCantrips >= quota.maxCantrips) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.spell.cantrip_quota_reached:${quota.maxCantrips}`,
          );
        }
      }
    } else if (
      spell.rank < 5 &&
      !(actor.classId === 'SUMMONER' && spell.resolutionMode === 'SUMMON_ENTITY') &&
      !(actor.classId === 'BARD' && !isNativeClassSpell(spell, 'BARD'))
    ) {
      if (options?.viaSeedDiscovery === true) {
        if (
          quota.maxSeedBonusSpells !== null &&
          options.replaceSpellId === undefined &&
          nextSeedDiscoveredCount >= quota.maxSeedBonusSpells
        ) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.spell.seed_discovery_cap_reached:${quota.maxSeedBonusSpells}`,
          );
        }
        if (options.replaceSpellId === undefined) {
          nextSeedDiscoveredCount += 1;
        }
      } else {
        const currentLeveled = workingKnown.filter((id) => {
          const s = SPELL_CATALOG[id];
          if (s === undefined || s.rank === 0 || s.rank === 5) {
            return false;
          }
          if (actor.classId === 'SUMMONER' && s.resolutionMode === 'SUMMON_ENTITY') {
            return false;
          }
          if (actor.classId === 'BARD' && !isNativeClassSpell(s, 'BARD')) {
            return false;
          }
          return true;
        }).length;
        const totalAllowed = quota.maxLeveledSpells + nextSeedDiscoveredCount;
        if (currentLeveled >= totalAllowed) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            `error.spell.leveled_quota_reached:${quota.maxLeveledSpells}`,
          );
        }
      }
    }
  }

  return {
    ...actor,
    knownSpellIds: [...workingKnown, spell.id],
    activeClassStates: {
      ...actor.activeClassStates,
      seedDiscoveredSpellCount: nextSeedDiscoveredCount,
    },
  };
}

/**
 * Thematic acquisition pipeline on level-up / training:
 * - MAGE queues new Grimoire theses into `pendingStudySpellIds` until studied (`1h * rank`).
 * - BARD queues new musical/dance scores into `unmasteredBardSpellIds` until rehearsed (`1h`).
 * - SUMMONER summon entities require `bindSummonerEntityBlueprint` (`2h * rank`).
 * - Innate/Devotional/Pact casters awaken eligible spells directly within their quota.
 */
export function acquireClassSpellWithThematicGate(actor: ActorState, spellId: string): ActorState {
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }
  if (!canActorLearnSpell(actor, spellId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.ineligible_for_actor:${spellId}`,
    );
  }
  if (actor.knownSpellIds.includes(spellId)) {
    return actor;
  }

  if (actor.classId === 'SUMMONER' && spell.resolutionMode === 'SUMMON_ENTITY') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.summoner.entity_requires_contract_binding:${spellId}`,
    );
  }

  if (actor.classId === 'MAGE' && spell.rank >= 1) {
    if (actor.activeClassStates.pendingStudySpellIds.includes(spellId)) {
      return actor;
    }
    return {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        pendingStudySpellIds: [...actor.activeClassStates.pendingStudySpellIds, spellId],
      },
    };
  }

  if (actor.classId === 'BARD' && spell.rank >= 1) {
    if (actor.activeClassStates.unmasteredBardSpellIds.includes(spellId)) {
      return actor;
    }
    if (!isNativeClassSpell(spell, 'BARD')) {
      const prog = getClassProgressionAtLevel('BARD', actor.level, actor.subclassOrPactId);
      const combinedExternal = [
        ...actor.knownSpellIds,
        ...actor.activeClassStates.unmasteredBardSpellIds,
      ].filter((id) => {
        const s = SPELL_CATALOG[id];
        return s !== undefined && !isNativeClassSpell(s, 'BARD');
      }).length;
      if (combinedExternal >= prog.bardMaxMagicalSecrets) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          `error.bard.magical_secrets_cap_reached:${prog.bardMaxMagicalSecrets}`,
        );
      }
    }
    return {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        unmasteredBardSpellIds: [...actor.activeClassStates.unmasteredBardSpellIds, spellId],
      },
    };
  }

  return learnSpellForActor(actor, spellId);
}

export function studyMageGrimoireThesis(
  actor: ActorState,
  spellId: string,
): { readonly actor: ActorState; readonly durationSeconds: number } {
  if (actor.classId !== 'MAGE') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_mage');
  }
  if (!actor.activeClassStates.pendingStudySpellIds.includes(spellId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.mage.thesis_not_pending:${spellId}`,
    );
  }
  const spell = getSpellDefinition(spellId);
  const learned = learnSpellForActor(actor, spellId);
  return {
    actor: {
      ...learned,
      activeClassStates: {
        ...learned.activeClassStates,
        pendingStudySpellIds: learned.activeClassStates.pendingStudySpellIds.filter(
          (id) => id !== spellId,
        ),
      },
    },
    durationSeconds: Math.max(1, spell.rank) * TIME_SECONDS.HOUR,
  };
}

export function rehearseBardSpell(
  actor: ActorState,
  spellId: string,
): { readonly actor: ActorState; readonly durationSeconds: number } {
  if (actor.classId !== 'BARD') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_bard');
  }
  if (!actor.activeClassStates.unmasteredBardSpellIds.includes(spellId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.bard.spell_not_unmastered:${spellId}`,
    );
  }
  const learned = learnSpellForActor(actor, spellId);
  return {
    actor: {
      ...learned,
      activeClassStates: {
        ...learned.activeClassStates,
        unmasteredBardSpellIds: learned.activeClassStates.unmasteredBardSpellIds.filter(
          (id) => id !== spellId,
        ),
      },
    },
    durationSeconds: TIME_SECONDS.HOUR,
  };
}

export function bindSummonerEntityBlueprint(
  actor: ActorState,
  spellId: string,
): { readonly actor: ActorState; readonly durationSeconds: number } {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined || spell.resolutionMode !== 'SUMMON_ENTITY') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.summoner.not_summon_entity:${spellId}`,
    );
  }
  if (!canActorLearnSpell(actor, spellId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.ineligible_for_actor:${spellId}`,
    );
  }
  const nextBound = actor.activeClassStates.boundSummonSpellIds.includes(spellId)
    ? actor.activeClassStates.boundSummonSpellIds
    : [...actor.activeClassStates.boundSummonSpellIds, spellId];
  const nextKnown = actor.knownSpellIds.includes(spellId)
    ? actor.knownSpellIds
    : [...actor.knownSpellIds, spellId];

  return {
    actor: {
      ...actor,
      knownSpellIds: nextKnown,
      activeClassStates: {
        ...actor.activeClassStates,
        boundSummonSpellIds: nextBound,
      },
    },
    durationSeconds: Math.max(1, spell.rank) * 2 * TIME_SECONDS.HOUR,
  };
}
