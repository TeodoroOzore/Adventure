import type { SkillId } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../core/time/world-clock.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { rollD20Check } from '../../dice/d20-resolution.js';

export type MartialWorldActionId =
  | 'WARRIOR_FORCE_BREACH'
  | 'WARRIOR_PREP_TEMPER_GEAR'
  | 'ROGUE_SILENT_BYPASS'
  | 'ROGUE_PREP_DISTILL_TOXIN'
  | 'MONK_CENTERING_MEDITATION'
  | 'MONK_VERTICAL_TRAVERSE'
  | 'BARBARIAN_PRIMAL_KNOWLEDGE_CHECK'
  | 'BARBARIAN_PREP_WAR_PAINT';

export interface ExecuteMartialWorldActionInput {
  readonly actionId: MartialWorldActionId;
  readonly targetDc?: number;
  readonly skillId?: SkillId;
}

export interface ExecuteMartialWorldActionResult {
  readonly actor: ActorState;
  readonly durationSeconds: number;
  readonly noiseGenerated: 'SILENT' | 'NORMAL' | 'LOUD_ALERT';
  readonly checkResult: D20CheckResult | null;
  readonly vigorSpent: number;
  readonly subterfugeSpent: number;
}

export function executeMartialWorldAction(
  rng: RngCursor,
  actor: ActorState,
  input: ExecuteMartialWorldActionInput,
): ExecuteMartialWorldActionResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const sheet = computeActorSheet(actor);

  switch (input.actionId) {
    case 'WARRIOR_FORCE_BREACH': {
      if (actor.classId !== 'WARRIOR') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warrior');
      }
      if (actor.classResources.primary.current < 2) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:VIGOR',
        );
      }
      const nextActor: ActorState = {
        ...actor,
        classResources: {
          ...actor.classResources,
          primary: {
            ...actor.classResources.primary,
            current: actor.classResources.primary.current - 2,
          },
        },
      };
      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: (input.targetDc ?? 15) + sheet.checkDcPenalty,
        modifiers: [{ sourceKey: 'skill.athletics', value: sheet.skillModifiers.ATHLETICS + 2 }],
        advantageSources: 1,
        disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
      });
      return {
        actor: nextActor,
        durationSeconds: TIME_SECONDS.MINUTE,
        noiseGenerated: 'LOUD_ALERT',
        checkResult: check,
        vigorSpent: 2,
        subterfugeSpent: 0,
      };
    }

    case 'WARRIOR_PREP_TEMPER_GEAR': {
      if (actor.classId !== 'WARRIOR') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warrior');
      }
      const tempGrant = Math.max(2, actor.level + Math.max(0, sheet.abilityModifiers.CON));
      return {
        actor: {
          ...actor,
          vitality: {
            ...actor.vitality,
            tempHp: Math.max(actor.vitality.tempHp, tempGrant),
          },
        },
        durationSeconds: 30 * TIME_SECONDS.MINUTE,
        noiseGenerated: 'NORMAL',
        checkResult: null,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }

    case 'ROGUE_SILENT_BYPASS': {
      if (actor.classId !== 'ROGUE') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_rogue');
      }
      const hasThievesTools = actor.inventory.some((i) => i.templateId === 'THIEVES_TOOLS');
      const toolBonus = hasThievesTools ? 2 : 0;
      const skill = input.skillId ?? 'SLEIGHT_OF_HAND';
      const targetDc = (input.targetDc ?? 15) + sheet.checkDcPenalty;
      let check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: targetDc,
        modifiers: [
          { sourceKey: `skill.${skill.toLowerCase()}`, value: sheet.skillModifiers[skill] },
          ...(toolBonus > 0 ? [{ sourceKey: 'item.thieves_tools', value: toolBonus }] : []),
        ],
        disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
      });
      if (
        actor.skillProficiencies.includes(skill) &&
        sheet.progression.hasReliableTalent &&
        check.naturalRoll >= 2 &&
        check.naturalRoll < 10
      ) {
        const elevated = 10 + check.modifiersTotal;
        check = {
          ...check,
          naturalRoll: 10,
          total: elevated,
          outcome: elevated >= targetDc ? 'SUCCESS' : 'FAILURE',
          succeeded: elevated >= targetDc,
        };
      }
      return {
        actor,
        durationSeconds: TIME_SECONDS.MINUTE,
        noiseGenerated: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }

    case 'ROGUE_PREP_DISTILL_TOXIN': {
      if (actor.classId !== 'ROGUE') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_rogue');
      }
      const hasKit = actor.inventory.some((i) => i.templateId === 'ALCHEMIST_POISON_KIT');
      if (!hasKit) {
        throw new CommandRejectedError(
          'ITEM_NOT_FOUND',
          'error.rogue.requires_alchemist_poison_kit',
        );
      }
      return {
        actor: {
          ...actor,
          activeClassStates: {
            ...actor.activeClassStates,
            swiftToxinCharges: 3,
          },
        },
        durationSeconds: 30 * TIME_SECONDS.MINUTE,
        noiseGenerated: 'SILENT',
        checkResult: null,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }

    case 'MONK_CENTERING_MEDITATION': {
      if (actor.classId !== 'MONK') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_monk');
      }
      const updatedConditions = actor.conditions
        .map((c) => (c.conditionId === 'STRESSED' ? { ...c, severity: c.severity - 1 } : c))
        .filter((c) => c.severity >= 1);
      return {
        actor: { ...actor, conditions: updatedConditions },
        durationSeconds: 30 * TIME_SECONDS.MINUTE,
        noiseGenerated: 'SILENT',
        checkResult: null,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }

    case 'MONK_VERTICAL_TRAVERSE': {
      if (actor.classId !== 'MONK') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_monk');
      }
      const stepBonus = actor.level >= 9 ? 4 : 2;
      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: (input.targetDc ?? 14) + sheet.checkDcPenalty,
        modifiers: [
          { sourceKey: 'skill.acrobatics', value: sheet.skillModifiers.ACROBATICS + stepBonus },
        ],
        disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
      });
      return {
        actor,
        durationSeconds: TIME_SECONDS.MINUTE,
        noiseGenerated: 'SILENT',
        checkResult: check,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }

    case 'BARBARIAN_PRIMAL_KNOWLEDGE_CHECK': {
      if (actor.classId !== 'BARBARIAN' || actor.level < 3) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          'error.barbarian.primal_knowledge_requires_level_3',
        );
      }
      if (actor.classResources.primary.current < 2) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:VIGOR',
        );
      }
      const allowedPrimalSkills: readonly SkillId[] = [
        'ATHLETICS',
        'ACROBATICS',
        'INTIMIDATION',
        'PERCEPTION',
        'STEALTH',
        'SURVIVAL',
      ];
      const skill = input.skillId ?? 'SURVIVAL';
      if (!allowedPrimalSkills.includes(skill)) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          `error.barbarian.invalid_primal_skill:${skill}`,
        );
      }
      const isProf = actor.skillProficiencies.includes(skill);
      const strChannelMod = sheet.abilityModifiers.STR + (isProf ? sheet.proficiencyBonus : 0);
      const effectiveMod = Math.max(sheet.skillModifiers[skill], strChannelMod);
      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: (input.targetDc ?? 14) + sheet.checkDcPenalty,
        modifiers: [{ sourceKey: `barbarian.primal_${skill.toLowerCase()}`, value: effectiveMod }],
        advantageSources: 1,
        disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
      });
      return {
        actor: {
          ...actor,
          classResources: {
            ...actor.classResources,
            primary: {
              ...actor.classResources.primary,
              current: actor.classResources.primary.current - 2,
            },
          },
        },
        durationSeconds: TIME_SECONDS.MINUTE,
        noiseGenerated: skill === 'STEALTH' ? 'SILENT' : 'NORMAL',
        checkResult: check,
        vigorSpent: 2,
        subterfugeSpent: 0,
      };
    }

    case 'BARBARIAN_PREP_WAR_PAINT': {
      if (actor.classId !== 'BARBARIAN') {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_barbarian');
      }
      return {
        actor: {
          ...actor,
          classResources: {
            ...actor.classResources,
            secondary: {
              ...actor.classResources.secondary,
              current: Math.min(actor.classResources.secondary.max, 2),
            },
          },
        },
        durationSeconds: 30 * TIME_SECONDS.MINUTE,
        noiseGenerated: 'NORMAL',
        checkResult: null,
        vigorSpent: 0,
        subterfugeSpent: 0,
      };
    }
  }
}
