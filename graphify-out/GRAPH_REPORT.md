# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~34,830 words - fits in a single context window. You may not need a graph.

## Summary
- 574 nodes · 1325 edges · 24 communities
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Dual Class Resources & Mechanics
- Ironman Save & Cemetery
- Actor Sheet & Vitality Pipeline
- Ironman Save & Cemetery
- Neutral Spanish i18n
- Core Deterministic PRNG
- Project Module 6
- Actor Sheet & Vitality Pipeline
- Project Module 8
- Unified World Clock
- Actor Sheet & Vitality Pipeline
- Project Module 11
- 14 Races & 14 Classes Catalog
- Actor Sheet & Vitality Pipeline
- 14 Races & 14 Classes Catalog
- Unified World Clock
- Unified World Clock
- Project Module 17
- Damage Mitigation & Weapons
- XP, Feats & Spell Ranks (1..20)
- Actor Sheet & Vitality Pipeline
- XP, Feats & Spell Ranks (1..20)
- Transactional Command Bus
- Ironman Save & Cemetery

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 35 edges
2. `TurnExecutionContext` - 26 edges
3. `computeActorSheet()` - 26 edges
4. `registerActorCommands()` - 25 edges
5. `compilerOptions` - 20 edges
6. `AbilityId` - 16 edges
7. `clampPoolToAvailable()` - 16 edges
8. `RngCursor` - 15 edges
9. `createActor()` - 15 edges
10. `createInitialGameState()` - 13 edges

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

## Communities (24 total, 0 thin omitted)

### Community 0 - "Dual Class Resources & Mechanics"
Cohesion: 0.07
Nodes (48): CommandRejectedError, applyDamageToActor(), awardActorExperience(), computeActorSheet(), computeHpMaxForLevel(), createActor(), healActor(), performActorRest() (+40 more)

### Community 1 - "Ironman Save & Cemetery"
Cohesion: 0.06
Nodes (26): vitest, createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, CORE_LAYER_ID, createResourcePool(), createWorldClock() (+18 more)

### Community 2 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.07
Nodes (23): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DicePoolResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES (+15 more)

### Community 3 - "Ironman Save & Cemetery"
Cohesion: 0.10
Nodes (25): CLI_DEPENDS_ON, runCliBootstrap(), FallenHeroMemorial, getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash() (+17 more)

### Community 4 - "Neutral Spanish i18n"
Cohesion: 0.07
Nodes (15): CLASS_IDS, RACE_CATEGORIES, RACE_IDS, SupportedLocale, DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatFallenHeroEpitaph() (+7 more)

### Community 5 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 6 - "Project Module 6"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 7 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.09
Nodes (20): ABILITY_IDS, ApplyActorConditionCommand, ApplyActorDamageCommand, CreateProtagonistCommand, DEATH_SAVE_TARGET_DC, DEFAULT_ATTRIBUTE_CAP, EquipActorItemCommand, HealActorCommand (+12 more)

### Community 8 - "Project Module 8"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 9 - "Unified World Clock"
Cohesion: 0.09
Nodes (25): LifeState, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity, AdvanceTimeCommand, CombatStateChangedEvent (+17 more)

### Community 10 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.09
Nodes (24): ACTOR_KINDS, ActorActiveClassStates, ActorKind, ActorVitalityState, ARMOR_WEIGHT_CLASSES, ATTRIBUTE_GENERATION_METHODS, AttributeGenerationMethod, CLASS_ARCHETYPES (+16 more)

### Community 11 - "Project Module 11"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 12 - "14 Races & 14 Classes Catalog"
Cohesion: 0.14
Nodes (14): AbilityScores, EquipmentSlot, EquippedItems, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateMaxCarryLoad(), calculateTotalInventoryLoad() (+6 more)

### Community 13 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.21
Nodes (5): ActorState, TurnExecutionContext, advanceActorConditionsOnTimeHook(), DamageOutcome, registerActorCommands()

### Community 14 - "14 Races & 14 Classes Catalog"
Cohesion: 0.19
Nodes (9): RaceCategoryId, RaceId, VisionMode, IronmanSaveSummary, listRacesByCategory(), RACE_CATALOG, RACE_CATEGORY_CATALOG, RaceCategoryDefinition (+1 more)

### Community 15 - "Unified World Clock"
Cohesion: 0.18
Nodes (12): TimeAdvancedEvent, advanceWorldClock(), CalendarSnapshot, DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase() (+4 more)

### Community 16 - "Unified World Clock"
Cohesion: 0.18
Nodes (4): CommandRegistry, createCoreCommandRegistry(), ClockAdvanceResult, registerDiceCommands()

### Community 17 - "Project Module 17"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 18 - "Damage Mitigation & Weapons"
Cohesion: 0.24
Nodes (6): AppliedCondition, DamageType, ComputedActorSheet, NaturalWeaponProfile, DamageMitigationProfile, ResolvedDamageResult

### Community 19 - "XP, Feats & Spell Ranks (1..20)"
Cohesion: 0.31
Nodes (9): ArmorWeightClass, ClassArchetype, ClassId, ClassResourceId, WeaponProficiencyGroup, CLASS_CATALOG, ClassDefinition, ClassProgressionSnapshot (+1 more)

### Community 20 - "Actor Sheet & Vitality Pipeline"
Cohesion: 0.24
Nodes (7): AbilityId, ConditionCategory, ActorConditionChangedEvent, LevelAdvancementChoice, CONDITION_CATALOG, ConditionDefinition, CreateAppliedConditionInput

### Community 21 - "XP, Feats & Spell Ranks (1..20)"
Cohesion: 0.25
Nodes (7): SkillId, ASI_OR_FEAT_LEVELS, BASE_MANA_COST_BY_SPELL_RANK, FEAT_CATALOG, FeatDefinition, MAX_CHARACTER_LEVEL, XP_THRESHOLD_BY_LEVEL

### Community 22 - "Transactional Command Bus"
Cohesion: 0.43
Nodes (4): adjustResourceClamped(), canSpendResource(), ResourceAdjustmentResult, ResourcePool

### Community 23 - "Ironman Save & Cemetery"
Cohesion: 0.67
Nodes (3): GameState, RngState, IronmanSaveEnvelope

## Knowledge Gaps
- **156 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+151 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 238 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TurnExecutionContext` connect `Actor Sheet & Vitality Pipeline` to `Ironman Save & Cemetery`, `Unified World Clock`, `Unified World Clock`, `Transactional Command Bus`, `Ironman Save & Cemetery`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 11 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _156 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dual Class Resources & Mechanics` be split into smaller, more focused modules?**
  _Cohesion score 0.07287093942054433 - nodes in this community are weakly interconnected._
- **Why does `registerActorCommands()` connect `Actor Sheet & Vitality Pipeline` to `Unified World Clock`, `Dual Class Resources & Mechanics`, `Actor Sheet & Vitality Pipeline`, `14 Races & 14 Classes Catalog`?**
  _High betweenness centrality (0.001) - this node is a cross-community bridge._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.06487434248977206 - nodes in this community are weakly interconnected._
- **Should `Actor Sheet & Vitality Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.07200929152148665 - nodes in this community are weakly interconnected._