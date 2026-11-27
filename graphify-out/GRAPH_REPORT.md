# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~23,274 words - fits in a single context window. You may not need a graph.

## Summary
- 470 nodes · 979 edges · 21 communities (20 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Actor Sheet & Vitality Pipeline
- Integer Load & Equipment
- Core Deterministic PRNG
- Project Module 5
- Project Module 6
- Ironman Save & Cemetery
- Transactional Command Bus
- Project Module 9
- Actor Sheet & Vitality Pipeline
- Physical, Mental & Disease States
- Actor Sheet & Vitality Pipeline
- Ancestries & Classes Catalog
- Ancestries & Classes Catalog
- Project Module 15
- Project Module 16
- Unified World Clock
- Unified World Clock
- Unified World Clock
- Ironman Save & Cemetery

## God Nodes (most connected - your core abstractions)
1. `TurnExecutionContext` - 26 edges
2. `registerActorCommands()` - 23 edges
3. `CommandRejectedError` - 21 edges
4. `compilerOptions` - 20 edges
5. `RngCursor` - 15 edges
6. `computeActorSheet()` - 15 edges
7. `createCoreCommandRegistry()` - 12 edges
8. `AbilityId` - 11 edges
9. `ActorState` - 11 edges
10. `createInitialGameState()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `buildGameWithHero()` --calls--> `createRulesCommandRegistry()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/rules/index.ts
- `DamageOutcome` --references--> `ActorState`  [EXTRACTED]
  src/rules/actor/index.ts → src/core/contracts/actor.ts
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts

## Import Cycles
- None detected.

## Communities (21 total, 1 thin omitted)

### Community 0 - "Ironman Save & Cemetery"
Cohesion: 0.08
Nodes (31): CLI_DEPENDS_ON, runCliBootstrap(), getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash(), computeSha256() (+23 more)

### Community 1 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.08
Nodes (23): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DicePoolResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES (+15 more)

### Community 2 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.12
Nodes (18): ActorState, CommandRejectedError, createCoreCommandRegistry(), TurnExecutionContext, adjustResourceClamped(), ResourcePool, advanceActorConditionsOnTimeHook(), applyDamageToActor() (+10 more)

### Community 3 - "Integer Load & Equipment"
Cohesion: 0.07
Nodes (14): CLASS_IDS, RACE_CATEGORIES, RACE_IDS, SupportedLocale, DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatFallenHeroEpitaph() (+6 more)

### Community 4 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 5 - "Project Module 5"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 6 - "Project Module 6"
Cohesion: 0.07
Nodes (28): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+20 more)

### Community 7 - "Ironman Save & Cemetery"
Cohesion: 0.12
Nodes (8): CommandRegistry, createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, TimeSpan, runSimulation(), buildGameWithHero()

### Community 8 - "Transactional Command Bus"
Cohesion: 0.09
Nodes (22): LifeState, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity, AdvanceTimeCommand, CombatStateChangedEvent (+14 more)

### Community 9 - "Project Module 9"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 10 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.11
Nodes (20): ABILITY_IDS, AbilityScores, ACTOR_KINDS, ActorKind, ActorVitalityState, AppliedCondition, ARMOR_WEIGHT_CLASSES, ArmorWeightClass (+12 more)

### Community 11 - "Physical, Mental & Disease States"
Cohesion: 0.15
Nodes (12): ConditionCategory, ActorConditionChangedEvent, CORE_LAYER_ID, TIME_SECONDS, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, CONDITION_CATALOG, ConditionDefinition (+4 more)

### Community 12 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.13
Nodes (15): ApplyActorConditionCommand, ApplyActorDamageCommand, createActor(), CreateProtagonistCommand, DamageOutcome, DEATH_SAVE_TARGET_DC, EquipActorItemCommand, HealActorCommand (+7 more)

### Community 13 - "Ancestries & Classes Catalog"
Cohesion: 0.22
Nodes (11): AbilityId, ClassId, RaceCategoryId, RaceId, SkillId, IronmanSaveSummary, listRacesByCategory(), RACE_CATALOG (+3 more)

### Community 14 - "Ancestries & Classes Catalog"
Cohesion: 0.16
Nodes (11): EquipmentSlot, EquippedItems, InventoryItem, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateMaxCarryLoad(), calculateTotalInventoryLoad() (+3 more)

### Community 15 - "Project Module 15"
Cohesion: 0.20
Nodes (9): AttributeValidationResult, calculateProficiencyBonus(), POINT_BUY_BUDGET, POINT_BUY_COSTS, SKILL_GOVERNING_ABILITY, STANDARD_ARRAY, validateBaseAttributes(), validatePointBuy() (+1 more)

### Community 16 - "Project Module 16"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 17 - "Unified World Clock"
Cohesion: 0.22
Nodes (9): advanceWorldClock(), ClockAdvanceResult, DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase(), SeasonId (+1 more)

### Community 19 - "Unified World Clock"
Cohesion: 0.29
Nodes (6): CreateInitialGameStateInput, canSpendResource(), createResourcePool(), CreateResourcePoolInput, ResourceAdjustmentResult, CreateWorldClockOptions

### Community 20 - "Ironman Save & Cemetery"
Cohesion: 0.29
Nodes (6): GameState, TimeAdvancedEvent, RngState, CalendarSnapshot, WorldClockState, IronmanSaveEnvelope

## Knowledge Gaps
- **146 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+141 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 211 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TurnExecutionContext` connect `Actor Sheet & Vitality Pipeline` to `Ironman Save & Cemetery`, `Ironman Save & Cemetery`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 10 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _146 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.07777777777777778 - nodes in this community are weakly interconnected._
- **Why does `registerActorCommands()` connect `Actor Sheet & Vitality Pipeline` to `Actor Sheet & Vitality Pipeline`, `Actor Sheet & Vitality Pipeline`, `Ancestries & Classes Catalog`, `Ironman Save & Cemetery`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `Actor Sheet & Vitality Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.07564102564102564 - nodes in this community are weakly interconnected._
- **Should `Actor Sheet & Vitality Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.1241565452091768 - nodes in this community are weakly interconnected._