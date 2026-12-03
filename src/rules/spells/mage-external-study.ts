import type { ActorState } from '../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import {
  SKILL_GOVERNING_ABILITY,
  calculateProficiencyBonus,
} from '../attributes/ability-scores.js';
import { getClassProgressionAtLevel } from '../classes/class-registry.js';
import { calculateAbilityModifier, rollD20Check } from '../dice/d20-resolution.js';
import type { SpellRank } from '../progression/level-and-feats.js';
import { SPELL_CATALOG } from './spell-catalog.js';
import type { SpellDefinition } from './spell-types.js';

export interface MageExternalSpellStudyResult {
  readonly actor: ActorState;
  readonly spell: SpellDefinition;
  readonly checkResult: D20CheckResult;
  readonly memorized: boolean;
  readonly studyDurationSeconds: number;
}

/**
 * Plan A + Plan C Combined:
 * Exclusively allows a MAGE to study and memorize ANY spell from ANY class (including
 * another class's exclusive set) when possessing a scroll, codex, relic, or mentor source.
 * Consumes study hours (2h * max(1, rank)) and rolls an ARCANA check (DC = 12 + 2 * rank).
 */
export function studyExternalSpellForMage(
  rng: RngCursor,
  actor: ActorState,
  spellId: string,
  options?: {
    readonly hasScrollOrTomeSource?: boolean;
    readonly effectiveIntScore?: number;
  },
): MageExternalSpellStudyResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  if (actor.classId !== 'MAGE') {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.spell.external_study_only_mage',
    );
  }
  if (options?.hasScrollOrTomeSource === false) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.spell.external_source_required',
    );
  }

  const spell = SPELL_CATALOG[spellId];
  if (spell === undefined) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.spell.unknown:${spellId}`);
  }

  const prog = getClassProgressionAtLevel('MAGE', actor.level, actor.subclassOrPactId);
  if (spell.rank > prog.maxSpellRank) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.spell.rank_locked');
  }

  if (
    spell.acquisitionMode === 'QUEST_OR_FACTION_REWARD' &&
    !actor.unlockedRewardSpellIds.includes(spell.id)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.spell.quest_or_faction_unlock_required:${spellId}`,
    );
  }

  const studyDurationSeconds = Math.max(1, spell.rank) * 2 * TIME_SECONDS.HOUR;
  const intScore =
    options?.effectiveIntScore ?? actor.baseAttributes[SKILL_GOVERNING_ABILITY.ARCANA];
  const intMod = calculateAbilityModifier(intScore);
  const profBonus = calculateProficiencyBonus(actor.level);
  const isArcanaExpert = actor.skillExpertise.includes('ARCANA');
  const isArcanaProf = actor.skillProficiencies.includes('ARCANA');
  const arcanaMod = intMod + (isArcanaExpert ? profBonus * 2 : isArcanaProf ? profBonus : 0);

  const targetDc = 12 + spell.rank * 2;
  const checkResult = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    targetDcOrAc: targetDc,
    modifiers: [{ sourceKey: 'skill.arcana.grimoire_study', value: arcanaMod }],
  });

  if (!checkResult.succeeded) {
    return {
      actor,
      spell,
      checkResult,
      memorized: false,
      studyDurationSeconds,
    };
  }

  const nextKnown = actor.knownSpellIds.includes(spell.id)
    ? actor.knownSpellIds
    : [...actor.knownSpellIds, spell.id];

  return {
    actor: {
      ...actor,
      knownSpellIds: nextKnown,
    },
    spell,
    checkResult,
    memorized: true,
    studyDurationSeconds,
  };
}

export function calculateCrossClassMageManaSurcharge(rank: SpellRank): number {
  return rank >= 3 ? 2 : 1;
}

export interface ConcentrationSaveResolution {
  readonly actor: ActorState;
  readonly checkResult: D20CheckResult | null;
  readonly maintainedConcentration: boolean;
}

export function resolveSpellConcentrationSaveOnDamage(
  rng: RngCursor,
  actor: ActorState,
  effectiveDamageTaken: number,
  options?: {
    readonly conSaveModifier?: number;
    readonly effectiveIntMod?: number;
    readonly effectiveWisMod?: number;
    readonly hasShieldOrFocus?: boolean;
  },
): ConcentrationSaveResolution {
  const activeSpellId = actor.activeClassStates.activeConcentrationSpellId;
  if (activeSpellId === null || effectiveDamageTaken <= 0) {
    return { actor, checkResult: null, maintainedConcentration: true };
  }

  if (actor.vitality.lifeState !== 'ALIVE') {
    return {
      actor: {
        ...actor,
        activeClassStates: { ...actor.activeClassStates, activeConcentrationSpellId: null },
      },
      checkResult: null,
      maintainedConcentration: false,
    };
  }

  // Mage Lv 13 Deep Concentration ignores minor glancing blows (<= 8 damage)
  if (actor.classId === 'MAGE' && actor.level >= 13 && effectiveDamageTaken <= 8) {
    return { actor, checkResult: null, maintainedConcentration: true };
  }

  const profBonus = calculateProficiencyBonus(actor.level);
  const baseConMod =
    options?.conSaveModifier ??
    calculateAbilityModifier(actor.baseAttributes.CON) +
      (actor.savingThrowProficiencies.includes('CON') ? profBonus : 0);

  let classConcBonus = 0;
  if (actor.classId === 'MAGE' && actor.level >= 13) {
    classConcBonus +=
      options?.effectiveIntMod ?? Math.max(0, calculateAbilityModifier(actor.baseAttributes.INT));
  }
  if (actor.classId === 'PRIEST') {
    if (actor.level >= 7 && options?.hasShieldOrFocus === true) {
      classConcBonus += 1;
    }
    if (actor.level >= 15) {
      classConcBonus +=
        options?.effectiveWisMod ?? Math.max(0, calculateAbilityModifier(actor.baseAttributes.WIS));
    }
  }
  if (
    actor.classId === 'DRUID' &&
    actor.level >= 7 &&
    actor.activeClassStates.wildShapeFormId !== null
  ) {
    classConcBonus += Math.floor(profBonus / 2);
  }
  if (
    actor.classId === 'SUMMONER' &&
    actor.level >= 6 &&
    actor.activeClassStates.activeSummons.length > 0
  ) {
    classConcBonus += 1;
  }

  const hasWarCasterOrEldritchMind =
    actor.feats.includes('WAR_CASTER') ||
    actor.activeClassStates.unlockedWarlockInvocations.includes('INVOCATION_ELDRITCH_MIND');

  const targetDc = Math.max(10, Math.floor(effectiveDamageTaken / 2));
  const checkResult = rollD20Check(rng, {
    category: 'SAVING_THROW',
    targetDcOrAc: targetDc,
    modifiers: [
      { sourceKey: 'save.con.base', value: baseConMod },
      ...(classConcBonus !== 0
        ? [{ sourceKey: 'save.con.class_focus', value: classConcBonus }]
        : []),
    ],
    advantageSources: hasWarCasterOrEldritchMind ? 1 : 0,
  });

  if (checkResult.succeeded) {
    return { actor, checkResult, maintainedConcentration: true };
  }

  return {
    actor: {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        activeConcentrationSpellId: null,
      },
    },
    checkResult,
    maintainedConcentration: false,
  };
}
