# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~37,877 words - fits in a single context window. You may not need a graph.

## Summary
- 609 nodes · 1434 edges · 26 communities (24 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Dual Class Resources & Mechanics
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Core Deterministic PRNG
- Project Module 6
- Project Module 7
- Unified World Clock
- Project Module 9
- Project Module 10
- XP, Feats & Spell Ranks (1..20)
- Unified World Clock
- Damage Mitigation & 5.5e Masteries
- Neutral Spanish i18n
- Actor Sheet & Vitality Pipeline
- 14 Races & 14 Classes Catalog
- Project Module 17
- Neutral Spanish i18n
- Damage Mitigation & 5.5e Masteries
- Ironman Save & Cemetery
- Project Module 21
- Physical, Mental & Disease States
- Damage Mitigation & 5.5e Masteries
- Unified World Clock
- Damage Mitigation & 5.5e Masteries

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 43 edges
2. `computeActorSheet()` - 28 edges
3. `TurnExecutionContext` - 26 edges
4. `registerActorCommands()` - 25 edges
5. `clampPoolToAvailable()` - 23 edges
6. `compilerOptions` - 20 edges
7. `createActor()` - 17 edges
8. `AbilityId` - 16 edges
9. `getClassDefinition()` - 16 edges
10. `RngCursor` - 15 edges

## Surprising Connections (you probably didn't know these)
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createRulesCommandRegistry()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/rules/index.ts

## Import Cycles
- None detected.

## Communities (26 total, 2 thin omitted)

### Community 0 - "Dual Class Resources & Mechanics"
Cohesion: 0.08
Nodes (48): CommandRejectedError, awardActorExperience(), computeActorSheet(), computeHpMaxForLevel(), createActor(), performActorRest(), resolveSorcererBloodlineElement(), resolveValidatedRacialChoices() (+40 more)

### Community 1 - "Ironman Save & Cemetery"
Cohesion: 0.08
Nodes (24): vitest, createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, CORE_LAYER_ID, createWorldClock(), getConditionLabel() (+16 more)

### Community 2 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.07
Nodes (22): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES, RollMode (+14 more)

### Community 3 - "Ironman Save & Cemetery"
Cohesion: 0.10
Nodes (25): CLI_DEPENDS_ON, runCliBootstrap(), FallenHeroMemorial, getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash() (+17 more)

### Community 4 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.09
Nodes (22): ABILITY_IDS, ActorKind, AttributeGenerationMethod, ApplyActorConditionCommand, ApplyActorDamageCommand, CreateActorInput, CreateProtagonistCommand, DEATH_SAVE_TARGET_DC (+14 more)

### Community 5 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 6 - "Project Module 6"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 7 - "Project Module 7"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 8 - "Unified World Clock"
Cohesion: 0.08
Nodes (27): LifeState, DicePoolResult, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity, AdvanceTimeCommand (+19 more)

### Community 9 - "Project Module 9"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 10 - "Project Module 10"
Cohesion: 0.09
Nodes (21): ACTOR_KINDS, ActorActiveClassStates, ActorVitalityState, ARMOR_WEIGHT_CLASSES, ATTRIBUTE_GENERATION_METHODS, CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, ClassResourceState (+13 more)

### Community 11 - "XP, Feats & Spell Ranks (1..20)"
Cohesion: 0.16
Nodes (17): AbilityId, ArmorWeightClass, ClassArchetype, ClassId, ClassResourceId, SkillId, LevelAdvancementChoice, CLASS_CATALOG (+9 more)

### Community 12 - "Unified World Clock"
Cohesion: 0.11
Nodes (12): TimeAdvancedEvent, advanceWorldClock(), CalendarSnapshot, DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase() (+4 more)

### Community 13 - "Damage Mitigation & 5.5e Masteries"
Cohesion: 0.14
Nodes (16): AppliedCondition, DamageType, RaceCategoryId, RaceId, VisionMode, IronmanSaveSummary, ComputedActorSheet, computeRaceAttributePointBudget() (+8 more)

### Community 14 - "Neutral Spanish i18n"
Cohesion: 0.12
Nodes (12): SupportedLocale, DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatFallenHeroEpitaph(), formatRollOutcome(), getClassLabel(), getClassResourceLabel() (+4 more)

### Community 15 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.20
Nodes (6): ActorState, TurnExecutionContext, advanceActorConditionsOnTimeHook(), DamageOutcome, healActor(), registerActorCommands()

### Community 16 - "14 Races & 14 Classes Catalog"
Cohesion: 0.15
Nodes (13): AbilityScores, EquipmentSlot, EquippedItems, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateMaxCarryLoad(), calculateTotalInventoryLoad() (+5 more)

### Community 18 - "Neutral Spanish i18n"
Cohesion: 0.13
Nodes (4): CLASS_IDS, RACE_CATEGORIES, RACE_IDS, getRaceCategoryLabel()

### Community 19 - "Damage Mitigation & 5.5e Masteries"
Cohesion: 0.17
Nodes (10): InventoryItem, WeaponCategory, WeaponMasteryId, RollOutcome, ClassWeaponProficiencyRule, resolveWeaponMasteryEffect(), TACTICAL_MASTER_ALTERNATIVES, TacticalMasterOverride (+2 more)

### Community 20 - "Ironman Save & Cemetery"
Cohesion: 0.24
Nodes (8): GameState, adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool, RngState, IronmanSaveEnvelope

### Community 21 - "Project Module 21"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 22 - "Physical, Mental & Disease States"
Cohesion: 0.22
Nodes (6): ConditionCategory, ActorConditionChangedEvent, TIME_SECONDS, CONDITION_CATALOG, ConditionDefinition, CreateAppliedConditionInput

### Community 23 - "Damage Mitigation & 5.5e Masteries"
Cohesion: 0.43
Nodes (7): applyDamageToActor(), removeConditionById(), rollActorDeathSave(), upsertConditionList(), createAppliedCondition(), getConditionDefinition(), resolveDamageMitigation()

### Community 25 - "Damage Mitigation & 5.5e Masteries"
Cohesion: 0.50
Nodes (4): assignActorWeaponMasteries(), resolveValidatedWeaponMasteries(), isWeaponProficientForClass(), instantiateItemTemplate()

## Knowledge Gaps
- **158 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+153 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 248 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TurnExecutionContext` connect `Actor Sheet & Vitality Pipeline` to `Unified World Clock`, `Ironman Save & Cemetery`, `Ironman Save & Cemetery`, `Unified World Clock`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 11 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _158 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dual Class Resources & Mechanics` be split into smaller, more focused modules?**
  _Cohesion score 0.07878787878787878 - nodes in this community are weakly interconnected._
- **Why does `registerActorCommands()` connect `Actor Sheet & Vitality Pipeline` to `Dual Class Resources & Mechanics`, `Actor Sheet & Vitality Pipeline`, `14 Races & 14 Classes Catalog`, `Damage Mitigation & 5.5e Masteries`, `Unified World Clock`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.07993197278911565 - nodes in this community are weakly interconnected._
- **Should `Actor Sheet & Vitality Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._