# Graph Report - Adventure  (2026-12-01)

## Corpus Check
- 178 files · ~106,654 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 1098 nodes · 4276 edges · 40 communities
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 54 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `59baabf4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- vitality-and-conditions.test.ts
- actor-sheet-attributes.ts
- class-registry.ts
- level-and-feats.ts
- equipment-and-spells.test.ts
- ancestries-and-classes.ts
- martial-technique-runner.ts
- biome.json
- Reglas Maestras del Proyecto: text-adventure
- ancestry-registry.ts
- seeded-rng.ts
- CommandRejectedError
- engine-types.ts
- package.json
- actor-state.ts
- compilerOptions
- mystic-block-audit.test.ts
- actor-sheet.ts
- combat-and-items.ts
- ironman-storage.ts
- character-labels.ts
- TurnExecutionContext
- equipment-slots.ts
- compilerOptions
- equipment-generator.ts
- InventoryItem
- turn-execution-context.ts
- GameState
- 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e
- README.md
- 4. Pilares Centrales e Innegociables
- Pilares de Diseno RPG y Reglas de Sistema
- 1. Arquitectura Procedural Hibrida (100% Offline)
- 2. Fases de Construccion (Roadmap)
- CommandRegistry
- Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros
- Arquitectura, Determinismo y Generacion Procedural
- Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)
- text-adventure
- Organizacion Modular y Nomenclatura de Codigo

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 141 edges
2. `computeActorSheet()` - 93 edges
3. `ActorState` - 89 edges
4. `rollD20Check()` - 59 edges
5. `RngCursor` - 52 edges
6. `clampPoolToAvailable()` - 48 edges
7. `DamageType` - 44 edges
8. `D20CheckResult` - 36 edges
9. `AbilityId` - 34 edges
10. `createAppliedCondition()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`)` --references--> `WeaponMasteryId`  [INFERRED]
  docs/05-races-and-classes-spec.md → src/core/contracts/combat-and-items.ts
- `4. Fronteras Hexagonales y Flujo Comando -> Evento` --references--> `GameCommand`  [INFERRED]
  .agents/rules/architecture-and-determinism.md → src/core/engine/engine-types.ts
- `4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento` --references--> `getSpellLearningQuotaAtLevel()`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/rules/classes/class-progression-resolver.ts
- `1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`)` --references--> `CombatPosition`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/core/contracts/abilities-and-skills.ts
- `1.2 Categorias y Propiedades de Armas` --references--> `WeaponCategory`  [INFERRED]
  docs/05-races-and-classes-spec.md → src/core/contracts/combat-and-items.ts

## Import Cycles
- 3-file cycle: `src/rules/actor/actor-sheet-equipment.ts -> src/rules/classes/hybrid/shaman/shaman-mechanics.ts -> src/rules/actor/actor-sheet.ts -> src/rules/actor/actor-sheet-equipment.ts`

## Communities (40 total, 0 thin omitted)

### Community 0 - "vitality-and-conditions.test.ts"
Cohesion: 0.30
Nodes (9): vitest, dispatchCommand(), EngineStepResult, createInitialGameState(), deepFreeze(), TimeSpan, createRulesCommandRegistry(), runSimulation() (+1 more)

### Community 1 - "actor-sheet-attributes.ts"
Cohesion: 0.18
Nodes (16): AppliedCondition, EquippedItems, evaluateActorConditionsAndAttributes(), DEFAULT_ATTRIBUTE_CAP, UnarmoredDefenseFormula, getConditionDefinition(), BASE_CARRY_LOAD_OFFSET, calculateItemLoad() (+8 more)

### Community 2 - "class-registry.ts"
Cohesion: 0.08
Nodes (46): ClassArchetype, ClassId, ClassResourceId, ArmorWeightClass, CLASS_CATALOG, HYBRID_WORLD_PROFILES, MYSTIC_WORLD_PROFILES, ClassDefinition (+38 more)

### Community 3 - "level-and-feats.ts"
Cohesion: 0.12
Nodes (21): EQUIPMENT_SLOTS, PHYSICAL_DAMAGE_TYPES, aggregateEquippedEnchantmentsAndTotems(), computeActorResistancesAndImmunities(), castDruidSpellAndChargeEssence(), DruidBeastStrikeRoundOutcome, DRUID_WILD_SHAPE_CATALOG, DruidWildShapeFormSpec (+13 more)

### Community 4 - "equipment-and-spells.test.ts"
Cohesion: 0.13
Nodes (19): getDamageTypeLabel(), formatInventoryItemDisplayName(), getArmorWeightClassLabel(), getEquipmentSlotLabel(), getItemCategoryLabel(), getItemMaterialLabel(), getItemRarityLabel(), getItemTemplateName() (+11 more)

### Community 5 - "ancestries-and-classes.ts"
Cohesion: 0.06
Nodes (56): ActiveSummonedEntity, CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, ClassResourceState, PALADIN_FLAME_STANCES, SorcererNaturalElement, SPELL_ACQUISITION_MODES, SPELL_AREA_PATTERNS (+48 more)

### Community 6 - "martial-technique-runner.ts"
Cohesion: 0.07
Nodes (74): COMBAT_POSITIONS, CombatPosition, DamageType, WeaponCategory, WeaponMasteryId, RollOutcome, getMartialWorldProfile(), MARTIAL_WORLD_PROFILES (+66 more)

### Community 7 - "biome.json"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 8 - "Reglas Maestras del Proyecto: text-adventure"
Cohesion: 0.33
Nodes (5): 1. Rol y Metodologia de Desarrollo, 2. Arquitectura y Determinismo Estricto, 3. Reglas Linguisticas y de Worldbuilding (Inquebrantables), 4. Pilares Inmutables de Diseno de Juego, Reglas Maestras del Proyecto: text-adventure

### Community 9 - "ancestry-registry.ts"
Cohesion: 0.13
Nodes (20): RaceCategoryId, VisionMode, RACE_CATALOG, RaceCategoryDefinition, RaceDefinition, DARK_ELF_RACE, HIGH_ELF_RACE, OCEANIC_ELF_RACE (+12 more)

### Community 10 - "seeded-rng.ts"
Cohesion: 0.23
Nodes (12): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+4 more)

### Community 11 - "CommandRejectedError"
Cohesion: 0.07
Nodes (93): TamedBeastCompanion, PaladinFlameStance, SHAMAN_TOTEM_IDS, ShamanTotemId, TamedBeastFamily, TamedBeastStage, CHECK_CATEGORIES, CheckCategory (+85 more)

### Community 12 - "engine-types.ts"
Cohesion: 0.09
Nodes (31): Fase 1: Cimientos del Motor Determinista (Core + Dados + Reloj) (Completada), ConditionCategory, LifeState, DicePoolResult, ActorConditionChangedEvent, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent (+23 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 14 - "actor-state.ts"
Cohesion: 0.10
Nodes (48): ActiveRangerSnareTrap, ACTOR_KINDS, ActorActiveClassStates, ActorState, ActorVitalityState, CONDITION_CATEGORIES, DeathSaveCounters, LIFE_STATES (+40 more)

### Community 15 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 16 - "mystic-block-audit.test.ts"
Cohesion: 0.06
Nodes (80): ActorKind, SORCERER_NATURAL_ELEMENTS, getClassTechniqueName(), registerActorCombatAndVitalityCommands(), ApplyActorConditionCommand, ApplyActorDamageCommand, AttuneActorItemCommand, CastActorSpellCommand (+72 more)

### Community 17 - "actor-sheet.ts"
Cohesion: 0.16
Nodes (24): ABILITY_IDS, AbilityId, AbilityScores, ATTRIBUTE_GENERATION_METHODS, AttributeGenerationMethod, SKILL_IDS, SkillId, FallenHeroMemorial (+16 more)

### Community 18 - "combat-and-items.ts"
Cohesion: 0.12
Nodes (16): 1.2 Categorias y Propiedades de Armas, ARMOR_WEIGHT_CLASSES, DAMAGE_TYPES, ITEM_CATEGORIES, ITEM_MATERIAL_IDS, ITEM_RARITY_TIERS, ItemCategory, MAX_ATTUNED_ITEMS (+8 more)

### Community 20 - "ironman-storage.ts"
Cohesion: 0.07
Nodes (40): CLI_DEPENDS_ON, runCliBootstrap(), CORE_LAYER_ID, getBootstrapMessage(), main(), computeMemorialHash(), computeSaveHash(), computeSha256() (+32 more)

### Community 21 - "character-labels.ts"
Cohesion: 0.11
Nodes (19): CLASS_IDS, RACE_CATEGORIES, RACE_IDS, SupportedLocale, getClassLabel(), getClassResourceLabel(), getCombatPositionLabel(), getLifeStateLabel() (+11 more)

### Community 25 - "TurnExecutionContext"
Cohesion: 0.14
Nodes (5): createCoreCommandRegistry(), GameEvent, TurnExecutionContext, ClockAdvanceResult, advanceActorConditionsOnTimeHook()

### Community 26 - "equipment-slots.ts"
Cohesion: 0.29
Nodes (7): EquipmentSlot, ItemMaterialId, AMBIDEXTROUS_DUAL_WEAPON_CLASSES, canEquipInSlot(), DRUID_FORBIDDEN_FORGED_METALS, resolveValidatedEquippedItems(), WARLOCK_SIMPLE_BLADED_WEAPONS

### Community 27 - "compilerOptions"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 28 - "equipment-generator.ts"
Cohesion: 0.18
Nodes (14): ItemEnchantmentBonuses, ItemRarityTier, BASE_MATERIALS, CONDITION_ON_HIT_BY_ELEMENT, ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES, emptyBonuses(), EPIC_NAME_KEYS, EvolveEquipmentInput (+6 more)

### Community 29 - "InventoryItem"
Cohesion: 0.29
Nodes (9): InventoryItem, PlannedMartialAttack, SneakAttackEligibilityInput, ARMOR_AND_SHIELD_TEMPLATES, makeGearChassis(), makeWeaponChassis(), WEAPON_AND_FOCUS_TEMPLATES, WEARABLES_AND_CONSUMABLES_TEMPLATES (+1 more)

### Community 30 - "turn-execution-context.ts"
Cohesion: 0.18
Nodes (15): adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool, advanceWorldClock(), createWorldClock(), DAY_PHASES (+7 more)

### Community 31 - "GameState"
Cohesion: 0.24
Nodes (10): 1. Enfoque General: Monolito Modular + Hexagonal + Comandos/Eventos, 2. Estructura de Directorios, 3. Determinismo Jerarquico y Prevencion de Seed Drift, 4. Visibilidad de Tiradas y Eventos Estructurados, 5. Persistencia Ironman y Cementerio, 6. Internacionalizacion (i18n) Preparada para Multilenguaje, Arquitectura Tecnica del Motor, Reglas de dependencia entre capas (+2 more)

### Community 35 - "1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e"
Cohesion: 0.14
Nodes (13): 1.1 Tipos de dano (13), 1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`), 1.4 Distribucion de Maestrias por Clase y Dote, 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e, 2.1 Categoria `HUME` (`+1/+1` en 2 atributos distintos + `Voluntad Inquebrantable` `+2` salv. mental), 2.2 Categoria `ELF` (Trance `4h`, Vision en Penumbra, `+2` contra encantamiento e inmunidad a sueno magico), 2.3 Categoria `ORCUS` (Vision en la Oscuridad, `+10% Vigor` y `+2` contra Miedo/Sangrado), 2.4 Categoria `FERAL` (Vision en Penumbra, `+2` anti-emboscadas y Armas Naturales `1d6`) (+5 more)

### Community 36 - "README.md"
Cohesion: 0.33
Nodes (3): 1. Desarrollo de Abajo hacia Arriba por Capas y Cortes Verticales, 2. Definicion de Terminado (Definition of Done) por Hito, Flujo de Trabajo Incremental (Game Development Workflow)

### Community 37 - "4. Pilares Centrales e Innegociables"
Cohesion: 0.15
Nodes (12): 1. Fantasia Central y Tono, 2. El Bucle Principal (Core Loop), 3. Interaccion por Menus Contextuales Numerados, 4. Pilares Centrales e Innegociables, Catalogo de Clases (14 clases), Pilar 1: Costo sistemico de tiempo y recursos, Pilar 2: Sistema interno d20 visible y letalidad justa, Pilar 3: Multiples vias de resolucion y resultados (+4 more)

### Community 38 - "Pilares de Diseno RPG y Reglas de Sistema"
Cohesion: 0.29
Nodes (6): 1. Moralidad Gris y Mundo Reactivo, 2. Protagonista, Escalabilidad de Grupo y Estados, 3. Sistema d20 Visible y Letalidad Justa, 4. Multiples Vias de Resolucion (No Binarias), 5. Persistencia Ironman y Cementerio, Pilares de Diseno RPG y Reglas de Sistema

### Community 39 - "1. Arquitectura Procedural Hibrida (100% Offline)"
Cohesion: 0.17
Nodes (11): 1.1 Grafos Combinatorios (Mundo, Intrigas y Misiones), 1.2 Maquinas de Estado (Escenarios, Rompecabezas y Mundo Vivo), 1.3 Tablas Ponderadas Condicionales, 1.4 Gramaticas Generativas con Concordancia, 1. Arquitectura Procedural Hibrida (100% Offline), 2. Perfiles de Seed y Arquetipos de Campana, 3.1 Espanol Neutro Obligatorio, 3.2 Prohibicion de Referencias al Mundo Real (+3 more)

### Community 40 - "2. Fases de Construccion (Roadmap)"
Cohesion: 0.17
Nodes (11): 1. Filosofia de Desarrollo, 2. Fases de Construccion (Roadmap), 3. Flujo de Trabajo por Funcionalidad, Fase 0: Workspace, Workflow y Reglas Permanentes (Completada), Fase 2: El Aventurero, Estados y Persistencia Ironman (Completada), Fase 3: Infraestructura i18n, Motor Procedural Base y Menus CLI, Fase 4: Primer Corte Vertical Jugable (Core Loop Completo), Fase 5: Mundo Vivo, Facciones e Intriga Combinatoria (+3 more)

### Community 42 - "CommandRegistry"
Cohesion: 0.32
Nodes (3): CommandRegistry, CommandHandler, TimeAdvanceHook

### Community 43 - "Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros"
Cohesion: 0.22
Nodes (8): 1.1 Alcance de Armas y Regla de Desventaja en Cuerpo a Cuerpo, 1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`), 2. Maestrias de Armas por Familia, Eleccion Explicita y Descanso Largo, 3. Catalogo de `88` Chasis, Reglas de Manos/Focos, Evolucion en 5 Grados y Sintonizacion (`Max 3`), 4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento, 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C), 4. Compendio Curado de `159` Conjuros, `19` Variantes, Concentracion y Aprendizaje Tematico, Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

### Community 45 - "Arquitectura, Determinismo y Generacion Procedural"
Cohesion: 0.33
Nodes (5): 1. Ejecucion 100% Offline y Prohibicion de IA/Red, 2. Determinismo Jerarquico por Seed, 3. Modelo Procedural Hibrido, 4. Fronteras Hexagonales y Flujo Comando -> Evento, Arquitectura, Determinismo y Generacion Procedural

### Community 46 - "Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)"
Cohesion: 0.40
Nodes (4): 1. Espanol Neutro Estricto, 2. Separacion Estricta del Mundo Real, 3. Arquitectura Multilenguaje (i18n), Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)

### Community 47 - "text-adventure"
Cohesion: 0.40
Nodes (5): Documentacion Base, Estructura del Workspace, Reglas Permanentes y Gobernanza del Proyecto, Requisitos y Comandos, text-adventure

### Community 48 - "Organizacion Modular y Nomenclatura de Codigo"
Cohesion: 0.40
Nodes (4): 1. Prohibicion Absoluta de Archivos `index.ts`, 2. Organizacion Vertical por Dominio, Arquetipo, Clase y Raza, 3. Tope Estricto de Tamano por Archivo (`Max 500 Lineas`), Organizacion Modular y Nomenclatura de Codigo

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 261 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CommandRejectedError` connect `CommandRejectedError` to `level-and-feats.ts`, `ancestries-and-classes.ts`, `martial-technique-runner.ts`, `engine-types.ts`, `actor-state.ts`, `mystic-block-audit.test.ts`, `combat-and-items.ts`, `ironman-storage.ts`, `TurnExecutionContext`, `equipment-slots.ts`, `turn-execution-context.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `class-registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07837301587301587 - nodes in this community are weakly interconnected._
- **Why does `GameState` connect `GameState` to `Reglas Maestras del Proyecto: text-adventure`, `CommandRegistry`, `engine-types.ts`, `actor-state.ts`, `ironman-storage.ts`, `turn-execution-context.ts`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `level-and-feats.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11666666666666667 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitality-and-conditions.test.ts` to `equipment-and-spells.test.ts`, `martial-technique-runner.ts`, `seeded-rng.ts`, `CommandRejectedError`, `package.json`, `mystic-block-audit.test.ts`, `combat-and-items.ts`, `ironman-storage.ts`, `character-labels.ts`, `turn-execution-context.ts`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `equipment-and-spells.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12962962962962962 - nodes in this community are weakly interconnected._