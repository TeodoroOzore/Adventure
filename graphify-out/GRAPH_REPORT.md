# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~24,158 words - fits in a single context window. You may not need a graph.

## Summary
- 477 nodes · 1003 edges · 19 communities
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Project Module 4
- Core Deterministic PRNG
- Project Module 6
- Unified World Clock
- Actor Sheet & Vitality Pipeline
- Project Module 9
- Actor Sheet & Vitality Pipeline
- Ancestries & Classes Catalog
- Ancestries & Classes Catalog
- Physical, Mental & Disease States
- Project Module 14
- Core Deterministic PRNG
- Project Module 16
- Unified World Clock
- Physical, Mental & Disease States

## God Nodes (most connected - your core abstractions)
1. `TurnExecutionContext` - 26 edges
2. `registerActorCommands()` - 23 edges
3. `CommandRejectedError` - 21 edges
4. `compilerOptions` - 20 edges
5. `computeActorSheet()` - 17 edges
6. `RngCursor` - 15 edges
7. `createCoreCommandRegistry()` - 12 edges
8. `AbilityId` - 11 edges
9. `ActorState` - 11 edges
10. `createInitialGameState()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `buildGameWithHero()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createRulesCommandRegistry()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/rules/index.ts

## Import Cycles
- None detected.

## Communities (19 total, 0 thin omitted)

### Community 0 - "Ironman Save & Cemetery"
Cohesion: 0.05
Nodes (23): CLASS_IDS, RACE_CATEGORIES, GameCommand, CORE_LAYER_ID, SupportedLocale, DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown() (+15 more)

### Community 1 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.10
Nodes (23): ActorState, CommandRejectedError, createCoreCommandRegistry(), GameState, TurnExecutionContext, adjustResourceClamped(), canSpendResource(), ResourceAdjustmentResult (+15 more)

### Community 2 - "Ironman Save & Cemetery"
Cohesion: 0.08
Nodes (32): CLI_DEPENDS_ON, runCliBootstrap(), FallenHeroMemorial, getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash() (+24 more)

### Community 3 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.07
Nodes (23): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DicePoolResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES (+15 more)

### Community 4 - "Project Module 4"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 5 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 6 - "Project Module 6"
Cohesion: 0.07
Nodes (28): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+20 more)

### Community 7 - "Unified World Clock"
Cohesion: 0.08
Nodes (27): LifeState, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity, AdvanceTimeCommand, CombatStateChangedEvent (+19 more)

### Community 8 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.13
Nodes (19): ApplyActorConditionCommand, ApplyActorDamageCommand, computeActorSheet(), createActor(), CreateProtagonistCommand, DEATH_SAVE_TARGET_DC, EquipActorItemCommand, HealActorCommand (+11 more)

### Community 9 - "Project Module 9"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 10 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.12
Nodes (18): AbilityScores, ACTOR_KINDS, ActorKind, ActorVitalityState, AppliedCondition, ARMOR_WEIGHT_CLASSES, ATTRIBUTE_GENERATION_METHODS, AttributeGenerationMethod (+10 more)

### Community 11 - "Ancestries & Classes Catalog"
Cohesion: 0.18
Nodes (12): AbilityId, ArmorWeightClass, ClassId, RaceCategoryId, RaceId, SkillId, IronmanSaveSummary, listRacesByCategory() (+4 more)

### Community 12 - "Ancestries & Classes Catalog"
Cohesion: 0.16
Nodes (11): EquipmentSlot, EquippedItems, InventoryItem, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateTotalInventoryLoad(), canEquipInSlot() (+3 more)

### Community 13 - "Physical, Mental & Disease States"
Cohesion: 0.14
Nodes (4): TIME_SECONDS, TimeSpan, CONDITION_CATALOG, CreateAppliedConditionInput

### Community 14 - "Project Module 14"
Cohesion: 0.18
Nodes (9): ABILITY_IDS, AttributeValidationResult, POINT_BUY_BUDGET, POINT_BUY_COSTS, SKILL_GOVERNING_ABILITY, STANDARD_ARRAY, validateBaseAttributes(), validatePointBuy() (+1 more)

### Community 15 - "Core Deterministic PRNG"
Cohesion: 0.19
Nodes (7): CommandRegistry, createInitialGameState(), deepFreeze(), dispatchCommand(), createResourcePool(), createWorldClock(), runSimulation()

### Community 16 - "Project Module 16"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 17 - "Unified World Clock"
Cohesion: 0.22
Nodes (9): advanceWorldClock(), ClockAdvanceResult, DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase(), SeasonId (+1 more)

### Community 18 - "Physical, Mental & Disease States"
Cohesion: 0.67
Nodes (3): ConditionCategory, ActorConditionChangedEvent, ConditionDefinition

## Knowledge Gaps
- **145 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+140 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 211 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TurnExecutionContext` connect `Actor Sheet & Vitality Pipeline` to `Core Deterministic PRNG`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 10 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _145 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.05480225988700565 - nodes in this community are weakly interconnected._
- **Why does `registerActorCommands()` connect `Actor Sheet & Vitality Pipeline` to `Actor Sheet & Vitality Pipeline`, `Actor Sheet & Vitality Pipeline`, `Ancestries & Classes Catalog`, `Core Deterministic PRNG`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `Actor Sheet & Vitality Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.09565217391304348 - nodes in this community are weakly interconnected._
- **Why does `RngCursor` connect `Core Deterministic PRNG` to `Core Deterministic PRNG`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._