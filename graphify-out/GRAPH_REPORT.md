# Graph Report - Adventure  (2026-12-09)

## Corpus Check
- 239 files · ~153,594 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 1760 nodes · 6375 edges · 98 communities (97 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 111 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2ef52d20`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RngCursor
- computeActorSheet
- class-registry.ts
- ironman-storage.ts
- equipment-and-spells.test.ts
- spell-catalog.ts
- martial-technique-runner.ts
- biome.json
- CommandRejectedError
- ancestry-registry.ts
- character-labels.ts
- hybrid-technique-runner.ts
- engine-types.ts
- package.json
- finite-state-machine.ts
- compilerOptions
- actor-commands.ts
- actor-sheet.ts
- cli-session-loop.ts
- actor-types.ts
- procgen-core.test.ts
- location-registry.ts
- mystic-block-audit.test.ts
- spell-types.ts
- dual-resource-pools.ts
- spell-casting-resources.ts
- seeded-rng.ts
- compilerOptions
- equipment-generator.ts
- InventoryItem
- cli-bootstrap.ts
- GameState
- ActorState
- biome-types.ts
- generative-grammar.ts
- 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e
- README.md
- 4. Pilares Centrales e Innegociables
- Pilares de Diseno RPG y Reglas de Sistema
- 1. Arquitectura Procedural Hibrida (100% Offline)
- 2. Fases de Construccion (Roadmap)
- martial-block-audit.test.ts
- combat-engine-scaling.test.ts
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
- carry-load-and-armor.ts
- d20-resolution.ts
- spell-casting.ts
- cli-combat-session.ts
- weighted-table.ts
- ancestries-and-classes.ts
- CombatPosition
- Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros
- progress-clock.ts
- Reglas Maestras del Proyecto: text-adventure

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 160 edges
2. `computeActorSheet()` - 121 edges
3. `ActorState` - 112 edges
4. `rollD20Check()` - 77 edges
5. `RngCursor` - 67 edges
6. `D20CheckResult` - 52 edges
7. `clampPoolToAvailable()` - 50 edges
8. `DamageType` - 49 edges
9. `CombatPosition` - 40 edges
10. `createAppliedCondition()` - 39 edges

## Surprising Connections (you probably didn't know these)
- `1.3 Las 8 Maestrias de Armas de D&D 5.5e (`WeaponMasteryId`)` --references--> `WeaponMasteryId`  [INFERRED]
  docs/05-races-and-classes-spec.md → src/core/contracts/combat-and-items.ts
- `4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento` --references--> `getSpellLearningQuotaAtLevel()`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/rules/classes/class-progression-resolver.ts
- `1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`)` --references--> `CombatPosition`  [INFERRED]
  docs/06-equipment-and-spells-spec.md → src/core/contracts/abilities-and-skills.ts
- `2. Arquitectura y Determinismo Estricto` --references--> `GameState`  [INFERRED]
  AGENTS.md → src/core/engine/engine-types.ts
- `3. Determinismo Jerarquico y Prevencion de Seed Drift` --references--> `GameState`  [INFERRED]
  docs/02-architecture.md → src/core/engine/engine-types.ts

## Import Cycles
- None detected.

## Communities (98 total, 1 thin omitted)

### Community 0 - "RngCursor"
Cohesion: 0.19
Nodes (17): TamedBeastCompanion, TamedBeastStage, RngCursor, BEAST_FAMILY_SPECS, buildTamedBeastStats(), executeBeastCompanionCommandAttack(), resolveBeastStage(), tameRangerBeastCompanion() (+9 more)

### Community 1 - "computeActorSheet"
Cohesion: 0.05
Nodes (110): COMBAT_ACTION_CATEGORIES, COMBAT_CONTROL_MODES, COMBAT_ENCOUNTER_STATUSES, COMBAT_REACTION_OPTION_IDS, COMBAT_REACTION_TRIGGERS, COMBAT_SIDES, CombatActionCategory, CombatActionCategoryOverride (+102 more)

### Community 2 - "class-registry.ts"
Cohesion: 0.07
Nodes (47): ClassArchetype, ClassId, ClassResourceId, CLASS_CATALOG, getMartialWorldProfile(), HYBRID_WORLD_PROFILES, MARTIAL_WORLD_PROFILES, MYSTIC_WORLD_PROFILES (+39 more)

### Community 3 - "ironman-storage.ts"
Cohesion: 0.14
Nodes (22): FallenHeroMemorial, RaceId, computeMemorialHash(), computeSaveHash(), computeSha256(), getCemeteryDir(), getCemeteryFilePath(), getSaveFilePath() (+14 more)

### Community 4 - "equipment-and-spells.test.ts"
Cohesion: 0.12
Nodes (19): COMBAT_POSITIONS, getDamageTypeLabel(), formatInventoryItemDisplayName(), getArmorWeightClassLabel(), getEquipmentSlotLabel(), getItemCategoryLabel(), getItemMaterialLabel(), getItemRarityLabel() (+11 more)

### Community 5 - "spell-catalog.ts"
Cohesion: 0.14
Nodes (12): CANTRIPS_RANK_0_SEEDS, CLASS_SIGNATURE_SPELL_SEEDS, SPELLS_RANK_1_SEEDS, SPELLS_RANK_2_SEEDS, SPELLS_RANK_3_SEEDS, SPELLS_RANK_4_SEEDS, SPELLS_RANK_5_SEEDS, isNativeClassSpell() (+4 more)

### Community 6 - "martial-technique-runner.ts"
Cohesion: 0.08
Nodes (57): WeaponMasteryId, RollOutcome, TIME_SECONDS, moveActorCombatPosition(), activateBarbarianFuryState(), calculateBarbarianEnterFuryVigorCost(), gainBarbarianFury(), BARBARIAN_TECHNIQUES (+49 more)

### Community 7 - "biome.json"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 8 - "CommandRejectedError"
Cohesion: 0.29
Nodes (9): CommandRejectedError, applyDamageToSummonedEntity(), executeSummonerSymbiosisSense(), releaseSummonerBond(), reserveSummonerBondForCreature(), SummonerSymbiosisSenseId, isActionCategoryOverrideAuthorized(), resolveCombatClassTechnique() (+1 more)

### Community 9 - "ancestry-registry.ts"
Cohesion: 0.13
Nodes (21): RaceCategoryId, VisionMode, computeRaceAttributePointBudget(), RACE_CATALOG, RaceCategoryDefinition, RaceDefinition, DARK_ELF_RACE, HIGH_ELF_RACE (+13 more)

### Community 10 - "character-labels.ts"
Cohesion: 0.13
Nodes (23): formatGameEventLine(), renderStatusHeader(), resolveActorDisplayName(), getClassLabel(), getClassResourceLabel(), getClassTechniqueName(), getCombatPositionLabel(), getConditionLabel() (+15 more)

### Community 11 - "hybrid-technique-runner.ts"
Cohesion: 0.13
Nodes (33): PaladinFlameStance, ShamanTotemId, TamedBeastFamily, useBardicInspirationAndFlourish(), BARD_TECHNIQUES, executeBardTechnique(), executeHybridTechnique(), ExecuteHybridTechniqueCommand (+25 more)

### Community 12 - "engine-types.ts"
Cohesion: 0.06
Nodes (47): LifeState, DicePoolResult, CommandRegistry, createCoreCommandRegistry(), ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand (+39 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 14 - "finite-state-machine.ts"
Cohesion: 0.28
Nodes (8): createStateMachineInstance(), getAvailableMachineEvents(), isTerminalMachineState(), StateMachineDefinition, StateMachineInstance, StateTransitionResult, StateTransitionRule, stepStateMachine()

### Community 15 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 16 - "actor-commands.ts"
Cohesion: 0.32
Nodes (10): ApplyActorConditionCommand, AttuneActorItemCommand, CastActorSpellCommand, EquipActorItemCommand, LearnActorSpellCommand, MoveActorPositionCommand, PerformActorRestCommand, StudyMageExternalSpellCommand (+2 more)

### Community 17 - "actor-sheet.ts"
Cohesion: 0.13
Nodes (23): ABILITY_IDS, AbilityId, AttributeGenerationMethod, SKILL_IDS, SkillId, CLASS_IDS, RACE_IDS, LevelAdvancementChoice (+15 more)

### Community 18 - "cli-session-loop.ts"
Cohesion: 0.20
Nodes (32): allocatePointBuyInteractively(), assignFromPoolInteractively(), buildStarterEquipmentForClass(), runCharacterCreationWizard(), selectRacialAttributeChoices(), runClassActionsMenu(), runTacticalCombatTest(), renderEventLog() (+24 more)

### Community 19 - "actor-types.ts"
Cohesion: 0.14
Nodes (35): DamageType, ComputedActorSheet, DEATH_SAVE_TARGET_DC, NaturalWeaponProfile, clampPoolToAvailable(), BeastFamilySpec, WarriorDoctrineModifiers, DRUID_TECHNIQUES (+27 more)

### Community 20 - "procgen-core.test.ts"
Cohesion: 0.13
Nodes (28): getClimateLabel(), addGraphEdge(), addGraphNode(), buildAdjacencyList(), createEmptyGraph(), GraphDirectionMode, GraphEdge, GraphNode (+20 more)

### Community 21 - "location-registry.ts"
Cohesion: 0.16
Nodes (14): FORTIFICATION_AND_DUNGEON_LOCATIONS, HABITABLE_SURFACE_BIOMES, SETTLEMENT_AND_URBAN_LOCATIONS, WILD_ROUTE_AND_MYSTIC_LOCATIONS, getAllowedLocationKindsForBiome(), isLocationAllowedInBiome(), LOCATION_KIND_CATALOG, LOCATION_KIND_LIST (+6 more)

### Community 22 - "mystic-block-audit.test.ts"
Cohesion: 0.15
Nodes (23): performActorRest(), getClassProgressionAtLevel(), getSpellLearningQuotaAtLevel(), getClassWorldProfile(), WORLD_INTERACTION_VECTORS, recoverDualResourcesOnRest(), HYBRID_TECHNIQUE_CATALOG, CLASS_TECHNIQUE_CATALOG (+15 more)

### Community 23 - "spell-types.ts"
Cohesion: 0.18
Nodes (18): SPELL_RANGE_MODES, SPELL_TRADITIONS, SpellAcquisitionMode, SpellAreaPattern, SpellCastingTime, SpellRangeMode, SpellTradition, SpellRank (+10 more)

### Community 24 - "dual-resource-pools.ts"
Cohesion: 0.16
Nodes (33): ActorKind, createActor(), computeHpMaxForLevel(), resolveCapstoneAttributeBonuses(), resolveValidatedRacialChoices(), resolveValidatedWeaponMasteries(), awardActorExperience(), getRaceCategoryDefinition() (+25 more)

### Community 25 - "spell-casting-resources.ts"
Cohesion: 0.21
Nodes (17): ActiveSummonedEntity, ClassResourceState, SorcererNaturalElement, calculateProficiencyBonus(), castDruidSpellAndChargeEssence(), getDruidWildShapeFormSpec(), calculateMetamagicCost(), castSorcererSpellWithMetamagic() (+9 more)

### Community 26 - "seeded-rng.ts"
Cohesion: 0.22
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 27 - "compilerOptions"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 28 - "equipment-generator.ts"
Cohesion: 0.18
Nodes (14): ItemEnchantmentBonuses, ItemRarityTier, BASE_MATERIALS, CONDITION_ON_HIT_BY_ELEMENT, ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES, emptyBonuses(), EPIC_NAME_KEYS, EvolveEquipmentInput (+6 more)

### Community 29 - "InventoryItem"
Cohesion: 0.32
Nodes (8): InventoryItem, SneakAttackEligibilityInput, ARMOR_AND_SHIELD_TEMPLATES, makeGearChassis(), makeWeaponChassis(), WEAPON_AND_FOCUS_TEMPLATES, WEARABLES_AND_CONSUMABLES_TEMPLATES, BASE_ITEM_TEMPLATES

### Community 30 - "cli-bootstrap.ts"
Cohesion: 0.14
Nodes (14): CLI_DEPENDS_ON, runCliApplication(), runCliBootstrap(), createNodeReadlineTransport(), RunCliOptions, getBootstrapMessage(), main(), collectFiles() (+6 more)

### Community 31 - "GameState"
Cohesion: 0.22
Nodes (11): 1. Enfoque General: Monolito Modular + Hexagonal + Comandos/Eventos, 2. Estructura de Directorios, 3. Determinismo Jerarquico y Prevencion de Seed Drift, 4. Visibilidad de Tiradas y Eventos Estructurados, 5. Persistencia Ironman y Cementerio, 6. Internacionalizacion (i18n) Preparada para Multilenguaje, Arquitectura Tecnica del Motor, Reglas de dependencia entre capas (+3 more)

### Community 32 - "ActorState"
Cohesion: 0.14
Nodes (21): ActorActiveClassStates, ActorState, WarlockPactBoonId, D20CheckResult, DamageOutcome, DeathSaveResolution, ExecuteHybridTechniqueResult, ExecuteMartialWorldActionInput (+13 more)

### Community 33 - "biome-types.ts"
Cohesion: 0.21
Nodes (10): EXTREME_AND_ARCANE_BIOMES, TEMPERATE_AND_WILD_BIOMES, BIOME_CATALOG, BIOME_LIST, BIOME_CATEGORIES, BIOME_IDS, BiomeCategory, BiomeDefinition (+2 more)

### Community 34 - "generative-grammar.ts"
Cohesion: 0.10
Nodes (51): buildGrammaticalNoun(), getClassGrammaticalNoun(), getConditionGrammaticalNoun(), getItemTemplateGrammaticalNoun(), getRaceGrammaticalNoun(), MetadataMap, requireMetadata(), applyGrammarModifiers() (+43 more)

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
Nodes (11): 1.1 Grafos Combinatorios (Mundo, Intrigas y Misiones), 1.2 Maquinas de Estado (Escenarios, Rompecabezas y Mundo Vivo), 1.3 Tablas Ponderadas Condicionales, 1.4 Gramaticas Generativas con Concordancia, 1. Arquitectura Procedural Hibrida (100% Offline), 2. Perfiles de Seed, Sub-Seeds y Mundo Multi-Enfoque, 3.1 Espanol Neutro Obligatorio, 3.2 Prohibicion de Referencias al Mundo Real (+3 more)

### Community 40 - "2. Fases de Construccion (Roadmap)"
Cohesion: 0.17
Nodes (11): 1. Filosofia de Desarrollo, 2. Fases de Construccion (Roadmap), 3. Flujo de Trabajo por Funcionalidad, Fase 0: Workspace, Workflow y Reglas Permanentes (Completada), Fase 2: El Aventurero, Estados y Persistencia Ironman (Completada), Fase 3: Infraestructura i18n, Motor Procedural Base y Menus CLI (Completada), Fase 4: Primer Corte Vertical Jugable (Core Loop Completo), Fase 5: Mundo Vivo, Facciones e Intriga Combinatoria (+3 more)

### Community 41 - "martial-block-audit.test.ts"
Cohesion: 0.33
Nodes (8): MAX_ATTUNED_ITEMS, assignActorWeaponMasteries(), attuneActorToItem(), hasActorMasteredWeapon(), retrainActorWeaponMasteryOnLongRest(), unattuneActorFromItem(), syncActorMaxResourcesWithEquipment(), hasMasteredWeaponFamily()

### Community 42 - "combat-engine-scaling.test.ts"
Cohesion: 0.28
Nodes (13): AbilityScores, equipActorItem(), instantiateItemTemplate(), createScaledEnemyActor(), EnemyArchetypeId, createSystemsCommandRegistry(), BASE_ATTRS, buildSkeletonHeroWithBaseGear() (+5 more)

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
Cohesion: 0.14
Nodes (18): ActiveRangerSnareTrap, ACTOR_KINDS, ActorVitalityState, AppliedCondition, CONDITION_CATEGORIES, ConditionCategory, DeathSaveCounters, LIFE_STATES (+10 more)

### Community 86 - "combat-and-items.ts"
Cohesion: 0.12
Nodes (18): 1.2 Categorias y Propiedades de Armas, SORCERER_NATURAL_ELEMENTS, ARMOR_WEIGHT_CLASSES, DAMAGE_TYPES, EQUIPMENT_SLOTS, ITEM_CATEGORIES, ITEM_MATERIAL_IDS, ITEM_RARITY_TIERS (+10 more)

### Community 87 - "rules-registry.ts"
Cohesion: 0.16
Nodes (18): vitest, CORE_LAYER_ID, createInitialGameState(), TimeSpan, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, registerActorCommands(), registerMartialTechniqueCommands() (+10 more)

### Community 88 - "carry-load-and-armor.ts"
Cohesion: 0.15
Nodes (17): ArmorWeightClass, EquipmentSlot, EquippedItems, ItemMaterialId, aggregateEquippedEnchantmentsAndTotems(), UnarmoredDefenseFormula, BASE_CARRY_LOAD_OFFSET, calculateItemLoad() (+9 more)

### Community 89 - "d20-resolution.ts"
Cohesion: 0.20
Nodes (14): CHECK_CATEGORIES, CheckCategory, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES, RollMode, RollModifier (+6 more)

### Community 90 - "spell-casting.ts"
Cohesion: 0.32
Nodes (4): SummonEntityFamily, getCantripDiceMultiplier(), SUMMON_ENTITY_PROFILES, SummonEntityProfile

### Community 91 - "cli-combat-session.ts"
Cohesion: 0.26
Nodes (7): CLASS_DOWNTIME_ACTIONS, ClassDowntimeActionSpec, CliTransport, NumberedMenuOption, SupportedLocale, CliDictionary, ENEMY_ARCHETYPE_IDS

### Community 92 - "weighted-table.ts"
Cohesion: 0.17
Nodes (11): RngDrawResult, RngState, EmptyWeightedTableError, EvaluatedWeightedEntry, evaluateWeightedTable(), matchesEntryTags(), rollWeightedTable(), rollWeightedTableWithCursor() (+3 more)

### Community 93 - "ancestries-and-classes.ts"
Cohesion: 0.14
Nodes (13): CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, PALADIN_FLAME_STANCES, RACE_CATEGORIES, SHAMAN_TOTEM_IDS, SPELL_ACQUISITION_MODES, SPELL_AREA_PATTERNS, SPELL_CASTING_TIMES (+5 more)

### Community 94 - "CombatPosition"
Cohesion: 0.24
Nodes (10): CombatPosition, getCombatPositionIndex(), getWeaponAllowedTargetBands(), LONG_RANGE_WEAPON_TEMPLATE_IDS, pullCombatPositionForward(), resolveEffectiveCombatBand(), WeaponAttackPositionEvaluation, evaluateSpellPositioning() (+2 more)

### Community 95 - "Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros"
Cohesion: 0.22
Nodes (8): 1.1 Alcance de Armas y Regla de Desventaja en Cuerpo a Cuerpo, 1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`), 2. Maestrias de Armas por Familia, Eleccion Explicita y Descanso Largo, 3. Catalogo de `88` Chasis, Reglas de Manos/Focos, Evolucion en 5 Grados y Sintonizacion (`Max 3`), 4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento, 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C), 4. Compendio Curado de `159` Conjuros, `19` Variantes, Concentracion y Aprendizaje Tematico, Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

### Community 96 - "progress-clock.ts"
Cohesion: 0.29
Nodes (6): advanceProgressClock(), createProgressClock(), ProgressClockDeltaResult, ProgressClockState, ProgressClockThreshold, regressProgressClock()

### Community 97 - "Reglas Maestras del Proyecto: text-adventure"
Cohesion: 0.40
Nodes (4): 1. Rol y Metodologia de Desarrollo, 3. Reglas Linguisticas y de Worldbuilding (Inquebrantables), 4. Pilares Inmutables de Diseno de Juego, Reglas Maestras del Proyecto: text-adventure

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 581 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `GameState` connect `GameState` to `ActorState`, `computeActorSheet`, `class-registry.ts`, `ironman-storage.ts`, `character-labels.ts`, `combat-engine-scaling.test.ts`, `engine-types.ts`, `GameCommand`, `cli-session-loop.ts`, `cli-combat-session.ts`, `weighted-table.ts`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `computeActorSheet` be split into smaller, more focused modules?**
  _Cohesion score 0.054072687875504774 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `rules-registry.ts` to `computeActorSheet`, `generative-grammar.ts`, `ironman-storage.ts`, `equipment-and-spells.test.ts`, `martial-technique-runner.ts`, `martial-block-audit.test.ts`, `combat-engine-scaling.test.ts`, `engine-types.ts`, `package.json`, `actor-sheet.ts`, `procgen-core.test.ts`, `mystic-block-audit.test.ts`, `d20-resolution.ts`, `seeded-rng.ts`, `cli-bootstrap.ts`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `class-registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.075 - nodes in this community are weakly interconnected._
- **Why does `Reglas Maestras del Proyecto: text-adventure` connect `Reglas Maestras del Proyecto: text-adventure` to `GameCommand`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `ironman-storage.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13903743315508021 - nodes in this community are weakly interconnected._