import { ABILITY_IDS, SKILL_IDS } from '../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../core/contracts/actor-state.js';
import {
  EQUIPMENT_SLOTS,
  type EquipmentSlot,
  type InventoryItem,
} from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { GameState } from '../core/engine/engine-types.js';
import {
  getAbilityLabel,
  getClassLabel,
  getClassResourceLabel,
  getConditionLabel,
  getRaceLabel,
  getSkillLabel,
  getWeaponMasteryLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import {
  formatInventoryItemDisplayName,
  getEquipmentSlotLabel,
  getItemCategoryLabel,
  getItemTemplateName,
  getSpellName,
} from '../i18n/items-and-spells-labels.js';
import { formatFallenHeroEpitaph } from '../i18n/system-formatters.js';
import { getBiomeLabel, getClimateLabel, getLocationKindLabel } from '../i18n/world-labels.js';
import {
  listActiveIronmanSaves,
  listCemeteryMemorials,
  loadIronmanSave,
  syncIronmanPersistence,
} from '../persistence/ironman-storage.js';
import { type WorldSeedProfile, deriveWorldSeedProfile } from '../procgen/seeds/seed-profile.js';
import { getBiomeDefinition } from '../procgen/world/biome-registry.js';
import type {
  AttuneActorItemCommand,
  EquipActorItemCommand,
  PerformActorRestCommand,
} from '../rules/actor/actor-command-types.js';
import { computeActorSheet } from '../rules/actor/actor-sheet.js';
import { getRaceCategoryDefinition } from '../rules/ancestries/ancestry-registry.js';
import { SKILL_GOVERNING_ABILITY } from '../rules/attributes/ability-scores.js';
import { getClassProgressionAtLevel } from '../rules/classes/class-registry.js';
import { WEAPON_AND_FOCUS_TEMPLATES } from '../rules/inventory/catalog/weapon-and-focus-templates.js';
import {
  canEquipInSlot,
  resolveValidatedEquippedItems,
} from '../rules/inventory/equipment-slots.js';
import { createRulesCommandRegistry } from '../rules/rules-registry.js';
import { getSpellDefinition } from '../rules/spells/spell-catalog.js';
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

function formatMasteryTemplateLabel(templateKey: string, locale: SupportedLocale): string {
  const tpl = WEAPON_AND_FOCUS_TEMPLATES[templateKey];
  if (tpl === undefined) {
    return templateKey;
  }
  const weaponName = getItemTemplateName(tpl.nameKey, locale);
  if (tpl.weaponMastery !== undefined && tpl.weaponMastery !== null) {
    return `${weaponName} (${getWeaponMasteryLabel(tpl.weaponMastery, locale)})`;
  }
  return weaponName;
}

async function renderCharacterSheetMenu(
  io: CliTransport,
  actor: ActorState,
  locale: SupportedLocale,
): Promise<void> {
  const dict = getCliDictionary(locale);
  const sheet = computeActorSheet(actor);
  const prog = getClassProgressionAtLevel(actor.classId, actor.level, actor.subclassOrPactId);

  while (true) {
    const tab = await promptNumberedChoice(
      io,
      dict.sheet.title,
      [
        { value: 'SUMMARY', label: dict.sheet.tabSummary },
        { value: 'SKILLS', label: dict.sheet.tabSkills },
        { value: 'ABILITIES', label: dict.sheet.tabAbilities },
        { value: 'BACK', label: dict.mainMenu.back },
      ],
      locale,
    );

    if (tab === 'BACK') {
      return;
    }

    if (tab === 'SUMMARY') {
      writeSectionDivider(io, dict.sheet.tabSummary);
      io.writeLine(dict.sheet.attributesHeader);
      for (const ab of ABILITY_IDS) {
        const base = actor.baseAttributes[ab];
        const eff = sheet.effectiveAttributes[ab];
        const mod = sheet.abilityModifiers[ab];
        const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
        io.writeLine(`  ${getAbilityLabel(ab, locale)}: ${base} / ${eff} (${modStr})`);
      }

      io.writeLine(
        formatCliText(dict.sheet.hitDiceLine, {
          cur: actor.vitality.hitDiceCurrent,
          max: actor.vitality.hitDiceMax,
          sides: actor.vitality.hitDieSides,
        }),
      );

      const condList =
        actor.conditions.length > 0
          ? actor.conditions.map((c) => getConditionLabel(c.conditionId, locale)).join(', ')
          : dict.sheet.conditionsNone;
      io.writeLine(formatCliText(dict.sheet.conditionsHeader, { list: condList }));

      const masteryList =
        actor.weaponMasteries.length > 0
          ? actor.weaponMasteries.map((m) => formatMasteryTemplateLabel(m, locale)).join(', ')
          : dict.sheet.masteriesNone;
      io.writeLine(formatCliText(dict.sheet.masteriesHeader, { list: masteryList }));
    } else if (tab === 'SKILLS') {
      writeSectionDivider(io, dict.sheet.tabSkills);
      io.writeLine(dict.sheet.skillsHeader);
      for (const sk of SKILL_IDS) {
        const mod = sheet.skillModifiers[sk];
        const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
        const abLabel = getAbilityLabel(SKILL_GOVERNING_ABILITY[sk], locale);
        const tag = actor.skillExpertise.includes(sk)
          ? ' [P]'
          : actor.skillProficiencies.includes(sk)
            ? ' [C]'
            : '';
        io.writeLine(`  ${getSkillLabel(sk, locale)} (${abLabel}): ${modStr}${tag}`);
      }
    } else if (tab === 'ABILITIES') {
      writeSectionDivider(io, dict.sheet.tabAbilities);
      io.writeLine(formatCliText(dict.sheet.featuresHeader, { level: actor.level }));
      if (prog.unlockedFeatureKeys.length === 0) {
        io.writeLine(dict.sheet.featuresNone);
      } else {
        for (const featKey of prog.unlockedFeatureKeys) {
          io.writeLine(`  - ${featKey}`);
        }
      }

      const spellList =
        actor.knownSpellIds.length > 0
          ? actor.knownSpellIds
              .map((id) => getSpellName(getSpellDefinition(id).nameKey, locale))
              .join(', ')
          : dict.sheet.spellsNone;
      io.writeLine('');
      io.writeLine(formatCliText(dict.sheet.spellsHeader, { list: spellList }));
    }
  }
}

async function renderAdventurerJournalView(
  io: CliTransport,
  seedProfile: WorldSeedProfile,
  journalNotes: readonly string[],
  locale: SupportedLocale,
): Promise<void> {
  const dict = getCliDictionary(locale);
  const biomeDef = getBiomeDefinition(seedProfile.startingBiome);
  const initialClimate = biomeDef.validClimates[0] ?? 'TEMPERATE';
  const locationLabel = getLocationKindLabel(seedProfile.startingLocationKind, locale);
  const biomeLabel = getBiomeLabel(seedProfile.startingBiome, locale);
  const climateLabel = getClimateLabel(initialClimate, locale);

  writeSectionDivider(io, dict.journal.title);
  await io.writeNarrative(
    formatCliText(dict.journal.currentLocation, {
      location: locationLabel,
      biome: biomeLabel,
      climate: climateLabel,
    }),
  );

  io.writeLine('');
  io.writeLine(dict.journal.discoveredHeader);
  io.writeLine(
    formatCliText(dict.journal.discoveredEntry, {
      location: locationLabel,
      biome: biomeLabel,
    }),
  );

  io.writeLine('');
  io.writeLine(dict.journal.questsHeader);
  io.writeLine(dict.journal.questsEmpty);

  io.writeLine('');
  io.writeLine(dict.journal.notesHeader);
  if (journalNotes.length === 0) {
    io.writeLine(dict.journal.notesEmpty);
  } else {
    for (const note of journalNotes) {
      await io.writeNarrative(`  - ${note}`);
    }
  }
}

function getValidEquipmentSlotsForActorItem(
  actor: ActorState,
  item: InventoryItem,
): readonly EquipmentSlot[] {
  const validSlots: EquipmentSlot[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    if (!canEquipInSlot(item, slot)) {
      continue;
    }
    try {
      resolveValidatedEquippedItems({
        classId: actor.classId,
        inventory: actor.inventory,
        currentEquipment: actor.equipment,
        item,
        slot,
      });
      validSlots.push(slot);
    } catch {
      // Slot disallowed by class or current two-handed/dual-wield restriction.
    }
  }
  return validSlots;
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

  const itemById = new Map(protagonist.inventory.map((item) => [item.instanceId, item]));
  const equippedIds = new Set<string>();

  io.writeLine(dict.inventory.equippedSection);
  let equippedCount = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const equippedInstanceId = protagonist.equipment[slot];
    if (equippedInstanceId === null) {
      continue;
    }
    const item = itemById.get(equippedInstanceId);
    if (item !== undefined) {
      equippedIds.add(item.instanceId);
      equippedCount += 1;
      io.writeLine(
        formatCliText(dict.inventory.equippedLine, {
          slot: getEquipmentSlotLabel(slot, locale),
          name: formatInventoryItemDisplayName(item, locale),
        }),
      );
    }
  }
  if (equippedCount === 0) {
    io.writeLine(dict.inventory.equippedNone);
  }

  const unequippedItems = protagonist.inventory.filter((item) => !equippedIds.has(item.instanceId));
  io.writeLine('');
  io.writeLine(dict.inventory.backpackSection);
  if (unequippedItems.length === 0) {
    io.writeLine(dict.inventory.backpackEmpty);
  } else {
    for (const item of unequippedItems) {
      io.writeLine(
        formatCliText(dict.inventory.backpackLine, {
          name: formatInventoryItemDisplayName(item, locale),
          qty: item.quantity,
          category: getItemCategoryLabel(item.category, locale),
        }),
      );
    }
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

  if (choice === 'EQUIP') {
    const equipableItems = unequippedItems.filter((item) => item.equipSlot !== null);
    if (equipableItems.length === 0) {
      await io.writeNarrative(dict.inventory.noEquipableItems);
      return state;
    }
    const itemId = await promptNumberedChoice(
      io,
      dict.inventory.chooseItem,
      equipableItems.map((item) => ({
        value: item.instanceId,
        label: formatInventoryItemDisplayName(item, locale),
      })),
      locale,
    );
    const chosenItem = itemById.get(itemId);
    if (chosenItem === undefined) {
      return state;
    }

    const validSlots = getValidEquipmentSlotsForActorItem(protagonist, chosenItem);
    if (validSlots.length === 0) {
      await io.writeNarrative(dict.inventory.noValidSlots);
      return state;
    }

    const slot: EquipmentSlot = await promptNumberedChoice(
      io,
      dict.inventory.chooseSlot,
      validSlots.map((s) => ({ value: s, label: getEquipmentSlotLabel(s, locale) })),
      locale,
    );
    const cmd: EquipActorItemCommand = {
      type: 'EQUIP_ACTOR_ITEM',
      payload: { actorId: protagonist.id, instanceId: itemId, slot },
    };
    const step = dispatchCommand(state, cmd, registry);
    await renderEventLog(io, step.events, step.state, locale);
    return step.state;
  }

  const attunableItems = protagonist.inventory.filter(
    (item) =>
      item.requiresAttunement === true && !protagonist.attunedItemIds.includes(item.instanceId),
  );
  if (attunableItems.length === 0) {
    await io.writeNarrative(dict.inventory.noAttunableItems);
    return state;
  }

  const itemId = await promptNumberedChoice(
    io,
    dict.inventory.chooseItem,
    attunableItems.map((item) => ({
      value: item.instanceId,
      label: formatInventoryItemDisplayName(item, locale),
    })),
    locale,
  );
  const targetItem = itemById.get(itemId);
  if (targetItem !== undefined && targetItem.requiresAttunement !== true) {
    await io.writeNarrative(dict.inventory.itemDoesNotRequireAttunement);
    return state;
  }

  const attuneCmd: AttuneActorItemCommand = {
    type: 'ATTUNE_ACTOR_ITEM',
    payload: { actorId: protagonist.id, instanceId: itemId },
  };
  const step = dispatchCommand(state, attuneCmd, registry);
  await renderEventLog(io, step.events, step.state, locale);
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

  let hitDiceToSpend: number | undefined;
  if (restKind === 'SHORT_REST') {
    const avail = protagonist.vitality.hitDiceCurrent;
    io.writeLine(
      formatCliText(dict.rest.hitDiceAvailable, {
        cur: avail,
        max: protagonist.vitality.hitDiceMax,
        sides: protagonist.vitality.hitDieSides,
      }),
    );
    if (avail === 0) {
      await io.writeNarrative(dict.rest.noHitDiceLeft);
      hitDiceToSpend = 0;
    } else {
      while (true) {
        const raw = await io.prompt(formatCliText(dict.rest.askHitDiceToSpend, { max: avail }));
        const parsed = Number.parseInt(raw, 10);
        if (Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= avail) {
          hitDiceToSpend = parsed;
          break;
        }
        io.writeLine(formatCliText(dict.rest.invalidHitDice, { max: avail }));
      }
    }
  }

  const cmd: PerformActorRestCommand = {
    type: 'PERFORM_ACTOR_REST',
    payload: {
      actorId: protagonist.id,
      restKind,
      ...(hitDiceToSpend !== undefined ? { hitDiceToSpend } : {}),
    },
  };
  const step = dispatchCommand(state, cmd, registry);
  await renderEventLog(io, step.events, step.state, locale);

  const updated = step.state.actors[protagonist.id];
  if (updated !== undefined) {
    io.writeLine('');
    io.writeLine(dict.rest.summaryHeader);
    await io.writeNarrative(
      formatCliText(dict.rest.summaryHp, {
        prev: protagonist.vitality.hpCurrent,
        cur: updated.vitality.hpCurrent,
        max: updated.vitality.hpBaseMax,
      }),
    );
    await io.writeNarrative(
      formatCliText(dict.rest.summaryHitDice, {
        prev: protagonist.vitality.hitDiceCurrent,
        cur: updated.vitality.hitDiceCurrent,
        max: updated.vitality.hitDiceMax,
      }),
    );
    await io.writeNarrative(
      formatCliText(dict.rest.summaryResource, {
        label: getClassResourceLabel(updated.classResources.primary.id, locale),
        prev: protagonist.classResources.primary.current,
        cur: updated.classResources.primary.current,
        max: updated.classResources.primary.max,
      }),
    );
    await io.writeNarrative(
      formatCliText(dict.rest.summaryResource, {
        label: getClassResourceLabel(updated.classResources.secondary.id, locale),
        prev: protagonist.classResources.secondary.current,
        cur: updated.classResources.secondary.current,
        max: updated.classResources.secondary.max,
      }),
    );
  }

  return step.state;
}

async function runActiveSessionLoop(
  io: CliTransport,
  registry: CommandRegistry,
  initialState: GameState,
  seedProfile: WorldSeedProfile,
  rootDir: string,
  locale: SupportedLocale,
  initialNotes: readonly string[] = [],
): Promise<void> {
  const dict = getCliDictionary(locale);
  let state = initialState;
  const journalNotes: string[] = [...initialNotes];
  let tacticalPrepBonus = 0;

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
      await io.writeNarrative(dict.session.heroFallenNotice);
      if (persisted.status === 'MOVED_TO_CEMETERY') {
        await io.writeNarrative(formatFallenHeroEpitaph(persisted.memorial, locale));
      }
      return;
    }

    renderStatusHeader(io, state, protagonist, locale);
    const choice = await promptNumberedChoice(
      io,
      dict.session.title,
      [
        { value: 'SHEET', label: dict.session.viewSheet },
        { value: 'JOURNAL', label: dict.session.viewJournal },
        { value: 'CLASS_ACTIONS', label: dict.session.classActions },
        { value: 'INVENTORY', label: dict.session.inventory },
        { value: 'REST', label: dict.session.rest },
        { value: 'COMBAT', label: dict.session.combatTest },
        { value: 'SAVE_EXIT', label: dict.session.saveAndExit },
      ],
      locale,
    );

    if (choice === 'SHEET') {
      await renderCharacterSheetMenu(io, protagonist, locale);
    } else if (choice === 'JOURNAL') {
      await renderAdventurerJournalView(io, seedProfile, journalNotes, locale);
    } else if (choice === 'CLASS_ACTIONS') {
      const result = await runClassActionsMenu(io, registry, state, protagonist, locale);
      state = result.state;
      if (result.journalNote !== undefined) {
        journalNotes.push(result.journalNote);
      }
      if (result.tacticalPrepBonus !== undefined) {
        tacticalPrepBonus = Math.max(tacticalPrepBonus, result.tacticalPrepBonus);
      }
    } else if (choice === 'INVENTORY') {
      state = await runInventoryMenu(io, registry, state, protagonist, locale);
    } else if (choice === 'REST') {
      state = await runRestMenu(io, registry, state, protagonist, locale);
    } else if (choice === 'COMBAT') {
      state = await runTacticalCombatTest(io, registry, state, locale, tacticalPrepBonus);
      tacticalPrepBonus = 0;
    } else if (choice === 'SAVE_EXIT') {
      syncIronmanPersistence(state, rootDir);
      await io.writeNarrative(dict.session.savedNotice);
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
        { value: 'QUICK_NEW', label: dict.mainMenu.quickNewGame },
        { value: 'CREATE_WORLD', label: dict.mainMenu.createWorld },
        { value: 'LOAD', label: dict.mainMenu.loadGame },
        { value: 'CEMETERY', label: dict.mainMenu.cemetery },
        { value: 'EXIT', label: dict.mainMenu.exit },
      ],
      locale,
    );

    if (choice === 'QUICK_NEW' || choice === 'CREATE_WORLD') {
      const mode = choice === 'QUICK_NEW' ? 'QUICK' : 'CUSTOM';
      const created = await runCharacterCreationWizard(io, registry, mode, locale);
      syncIronmanPersistence(created.state, rootDir);
      await runActiveSessionLoop(
        io,
        registry,
        created.state,
        created.seedProfile,
        rootDir,
        locale,
        [created.openingNarrative],
      );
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
          await io.writeNarrative(`  - ${formatFallenHeroEpitaph(memorial, locale)}`);
        }
      }
    } else if (choice === 'EXIT') {
      await io.writeNarrative(dict.mainMenu.farewell);
      return;
    }
  }
}
