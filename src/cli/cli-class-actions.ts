import type { ActorState, PaladinActiveAuraId } from '../core/contracts/actor-state.js';
import type {
  PaladinFlameStance,
  SorcererNaturalElement,
} from '../core/contracts/ancestries-and-classes.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type {
  ClassWorldActionResolvedEvent,
  GameEvent,
  GameState,
} from '../core/engine/engine-types.js';
import { getAbilityLabel, getSkillLabel } from '../i18n/character-labels.js';
import {
  formatRequirementFailures,
  getClassWorldActionDescription,
  getClassWorldActionName,
  getClassWorldActionOutcomeText,
} from '../i18n/class-actions-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getItemTemplateName, getSpellName } from '../i18n/items-and-spells-labels.js';
import {
  type ClassWorldActionDefinition,
  type ClassWorldActionExecutionOptions,
  type ExecuteClassWorldActionCommand,
  WAR_PAINT_PIGMENT_TEMPLATE_IDS,
  evaluateClassWorldActionRequirements,
  listBindableSummonSpellIds,
  listClassWorldActionsForClass,
} from '../rules/classes/world-actions/class-world-action-registry.js';
import { countTemplateInInventory } from '../rules/classes/world-actions/class-world-action-types.js';
import { BASE_ITEM_TEMPLATES } from '../rules/inventory/item-catalog.js';
import { getSpellDefinition } from '../rules/spells/spell-catalog.js';
import { renderEventLog } from './cli-event-renderer.js';
import { type CliTransport, type NumberedMenuOption, promptNumberedChoice } from './cli-io.js';

function formatDurationMinutes(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  return mins >= 60 ? `${Math.round((mins / 60) * 10) / 10} h` : `${mins} min`;
}

function formatActionLabel(
  def: ClassWorldActionDefinition,
  protagonist: ActorState,
  locale: SupportedLocale,
): string {
  const dict = getCliDictionary(locale);
  const name = getClassWorldActionName(def.nameKey, locale);
  const checkTag =
    def.checkSkillId !== undefined
      ? getSkillLabel(def.checkSkillId, locale)
      : def.checkAbilityId !== undefined
        ? getAbilityLabel(def.checkAbilityId, locale)
        : '';
  const durationTag = formatDurationMinutes(def.durationSeconds);
  const unmet = evaluateClassWorldActionRequirements(protagonist, def);
  const reqSuffix =
    unmet.length > 0
      ? formatCliText(dict.classActions.lockedRequirement, {
          req: formatRequirementFailures(unmet, locale),
        })
      : '';
  return `${name} (${durationTag}, ${checkTag}, CD ${def.baseDc})${reqSuffix}`;
}

async function promptActionSpecificOptions(
  io: CliTransport,
  protagonist: ActorState,
  def: ClassWorldActionDefinition,
  locale: SupportedLocale,
): Promise<ClassWorldActionExecutionOptions | undefined> {
  const dict = getCliDictionary(locale);

  if (def.id.startsWith('BARBARIAN_WAR_PAINT_')) {
    const ownedPigments = WAR_PAINT_PIGMENT_TEMPLATE_IDS.filter(
      (id) => countTemplateInInventory(protagonist.inventory, id) >= 1,
    );
    if (ownedPigments.length > 1) {
      const picked = await promptNumberedChoice(
        io,
        dict.inventory.chooseItem,
        ownedPigments.map((tplId) => {
          const tpl = BASE_ITEM_TEMPLATES[tplId];
          return {
            value: tplId,
            label: tpl !== undefined ? getItemTemplateName(tpl.nameKey, locale) : tplId,
          };
        }),
        locale,
      );
      return { warPaintTemplateId: picked };
    }
    return ownedPigments[0] !== undefined ? { warPaintTemplateId: ownedPigments[0] } : undefined;
  }

  if (def.id === 'MAGE_STUDY_PENDING_THESIS') {
    const list = protagonist.activeClassStates.pendingStudySpellIds;
    if (list.length > 1) {
      const picked = await promptNumberedChoice(
        io,
        dict.combat.chooseSpell,
        list.map((spellId) => ({
          value: spellId,
          label: getSpellName(getSpellDefinition(spellId).nameKey, locale),
        })),
        locale,
      );
      return { spellId: picked };
    }
    return list[0] !== undefined ? { spellId: list[0] } : undefined;
  }

  if (def.id === 'MAGE_STUDY_EXTERNAL_SPELL') {
    const list = protagonist.unlockedRewardSpellIds.filter(
      (id) => !protagonist.knownSpellIds.includes(id),
    );
    if (list.length > 1) {
      const picked = await promptNumberedChoice(
        io,
        dict.combat.chooseSpell,
        list.map((spellId) => ({
          value: spellId,
          label: getSpellName(getSpellDefinition(spellId).nameKey, locale),
        })),
        locale,
      );
      return { spellId: picked };
    }
    return list[0] !== undefined ? { spellId: list[0] } : undefined;
  }

  if (def.id === 'BARD_REHEARSE_NEW_SPELL') {
    const list = protagonist.activeClassStates.unmasteredBardSpellIds;
    if (list.length > 1) {
      const picked = await promptNumberedChoice(
        io,
        dict.combat.chooseSpell,
        list.map((spellId) => ({
          value: spellId,
          label: getSpellName(getSpellDefinition(spellId).nameKey, locale),
        })),
        locale,
      );
      return { spellId: picked };
    }
    return list[0] !== undefined ? { spellId: list[0] } : undefined;
  }

  if (def.id === 'SUMMONER_BIND_ENTITY_CONTRACT') {
    const list = listBindableSummonSpellIds(protagonist);
    if (list.length > 1) {
      const picked = await promptNumberedChoice(
        io,
        dict.combat.chooseSpell,
        list.map((spellId) => ({
          value: spellId,
          label: getSpellName(getSpellDefinition(spellId).nameKey, locale),
        })),
        locale,
      );
      return { spellId: picked };
    }
    return list[0] !== undefined ? { spellId: list[0] } : undefined;
  }

  if (def.id === 'SORCERER_ATTUNE_CRUCIBLE') {
    const elems: readonly SorcererNaturalElement[] = ['FIRE', 'COLD', 'LIGHTNING', 'POISON'];
    const picked = await promptNumberedChoice(
      io,
      getClassWorldActionDescription(def.descriptionKey, locale),
      elems.map((e) => ({ value: e, label: e })),
      locale,
    );
    return { element: picked };
  }

  if (def.id === 'PALADIN_OATH_VIGIL') {
    const stances: readonly PaladinFlameStance[] = ['SACRED_FLAME', 'ASHEN_PYRE'];
    const picked = await promptNumberedChoice(
      io,
      getClassWorldActionDescription(def.descriptionKey, locale),
      stances.map((s) => ({ value: s, label: s })),
      locale,
    );
    return { paladinStance: picked };
  }

  if (def.id === 'PALADIN_CHANNEL_AURA') {
    const auras: readonly PaladinActiveAuraId[] =
      protagonist.level >= 10 ? ['PRESENCE', 'COURAGE', 'ASHEN'] : ['PRESENCE', 'ASHEN'];
    const picked = await promptNumberedChoice(
      io,
      getClassWorldActionDescription(def.descriptionKey, locale),
      auras.map((a) => ({ value: a, label: a })),
      locale,
    );
    return { paladinAura: picked };
  }

  return undefined;
}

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
  const actions = listClassWorldActionsForClass(protagonist.classId);

  const options: NumberedMenuOption<string>[] = [
    ...actions.map((def) => ({
      value: def.id,
      label: formatActionLabel(def, protagonist, locale),
    })),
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

  const unmet = evaluateClassWorldActionRequirements(protagonist, chosen);
  if (unmet.length > 0) {
    await io.writeNarrative(
      formatCliText(dict.classActions.lockedNotice, {
        req: formatRequirementFailures(unmet, locale),
      }),
    );
    return { state, events: [] };
  }

  const execOptions = await promptActionSpecificOptions(io, protagonist, chosen, locale);
  const cmd: ExecuteClassWorldActionCommand = {
    type: 'EXECUTE_CLASS_WORLD_ACTION',
    payload: {
      actorId: protagonist.id,
      actionId: chosen.id,
      ...(execOptions !== undefined ? { options: execOptions } : {}),
    },
  };

  const step = dispatchCommand(state, cmd, registry);
  await renderEventLog(io, step.events, step.state, locale);

  const resolvedEvent = step.events.find(
    (ev): ev is ClassWorldActionResolvedEvent => ev.type === 'CLASS_WORLD_ACTION_RESOLVED',
  );
  if (resolvedEvent !== undefined) {
    const narrative = getClassWorldActionOutcomeText(
      resolvedEvent.effectSummaryKey,
      resolvedEvent.effectParams ?? {},
      locale,
    );
    await io.writeNarrative(`  -> ${narrative}`);
    return {
      state: step.state,
      events: step.events,
      journalNote: narrative,
    };
  }

  return { state: step.state, events: step.events };
}
