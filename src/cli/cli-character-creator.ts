import {
  ABILITY_IDS,
  ATTRIBUTE_GENERATION_METHODS,
  type AbilityId,
  type AbilityScores,
  type AttributeGenerationMethod,
  SKILL_IDS,
  type SkillId,
} from '../core/contracts/abilities-and-skills.js';
import {
  CLASS_ARCHETYPES,
  type ClassArchetype,
  type ClassId,
  RACE_CATEGORIES,
  type RaceCategoryId,
  type RaceId,
} from '../core/contracts/ancestries-and-classes.js';
import type { EquipmentSlot, InventoryItem } from '../core/contracts/combat-and-items.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { GameState } from '../core/engine/engine-types.js';
import { createInitialGameState } from '../core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../core/rng/seeded-rng.js';
import {
  getAbilityLabel,
  getClassLabel,
  getRaceCategoryDescription,
  getRaceCategoryLabel,
  getRaceDescription,
  getRaceLabel,
  getSkillLabel,
  getWeaponMasteryLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import {
  getItemTemplateName,
  getSpellName,
  getSpellSummary,
} from '../i18n/items-and-spells-labels.js';
import {
  getBiomeLabel,
  getLocationKindLabel,
  getSituationArchetypeLabel,
} from '../i18n/world-labels.js';
import { type WorldSeedProfile, deriveWorldSeedProfile } from '../procgen/seeds/seed-profile.js';
import {
  SITUATION_ARCHETYPE_IDS,
  type SituationArchetypeId,
} from '../procgen/seeds/situation-archetypes.js';
import type {
  CreateProtagonistCommand,
  EquipActorItemCommand,
  LearnActorSpellCommand,
} from '../rules/actor/actor-command-types.js';
import {
  getRaceCategoryDefinition,
  getRaceDefinition,
  listRacesByCategory,
} from '../rules/ancestries/ancestry-registry.js';
import {
  POINT_BUY_BUDGET,
  POINT_BUY_COSTS,
  SKILL_GOVERNING_ABILITY,
  STANDARD_ARRAY,
  roll4d6DropLowestPool,
} from '../rules/attributes/ability-scores.js';
import {
  CLASS_CATALOG,
  getClassDefinition,
  getClassProgressionAtLevel,
  getSpellLearningQuotaAtLevel,
} from '../rules/classes/class-registry.js';
import { isWeaponProficientForClass } from '../rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import { WEAPON_AND_FOCUS_TEMPLATES } from '../rules/inventory/catalog/weapon-and-focus-templates.js';
import { instantiateItemTemplate } from '../rules/inventory/item-catalog.js';
import { listSpellsForClass } from '../rules/spells/spell-catalog.js';
import {
  BACK_SENTINEL,
  type CliTransport,
  type NumberedMenuOption,
  promptNumberedChoice,
  promptNumberedChoiceWithBack,
  promptRequiredText,
  writeSectionDivider,
} from './cli-io.js';

export type WorldCreationMode = 'QUICK' | 'CUSTOM';

export const START_TIME_PRESETS = [
  'DAWN',
  'MORNING',
  'AFTERNOON',
  'DUSK',
  'NIGHT',
  'DEEP_NIGHT',
] as const;
export type StartTimePresetId = (typeof START_TIME_PRESETS)[number];

const START_HOUR_BY_PRESET: Readonly<Record<StartTimePresetId, number>> = {
  DAWN: 6,
  MORNING: 9,
  AFTERNOON: 14,
  DUSK: 19,
  NIGHT: 22,
  DEEP_NIGHT: 2,
};

export const OPENING_SCENE_IDS = [
  'TAVERN_DRINK',
  'GUILD_BOARD',
  'BROTHEL_MORNING',
  'MARKET_BARGAIN',
  'WATCH_POST',
  'ROAD_ARRIVAL',
] as const;
export type OpeningSceneId = (typeof OPENING_SCENE_IDS)[number];

export interface CreatedSessionResult {
  readonly state: GameState;
  readonly seedProfile: WorldSeedProfile;
  readonly openingNarrative: string;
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

function formatRaceBonusSummary(raceId: RaceId, locale: SupportedLocale): string {
  const dict = getCliDictionary(locale);
  const raceDef = getRaceDefinition(raceId);
  const categoryDef = getRaceCategoryDefinition(raceDef.category);
  const parts: string[] = [];

  for (const ab of ABILITY_IDS) {
    const bonus = raceDef.abilityBonuses[ab];
    if (bonus !== undefined && bonus !== 0) {
      parts.push(`${getAbilityLabel(ab, locale)} +${bonus}`);
    }
  }
  const freeChoices =
    categoryDef.freeAttributeChoicesCount + raceDef.extraFreeAttributeChoicesCount;
  if (freeChoices > 0) {
    parts.push(formatCliText(dict.creation.racialFreeChoicesSuffix, { count: freeChoices }));
  }

  return formatCliText(dict.creation.racialBonusesPrefix, {
    bonuses: parts.join(', '),
  });
}

function renderAttributeGuide(
  io: CliTransport,
  recommendedAbilities: readonly AbilityId[],
  locale: SupportedLocale,
): void {
  const dict = getCliDictionary(locale);
  io.writeLine('');
  io.writeLine(dict.creation.attributeGuideTitle);
  for (const ab of ABILITY_IDS) {
    const rec = recommendedAbilities.includes(ab) ? dict.creation.recommendedTag : '';
    io.writeLine(
      `  - ${getAbilityLabel(ab, locale)}${rec}: ${dict.creation.attributeDescriptions[ab]}`,
    );
  }
}

function renderFinalAttributeSummary(
  io: CliTransport,
  baseAttributes: AbilityScores,
  raceId: RaceId,
  chosenRacialAttributes: readonly AbilityId[],
  locale: SupportedLocale,
): void {
  const dict = getCliDictionary(locale);
  const raceDef = getRaceDefinition(raceId);
  io.writeLine('');
  io.writeLine(dict.creation.attributeSummaryTitle);

  for (const ab of ABILITY_IDS) {
    const base = baseAttributes[ab];
    const fixedBonus = raceDef.abilityBonuses[ab] ?? 0;
    const chosenBonus = chosenRacialAttributes.filter((x) => x === ab).length;
    const racialTotal = fixedBonus + chosenBonus;
    const finalTotal = base + racialTotal;
    const racialStr = racialTotal > 0 ? ` + ${racialTotal}` : ' + 0';
    io.writeLine(`  ${getAbilityLabel(ab, locale)}: ${base}${racialStr} = ${finalTotal}`);
  }
}

async function assignFromPoolInteractively(
  io: CliTransport,
  pool: readonly number[],
  recommendedAbilities: readonly AbilityId[],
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
    const rec = recommendedAbilities.includes(ability) ? dict.creation.recommendedTag : '';
    const options: NumberedMenuOption<number>[] = remaining.map((val, idx) => ({
      value: idx,
      label: `${val}`,
    }));
    const pickedIndex = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.assignValueFor, {
        ability: getAbilityLabel(ability, locale),
        recommended: rec,
      }),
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
  recommendedAbilities: readonly AbilityId[],
  locale: SupportedLocale,
): Promise<AbilityScores> {
  const dict = getCliDictionary(locale);

  while (true) {
    let remainingPoints: number = POINT_BUY_BUDGET;
    const scores: Record<AbilityId, number> = { STR: 8, DEX: 8, CON: 8, INT: 8, WIS: 8, CHA: 8 };

    for (const ability of ABILITY_IDS) {
      const rec = recommendedAbilities.includes(ability) ? dict.creation.recommendedTag : '';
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
            recommended: rec,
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
): Promise<readonly AbilityId[] | typeof BACK_SENTINEL> {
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

  let i = 0;
  while (i < totalChoices) {
    const available = pool.filter((ab) => !chosen.includes(ab));
    const title = formatCliText(dict.creation.chooseRacialAttrStep, {
      step: i + 1,
      total: totalChoices,
    });
    const picked = await promptNumberedChoiceWithBack(
      io,
      title,
      available.map((ab) => ({
        value: ab,
        label: `${getAbilityLabel(ab, locale)} — ${dict.creation.attributeDescriptions[ab]}`,
      })),
      locale,
    );
    if (picked === BACK_SENTINEL) {
      if (i === 0) {
        return BACK_SENTINEL;
      }
      chosen.pop();
      i -= 1;
      continue;
    }
    chosen.push(picked);
    i += 1;
  }

  return chosen;
}

function formatSkillWithAbility(
  skillId: SkillId,
  suggestedPool: readonly SkillId[],
  locale: SupportedLocale,
): string {
  const dict = getCliDictionary(locale);
  const abilityLabel = getAbilityLabel(SKILL_GOVERNING_ABILITY[skillId], locale);
  const rec = suggestedPool.includes(skillId) ? dict.creation.skillRecommendedTag : '';
  return `${getSkillLabel(skillId, locale)} (${abilityLabel})${rec}`;
}

async function selectSkillsAndExpertise(
  io: CliTransport,
  raceId: RaceId,
  classId: ClassId,
  subclassOrPactId: string | null,
  locale: SupportedLocale,
): Promise<{
  readonly chosenClassSkills: readonly SkillId[];
  readonly extraSkillProficiencies: readonly SkillId[];
  readonly skillExpertise: readonly SkillId[];
}> {
  const dict = getCliDictionary(locale);
  const raceDef = getRaceDefinition(raceId);
  const classDef = getClassDefinition(classId);
  const prog = getClassProgressionAtLevel(classId, 1, subclassOrPactId);

  const chosenClassSkills: SkillId[] = [];
  const classSkillCount = classDef.defaultSkillProficiencies.length;
  const suggestedPool = classDef.eligibleSkillPool ?? classDef.defaultSkillProficiencies;

  io.writeLine('');
  io.writeLine(formatCliText(dict.creation.skillSelectionNote, { total: classSkillCount }));

  let idx = 0;
  while (idx < classSkillCount) {
    const available = SKILL_IDS.filter((sk) => !chosenClassSkills.includes(sk));
    const picked = await promptNumberedChoiceWithBack(
      io,
      formatCliText(dict.creation.chooseClassSkill, {
        step: idx + 1,
        total: classSkillCount,
      }),
      available.map((sk) => ({
        value: sk,
        label: formatSkillWithAbility(sk, suggestedPool, locale),
      })),
      locale,
    );
    if (picked === BACK_SENTINEL) {
      if (idx > 0) {
        chosenClassSkills.pop();
        idx -= 1;
      }
      continue;
    }
    chosenClassSkills.push(picked);
    idx += 1;
  }

  const alreadyProficient = new Set<SkillId>([
    ...raceDef.bonusSkillProficiencies,
    ...chosenClassSkills,
  ]);
  const extraSkillProficiencies: SkillId[] = [];

  for (let i = 0; i < raceDef.freeSkillProficiencyChoices; i += 1) {
    const available = SKILL_IDS.filter((sk) => !alreadyProficient.has(sk));
    if (available.length === 0) {
      break;
    }
    const picked = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.chooseRacialSkill, {
        step: i + 1,
        total: raceDef.freeSkillProficiencyChoices,
      }),
      available.map((sk) => ({
        value: sk,
        label: formatSkillWithAbility(sk, [], locale),
      })),
      locale,
    );
    extraSkillProficiencies.push(picked);
    alreadyProficient.add(picked);
  }

  const skillExpertise: SkillId[] = [];
  const expertiseSlots = prog.totalExpertiseSlots;
  for (let i = 0; i < expertiseSlots; i += 1) {
    const available = [...alreadyProficient].filter((sk) => !skillExpertise.includes(sk));
    if (available.length === 0) {
      break;
    }
    const picked = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.chooseExpertise, {
        step: i + 1,
        total: expertiseSlots,
      }),
      available.map((sk) => ({
        value: sk,
        label: formatSkillWithAbility(sk, [], locale),
      })),
      locale,
    );
    skillExpertise.push(picked);
  }

  return { chosenClassSkills, extraSkillProficiencies, skillExpertise };
}

async function selectInitialWeaponMasteries(
  io: CliTransport,
  classId: ClassId,
  subclassOrPactId: string | null,
  locale: SupportedLocale,
): Promise<readonly string[] | undefined> {
  const dict = getCliDictionary(locale);
  const classDef = getClassDefinition(classId);
  const prog = getClassProgressionAtLevel(classId, 1, subclassOrPactId);
  const slots = prog.weaponMasterySlots;
  if (slots <= 0) {
    return undefined;
  }

  const recommended = classDef.defaultWeaponMasteryTemplates.slice(0, slots);
  const recommendedLabels = recommended
    .map((tplKey) => {
      const tpl = WEAPON_AND_FOCUS_TEMPLATES[tplKey];
      return tpl !== undefined ? getItemTemplateName(tpl.nameKey, locale) : tplKey;
    })
    .join(', ');

  const mode = await promptNumberedChoice(
    io,
    formatCliText(dict.creation.chooseWeaponMasteryMode, { slots }),
    [
      {
        value: 'RECOMMENDED',
        label: formatCliText(dict.creation.masteryRecommended, { list: recommendedLabels }),
      },
      { value: 'CUSTOM', label: dict.creation.masteryCustom },
    ],
    locale,
  );

  if (mode === 'RECOMMENDED') {
    return recommended;
  }

  const eligibleTemplates = Object.entries(WEAPON_AND_FOCUS_TEMPLATES).filter(([key, tpl]) => {
    if (
      tpl.category !== 'WEAPON' ||
      tpl.weaponMastery === undefined ||
      tpl.weaponMastery === null
    ) {
      return false;
    }
    return isWeaponProficientForClass(
      { ...tpl, instanceId: `check_${key}` },
      classDef.weaponProficiencyRule,
    );
  });

  const chosen: string[] = [];
  for (let i = 0; i < slots; i += 1) {
    const remaining = eligibleTemplates.filter(([key]) => !chosen.includes(key));
    if (remaining.length === 0) {
      break;
    }
    const picked = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.chooseWeaponMasterySlot, {
        step: i + 1,
        total: slots,
      }),
      remaining.map(([key, tpl]) => ({
        value: key,
        label: `${getItemTemplateName(tpl.nameKey, locale)} (${tpl.weaponMastery !== undefined && tpl.weaponMastery !== null ? getWeaponMasteryLabel(tpl.weaponMastery, locale) : ''})`,
      })),
      locale,
    );
    chosen.push(picked);
  }

  return chosen;
}

async function selectInitialSpellsForCaster(
  io: CliTransport,
  classId: ClassId,
  subclassOrPactId: string | null,
  locale: SupportedLocale,
): Promise<readonly string[]> {
  const dict = getCliDictionary(locale);
  const classDef = getClassDefinition(classId);
  if (classDef.spellcastingAbility === null) {
    return [];
  }

  const prog = getClassProgressionAtLevel(classId, 1, subclassOrPactId);
  const quota = getSpellLearningQuotaAtLevel(classId, 1);
  const eligibleSpells = listSpellsForClass(classId, {
    maxRank: prog.maxSpellRank,
    includeQuestRewards: false,
  });

  const cantripPool = eligibleSpells.filter((s) => s.rank === 0);
  const rank1Pool = prog.maxSpellRank >= 1 ? eligibleSpells.filter((s) => s.rank === 1) : [];
  const chosenSpellIds: string[] = [];

  const cantripCount = Math.min(quota.maxCantrips, cantripPool.length);
  for (let i = 0; i < cantripCount; i += 1) {
    const available = cantripPool.filter((s) => !chosenSpellIds.includes(s.id));
    const picked = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.chooseInitialCantrip, {
        step: i + 1,
        total: cantripCount,
      }),
      available.map((s) => ({
        value: s.id,
        label: `${getSpellName(s.nameKey, locale)} — ${getSpellSummary(s.summaryKey, locale)}`,
      })),
      locale,
    );
    chosenSpellIds.push(picked);
  }

  const rank1Count = Math.min(quota.maxLeveledSpells, rank1Pool.length);
  for (let i = 0; i < rank1Count; i += 1) {
    const available = rank1Pool.filter((s) => !chosenSpellIds.includes(s.id));
    const picked = await promptNumberedChoice(
      io,
      formatCliText(dict.creation.chooseInitialSpell, {
        step: i + 1,
        total: rank1Count,
      }),
      available.map((s) => ({
        value: s.id,
        label: `${getSpellName(s.nameKey, locale)} — ${getSpellSummary(s.summaryKey, locale)}`,
      })),
      locale,
    );
    chosenSpellIds.push(picked);
  }

  return chosenSpellIds;
}

export async function runCharacterCreationWizard(
  io: CliTransport,
  registry: CommandRegistry,
  mode: WorldCreationMode = 'QUICK',
  locale: SupportedLocale = 'es',
): Promise<CreatedSessionResult> {
  const dict = getCliDictionary(locale);
  writeSectionDivider(io, dict.creation.title);

  const name = await promptRequiredText(
    io,
    dict.prompts.enterCharacterName,
    dict.prompts.emptyNameError,
  );

  let masterSeed = `seed-${Date.now().toString(36)}`;
  let forcedStartingSituation: SituationArchetypeId | undefined;
  let chosenStartTime: StartTimePresetId | undefined;
  let chosenOpeningScene: OpeningSceneId | undefined;

  if (mode === 'CUSTOM') {
    const rawSeed = await io.prompt(dict.prompts.enterSeed);
    if (rawSeed.length > 0) {
      masterSeed = rawSeed;
    }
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

    const timeMode = await promptNumberedChoice(
      io,
      dict.creation.chooseStartTimeMode,
      [
        { value: 'AUTO', label: dict.creation.startTimeAuto },
        { value: 'MANUAL', label: dict.creation.startTimeChoose },
      ],
      locale,
    );
    if (timeMode === 'MANUAL') {
      chosenStartTime = await promptNumberedChoice(
        io,
        dict.creation.chooseStartTime,
        START_TIME_PRESETS.map((id) => ({
          value: id,
          label: dict.creation.startTimes[id],
        })),
        locale,
      );
    }

    const sceneMode = await promptNumberedChoice(
      io,
      dict.creation.chooseOpeningSceneMode,
      [
        { value: 'AUTO', label: dict.creation.openingSceneAuto },
        { value: 'MANUAL', label: dict.creation.openingSceneChoose },
      ],
      locale,
    );
    if (sceneMode === 'MANUAL') {
      chosenOpeningScene = await promptNumberedChoice(
        io,
        dict.creation.chooseOpeningScene,
        OPENING_SCENE_IDS.map((id) => ({
          value: id,
          label: dict.creation.openingScenes[id],
        })),
        locale,
      );
    }
  } else {
    io.writeLine(formatCliText(dict.creation.seedAssigned, { seed: masterSeed }));
  }

  const openingRng = new RngCursor(createRngState(masterSeed, 'world/opening'));
  const startTimePreset: StartTimePresetId =
    chosenStartTime ?? openingRng.pickOne(START_TIME_PRESETS);
  const openingSceneId: OpeningSceneId =
    chosenOpeningScene ?? openingRng.pickOne(OPENING_SCENE_IDS);

  const seedProfile = deriveWorldSeedProfile(
    masterSeed,
    forcedStartingSituation !== undefined ? { forcedStartingSituation } : undefined,
  );

  // Back-navigable step machine for Race Category -> Race -> Racial Attrs -> Class Archetype -> Class -> Subclass
  let raceCategory: RaceCategoryId = 'HUME';
  let raceId: RaceId = 'HUMAN';
  let chosenRacialAttributes: readonly AbilityId[] = [];
  let classArchetype: ClassArchetype = 'MARTIAL';
  let classId: ClassId = 'WARRIOR';
  let subclassOrPactId: string | null = null;

  let stepIdx = 0;
  while (stepIdx < 6) {
    if (stepIdx === 0) {
      raceCategory = await promptNumberedChoice(
        io,
        dict.creation.chooseRaceCategory,
        RACE_CATEGORIES.map((cat) => ({
          value: cat,
          label: `${getRaceCategoryLabel(cat, locale)} — ${getRaceCategoryDescription(cat, locale)}`,
        })),
        locale,
      );
      stepIdx = 1;
    } else if (stepIdx === 1) {
      const racesInCategory = listRacesByCategory(raceCategory);
      const picked = await promptNumberedChoiceWithBack(
        io,
        dict.creation.chooseRace,
        racesInCategory.map((r) => ({
          value: r.id,
          label: `${getRaceLabel(r.id, locale)} (${formatRaceBonusSummary(r.id, locale)}) — ${getRaceDescription(r.id, locale)}`,
        })),
        locale,
      );
      if (picked === BACK_SENTINEL) {
        stepIdx = 0;
        continue;
      }
      raceId = picked;
      stepIdx = 2;
    } else if (stepIdx === 2) {
      const picked = await selectRacialAttributeChoices(io, raceId, locale);
      if (picked === BACK_SENTINEL) {
        stepIdx = 1;
        continue;
      }
      chosenRacialAttributes = picked;
      stepIdx = 3;
    } else if (stepIdx === 3) {
      const picked = await promptNumberedChoiceWithBack(
        io,
        dict.creation.chooseClassArchetype,
        CLASS_ARCHETYPES.map((arch) => ({
          value: arch,
          label: dict.creation.archetypes[arch],
        })),
        locale,
      );
      if (picked === BACK_SENTINEL) {
        const raceDef = getRaceDefinition(raceId);
        const catDef = getRaceCategoryDefinition(raceDef.category);
        const hasRacialChoices =
          catDef.freeAttributeChoicesCount + raceDef.extraFreeAttributeChoicesCount > 0;
        stepIdx = hasRacialChoices ? 2 : 1;
        continue;
      }
      classArchetype = picked;
      stepIdx = 4;
    } else if (stepIdx === 4) {
      const classesInArchetype = Object.values(CLASS_CATALOG).filter(
        (cls) => cls.archetype === classArchetype,
      );
      const picked = await promptNumberedChoiceWithBack(
        io,
        dict.creation.chooseClass,
        classesInArchetype.map((cls) => ({
          value: cls.id,
          label: `${getClassLabel(cls.id, locale)} (${cls.primaryAbilities.map((ab) => getAbilityLabel(ab, locale)).join(' / ')})`,
        })),
        locale,
      );
      if (picked === BACK_SENTINEL) {
        stepIdx = 3;
        continue;
      }
      classId = picked;
      stepIdx = 5;
    } else if (stepIdx === 5) {
      const classDef = getClassDefinition(classId);
      if (classDef.subclassChoicesAtLevelOne.length === 0) {
        subclassOrPactId = null;
        stepIdx = 6;
      } else {
        const picked = await promptNumberedChoiceWithBack(
          io,
          dict.creation.chooseSubclass,
          classDef.subclassChoicesAtLevelOne.map((choice) => ({ value: choice, label: choice })),
          locale,
        );
        if (picked === BACK_SENTINEL) {
          stepIdx = 4;
          continue;
        }
        subclassOrPactId = picked;
        stepIdx = 6;
      }
    }
  }

  const classDef = getClassDefinition(classId);

  const attributeMethod: AttributeGenerationMethod = await promptNumberedChoice(
    io,
    dict.creation.chooseAttributeMethod,
    ATTRIBUTE_GENERATION_METHODS.map((method) => ({
      value: method,
      label: dict.creation.methods[method],
    })),
    locale,
  );

  renderAttributeGuide(io, classDef.primaryAbilities, locale);

  let baseAttributes: AbilityScores;
  if (attributeMethod === 'STANDARD_ARRAY') {
    baseAttributes = await assignFromPoolInteractively(
      io,
      STANDARD_ARRAY,
      classDef.primaryAbilities,
      locale,
    );
  } else if (attributeMethod === 'POINT_BUY') {
    baseAttributes = await allocatePointBuyInteractively(io, classDef.primaryAbilities, locale);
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
      classDef.primaryAbilities,
      locale,
    );
  }

  renderFinalAttributeSummary(io, baseAttributes, raceId, chosenRacialAttributes, locale);

  const { chosenClassSkills, extraSkillProficiencies, skillExpertise } =
    await selectSkillsAndExpertise(io, raceId, classId, subclassOrPactId, locale);

  const weaponMasteries = await selectInitialWeaponMasteries(io, classId, subclassOrPactId, locale);
  const initialSpellIds = await selectInitialSpellsForCaster(io, classId, subclassOrPactId, locale);

  const actorId = `hero_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${masterSeed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8)}`;
  const starterGear = buildStarterEquipmentForClass(classId, actorId);

  const startHour = START_HOUR_BY_PRESET[startTimePreset];
  let state = createInitialGameState({
    seed: masterSeed,
    clock: { hour: startHour },
  });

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
      chosenClassSkills,
      extraSkillProficiencies,
      skillExpertise,
      ...(weaponMasteries !== undefined ? { weaponMasteries } : {}),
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

  for (const spellId of initialSpellIds) {
    const learnCmd: LearnActorSpellCommand = {
      type: 'LEARN_ACTOR_SPELL',
      payload: { actorId, spellId },
    };
    step = dispatchCommand(state, learnCmd, registry);
    state = step.state;
  }

  state = {
    ...state,
    turnNumber: 1,
  };

  const formattedHour = `${startHour.toString().padStart(2, '0')}:00`;
  const openingNarrative = formatCliText(dict.creation.openingNarratives[openingSceneId], {
    location: getLocationKindLabel(seedProfile.startingLocationKind, locale),
    biome: getBiomeLabel(seedProfile.startingBiome, locale),
    time: formattedHour,
  });

  io.writeLine('');
  await io.writeNarrative(
    formatCliText(dict.creation.createdSummary, {
      name,
      race: getRaceLabel(raceId, locale),
      class: getClassLabel(classId, locale),
      level: 1,
    }),
  );
  io.writeLine('');
  await io.writeNarrative(openingNarrative);

  return { state, seedProfile, openingNarrative };
}
