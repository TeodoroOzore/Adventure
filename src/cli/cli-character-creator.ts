import {
  ABILITY_IDS,
  ATTRIBUTE_GENERATION_METHODS,
  type AbilityId,
  type AbilityScores,
  type AttributeGenerationMethod,
} from '../core/contracts/abilities-and-skills.js';
import {
  CLASS_ARCHETYPES,
  type ClassId,
  RACE_CATEGORIES,
  type RaceId,
} from '../core/contracts/ancestries-and-classes.js';
import type { EquipmentSlot, InventoryItem } from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { GameState } from '../core/engine/engine-types.js';
import { createInitialGameState } from '../core/engine/turn-execution-context.js';
import { createRngState } from '../core/rng/seeded-rng.js';
import {
  getAbilityLabel,
  getClassLabel,
  getRaceCategoryLabel,
  getRaceLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getSituationArchetypeLabel } from '../i18n/world-labels.js';
import { type WorldSeedProfile, deriveWorldSeedProfile } from '../procgen/seeds/seed-profile.js';
import {
  SITUATION_ARCHETYPE_IDS,
  type SituationArchetypeId,
} from '../procgen/seeds/situation-archetypes.js';
import type {
  CreateProtagonistCommand,
  EquipActorItemCommand,
} from '../rules/actor/actor-command-types.js';
import {
  getRaceCategoryDefinition,
  getRaceDefinition,
  listRacesByCategory,
} from '../rules/ancestries/ancestry-registry.js';
import {
  POINT_BUY_BUDGET,
  POINT_BUY_COSTS,
  STANDARD_ARRAY,
  roll4d6DropLowestPool,
} from '../rules/attributes/ability-scores.js';
import { CLASS_CATALOG, getClassDefinition } from '../rules/classes/class-registry.js';
import { instantiateItemTemplate } from '../rules/inventory/item-catalog.js';
import {
  type CliTransport,
  type NumberedMenuOption,
  promptNumberedChoice,
  promptRequiredText,
  writeSectionDivider,
} from './cli-io.js';

export interface CreatedSessionResult {
  readonly state: GameState;
  readonly seedProfile: WorldSeedProfile;
}

function buildStarterEquipmentForClass(
  classId: ClassId,
  actorId: string,
): {
  readonly items: readonly InventoryItem[];
  readonly equipPlan: readonly { readonly instanceId: string; readonly slot: EquipmentSlot }[];
} {
  const tonic = instantiateItemTemplate('HEALING_TONIC', `${actorId}_tonic`, 2);
  const rations = instantiateItemTemplate('RATIONS', `${actorId}_rations`, 5);
  const waterskin = instantiateItemTemplate('WATERSKIN', `${actorId}_water`, 1);

  const weaponKeyByClass: Readonly<Record<ClassId, string>> = {
    WARRIOR: 'LONGSWORD',
    ROGUE: 'SHORTSWORD',
    MONK: 'QUARTERSTAFF',
    BARBARIAN: 'BATTLEAXE',
    MAGE: 'QUARTERSTAFF',
    PRIEST: 'MACE',
    SORCERER: 'DAGGER',
    WARLOCK: 'DAGGER',
    SUMMONER: 'QUARTERSTAFF',
    DRUID: 'SICKLE',
    PALADIN: 'LONGSWORD',
    RANGER: 'SHORTBOW',
    SHAMAN: 'SPEAR',
    BARD: 'RAPIER',
  };

  const armorKeyByClass: Readonly<Record<ClassId, string>> = {
    WARRIOR: 'CHAINMAIL',
    ROGUE: 'LEATHER_ARMOR',
    MONK: 'DISCIPLINE_GARB',
    BARBARIAN: 'HIDE_ARMOR',
    MAGE: 'CLOTH_ROBES',
    PRIEST: 'SCALE_MAIL',
    SORCERER: 'CLOTH_ROBES',
    WARLOCK: 'LEATHER_ARMOR',
    SUMMONER: 'CLOTH_ROBES',
    DRUID: 'LEATHER_ARMOR',
    PALADIN: 'CHAINMAIL',
    RANGER: 'LEATHER_ARMOR',
    SHAMAN: 'HIDE_ARMOR',
    BARD: 'LEATHER_ARMOR',
  };

  const mainWeapon = instantiateItemTemplate(weaponKeyByClass[classId], `${actorId}_main_wpn`);
  const armor = instantiateItemTemplate(armorKeyByClass[classId], `${actorId}_armor`);

  const items: InventoryItem[] = [mainWeapon, armor, tonic, rations, waterskin];
  const equipPlan: Array<{ readonly instanceId: string; readonly slot: EquipmentSlot }> = [
    { instanceId: mainWeapon.instanceId, slot: 'mainHand' },
    { instanceId: armor.instanceId, slot: 'armor' },
  ];

  if (classId === 'WARRIOR' || classId === 'PALADIN' || classId === 'PRIEST') {
    const shield = instantiateItemTemplate('WOODEN_SHIELD', `${actorId}_shield`);
    items.push(shield);
    equipPlan.push({ instanceId: shield.instanceId, slot: 'offHand' });
  }

  return { items, equipPlan };
}

async function assignFromPoolInteractively(
  io: CliTransport,
  pool: readonly number[],
  locale: SupportedLocale,
): Promise<AbilityScores> {
  const dict = getCliDictionary(locale);
  const remaining = [...pool].sort((a, b) => b - a);
  const scores: Record<AbilityId, number> = {
    STR: 10,
    DEX: 10,
    CON: 10,
    INT: 10,
    WIS: 10,
    CHA: 10,
  };

  for (const ability of ABILITY_IDS) {
    if (remaining.length === 1) {
      scores[ability] = remaining[0] ?? 10;
      break;
    }
    const options: NumberedMenuOption<number>[] = remaining.map((val, idx) => ({
      value: idx,
      label: `${val}`,
    }));
    const pickedIndex = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.assignValueFor, { ability: getAbilityLabel(ability, locale) }),
      options,
      locale,
    );
    const chosenVal = remaining[pickedIndex] ?? 10;
    scores[ability] = chosenVal;
    remaining.splice(pickedIndex, 1);
  }

  return scores;
}

async function allocatePointBuyInteractively(
  io: CliTransport,
  locale: SupportedLocale,
): Promise<AbilityScores> {
  const dict = getCliDictionary(locale);

  while (true) {
    let remainingPoints: number = POINT_BUY_BUDGET;
    const scores: Record<AbilityId, number> = { STR: 8, DEX: 8, CON: 8, INT: 8, WIS: 8, CHA: 8 };

    for (const ability of ABILITY_IDS) {
      io.writeLine(
        formatCliText(dict.creation.pointBuyStatus, {
          remaining: remainingPoints,
          budget: POINT_BUY_BUDGET,
        }),
      );
      while (true) {
        const raw = await io.prompt(
          formatCliText(dict.creation.pointBuyPrompt, {
            ability: getAbilityLabel(ability, locale),
            remaining: remainingPoints,
          }),
        );
        const val = Number.parseInt(raw, 10);
        const cost = POINT_BUY_COSTS[val];
        if (cost !== undefined && cost <= remainingPoints) {
          scores[ability] = val;
          remainingPoints -= cost;
          break;
        }
        io.writeLine(dict.creation.pointBuyInvalid);
      }
    }

    if (remainingPoints === 0) {
      return scores;
    }
    io.writeLine(formatCliText(dict.creation.pointBuyUnspent, { remaining: remainingPoints }));
  }
}

async function selectRacialAttributeChoices(
  io: CliTransport,
  raceId: RaceId,
  locale: SupportedLocale,
): Promise<readonly AbilityId[]> {
  const dict = getCliDictionary(locale);
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const totalChoices =
    categoryDef.freeAttributeChoicesCount + raceDef.extraFreeAttributeChoicesCount;
  if (totalChoices <= 0) {
    return [];
  }

  const chosen: AbilityId[] = [];
  const pool: readonly AbilityId[] =
    raceDef.optionalAbilityChoicePool.length > 0 ? raceDef.optionalAbilityChoicePool : ABILITY_IDS;

  for (let i = 0; i < totalChoices; i += 1) {
    const available = pool.filter((ab) => !chosen.includes(ab));
    const title = i === 0 ? dict.creation.chooseRacialAttr1 : dict.creation.chooseRacialAttr2;
    const picked = await promptNumberedChoice(
      io,
      title,
      available.map((ab) => ({ value: ab, label: getAbilityLabel(ab, locale) })),
      locale,
    );
    chosen.push(picked);
  }

  return chosen;
}

export async function runCharacterCreationWizard(
  io: CliTransport,
  registry: CommandRegistry,
  locale: SupportedLocale = 'es',
): Promise<CreatedSessionResult> {
  const dict = getCliDictionary(locale);
  writeSectionDivider(io, dict.creation.title);

  const name = await promptRequiredText(
    io,
    dict.prompts.enterCharacterName,
    dict.prompts.emptyNameError,
  );
  const rawSeed = await io.prompt(dict.prompts.enterSeed);
  const masterSeed = rawSeed.length > 0 ? rawSeed : `seed-${Date.now().toString(36)}`;
  io.writeLine(formatCliText(dict.creation.seedAssigned, { seed: masterSeed }));

  const situationMode = await promptNumberedChoice(
    io,
    dict.creation.chooseSituationMode,
    [
      { value: 'AUTO', label: dict.creation.situationAuto },
      { value: 'MANUAL', label: dict.creation.situationChoose },
    ],
    locale,
  );

  let forcedStartingSituation: SituationArchetypeId | undefined;
  if (situationMode === 'MANUAL') {
    forcedStartingSituation = await promptNumberedChoice(
      io,
      dict.creation.chooseSituation,
      SITUATION_ARCHETYPE_IDS.map((id) => ({
        value: id,
        label: getSituationArchetypeLabel(id, locale),
      })),
      locale,
    );
  }

  const seedProfile = deriveWorldSeedProfile(
    masterSeed,
    forcedStartingSituation !== undefined ? { forcedStartingSituation } : undefined,
  );

  const raceCategory = await promptNumberedChoice(
    io,
    dict.creation.chooseRaceCategory,
    RACE_CATEGORIES.map((cat) => ({ value: cat, label: getRaceCategoryLabel(cat, locale) })),
    locale,
  );

  const racesInCategory = listRacesByCategory(raceCategory);
  const raceId = await promptNumberedChoice(
    io,
    dict.creation.chooseRace,
    racesInCategory.map((r) => ({ value: r.id, label: getRaceLabel(r.id, locale) })),
    locale,
  );

  const chosenRacialAttributes = await selectRacialAttributeChoices(io, raceId, locale);

  const classArchetype = await promptNumberedChoice(
    io,
    dict.creation.chooseClassArchetype,
    CLASS_ARCHETYPES.map((arch) => ({
      value: arch,
      label: dict.creation.archetypes[arch],
    })),
    locale,
  );

  const classesInArchetype = Object.values(CLASS_CATALOG).filter(
    (cls) => cls.archetype === classArchetype,
  );
  const classId = await promptNumberedChoice(
    io,
    dict.creation.chooseClass,
    classesInArchetype.map((cls) => ({ value: cls.id, label: getClassLabel(cls.id, locale) })),
    locale,
  );

  const classDef = getClassDefinition(classId);
  let subclassOrPactId: string | null = null;
  if (classDef.subclassChoicesAtLevelOne.length > 0) {
    subclassOrPactId = await promptNumberedChoice(
      io,
      dict.creation.chooseSubclass,
      classDef.subclassChoicesAtLevelOne.map((choice) => ({ value: choice, label: choice })),
      locale,
    );
  }

  const attributeMethod: AttributeGenerationMethod = await promptNumberedChoice(
    io,
    dict.creation.chooseAttributeMethod,
    ATTRIBUTE_GENERATION_METHODS.map((method) => ({
      value: method,
      label: dict.creation.methods[method],
    })),
    locale,
  );

  let baseAttributes: AbilityScores;
  if (attributeMethod === 'STANDARD_ARRAY') {
    baseAttributes = await assignFromPoolInteractively(io, STANDARD_ARRAY, locale);
  } else if (attributeMethod === 'POINT_BUY') {
    baseAttributes = await allocatePointBuyInteractively(io, locale);
  } else {
    const rollRng = createRngState(masterSeed, 'character/4d6');
    const rolled = roll4d6DropLowestPool(rollRng);
    io.writeLine('');
    io.writeLine(dict.creation.rolledPoolTitle);
    for (let i = 0; i < rolled.value.length; i += 1) {
      const entry = rolled.value[i];
      if (entry !== undefined) {
        io.writeLine(
          formatCliText(dict.creation.rolledPoolLine, {
            index: i + 1,
            dice: entry.dice.join(', '),
            dropped: entry.dropped,
            total: entry.total,
          }),
        );
      }
    }
    baseAttributes = await assignFromPoolInteractively(
      io,
      rolled.value.map((e) => e.total),
      locale,
    );
  }

  const actorId = `hero_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${masterSeed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8)}`;
  const starterGear = buildStarterEquipmentForClass(classId, actorId);

  let state = createInitialGameState({ seed: masterSeed });
  const createCmd: CreateProtagonistCommand = {
    type: 'CREATE_PROTAGONIST',
    payload: {
      id: actorId,
      name,
      raceId,
      classId,
      subclassOrPactId,
      baseAttributes,
      chosenRacialAttributes,
      attributeMethod,
      initialInventory: starterGear.items,
    },
  };

  let step = dispatchCommand(state, createCmd, registry);
  state = step.state;

  for (const plan of starterGear.equipPlan) {
    const equipCmd: EquipActorItemCommand = {
      type: 'EQUIP_ACTOR_ITEM',
      payload: {
        actorId,
        instanceId: plan.instanceId,
        slot: plan.slot,
      },
    };
    step = dispatchCommand(state, equipCmd, registry);
    state = step.state;
  }

  io.writeLine('');
  io.writeLine(
    formatCliText(dict.creation.createdSummary, {
      name,
      race: getRaceLabel(raceId, locale),
      class: getClassLabel(classId, locale),
      level: 1,
    }),
  );

  return { state, seedProfile };
}
