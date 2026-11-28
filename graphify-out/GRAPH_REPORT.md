# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~49,806 words - fits in a single context window. You may not need a graph.

## Summary
- 714 nodes · 1714 edges · 38 communities (35 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Ironman Save & Cemetery
- Core Deterministic PRNG
- Curated Spell Compendium
- Neutral Spanish i18n
- Curated Spell Compendium
- Physical, Mental & Disease States
- Curated Spell Compendium
- Core Deterministic PRNG
- Project Module 8
- Curated Spell Compendium
- 87 Item Chassis & AC
- Actor Sheet, Vitality & Attunement
- Project Module 12
- Actor Sheet, Vitality & Attunement
- Curated Spell Compendium
- Unified World Clock
- Ironman Save & Cemetery
- 5-Tier Equipment Evolution
- 87 Item Chassis & AC
- 87 Item Chassis & AC
- 14 Classes & Progression
- 14 Races (+3 Parity)
- Transactional Command Bus
- Actor Sheet, Vitality & Attunement
- Project Module 24
- Physical, Mental & Disease States
- Project Module 26
- Project Module 27
- 14 Classes & Progression
- Actor Sheet, Vitality & Attunement
- Transactional Command Bus
- Damage Mitigation & 5.5e Masteries
- Ironman Save & Cemetery
- Physical, Mental & Disease States
- Project Module 34
- Ironman Save & Cemetery
- Unified World Clock
- Physical, Mental & Disease States

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 49 edges
2. `registerActorCommands()` - 31 edges
3. `computeActorSheet()` - 30 edges
4. `TurnExecutionContext` - 26 edges
5. `clampPoolToAvailable()` - 23 edges
6. `getClassDefinition()` - 20 edges
7. `compilerOptions` - 20 edges
8. `AbilityId` - 19 edges
9. `RngCursor` - 18 edges
10. `createActor()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createRulesCommandRegistry()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/rules/index.ts

## Import Cycles
- None detected.

## Communities (38 total, 3 thin omitted)

### Community 0 - "Ironman Save & Cemetery"
Cohesion: 0.08
Nodes (32): CLI_DEPENDS_ON, runCliBootstrap(), FallenHeroMemorial, getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash() (+24 more)

### Community 1 - "Core Deterministic PRNG"
Cohesion: 0.07
Nodes (22): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES, RollMode (+14 more)

### Community 2 - "Curated Spell Compendium"
Cohesion: 0.08
Nodes (22): DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatFallenHeroEpitaph(), formatInventoryItemDisplayName(), formatRollOutcome(), getClassLabel(), getDamageTypeLabel() (+14 more)

### Community 3 - "Neutral Spanish i18n"
Cohesion: 0.07
Nodes (7): CLASS_IDS, DAMAGE_TYPES, RACE_CATEGORIES, RACE_IDS, WEAPON_MASTERIES, getRaceCategoryLabel(), getWeaponMasteryLabel()

### Community 4 - "Curated Spell Compendium"
Cohesion: 0.08
Nodes (23): ClassResourceState, DamageType, SPELL_ACQUISITION_MODES, SPELL_TRADITIONS, SpellAcquisitionMode, SpellTradition, ResolvedDamageResult, BARD_MAGICAL_SECRETS_MAX_CROSS_SPELLS (+15 more)

### Community 5 - "Physical, Mental & Disease States"
Cohesion: 0.08
Nodes (30): ConditionCategory, LifeState, DicePoolResult, ActorConditionChangedEvent, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand (+22 more)

### Community 6 - "Curated Spell Compendium"
Cohesion: 0.17
Nodes (28): CommandRejectedError, getClassProgressionAtLevel(), activateBarbarianFuryState(), adjustWarlockPatronFavor(), castDruidSpellAndChargeEssence(), castMageSpellWithConcentration(), castRangerHuntersMark(), castSorcererSpellWithMetamagic() (+20 more)

### Community 7 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 8 - "Project Module 8"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 9 - "Curated Spell Compendium"
Cohesion: 0.07
Nodes (4): getArmorWeightClassLabel(), getSpellSummary(), canActorLearnSpell(), learnSpellForActor()

### Community 10 - "87 Item Chassis & AC"
Cohesion: 0.15
Nodes (27): assignActorWeaponMasteries(), computeActorSheet(), computeHpMaxForLevel(), createActor(), healActor(), performActorRest(), resolveSorcererBloodlineElement(), resolveValidatedRacialChoices() (+19 more)

### Community 11 - "Actor Sheet, Vitality & Attunement"
Cohesion: 0.09
Nodes (22): ACTOR_KINDS, ActorActiveClassStates, ActorVitalityState, ARMOR_WEIGHT_CLASSES, ATTRIBUTE_GENERATION_METHODS, CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, CONDITION_CATEGORIES (+14 more)

### Community 12 - "Project Module 12"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 13 - "Actor Sheet, Vitality & Attunement"
Cohesion: 0.10
Nodes (17): ApplyActorConditionCommand, ApplyActorDamageCommand, AttuneActorItemCommand, awardActorExperience(), CastActorSpellCommand, CreateProtagonistCommand, DEATH_SAVE_TARGET_DC, DEFAULT_ATTRIBUTE_CAP (+9 more)

### Community 14 - "Curated Spell Compendium"
Cohesion: 0.16
Nodes (9): ActorState, TurnExecutionContext, advanceActorConditionsOnTimeHook(), attuneActorToItem(), DamageOutcome, registerActorCommands(), unattuneActorFromItem(), canEquipInSlot() (+1 more)

### Community 15 - "Unified World Clock"
Cohesion: 0.13
Nodes (9): advanceWorldClock(), DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase(), SeasonId, SEASONS (+1 more)

### Community 16 - "Ironman Save & Cemetery"
Cohesion: 0.19
Nodes (9): vitest, createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, createWorldClock(), createRulesCommandRegistry(), runSimulation() (+1 more)

### Community 17 - "5-Tier Equipment Evolution"
Cohesion: 0.14
Nodes (14): ItemEnchantmentBonuses, ItemMaterialId, ItemRarityTier, BASE_MATERIALS, CONDITION_ON_HIT_BY_ELEMENT, ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES, emptyBonuses(), EPIC_NAME_KEYS (+6 more)

### Community 18 - "87 Item Chassis & AC"
Cohesion: 0.15
Nodes (10): AbilityScores, EQUIPMENT_SLOTS, EquipmentSlot, EquippedItems, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateTotalInventoryLoad() (+2 more)

### Community 19 - "87 Item Chassis & AC"
Cohesion: 0.16
Nodes (11): InventoryItem, WeaponCategory, WeaponMasteryId, RollOutcome, ClassWeaponProficiencyRule, resolveDamageMitigation(), resolveWeaponMasteryEffect(), TACTICAL_MASTER_ALTERNATIVES (+3 more)

### Community 21 - "14 Races (+3 Parity)"
Cohesion: 0.21
Nodes (8): RaceCategoryId, VisionMode, computeRaceAttributePointBudget(), listRacesByCategory(), RACE_CATALOG, RACE_CATEGORY_CATALOG, RaceCategoryDefinition, RaceDefinition

### Community 22 - "Transactional Command Bus"
Cohesion: 0.17
Nodes (11): description, engines, node, name, private, type, version, @biomejs/biome (+3 more)

### Community 23 - "Actor Sheet, Vitality & Attunement"
Cohesion: 0.20
Nodes (9): ABILITY_IDS, AttributeValidationResult, POINT_BUY_BUDGET, POINT_BUY_COSTS, SKILL_GOVERNING_ABILITY, STANDARD_ARRAY, validateBaseAttributes(), validatePointBuy() (+1 more)

### Community 24 - "Project Module 24"
Cohesion: 0.30
Nodes (7): CORE_LAYER_ID, SupportedLocale, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, RULES_DEPENDS_ON, RULES_LAYER_ID, SYSTEMS_DEPENDS_ON

### Community 26 - "Project Module 26"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 27 - "Project Module 27"
Cohesion: 0.20
Nodes (10): scripts, build, dev, format, lint, start, test, test:watch (+2 more)

### Community 28 - "14 Classes & Progression"
Cohesion: 0.27
Nodes (5): ArmorWeightClass, ClassArchetype, ClassResourceId, CLASS_CATALOG, ClassDefinition

### Community 29 - "Actor Sheet, Vitality & Attunement"
Cohesion: 0.22
Nodes (8): SkillId, ASI_OR_FEAT_LEVELS, BASE_MANA_COST_BY_SPELL_RANK, FEAT_CATALOG, FeatDefinition, getCantripDiceMultiplier(), MAX_CHARACTER_LEVEL, XP_THRESHOLD_BY_LEVEL

### Community 30 - "Transactional Command Bus"
Cohesion: 0.36
Nodes (5): adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool

### Community 31 - "Damage Mitigation & 5.5e Masteries"
Cohesion: 0.29
Nodes (8): AbilityId, AppliedCondition, ComputedActorSheet, LevelAdvancementChoice, NaturalWeaponProfile, ClassProgressionSnapshot, DamageMitigationProfile, SpellRank

### Community 32 - "Ironman Save & Cemetery"
Cohesion: 0.29
Nodes (6): GameState, TimeAdvancedEvent, RngState, CalendarSnapshot, WorldClockState, IronmanSaveEnvelope

### Community 33 - "Physical, Mental & Disease States"
Cohesion: 0.29
Nodes (3): TIME_SECONDS, CONDITION_CATALOG, CreateAppliedConditionInput

### Community 34 - "Project Module 34"
Cohesion: 0.33
Nodes (6): devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest

### Community 35 - "Ironman Save & Cemetery"
Cohesion: 0.40
Nodes (6): ActorKind, AttributeGenerationMethod, ClassId, RaceId, IronmanSaveSummary, CreateActorInput

### Community 37 - "Physical, Mental & Disease States"
Cohesion: 0.53
Nodes (6): applyDamageToActor(), removeConditionById(), rollActorDeathSave(), upsertConditionList(), createAppliedCondition(), getConditionDefinition()

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 285 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Ironman Save & Cemetery` to `Ironman Save & Cemetery`, `Core Deterministic PRNG`, `Neutral Spanish i18n`, `Core Deterministic PRNG`, `Curated Spell Compendium`, `Unified World Clock`, `14 Classes & Progression`, `Transactional Command Bus`, `Physical, Mental & Disease States`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.07777777777777778 - nodes in this community are weakly interconnected._
- **Why does `CommandRejectedError` connect `Curated Spell Compendium` to `Core Deterministic PRNG`, `Unified World Clock`, `Physical, Mental & Disease States`, `Physical, Mental & Disease States`, `Core Deterministic PRNG`, `Curated Spell Compendium`, `Curated Spell Compendium`, `87 Item Chassis & AC`, `Actor Sheet, Vitality & Attunement`, `Curated Spell Compendium`, `Transactional Command Bus`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `Core Deterministic PRNG` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Why does `RngCursor` connect `Core Deterministic PRNG` to `Core Deterministic PRNG`, `Physical, Mental & Disease States`, `Curated Spell Compendium`, `Actor Sheet, Vitality & Attunement`, `Ironman Save & Cemetery`, `5-Tier Equipment Evolution`, `Physical, Mental & Disease States`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._