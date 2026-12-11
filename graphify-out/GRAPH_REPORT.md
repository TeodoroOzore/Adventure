# Graph Report - Adventure  (2026-12-11)

## Corpus Check
- 248 files · ~182,321 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 1865 nodes · 7057 edges · 101 communities (99 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 131 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d24bf0a2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- computeActorSheet
- d20-resolution.ts
- class-registry.ts
- ironman-storage.ts
- equipment-and-spells.test.ts
- class-world-action-types.ts
- ActorState
- biome.json
- cli-character-creator.ts
- ancestry-registry.ts
- character-labels.ts
- hybrid-technique-runner.ts
- engine-types.ts
- package.json
- procgen-core.test.ts
- compilerOptions
- actor-commands.ts
- abilities-and-skills.ts
- runCharacterCreationWizard
- RngCursor
- graph-validator.ts
- location-registry.ts
- CommandRejectedError
- ancestries-and-classes.ts
- dual-resource-pools.ts
- cli-class-actions.ts
- seeded-rng.ts
- compilerOptions
- equipment-generator.ts
- InventoryItem
- cli-bootstrap.ts
- GameState
- turn-execution-context.ts
- biome-types.ts
- generative-grammar.ts
- 2. Las 14 Razas Auditadas (Presupuesto Universal Exacto de `+3` Atributos)
- README.md
- 4. Pilares Centrales e Innegociables
- Pilares de Diseno RPG y Reglas de Sistema
- 1. Arquitectura Procedural Hibrida (100% Offline)
- 2. Fases de Construccion (Roadmap)
- weapon-mastery-and-mitigation.ts
- actor-masteries-and-positioning.ts
- seed-profile.ts
- Game Ui Design - Validations
- GameCommand
- Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)
- text-adventure
- Organizacion Modular y Nomenclatura de Codigo
- Colorblind Failure
- Controller Navigation Deadend
- Safe Zone Violation
- Resolution Scaling Failure
- Input Prompt Mismatch
- Font Size Disaster
- Motion Sickness Trigger
- Touch Target Too Small
- Hud Obscures Gameplay
- No Text Outline Or Shadow
- Inconsistent Button Behavior
- No Keyboard Shortcut Display
- Hardcoded Screen Position
- Touch Target Too Small
- Color-Only Information
- Missing Controller Navigation Setup
- Long Animation Duration
- Fixed Pixel Dimensions
- Excessive Z-Index
- Magic Number Positioning
- Missing Keyboard Focus Indicator
- Hardcoded Resolution Reference
- Font Size Too Small
- Hardcoded Button Prompt
- HUD Text Without Shadow/Outline
- Missing Hover State
- Unity Canvas Without Scaler
- Godot Control Fixed Size
- Missing Reduced Motion Check
- Static Button Text Instead of Localized
- Tooltip Without Delay
- Unity Find for UI Element
- Godot UI Signal Emission Without Connection
- Game Ui Design
- Game UI Design
- Game Ui Design - Sharp Edges
- actor-state.ts
- combat-and-items.ts
- rules-registry.ts
- actor-sheet.ts
- martial-hit-damage.ts
- ranger-beast-companion.ts
- cli-combat-session.ts
- weighted-table.ts
- cli-session-loop.ts
- combat-positioning.ts
- Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros
- CommandRegistry
- Reglas Maestras del Proyecto: text-adventure
- geographic-graph-validator.ts
- vitality-and-conditions.test.ts
- deriveWorldSeedProfile

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 172 edges
2. `computeActorSheet()` - 134 edges
3. `ActorState` - 119 edges
4. `rollD20Check()` - 79 edges
5. `RngCursor` - 75 edges
6. `clampPoolToAvailable()` - 58 edges
7. `D20CheckResult` - 54 edges
8. `DamageType` - 52 edges
9. `runCharacterCreationWizard()` - 42 edges
10. `createAppliedCondition()` - 41 edges

## Surprising Connections (you probably didn't know these)
- `4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento` --references--> `getSpellLearningQuotaAtLevel()`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/rules/classes/class-progression-resolver.ts
- `1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`)` --references--> `CombatPosition`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/core/contracts/abilities-and-skills.ts
- `1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`)` --references--> `WeaponMasteryId`  [INFERRED]
  docs/05-races-and-classes-spec.md → src/core/contracts/combat-and-items.ts
- `2. Arquitectura y Determinismo Estricto` --references--> `GameState`  [INFERRED]
  AGENTS.md → src/core/engine/engine-types.ts
- `3. Determinismo Jerarquico y Prevencion de Seed Drift` --references--> `GameState`  [INFERRED]
  docs/02-architecture.md → src/core/engine/engine-types.ts

## Import Cycles
- None detected.

## Communities (101 total, 2 thin omitted)

### Community 0 - "computeActorSheet"
Cohesion: 0.20
Nodes (26): registerActorCombatAndVitalityCommands(), performActorRest(), computeActorSheet(), healActor(), rollActorDeathSave(), executeBardTechnique(), executeHybridTechnique(), executePaladinOathSmite() (+18 more)

### Community 1 - "d20-resolution.ts"
Cohesion: 0.05
Nodes (112): COMBAT_ACTION_CATEGORIES, COMBAT_CONTROL_MODES, COMBAT_ENCOUNTER_STATUSES, COMBAT_REACTION_OPTION_IDS, COMBAT_REACTION_TRIGGERS, COMBAT_SIDES, CombatActionCategory, CombatActionCategoryOverride (+104 more)

### Community 2 - "class-registry.ts"
Cohesion: 0.07
Nodes (47): ClassArchetype, ClassResourceId, ArmorWeightClass, CLASS_CATALOG, getMartialWorldProfile(), HYBRID_WORLD_PROFILES, MARTIAL_WORLD_PROFILES, MYSTIC_WORLD_PROFILES (+39 more)

### Community 3 - "ironman-storage.ts"
Cohesion: 0.11
Nodes (28): computeMemorialHash(), computeSaveHash(), computeSha256(), getCemeteryDir(), getCemeteryFilePath(), getSaveFilePath(), getSavesDir(), listActiveIronmanSaves() (+20 more)

### Community 4 - "equipment-and-spells.test.ts"
Cohesion: 0.13
Nodes (16): getArmorWeightClassLabel(), getEquipmentSlotLabel(), getItemCategoryLabel(), getItemMaterialLabel(), getItemRarityLabel(), getLegendaryLoreText(), getSpellAcquisitionModeLabel(), getSpellAreaPatternLabel() (+8 more)

### Community 5 - "class-world-action-types.ts"
Cohesion: 0.12
Nodes (42): BarbarianWarPaintPatternId, PaladinActiveAuraId, FocusSubtype, ShamanImbuableElement, getWarlockMaxActiveInvocationSlots(), WarlockInvocationId, ACTION_BY_ID, executeClassWorldAction() (+34 more)

### Community 6 - "ActorState"
Cohesion: 0.15
Nodes (28): CombatPosition, ActorState, activateBarbarianFuryState(), calculateBarbarianEnterFuryVigorCost(), BARBARIAN_TECHNIQUES, CLASS_TECHNIQUE_CATALOG, executeMartialTechnique(), ExecuteMartialTechniqueCommand (+20 more)

### Community 7 - "biome.json"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 8 - "cli-character-creator.ts"
Cohesion: 0.09
Nodes (25): OPENING_SCENE_IDS, OpeningSceneId, selectStarterEquipmentInteractively(), START_HOUR_BY_PRESET, START_TIME_PRESETS, StartTimePresetId, WorldCreationMode, BACK_SENTINEL (+17 more)

### Community 9 - "ancestry-registry.ts"
Cohesion: 0.12
Nodes (22): RaceCategoryId, VisionMode, computeRaceAttributePointBudget(), RACE_CATALOG, NaturalWeaponProfile, RaceCategoryDefinition, RaceDefinition, DARK_ELF_RACE (+14 more)

### Community 10 - "character-labels.ts"
Cohesion: 0.13
Nodes (26): formatGameEventLine(), formatReadableDiceCheck(), renderStatusHeader(), resolveActorDisplayName(), resolveCheckActionLabel(), runInteractiveCli(), DiceCheckRolledEvent, getClassLabel() (+18 more)

### Community 11 - "hybrid-technique-runner.ts"
Cohesion: 0.14
Nodes (31): PaladinFlameStance, SHAMAN_TOTEM_IDS, ShamanTotemId, moveActorCombatPosition(), useBardicInspirationAndFlourish(), BARD_TECHNIQUES, ExecuteHybridTechniqueCommand, HYBRID_TECHNIQUE_CATALOG (+23 more)

### Community 12 - "engine-types.ts"
Cohesion: 0.09
Nodes (30): LifeState, DicePoolResult, ActorConditionChangedEvent, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity (+22 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 14 - "procgen-core.test.ts"
Cohesion: 0.17
Nodes (15): createStateMachineInstance(), getAvailableMachineEvents(), isTerminalMachineState(), StateMachineDefinition, StateMachineInstance, StateTransitionResult, StateTransitionRule, stepStateMachine() (+7 more)

### Community 15 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 16 - "actor-commands.ts"
Cohesion: 0.23
Nodes (14): ApplyActorConditionCommand, ApplyActorDamageCommand, AttuneActorItemCommand, CastActorSpellCommand, EquipActorItemCommand, HealActorCommand, LearnActorSpellCommand, MoveActorPositionCommand (+6 more)

### Community 17 - "abilities-and-skills.ts"
Cohesion: 0.18
Nodes (13): ABILITY_IDS, AttributeGenerationMethod, CLASS_IDS, RACE_IDS, AttributeValidationResult, POINT_BUY_BUDGET, POINT_BUY_COSTS, Rolled4d6Entry (+5 more)

### Community 18 - "runCharacterCreationWizard"
Cohesion: 0.23
Nodes (31): allocatePointBuyInteractively(), assignFromPoolInteractively(), formatRaceBonusSummary(), formatSkillWithAbility(), renderAttributeGuide(), renderFinalAttributeSummary(), runCharacterCreationWizard(), selectInitialSpellsForCaster() (+23 more)

### Community 19 - "RngCursor"
Cohesion: 0.15
Nodes (29): RngCursor, clampPoolToAvailable(), DRUID_TECHNIQUES, executeDruidTechnique(), chargeMageErudition(), executeMageTechnique(), MAGE_TECHNIQUES, BindSummonerEntityCommand (+21 more)

### Community 20 - "graph-validator.ts"
Cohesion: 0.14
Nodes (19): addGraphEdge(), addGraphNode(), buildAdjacencyList(), createEmptyGraph(), GraphDirectionMode, GraphEdge, GraphNode, GraphValidationResult (+11 more)

### Community 21 - "location-registry.ts"
Cohesion: 0.16
Nodes (14): FORTIFICATION_AND_DUNGEON_LOCATIONS, HABITABLE_SURFACE_BIOMES, SETTLEMENT_AND_URBAN_LOCATIONS, WILD_ROUTE_AND_MYSTIC_LOCATIONS, getAllowedLocationKindsForBiome(), isLocationAllowedInBiome(), LOCATION_KIND_CATALOG, LOCATION_KIND_LIST (+6 more)

### Community 22 - "CommandRejectedError"
Cohesion: 0.11
Nodes (38): CommandRejectedError, registerActorCommands(), unattuneActorFromItem(), getClassProgressionAtLevel(), getSpellLearningQuotaAtLevel(), castDruidSpellAndChargeEssence(), DruidBeastStrikeRoundOutcome, resolveDruidWildShapeStrikeRound() (+30 more)

### Community 23 - "ancestries-and-classes.ts"
Cohesion: 0.06
Nodes (60): ActiveSummonedEntity, ActorActiveClassStates, CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, ClassResourceState, PALADIN_FLAME_STANCES, RACE_CATEGORIES, SORCERER_NATURAL_ELEMENTS (+52 more)

### Community 24 - "dual-resource-pools.ts"
Cohesion: 0.16
Nodes (31): ActorKind, createActor(), computeHpMaxForLevel(), resolveCapstoneAttributeBonuses(), resolveValidatedRacialChoices(), resolveValidatedWeaponMasteries(), awardActorExperience(), getRaceDefinition() (+23 more)

### Community 25 - "cli-class-actions.ts"
Cohesion: 0.16
Nodes (20): formatActionLabel(), formatDurationMinutes(), promptActionSpecificOptions(), runClassActionsMenu(), getSkillLabel(), formatRequirementFailures(), getClassWorldActionDescription(), getClassWorldActionName() (+12 more)

### Community 26 - "seeded-rng.ts"
Cohesion: 0.24
Nodes (11): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+3 more)

### Community 27 - "compilerOptions"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 28 - "equipment-generator.ts"
Cohesion: 0.18
Nodes (14): ItemEnchantmentBonuses, ItemRarityTier, BASE_MATERIALS, CONDITION_ON_HIT_BY_ELEMENT, ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES, emptyBonuses(), EPIC_NAME_KEYS, EvolveEquipmentInput (+6 more)

### Community 29 - "InventoryItem"
Cohesion: 0.36
Nodes (7): InventoryItem, SneakAttackEligibilityInput, ARMOR_AND_SHIELD_TEMPLATES, makeGearChassis(), makeWeaponChassis(), WEAPON_AND_FOCUS_TEMPLATES, WEARABLES_AND_CONSUMABLES_TEMPLATES

### Community 30 - "cli-bootstrap.ts"
Cohesion: 0.31
Nodes (7): CLI_DEPENDS_ON, runCliApplication(), runCliBootstrap(), createNodeReadlineTransport(), RunCliOptions, getBootstrapMessage(), main()

### Community 31 - "GameState"
Cohesion: 0.24
Nodes (10): 1. Enfoque General: Monolito Modular + Hexagonal + Comandos/Eventos, 2. Estructura de Directorios, 3. Determinismo Jerarquico y Prevencion de Seed Drift, 4. Visibilidad de Tiradas y Eventos Estructurados, 5. Persistencia Ironman y Cementerio, 6. Internacionalizacion (i18n) Preparada para Multilenguaje, Arquitectura Tecnica del Motor, Reglas de dependencia entre capas (+2 more)

### Community 32 - "turn-execution-context.ts"
Cohesion: 0.16
Nodes (16): createCoreCommandRegistry(), adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool, advanceWorldClock(), ClockAdvanceResult (+8 more)

### Community 33 - "biome-types.ts"
Cohesion: 0.23
Nodes (10): EXTREME_AND_ARCANE_BIOMES, TEMPERATE_AND_WILD_BIOMES, BIOME_CATALOG, BIOME_LIST, BIOME_CATEGORIES, BIOME_IDS, BiomeCategory, BiomeDefinition (+2 more)

### Community 34 - "generative-grammar.ts"
Cohesion: 0.10
Nodes (52): buildGrammaticalNoun(), getClassGrammaticalNoun(), getConditionGrammaticalNoun(), getItemTemplateGrammaticalNoun(), getProceduralGrammarRuleSet(), getRaceGrammaticalNoun(), MetadataMap, requireMetadata() (+44 more)

### Community 35 - "2. Las 14 Razas Auditadas (Presupuesto Universal Exacto de `+3` Atributos)"
Cohesion: 0.20
Nodes (9): 2.1 Categoria `HUME` (`+1/+1` en 2 atributos distintos + `Voluntad Inquebrantable` `+2` salv. mental), 2.2 Categoria `ELF` (Trance `4h`, Vision en Penumbra, `+2` contra encantamiento e inmunidad a sueno magico), 2.3 Categoria `ORCUS` (Vision en la Oscuridad, `+10% Vigor` y `+2` contra Miedo/Sangrado), 2.4 Categoria `FERAL` (Vision en Penumbra, `+2` anti-emboscadas y Armas Naturales `1d6`), 2. Las 14 Razas Auditadas (Presupuesto Universal Exacto de `+3` Atributos), 3.1 Economia Global Anti-Fugas (Plan V1 + Plan M1 + Descanso Corto), 3.2 Los 3 Bloques Simetricos de Clases, 3. Las 14 Clases Auditadas (Cero Subclases, Cero Niveles Muertos, 87 Tecnicas y 6 Vectores de Mundo) (+1 more)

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
Nodes (11): 1.1 Grafos Combinatorios (Mundo, Intrigas y Misiones), 1.2 Maquinas de Estado (Escenarios, Rompecabezas y Mundo Vivo), 1.3 Tablas Ponderadas Condicionales, 1.4 Gramaticas Generativas con Concordancia, 1. Arquitectura Procedural Hibrida (100% Offline), 2. Perfiles de Seed, Sub-Seeds y Mundo Multi-Enfoque, 3.1 Espanol Neutro Obligatorio, 3.2 Prohibicion de Referencias al Mundo Real (+3 more)

### Community 40 - "2. Fases de Construccion (Roadmap)"
Cohesion: 0.17
Nodes (11): 1. Filosofia de Desarrollo, 2. Fases de Construccion (Roadmap), 3. Flujo de Trabajo por Funcionalidad, Fase 0: Workspace, Workflow y Reglas Permanentes (Completada), Fase 2: El Aventurero, Estados y Persistencia Ironman (Completada), Fase 3: Infraestructura i18n, Motor Procedural Base y Menus CLI (Completada), Fase 4: Primer Corte Vertical Jugable (Core Loop Completo), Fase 5: Mundo Vivo, Facciones e Intriga Combinatoria (+3 more)

### Community 41 - "weapon-mastery-and-mitigation.ts"
Cohesion: 0.16
Nodes (15): 1.1 Tipos de dano (13), 1.2 Categorias y Propiedades de Armas, 1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`), 1.4 Distribucion de Maestrias por Clase y Dote, 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e, WeaponCategory, WeaponMasteryId, WeaponProperty (+7 more)

### Community 42 - "actor-masteries-and-positioning.ts"
Cohesion: 0.13
Nodes (23): MAX_ATTUNED_ITEMS, getClassTechniqueName(), assignActorWeaponMasteries(), attuneActorToItem(), equipActorItem(), hasActorMasteredWeapon(), retrainActorWeaponMasteryOnLongRest(), syncActorMaxResourcesWithEquipment() (+15 more)

### Community 43 - "seed-profile.ts"
Cohesion: 0.31
Nodes (11): DeriveSeedProfileOptions, RegionalSituationSeed, WorldSeedProfile, SITUATION_ARCHETYPE_CATALOG, SITUATION_ARCHETYPE_IDS, SITUATION_ARCHETYPE_LIST, SituationArchetypeDefinition, SituationArchetypeId (+3 more)

### Community 44 - "Game Ui Design - Validations"
Cohesion: 0.20
Nodes (9): **Applies To**, **Fix Action**, Game Ui Design - Validations, **Id**, **Message**, **Pattern**, **Severity**, **Type** (+1 more)

### Community 45 - "GameCommand"
Cohesion: 0.22
Nodes (8): 2. Arquitectura y Determinismo Estricto, 1. Ejecucion 100% Offline y Prohibicion de IA/Red, 2. Determinismo Jerarquico por Seed, 3. Modelo Procedural Hibrido, 4. Fronteras Hexagonales y Flujo Comando -> Evento, Arquitectura, Determinismo y Generacion Procedural, Fase 1: Cimientos del Motor Determinista (Core + Dados + Reloj) (Completada), GameCommand

### Community 46 - "Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)"
Cohesion: 0.40
Nodes (4): 1. Espanol Neutro Estricto, 2. Separacion Estricta del Mundo Real, 3. Arquitectura Multilenguaje (i18n), Reglas de Worldbuilding, Idioma e Internacionalizacion (i18n)

### Community 47 - "text-adventure"
Cohesion: 0.40
Nodes (5): Documentacion Base, Estructura del Workspace, Reglas Permanentes y Gobernanza del Proyecto, Requisitos y Comandos, text-adventure

### Community 48 - "Organizacion Modular y Nomenclatura de Codigo"
Cohesion: 0.40
Nodes (4): 1. Prohibicion Absoluta de Archivos `index.ts`, 2. Organizacion Vertical por Dominio, Arquetipo, Clase y Raza, 3. Cohesion por Responsabilidad y Prevencion de Monolitos, Organizacion Modular y Nomenclatura de Codigo

### Community 49 - "Colorblind Failure"
Cohesion: 0.22
Nodes (9): Colorblind Failure, **Detection Pattern**, **Id**, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 50 - "Controller Navigation Deadend"
Cohesion: 0.22
Nodes (9): Controller Navigation Deadend, **Detection Pattern**, **Id**, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 51 - "Safe Zone Violation"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, Safe Zone Violation, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 52 - "Resolution Scaling Failure"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, Resolution Scaling Failure, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 53 - "Input Prompt Mismatch"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, Input Prompt Mismatch, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 54 - "Font Size Disaster"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, Font Size Disaster, **Id**, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 55 - "Motion Sickness Trigger"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, Motion Sickness Trigger, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 56 - "Touch Target Too Small"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms**, Touch Target Too Small (+1 more)

### Community 57 - "Hud Obscures Gameplay"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, Hud Obscures Gameplay, **Id**, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 58 - "No Text Outline Or Shadow"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, No Text Outline Or Shadow, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 59 - "Inconsistent Button Behavior"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, Inconsistent Button Behavior, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 60 - "No Keyboard Shortcut Display"
Cohesion: 0.22
Nodes (9): **Detection Pattern**, **Id**, No Keyboard Shortcut Display, **Severity**, **Situation**, **Solution**, **Summary**, **Symptoms** (+1 more)

### Community 61 - "Hardcoded Screen Position"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, Hardcoded Screen Position, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 62 - "Touch Target Too Small"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases**, Touch Target Too Small (+1 more)

### Community 63 - "Color-Only Information"
Cohesion: 0.22
Nodes (9): **Applies To**, Color-Only Information, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 64 - "Missing Controller Navigation Setup"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, **Id**, **Message**, Missing Controller Navigation Setup, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 65 - "Long Animation Duration"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, **Id**, Long Animation Duration, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 66 - "Fixed Pixel Dimensions"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, Fixed Pixel Dimensions, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 67 - "Excessive Z-Index"
Cohesion: 0.22
Nodes (9): **Applies To**, Excessive Z-Index, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 68 - "Magic Number Positioning"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, **Id**, Magic Number Positioning, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 69 - "Missing Keyboard Focus Indicator"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, **Id**, **Message**, Missing Keyboard Focus Indicator, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 70 - "Hardcoded Resolution Reference"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, Hardcoded Resolution Reference, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 71 - "Font Size Too Small"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, Font Size Too Small, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 72 - "Hardcoded Button Prompt"
Cohesion: 0.22
Nodes (9): **Applies To**, **Fix Action**, Hardcoded Button Prompt, **Id**, **Message**, **Pattern**, **Severity**, **Test Cases** (+1 more)

### Community 73 - "HUD Text Without Shadow/Outline"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, HUD Text Without Shadow/Outline, **Id**, **Message**, **Pattern**, **Severity**, **Type**

### Community 74 - "Missing Hover State"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, Missing Hover State, **Pattern**, **Severity**, **Type**

### Community 75 - "Unity Canvas Without Scaler"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, **Type**, Unity Canvas Without Scaler

### Community 76 - "Godot Control Fixed Size"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, Godot Control Fixed Size, **Id**, **Message**, **Pattern**, **Severity**, **Type**

### Community 77 - "Missing Reduced Motion Check"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, Missing Reduced Motion Check, **Pattern**, **Severity**, **Type**

### Community 78 - "Static Button Text Instead of Localized"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, Static Button Text Instead of Localized, **Type**

### Community 79 - "Tooltip Without Delay"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, Tooltip Without Delay, **Type**

### Community 80 - "Unity Find for UI Element"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, **Id**, **Message**, **Pattern**, **Severity**, **Type**, Unity Find for UI Element

### Community 81 - "Godot UI Signal Emission Without Connection"
Cohesion: 0.25
Nodes (8): **Applies To**, **Fix Action**, Godot UI Signal Emission Without Connection, **Id**, **Message**, **Pattern**, **Severity**, **Type**

### Community 82 - "Game Ui Design"
Cohesion: 0.40
Nodes (4): Game Ui Design, Identity, Principles, Reference System Usage

### Community 83 - "Game UI Design"
Cohesion: 0.50
Nodes (3): Anti-Patterns, Game UI Design, Patterns

### Community 85 - "actor-state.ts"
Cohesion: 0.11
Nodes (33): AbilityId, AbilityScores, SkillId, ActiveRangerSnareTrap, ACTOR_KINDS, ActorVitalityState, AppliedCondition, BARBARIAN_WAR_PAINT_PATTERNS (+25 more)

### Community 86 - "combat-and-items.ts"
Cohesion: 0.13
Nodes (16): getValidEquipmentSlotsForActorItem(), ARMOR_WEIGHT_CLASSES, FOCUS_SUBTYPES, ITEM_CATEGORIES, ITEM_MATERIAL_IDS, ITEM_RARITY_TIERS, ItemCategory, ItemMaterialId (+8 more)

### Community 87 - "rules-registry.ts"
Cohesion: 0.23
Nodes (12): CORE_LAYER_ID, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, registerMartialTechniqueCommands(), registerClassWorldActionCommands(), registerDiceCommands(), createRulesCommandRegistry(), RULES_DEPENDS_ON (+4 more)

### Community 88 - "actor-sheet.ts"
Cohesion: 0.12
Nodes (23): DAMAGE_TYPES, EQUIPMENT_SLOTS, EquippedItems, PHYSICAL_DAMAGE_TYPES, evaluateActorConditionsAndAttributes(), aggregateEquippedEnchantmentsAndTotems(), computeActorResistancesAndImmunities(), DEFAULT_ATTRIBUTE_CAP (+15 more)

### Community 89 - "martial-hit-damage.ts"
Cohesion: 0.20
Nodes (19): gainBarbarianFury(), MartialHitTurnTracker, resolveConfirmedMartialHitDamage(), MartialStrikeRoundResult, PlannedMartialAttack, prepareMartialAttackQueue(), ResolveMartialStrikeRoundInput, rollWeaponBaseDiceWithFloor() (+11 more)

### Community 90 - "ranger-beast-companion.ts"
Cohesion: 0.26
Nodes (11): TamedBeastCompanion, TamedBeastFamily, TamedBeastStage, registerHybridTechniqueCommands(), awardBeastCompanionExperience(), BEAST_FAMILY_SPECS, BeastFamilySpec, buildTamedBeastStats() (+3 more)

### Community 91 - "cli-combat-session.ts"
Cohesion: 0.12
Nodes (14): hasAvailableBonusActions(), CliTransport, NumberedMenuOption, wordWrapText(), createFullCommandRegistry(), SupportedLocale, CliDictionary, getCombatReactionLabel() (+6 more)

### Community 92 - "weighted-table.ts"
Cohesion: 0.17
Nodes (11): RngDrawResult, RngState, EmptyWeightedTableError, EvaluatedWeightedEntry, evaluateWeightedTable(), matchesEntryTags(), rollWeightedTable(), rollWeightedTableWithCursor() (+3 more)

### Community 93 - "cli-session-loop.ts"
Cohesion: 0.38
Nodes (7): formatMasteryTemplateLabel(), renderAdventurerJournalView(), getWeaponMasteryLabel(), getBiomeLabel(), getClimateLabel(), getLocationKindLabel(), getBiomeDefinition()

### Community 94 - "combat-positioning.ts"
Cohesion: 0.28
Nodes (8): COMBAT_POSITIONS, getCombatPositionIndex(), getWeaponAllowedTargetBands(), LONG_RANGE_WEAPON_TEMPLATE_IDS, pullCombatPositionForward(), resolveEffectiveCombatBand(), WeaponAttackPositionEvaluation, evaluateSpellPositioning()

### Community 95 - "Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros"
Cohesion: 0.22
Nodes (8): 1.1 Alcance de Armas y Regla de Desventaja en Cuerpo a Cuerpo, 1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`), 2. Maestrias de Armas por Familia, Eleccion Explicita y Descanso Largo, 3. Catalogo de `88` Chasis, Reglas de Manos/Focos, Evolucion en 5 Grados y Sintonizacion (`Max 3`), 4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento, 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C), 4. Compendio Curado de `159` Conjuros, `19` Variantes, Concentracion y Aprendizaje Tematico, Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

### Community 96 - "CommandRegistry"
Cohesion: 0.32
Nodes (3): CommandRegistry, CommandHandler, TimeAdvanceHook

### Community 97 - "Reglas Maestras del Proyecto: text-adventure"
Cohesion: 0.40
Nodes (4): 1. Rol y Metodologia de Desarrollo, 3. Reglas Linguisticas y de Worldbuilding (Inquebrantables), 4. Pilares Inmutables de Diseno de Juego, Reglas Maestras del Proyecto: text-adventure

### Community 98 - "geographic-graph-validator.ts"
Cohesion: 0.39
Nodes (7): GraphValidationIssue, validateProceduralGraph(), areBiomesCompatibleNeighbors(), isClimateValidForBiome(), GeographicCoherenceIssue, GeographicGraphValidationResult, validateGeographicGraph()

### Community 99 - "vitality-and-conditions.test.ts"
Cohesion: 0.43
Nodes (5): vitest, createInitialGameState(), TimeSpan, withActors(), runSimulation()

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 602 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `GameState` connect `GameState` to `turn-execution-context.ts`, `d20-resolution.ts`, `CommandRegistry`, `ironman-storage.ts`, `ActorState`, `cli-character-creator.ts`, `character-labels.ts`, `actor-masteries-and-positioning.ts`, `engine-types.ts`, `GameCommand`, `cli-class-actions.ts`, `cli-combat-session.ts`, `weighted-table.ts`, `cli-session-loop.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `d20-resolution.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050019425019425016 - nodes in this community are weakly interconnected._
- **Why does `Arquitectura Tecnica del Motor` connect `GameState` to `README.md`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `class-registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07291666666666667 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitality-and-conditions.test.ts` to `computeActorSheet`, `turn-execution-context.ts`, `generative-grammar.ts`, `ironman-storage.ts`, `equipment-and-spells.test.ts`, `ActorState`, `actor-masteries-and-positioning.ts`, `hybrid-technique-runner.ts`, `package.json`, `procgen-core.test.ts`, `abilities-and-skills.ts`, `CommandRejectedError`, `dual-resource-pools.ts`, `cli-class-actions.ts`, `seeded-rng.ts`, `cli-combat-session.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `ironman-storage.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10796221322537113 - nodes in this community are weakly interconnected._