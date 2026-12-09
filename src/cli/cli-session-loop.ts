import { ABILITY_IDS } from '../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../core/contracts/actor-state.js';
import { EQUIPMENT_SLOTS, type EquipmentSlot } from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { GameState } from '../core/engine/engine-types.js';
import { createRngState } from '../core/rng/seeded-rng.js';
import { getProceduralGrammarRuleSet } from '../i18n/catalog-grammar.js';
import {
  getAbilityLabel,
  getClassLabel,
  getConditionLabel,
  getRaceLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { expandGrammar } from '../i18n/generative-grammar.js';
import {
  formatInventoryItemDisplayName,
  getEquipmentSlotLabel,
  getItemCategoryLabel,
  getSpellName,
} from '../i18n/items-and-spells-labels.js';
import { formatFallenHeroEpitaph } from '../i18n/system-formatters.js';
import {
  getBiomeLabel,
  getLocationKindLabel,
  getSituationArchetypeLabel,
} from '../i18n/world-labels.js';
import {
  listActiveIronmanSaves,
  listCemeteryMemorials,
  loadIronmanSave,
  syncIronmanPersistence,
} from '../persistence/ironman-storage.js';
import { type WorldSeedProfile, deriveWorldSeedProfile } from '../procgen/seeds/seed-profile.js';
import type {
  AttuneActorItemCommand,
  EquipActorItemCommand,
  PerformActorRestCommand,
} from '../rules/actor/actor-command-types.js';
import { computeActorSheet } from '../rules/actor/actor-sheet.js';
import { getRaceCategoryDefinition } from '../rules/ancestries/ancestry-registry.js';
import { createRulesCommandRegistry } from '../rules/rules-registry.js';
import { registerCombatCommands } from '../systems/combat/combat-commands.js';
import { runCharacterCreationWizard } from './cli-character-creator.js';
import { runClassActionsMenu } from './cli-class-actions.js';
import { runTacticalCombatTest } from './cli-combat-session.js';
import { renderEventLog, renderStatusHeader } from './cli-event-renderer.js';
import {
  type CliTransport,
  type NumberedMenuOption,
  promptNumberedChoice,
  writeSectionDivider,
} from './cli-io.js';

export interface RunCliOptions {
  readonly rootDir?: string;
  readonly locale?: SupportedLocale;
}

export function createFullCommandRegistry(): CommandRegistry {
  const registry = createRulesCommandRegistry();
  registerCombatCommands(registry);
  return registry;
}

function renderCharacterSheetView(
  io: CliTransport,
  actor: ActorState,
  locale: SupportedLocale,
): void {
  const dict = getCliDictionary(locale);
  const sheet = computeActorSheet(actor);
  writeSectionDivider(io, dict.sheet.title);
  io.writeLine(dict.sheet.attributesHeader);

  for (const ab of ABILITY_IDS) {
    const base = actor.baseAttributes[ab];
    const eff = sheet.effectiveAttributes[ab];
    const mod = sheet.abilityModifiers[ab];
    const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
    io.writeLine(`  ${getAbilityLabel(ab, locale)}: ${base} / ${eff} (${modStr})`);
  }

  const condList =
    actor.conditions.length > 0
      ? actor.conditions.map((c) => getConditionLabel(c.conditionId, locale)).join(', ')
      : dict.sheet.conditionsNone;
  io.writeLine(formatCliText(dict.sheet.conditionsHeader, { list: condList }));

  const spellList =
    actor.knownSpellIds.length > 0
      ? actor.knownSpellIds.map((id) => getSpellName(id, locale)).join(', ')
      : dict.sheet.spellsNone;
  io.writeLine(formatCliText(dict.sheet.spellsHeader, { list: spellList }));

  const masteryList =
    actor.weaponMasteries.length > 0 ? actor.weaponMasteries.join(', ') : dict.sheet.masteriesNone;
  io.writeLine(formatCliText(dict.sheet.masteriesHeader, { list: masteryList }));
}

function renderSeedWorldView(
  io: CliTransport,
  seedProfile: WorldSeedProfile,
  locale: SupportedLocale,
): void {
  const dict = getCliDictionary(locale);
  writeSectionDivider(io, dict.world.title);

  io.writeLine(
    formatCliText(dict.world.startingPoint, {
      location: getLocationKindLabel(seedProfile.startingLocationKind, locale),
      biome: getBiomeLabel(seedProfile.startingBiome, locale),
      situation: getSituationArchetypeLabel(seedProfile.startingSituation, locale),
    }),
  );

  io.writeLine('');
  io.writeLine(dict.world.concurrentHeader);
  for (const region of seedProfile.regionalSeeds) {
    io.writeLine(
      `  - ${formatCliText(dict.world.regionLine, {
        index: region.regionIndex + 1,
        situation: getSituationArchetypeLabel(region.dominantSituation, locale),
        secondary: getSituationArchetypeLabel(region.secondarySituation, locale),
        location: getLocationKindLabel(region.anchorLocationKind, locale),
        biome: getBiomeLabel(region.anchorBiome, locale),
      })}`,
    );
  }

  const grammar = getProceduralGrammarRuleSet(locale);
  const titleRng = createRngState(seedProfile.masterSeed, 'cli/world-preview/title');
  const rumorRng = createRngState(seedProfile.masterSeed, 'cli/world-preview/rumor');
  const contractTitle = expandGrammar(grammar, 'contractTitle', titleRng).value;
  const rumor = expandGrammar(grammar, 'tavernRumor', rumorRng).value;

  io.writeLine('');
  io.writeLine(formatCliText(dict.world.sampleContract, { title: contractTitle }));
  io.writeLine(formatCliText(dict.world.sampleRumor, { rumor }));
  io.writeLine(dict.world.navigationNote);
}

async function runInventoryMenu(
  io: CliTransport,
  registry: CommandRegistry,
  state: GameState,
  protagonist: ActorState,
  locale: SupportedLocale,
): Promise<GameState> {
  const dict = getCliDictionary(locale);
  writeSectionDivider(io, dict.inventory.title);

  if (protagonist.inventory.length === 0) {
    io.writeLine(dict.inventory.empty);
    return state;
  }

  const equippedIds = new Set(
    Object.values(protagonist.equipment).filter((id): id is string => id !== null),
  );
  for (const item of protagonist.inventory) {
    io.writeLine(
      `  - ${formatCliText(dict.inventory.itemLine, {
        name: formatInventoryItemDisplayName(item, locale),
        qty: item.quantity,
        category: getItemCategoryLabel(item.category, locale),
        equipped: equippedIds.has(item.instanceId) ? ' [Equipado]' : '',
      })}`,
    );
  }

  const choice = await promptNumberedChoice(
    io,
    dict.inventory.title,
    [
      { value: 'EQUIP', label: dict.inventory.equipItem },
      { value: 'ATTUNE', label: dict.inventory.attuneItem },
      { value: 'BACK', label: dict.mainMenu.back },
    ],
    locale,
  );

  if (choice === 'BACK') {
    return state;
  }

  const itemId = await promptNumberedChoice(
    io,
    dict.inventory.chooseItem,
    protagonist.inventory.map((item) => ({
      value: item.instanceId,
      label: formatInventoryItemDisplayName(item, locale),
    })),
    locale,
  );

  if (choice === 'EQUIP') {
    const slot: EquipmentSlot = await promptNumberedChoice(
      io,
      dict.inventory.chooseSlot,
      EQUIPMENT_SLOTS.map((s) => ({ value: s, label: getEquipmentSlotLabel(s, locale) })),
      locale,
    );
    const cmd: EquipActorItemCommand = {
      type: 'EQUIP_ACTOR_ITEM',
      payload: { actorId: protagonist.id, instanceId: itemId, slot },
    };
    const step = dispatchCommand(state, cmd, registry);
    renderEventLog(io, step.events, step.state, locale);
    return step.state;
  }

  const attuneCmd: AttuneActorItemCommand = {
    type: 'ATTUNE_ACTOR_ITEM',
    payload: { actorId: protagonist.id, instanceId: itemId },
  };
  const step = dispatchCommand(state, attuneCmd, registry);
  renderEventLog(io, step.events, step.state, locale);
  return step.state;
}

async function runRestMenu(
  io: CliTransport,
  registry: CommandRegistry,
  state: GameState,
  protagonist: ActorState,
  locale: SupportedLocale,
): Promise<GameState> {
  const dict = getCliDictionary(locale);
  const supportsTrance = getRaceCategoryDefinition(protagonist.raceCategory).supportsTranceRest;

  const options: NumberedMenuOption<'SHORT_REST' | 'LONG_REST' | 'TRANCE' | 'BACK'>[] = [
    { value: 'SHORT_REST', label: dict.rest.shortRest },
    ...(supportsTrance ? [{ value: 'TRANCE' as const, label: dict.rest.trance }] : []),
    { value: 'LONG_REST', label: dict.rest.longRest },
    { value: 'BACK', label: dict.mainMenu.back },
  ];

  const restKind = await promptNumberedChoice(io, dict.rest.title, options, locale);
  if (restKind === 'BACK') {
    return state;
  }

  const cmd: PerformActorRestCommand = {
    type: 'PERFORM_ACTOR_REST',
    payload: { actorId: protagonist.id, restKind },
  };
  const step = dispatchCommand(state, cmd, registry);
  renderEventLog(io, step.events, step.state, locale);
  return step.state;
}

async function runActiveSessionLoop(
  io: CliTransport,
  registry: CommandRegistry,
  initialState: GameState,
  seedProfile: WorldSeedProfile,
  rootDir: string,
  locale: SupportedLocale,
): Promise<void> {
  const dict = getCliDictionary(locale);
  let state = initialState;

  while (true) {
    const protagonistId = state.protagonistId;
    if (protagonistId === null) {
      return;
    }
    const protagonist = state.actors[protagonistId];
    if (protagonist === undefined) {
      return;
    }

    if (protagonist.vitality.lifeState === 'DEAD') {
      const persisted = syncIronmanPersistence(state, rootDir);
      io.writeLine('');
      io.writeLine(dict.session.heroFallenNotice);
      if (persisted.status === 'MOVED_TO_CEMETERY') {
        io.writeLine(formatFallenHeroEpitaph(persisted.memorial, locale));
      }
      return;
    }

    renderStatusHeader(io, state, protagonist, locale);
    const choice = await promptNumberedChoice(
      io,
      dict.session.title,
      [
        { value: 'SHEET', label: dict.session.viewSheet },
        { value: 'WORLD', label: dict.session.viewWorld },
        { value: 'CLASS_ACTIONS', label: dict.session.classActions },
        { value: 'INVENTORY', label: dict.session.inventory },
        { value: 'REST', label: dict.session.rest },
        { value: 'COMBAT', label: dict.session.combatTest },
        { value: 'SAVE_EXIT', label: dict.session.saveAndExit },
      ],
      locale,
    );

    if (choice === 'SHEET') {
      renderCharacterSheetView(io, protagonist, locale);
    } else if (choice === 'WORLD') {
      renderSeedWorldView(io, seedProfile, locale);
    } else if (choice === 'CLASS_ACTIONS') {
      const result = await runClassActionsMenu(io, registry, state, protagonist, locale);
      state = result.state;
    } else if (choice === 'INVENTORY') {
      state = await runInventoryMenu(io, registry, state, protagonist, locale);
    } else if (choice === 'REST') {
      state = await runRestMenu(io, registry, state, protagonist, locale);
    } else if (choice === 'COMBAT') {
      state = await runTacticalCombatTest(io, registry, state, locale);
    } else if (choice === 'SAVE_EXIT') {
      syncIronmanPersistence(state, rootDir);
      io.writeLine(dict.session.savedNotice);
      return;
    }
  }
}

export async function runInteractiveCli(io: CliTransport, options?: RunCliOptions): Promise<void> {
  const rootDir = options?.rootDir ?? process.cwd();
  const locale = options?.locale ?? 'es';
  const dict = getCliDictionary(locale);
  const registry = createFullCommandRegistry();

  while (true) {
    const choice = await promptNumberedChoice(
      io,
      dict.mainMenu.title,
      [
        { value: 'NEW', label: dict.mainMenu.newGame },
        { value: 'LOAD', label: dict.mainMenu.loadGame },
        { value: 'CEMETERY', label: dict.mainMenu.cemetery },
        { value: 'EXIT', label: dict.mainMenu.exit },
      ],
      locale,
    );

    if (choice === 'NEW') {
      const created = await runCharacterCreationWizard(io, registry, locale);
      syncIronmanPersistence(created.state, rootDir);
      await runActiveSessionLoop(io, registry, created.state, created.seedProfile, rootDir, locale);
    } else if (choice === 'LOAD') {
      const saves = listActiveIronmanSaves(rootDir);
      if (saves.length === 0) {
        io.writeLine(dict.mainMenu.noActiveSaves);
        continue;
      }
      const selectedId = await promptNumberedChoice(
        io,
        dict.mainMenu.chooseSave,
        [
          ...saves.map((s) => ({
            value: s.characterId,
            label: `${s.name} (${getRaceLabel(s.raceId, locale)} - ${getClassLabel(s.classId, locale)}, Nvl ${s.level}, Turno ${s.turnNumber})`,
          })),
          { value: '__BACK__', label: dict.mainMenu.back },
        ],
        locale,
      );
      if (selectedId === '__BACK__') {
        continue;
      }
      const loadedState = loadIronmanSave(selectedId, rootDir);
      const seedProfile = deriveWorldSeedProfile(loadedState.masterSeed);
      await runActiveSessionLoop(io, registry, loadedState, seedProfile, rootDir, locale);
    } else if (choice === 'CEMETERY') {
      const memorials = listCemeteryMemorials(rootDir);
      writeSectionDivider(io, dict.mainMenu.cemetery);
      if (memorials.length === 0) {
        io.writeLine(dict.mainMenu.noFallenHeroes);
      } else {
        for (const memorial of memorials) {
          io.writeLine(`  - ${formatFallenHeroEpitaph(memorial, locale)}`);
        }
      }
    } else if (choice === 'EXIT') {
      io.writeLine(dict.mainMenu.farewell);
      return;
    }
  }
}
