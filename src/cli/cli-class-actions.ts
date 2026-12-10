import type { SkillId } from '../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../core/contracts/actor-state.js';
import type { ClassId } from '../core/contracts/ancestries-and-classes.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { DiceCheckRolledEvent, GameEvent, GameState } from '../core/engine/engine-types.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getSpellName } from '../i18n/items-and-spells-labels.js';
import type {
  PerformActorCheckCommand,
  StudyMageExternalSpellCommand,
} from '../rules/actor/actor-command-types.js';
import { getClassWorldProfile } from '../rules/classes/class-registry.js';
import { getSpellDefinition } from '../rules/spells/spell-catalog.js';
import { renderEventLog } from './cli-event-renderer.js';
import { type CliTransport, type NumberedMenuOption, promptNumberedChoice } from './cli-io.js';

type OutcomeActionKey = keyof ReturnType<
  typeof getCliDictionary
>['classActions']['outcomes']['SUCCESS'];

interface ClassDowntimeActionSpec {
  readonly id: string;
  readonly labelKey: Exclude<
    keyof ReturnType<typeof getCliDictionary>['classActions'],
    | 'title'
    | 'chooseAction'
    | 'noScrollAvailable'
    | 'lockedRequirement'
    | 'lockedNotice'
    | 'mechanicalBenefitNotice'
    | 'outcomes'
  >;
  readonly outcomeKey?: OutcomeActionKey;
  readonly kind: 'SKILL_CHECK' | 'MAGE_STUDY';
  readonly skillId?: SkillId;
  readonly dc?: number;
  readonly durationSeconds: number;
  readonly checkRequirement?: (actor: ActorState) => string | null;
}

const CLASS_DOWNTIME_ACTIONS: Readonly<Record<ClassId, readonly ClassDowntimeActionSpec[]>> = {
  WARRIOR: [
    {
      id: 'warrior_sharpen',
      labelKey: 'WARRIOR_SHARPEN',
      outcomeKey: 'WARRIOR_SHARPEN',
      kind: 'SKILL_CHECK',
      skillId: 'ATHLETICS',
      dc: 12,
      durationSeconds: 1800,
    },
    {
      id: 'warrior_terrain',
      labelKey: 'WARRIOR_TERRAIN',
      outcomeKey: 'WARRIOR_SHARPEN',
      kind: 'SKILL_CHECK',
      skillId: 'PERCEPTION',
      dc: 12,
      durationSeconds: 1800,
    },
  ],
  ROGUE: [
    {
      id: 'rogue_escape',
      labelKey: 'ROGUE_ESCAPE',
      outcomeKey: 'ROGUE_ESCAPE',
      kind: 'SKILL_CHECK',
      skillId: 'STEALTH',
      dc: 12,
      durationSeconds: 1800,
    },
    {
      id: 'rogue_rumors',
      labelKey: 'ROGUE_RUMORS',
      outcomeKey: 'BARD_RUMORS',
      kind: 'SKILL_CHECK',
      skillId: 'INSIGHT',
      dc: 13,
      durationSeconds: 3600,
    },
    {
      id: 'rogue_poison',
      labelKey: 'ROGUE_POISON',
      outcomeKey: 'ROGUE_POISON',
      kind: 'SKILL_CHECK',
      skillId: 'SLEIGHT_OF_HAND',
      dc: 13,
      durationSeconds: 3600,
      checkRequirement: (actor) => {
        const hasKit = actor.inventory.some((i) => i.templateId === 'ALCHEMIST_POISON_KIT');
        return actor.level >= 2 || hasKit ? null : 'Nivel 2 o Instrumental Alquímico y de Venenos';
      },
    },
  ],
  MONK: [
    {
      id: 'monk_meditate',
      labelKey: 'MONK_MEDITATE',
      outcomeKey: 'MONK_MEDITATE',
      kind: 'SKILL_CHECK',
      skillId: 'INSIGHT',
      dc: 12,
      durationSeconds: 1800,
    },
  ],
  BARBARIAN: [
    {
      id: 'barbarian_hunt',
      labelKey: 'BARBARIAN_HUNT',
      outcomeKey: 'BARBARIAN_HUNT',
      kind: 'SKILL_CHECK',
      skillId: 'SURVIVAL',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
  MAGE: [
    {
      id: 'mage_arcana',
      labelKey: 'MAGE_ARCANA',
      outcomeKey: 'MAGE_ARCANA',
      kind: 'SKILL_CHECK',
      skillId: 'ARCANA',
      dc: 13,
      durationSeconds: 3600,
    },
    {
      id: 'mage_study',
      labelKey: 'MAGE_STUDY',
      kind: 'MAGE_STUDY',
      durationSeconds: 7200,
      checkRequirement: (actor) => {
        const hasScrolls = actor.unlockedRewardSpellIds.some(
          (id) => !actor.knownSpellIds.includes(id),
        );
        return hasScrolls ? null : 'Pergamino o grimorio externo desbloqueado';
      },
    },
  ],
  PRIEST: [
    {
      id: 'priest_prayer',
      labelKey: 'PRIEST_PRAYER',
      outcomeKey: 'PRIEST_PRAYER',
      kind: 'SKILL_CHECK',
      skillId: 'RELIGION',
      dc: 12,
      durationSeconds: 1800,
    },
    {
      id: 'priest_salve',
      labelKey: 'PRIEST_SALVE',
      outcomeKey: 'PRIEST_PRAYER',
      kind: 'SKILL_CHECK',
      skillId: 'MEDICINE',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
  SORCERER: [
    {
      id: 'sorcerer_channel',
      labelKey: 'SORCERER_CHANNEL',
      outcomeKey: 'SORCERER_CHANNEL',
      kind: 'SKILL_CHECK',
      skillId: 'ARCANA',
      dc: 12,
      durationSeconds: 1800,
    },
  ],
  WARLOCK: [
    {
      id: 'warlock_commune',
      labelKey: 'WARLOCK_COMMUNE',
      outcomeKey: 'WARLOCK_COMMUNE',
      kind: 'SKILL_CHECK',
      skillId: 'INSIGHT',
      dc: 13,
      durationSeconds: 3600,
    },
  ],
  SUMMONER: [
    {
      id: 'summoner_bond',
      labelKey: 'SUMMONER_BOND',
      outcomeKey: 'SUMMONER_BOND',
      kind: 'SKILL_CHECK',
      skillId: 'ARCANA',
      dc: 13,
      durationSeconds: 3600,
    },
  ],
  DRUID: [
    {
      id: 'druid_commune',
      labelKey: 'DRUID_COMMUNE',
      outcomeKey: 'DRUID_COMMUNE',
      kind: 'SKILL_CHECK',
      skillId: 'NATURE',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
  PALADIN: [
    {
      id: 'paladin_vigil',
      labelKey: 'PALADIN_VIGIL',
      outcomeKey: 'PALADIN_VIGIL',
      kind: 'SKILL_CHECK',
      skillId: 'RELIGION',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
  RANGER: [
    {
      id: 'ranger_track',
      labelKey: 'RANGER_TRACK',
      outcomeKey: 'RANGER_COMPANION',
      kind: 'SKILL_CHECK',
      skillId: 'SURVIVAL',
      dc: 12,
      durationSeconds: 3600,
    },
    {
      id: 'ranger_companion',
      labelKey: 'RANGER_COMPANION',
      outcomeKey: 'RANGER_COMPANION',
      kind: 'SKILL_CHECK',
      skillId: 'ANIMAL_HANDLING',
      dc: 12,
      durationSeconds: 3600,
      checkRequirement: (actor) => {
        const hasCompanion = actor.activeClassStates.activeBeastCompanion !== null;
        return actor.level >= 3 || hasCompanion ? null : 'Nivel 3 o compañero animal vinculado';
      },
    },
  ],
  SHAMAN: [
    {
      id: 'shaman_totem',
      labelKey: 'SHAMAN_TOTEM',
      outcomeKey: 'SHAMAN_TOTEM',
      kind: 'SKILL_CHECK',
      skillId: 'NATURE',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
  BARD: [
    {
      id: 'bard_rumors',
      labelKey: 'BARD_RUMORS',
      outcomeKey: 'BARD_RUMORS',
      kind: 'SKILL_CHECK',
      skillId: 'PERSUASION',
      dc: 12,
      durationSeconds: 3600,
    },
  ],
};

export async function runClassActionsMenu(
  io: CliTransport,
  registry: CommandRegistry,
  state: GameState,
  protagonist: ActorState,
  locale: SupportedLocale = 'es',
): Promise<{
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly journalNote?: string;
  readonly tacticalPrepBonus?: number;
}> {
  const dict = getCliDictionary(locale);
  const actions = CLASS_DOWNTIME_ACTIONS[protagonist.classId];
  const worldProfile = getClassWorldProfile(protagonist.classId);
  const prepBonus = worldProfile?.vectors.PREP_AND_ANALYSIS.checkBonus ?? 0;

  const options: NumberedMenuOption<string>[] = [
    ...actions.map((action) => {
      const missingReq = action.checkRequirement?.(protagonist) ?? null;
      const reqSuffix =
        missingReq !== null
          ? formatCliText(dict.classActions.lockedRequirement, { req: missingReq })
          : '';
      return {
        value: action.id,
        label: `${dict.classActions[action.labelKey]}${reqSuffix}`,
      };
    }),
    { value: '__BACK__', label: dict.mainMenu.back },
  ];

  const pickedId = await promptNumberedChoice(io, dict.classActions.title, options, locale);
  if (pickedId === '__BACK__') {
    return { state, events: [] };
  }

  const chosen = actions.find((a) => a.id === pickedId);
  if (chosen === undefined) {
    return { state, events: [] };
  }

  const missingReq = chosen.checkRequirement?.(protagonist) ?? null;
  if (missingReq !== null) {
    await io.writeNarrative(formatCliText(dict.classActions.lockedNotice, { req: missingReq }));
    return { state, events: [] };
  }

  if (chosen.kind === 'MAGE_STUDY') {
    const studyableSpellIds = protagonist.unlockedRewardSpellIds.filter(
      (id) => !protagonist.knownSpellIds.includes(id),
    );
    if (studyableSpellIds.length === 0) {
      await io.writeNarrative(dict.classActions.noScrollAvailable);
      return { state, events: [] };
    }
    const spellChoice = await promptNumberedChoice(
      io,
      dict.combat.chooseSpell,
      studyableSpellIds.map((spellId) => ({
        value: spellId,
        label: getSpellName(getSpellDefinition(spellId).nameKey, locale),
      })),
      locale,
    );
    const cmd: StudyMageExternalSpellCommand = {
      type: 'STUDY_MAGE_EXTERNAL_SPELL',
      payload: {
        actorId: protagonist.id,
        spellId: spellChoice,
        hasScrollOrTomeSource: true,
      },
    };
    const step = dispatchCommand(state, cmd, registry);
    await renderEventLog(io, step.events, step.state, locale);
    return { state: step.state, events: step.events };
  }

  const cmd: PerformActorCheckCommand = {
    type: 'PERFORM_ACTOR_CHECK',
    payload: {
      actorId: protagonist.id,
      checkKey: `class_action.${chosen.id}`,
      category: 'SKILL_CHECK',
      baseDcOrAc: chosen.dc ?? 12,
      ...(chosen.skillId !== undefined ? { skillId: chosen.skillId } : {}),
      ...(prepBonus !== 0
        ? { extraModifiers: [{ sourceKey: 'class.prep_bonus', value: prepBonus }] }
        : {}),
      durationSeconds: chosen.durationSeconds,
    },
  };
  const step = dispatchCommand(state, cmd, registry);
  await renderEventLog(io, step.events, step.state, locale);

  const checkEvent = step.events.find(
    (ev): ev is DiceCheckRolledEvent => ev.type === 'DICE_CHECK_ROLLED',
  );
  if (checkEvent !== undefined && chosen.outcomeKey !== undefined) {
    const narrative = dict.classActions.outcomes[checkEvent.result.outcome][chosen.outcomeKey];
    await io.writeNarrative(`  -> ${narrative}`);
    if (checkEvent.result.outcome === 'CRITICAL_SUCCESS') {
      await io.writeNarrative(
        formatCliText(dict.classActions.mechanicalBenefitNotice, { bonus: 2 }),
      );
      return {
        state: step.state,
        events: step.events,
        journalNote: narrative,
        tacticalPrepBonus: 2,
      };
    }
    if (checkEvent.result.outcome === 'SUCCESS') {
      await io.writeNarrative(
        formatCliText(dict.classActions.mechanicalBenefitNotice, { bonus: 1 }),
      );
      return {
        state: step.state,
        events: step.events,
        journalNote: narrative,
        tacticalPrepBonus: 1,
      };
    }
  }

  return { state: step.state, events: step.events };
}
