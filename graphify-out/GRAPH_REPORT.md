# Graph Report - Adventure  (2026-11-27)

## Corpus Check
- Corpus is ~13,752 words - fits in a single context window. You may not need a graph.

## Summary
- 294 nodes · 494 edges · 11 communities
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Unified World Clock
- Transactional Command Bus
- Core Deterministic PRNG
- Biome Rules 3
- NPM Package & Scripts 4
- Core Deterministic PRNG
- Neutral Spanish i18n
- TypeScript Config 7
- Architecture Layer 8
- Unified World Clock
- TypeScript Config 10

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 20 edges
2. `TurnExecutionContext` - 17 edges
3. `CommandRejectedError` - 13 edges
4. `RngCursor` - 13 edges
5. `createCoreCommandRegistry()` - 12 edges
6. `scripts` - 10 edges
7. `createRngState()` - 9 edges
8. `createInitialGameState()` - 8 edges
9. `dispatchCommand()` - 7 edges
10. `rollD20Check()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `TimeAdvancedEvent` --references--> `WorldClockState`  [EXTRACTED]
  src/core/engine/index.ts → src/core/time/index.ts
- `createInitialGameState()` --calls--> `createResourcePool()`  [EXTRACTED]
  src/core/engine/index.ts → src/core/resources/index.ts
- `createInitialGameState()` --calls--> `createRngState()`  [EXTRACTED]
  src/core/engine/index.ts → src/core/rng/index.ts

## Import Cycles
- None detected.

## Communities (11 total, 0 thin omitted)

### Community 0 - "Unified World Clock"
Cohesion: 0.06
Nodes (37): DicePoolResult, AdjustResourceCommand, AdvanceTimeActivity, AdvanceTimeCommand, CombatStateChangedEvent, CommandHandler, CommandRejectedEvent, CommandRejectionCode (+29 more)

### Community 1 - "Transactional Command Bus"
Cohesion: 0.08
Nodes (21): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES, RollMode (+13 more)

### Community 2 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 3 - "Biome Rules 3"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 4 - "NPM Package & Scripts 4"
Cohesion: 0.07
Nodes (28): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+20 more)

### Community 5 - "Core Deterministic PRNG"
Cohesion: 0.13
Nodes (12): CommandRegistry, CommandRejectedError, createCoreCommandRegistry(), GameState, TurnExecutionContext, adjustResourceClamped(), ResourceAdjustmentResult, ResourcePool (+4 more)

### Community 6 - "Neutral Spanish i18n"
Cohesion: 0.09
Nodes (16): runCliBootstrap(), SupportedLocale, DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatRollOutcome(), getBootstrapMessage(), padTwoDigits() (+8 more)

### Community 7 - "TypeScript Config 7"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 8 - "Architecture Layer 8"
Cohesion: 0.21
Nodes (10): CLI_DEPENDS_ON, CORE_LAYER_ID, PERSISTENCE_DEPENDS_ON, PERSISTENCE_LAYER_ID, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, RULES_DEPENDS_ON, RULES_LAYER_ID (+2 more)

### Community 9 - "Unified World Clock"
Cohesion: 0.23
Nodes (6): createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, TimeSpan, runSimulation()

### Community 10 - "TypeScript Config 10"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

## Knowledge Gaps
- **113 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+108 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 155 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TurnExecutionContext` connect `Core Deterministic PRNG` to `Unified World Clock`?**
  _High betweenness centrality (0.002) - this node is a cross-community bridge._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _113 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Unified World Clock` be split into smaller, more focused modules?**
  _Cohesion score 0.05782312925170068 - nodes in this community are weakly interconnected._
- **Should `Transactional Command Bus` be split into smaller, more focused modules?**
  _Cohesion score 0.08250355618776671 - nodes in this community are weakly interconnected._
- **Should `Core Deterministic PRNG` be split into smaller, more focused modules?**
  _Cohesion score 0.1053763440860215 - nodes in this community are weakly interconnected._
- **Should `Biome Rules 3` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Should `NPM Package & Scripts 4` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._