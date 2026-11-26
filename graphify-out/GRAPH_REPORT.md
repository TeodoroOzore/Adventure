# Graph Report - Adventure  (2026-11-26)

## Corpus Check
- Corpus is ~6,832 words - fits in a single context window. You may not need a graph.

## Summary
- 128 nodes · 146 edges · 11 communities
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- TypeScript Compiler Config
- Biome Project Configuration
- CLI Entry, i18n, and Persistence
- Package Metadata and Runtime
- TypeScript Production Build
- NPM Workflow Scripts
- Pure Engine Domain Layers
- Architectural and Language Guardrails
- Biome Linter Rules
- Biome Formatter Rules
- Development Dependencies

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 20 edges
2. `scripts` - 10 edges
3. `formatter` - 6 edges
4. `compilerOptions` - 6 edges
5. `CORE_LAYER_ID` - 5 edges
6. `vcs` - 4 edges
7. `rules` - 4 edges
8. `formatter` - 4 edges
9. `runCliBootstrap()` - 4 edges
10. `getBootstrapMessage()` - 4 edges

## Surprising Connections (you probably didn't know these)
- `runCliBootstrap()` --calls--> `getBootstrapMessage()`  [EXTRACTED]
  src/cli/index.ts → src/i18n/index.ts
- `main()` --calls--> `runCliBootstrap()`  [EXTRACTED]
  src/index.ts → src/cli/index.ts

## Import Cycles
- None detected.

## Communities (11 total, 0 thin omitted)

### Community 0 - "TypeScript Compiler Config"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 1 - "Biome Project Configuration"
Cohesion: 0.12
Nodes (15): files, ignore, ignoreUnknown, quoteStyle, semicolons, trailingCommas, javascript, formatter (+7 more)

### Community 2 - "CLI Entry, i18n, and Persistence"
Cohesion: 0.17
Nodes (9): CLI_DEPENDS_ON, runCliBootstrap(), SupportedLocale, DEFAULT_LOCALE, getBootstrapMessage(), main(), PERSISTENCE_DEPENDS_ON, PERSISTENCE_LAYER_ID (+1 more)

### Community 3 - "Package Metadata and Runtime"
Cohesion: 0.15
Nodes (12): description, engines, node, name, private, type, version, @biomejs/biome (+4 more)

### Community 4 - "TypeScript Production Build"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 5 - "NPM Workflow Scripts"
Cohesion: 0.20
Nodes (10): scripts, build, dev, format, lint, start, test, test:watch (+2 more)

### Community 6 - "Pure Engine Domain Layers"
Cohesion: 0.40
Nodes (6): CORE_LAYER_ID, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, RULES_DEPENDS_ON, RULES_LAYER_ID, SYSTEMS_DEPENDS_ON

### Community 7 - "Architectural and Language Guardrails"
Cohesion: 0.22
Nodes (7): collectFiles(), FORBIDDEN_REAL_WORLD_TERMS, FORBIDDEN_REGIONALISMS, I18N_ES_DIR, PURE_ENGINE_DIRS, ROOT_DIR, SRC_DIR

### Community 8 - "Biome Linter Rules"
Cohesion: 0.25
Nodes (8): linter, enabled, rules, recommended, style, suspicious, useConst, noExplicitAny

### Community 9 - "Biome Formatter Rules"
Cohesion: 0.33
Nodes (6): formatter, enabled, indentStyle, indentWidth, lineEnding, lineWidth

### Community 10 - "Development Dependencies"
Cohesion: 0.33
Nodes (6): devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest

## Knowledge Gaps
- **85 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+80 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 88 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TypeScript Compiler Config` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._
- **Should `Biome Project Configuration` be split into smaller, more focused modules?**
  _Cohesion score 0.125 - nodes in this community are weakly interconnected._