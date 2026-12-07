# Graph Report - Adventure  (2026-12-07)

## Corpus Check
- 194 files · ~128,264 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 1515 nodes · 5233 edges · 85 communities (84 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 88 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dc2c6ad8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- rules-registry.ts
- abilities-and-skills.ts
- class-registry.ts
- dual-resource-pools.ts
- equipment-and-spells.test.ts
- spell-catalog.ts
- ActorState
- biome.json
- Reglas Maestras del Proyecto: text-adventure
- actor-state.ts
- ancestries-and-classes.ts
- CommandRejectedError
- engine-types.ts
- package.json
- world-clock.ts
- compilerOptions
- mystic-block-audit.test.ts
- weapon-mastery-and-balance-audit.test.ts
- dispatchCommand
- clampPoolToAvailable
- ironman-storage.ts
- guardrails.test.ts
- spell-casting-resources.ts
- CommandRegistry
- actor-factory.ts
- combat-action-resolvers.ts
- actor-masteries-and-positioning.ts
- compilerOptions
- equipment-generator.ts
- InventoryItem
- turn-execution-context.ts
- GameState
- ironman-types.ts
- actor-commands.ts
- character-labels.ts
- 1. Los 13 Tipos de Dano, Categorias de Armas y Maestrias 5.5e
- README.md
- 4. Pilares Centrales e Innegociables
- Pilares de Diseno RPG y Reglas de Sistema
- 1. Arquitectura Procedural Hibrida (100% Offline)
- 2. Fases de Construccion (Roadmap)
- mage-external-study.ts
- combat-engine-scaling.test.ts
- Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros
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

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 157 edges
2. `computeActorSheet()` - 112 edges
3. `ActorState` - 103 edges
4. `rollD20Check()` - 75 edges
5. `RngCursor` - 58 edges
6. `clampPoolToAvailable()` - 50 edges
7. `DamageType` - 48 edges
8. `D20CheckResult` - 47 edges
9. `CombatPosition` - 39 edges
10. `createAppliedCondition()` - 38 edges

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

## Communities (85 total, 1 thin omitted)

### Community 0 - "rules-registry.ts"
Cohesion: 0.29
Nodes (9): CORE_LAYER_ID, PROCGEN_DEPENDS_ON, PROCGEN_LAYER_ID, registerMartialTechniqueCommands(), registerDiceCommands(), createRulesCommandRegistry(), RULES_DEPENDS_ON, RULES_LAYER_ID (+1 more)

### Community 1 - "abilities-and-skills.ts"
Cohesion: 0.12
Nodes (25): ATTRIBUTE_GENERATION_METHODS, COMBAT_POSITIONS, CombatPosition, SKILL_IDS, WeaponMasteryId, adjustWarlockPatronFavor(), WARLOCK_INVOCATION_IDS, WarlockInvocationId (+17 more)

### Community 2 - "class-registry.ts"
Cohesion: 0.06
Nodes (65): ClassArchetype, ClassId, ClassResourceId, ArmorWeightClass, EQUIPMENT_SLOTS, EquippedItems, evaluateActorConditionsAndAttributes(), aggregateEquippedEnchantmentsAndTotems() (+57 more)

### Community 3 - "dual-resource-pools.ts"
Cohesion: 0.15
Nodes (18): DualClassResources, computeActorResistancesAndImmunities(), applyPercentBonus(), computeMaxMana(), computeMaxVigor(), computeSecondaryResourceSpec(), recoverPostCombatResources(), resetActorAfterCombat() (+10 more)

### Community 4 - "equipment-and-spells.test.ts"
Cohesion: 0.09
Nodes (30): 1.2 Categorias y Propiedades de Armas, ARMOR_WEIGHT_CLASSES, ITEM_CATEGORIES, ITEM_MATERIAL_IDS, ITEM_RARITY_TIERS, ItemCategory, PHYSICAL_DAMAGE_TYPES, WEAPON_CATEGORIES (+22 more)

### Community 5 - "spell-catalog.ts"
Cohesion: 0.12
Nodes (27): SpellAcquisitionMode, SpellAreaPattern, SpellCastingTime, SpellRangeMode, SpellTradition, SpellRank, CANTRIPS_RANK_0_SEEDS, CLASS_SIGNATURE_SPELL_SEEDS (+19 more)

### Community 6 - "ActorState"
Cohesion: 0.05
Nodes (93): AbilityId, ActorState, PendingReactionWindow, CHECK_CATEGORIES, CheckCategory, D20CheckResult, DIE_SIDES, DieSides (+85 more)

### Community 7 - "biome.json"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 8 - "Reglas Maestras del Proyecto: text-adventure"
Cohesion: 0.40
Nodes (4): 1. Rol y Metodologia de Desarrollo, 3. Reglas Linguisticas y de Worldbuilding (Inquebrantables), 4. Pilares Inmutables de Diseno de Juego, Reglas Maestras del Proyecto: text-adventure

### Community 9 - "actor-state.ts"
Cohesion: 0.06
Nodes (58): AbilityScores, AttributeGenerationMethod, SkillId, ActiveRangerSnareTrap, ACTOR_KINDS, ActorActiveClassStates, ActorKind, ActorVitalityState (+50 more)

### Community 10 - "ancestries-and-classes.ts"
Cohesion: 0.11
Nodes (19): CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, PALADIN_FLAME_STANCES, RACE_CATEGORIES, SPELL_ACQUISITION_MODES, SPELL_AREA_PATTERNS, SPELL_CASTING_TIMES, SPELL_RANGE_MODES (+11 more)

### Community 11 - "CommandRejectedError"
Cohesion: 0.08
Nodes (84): TamedBeastCompanion, PaladinFlameStance, SHAMAN_TOTEM_IDS, ShamanTotemId, TAMED_BEAST_FAMILIES, TamedBeastFamily, TamedBeastStage, CommandRejectedError (+76 more)

### Community 12 - "engine-types.ts"
Cohesion: 0.09
Nodes (29): ConditionCategory, LifeState, DicePoolResult, ActorConditionChangedEvent, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand (+21 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 14 - "world-clock.ts"
Cohesion: 0.22
Nodes (9): advanceWorldClock(), ClockAdvanceResult, DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase(), SeasonId (+1 more)

### Community 15 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 16 - "mystic-block-audit.test.ts"
Cohesion: 0.26
Nodes (15): getClassProgressionAtLevel(), getSpellLearningQuotaAtLevel(), registerMysticTechniqueCommands(), getSpellDefinition(), isNativeClassSpell(), listSpellsForClass(), acquireClassSpellWithThematicGate(), bindSummonerEntityBlueprint() (+7 more)

### Community 17 - "weapon-mastery-and-balance-audit.test.ts"
Cohesion: 0.12
Nodes (18): vitest, ABILITY_IDS, CLASS_IDS, RACE_IDS, DAMAGE_TYPES, WEAPON_MASTERIES, computeRaceAttributePointBudget(), listRacesByCategory() (+10 more)

### Community 18 - "dispatchCommand"
Cohesion: 0.31
Nodes (7): dispatchCommand(), EngineStepResult, createInitialGameState(), deepFreeze(), TimeSpan, runSimulation(), buildGameWithHero()

### Community 19 - "clampPoolToAvailable"
Cohesion: 0.17
Nodes (18): clampPoolToAvailable(), prepareActorForCombatStart(), recoverDualResourcesOnRest(), castDruidSpellAndChargeEssence(), transformDruidWildShape(), DRUID_WILD_SHAPE_CATALOG, DruidWildShapeFormSpec, getDruidWildShapeFormSpec() (+10 more)

### Community 20 - "ironman-storage.ts"
Cohesion: 0.23
Nodes (15): computeMemorialHash(), computeSaveHash(), computeSha256(), getCemeteryDir(), getCemeteryFilePath(), getSaveFilePath(), getSavesDir(), listActiveIronmanSaves() (+7 more)

### Community 21 - "guardrails.test.ts"
Cohesion: 0.15
Nodes (12): CLI_DEPENDS_ON, runCliBootstrap(), getBootstrapMessage(), main(), SYSTEMS_LAYER_ID, collectFiles(), FORBIDDEN_REAL_WORLD_TERMS, FORBIDDEN_REGIONALISMS (+4 more)

### Community 22 - "spell-casting-resources.ts"
Cohesion: 0.20
Nodes (14): ActiveSummonedEntity, ClassResourceState, SORCERER_NATURAL_ELEMENTS, SorcererNaturalElement, calculateMetamagicCost(), castSorcererSpellWithMetamagic(), SorcererMetamagicMod, getCantripDiceMultiplier() (+6 more)

### Community 23 - "CommandRegistry"
Cohesion: 0.38
Nodes (3): CommandRegistry, CommandHandler, TimeAdvanceHook

### Community 24 - "actor-factory.ts"
Cohesion: 0.29
Nodes (17): createActor(), computeHpMaxForLevel(), resolveCapstoneAttributeBonuses(), resolveValidatedRacialChoices(), resolveValidatedWeaponMasteries(), awardActorExperience(), LevelAdvancementChoice, getRaceCategoryDefinition() (+9 more)

### Community 25 - "combat-action-resolvers.ts"
Cohesion: 0.05
Nodes (83): COMBAT_ACTION_CATEGORIES, COMBAT_CONTROL_MODES, COMBAT_ENCOUNTER_STATUSES, COMBAT_REACTION_OPTION_IDS, COMBAT_REACTION_TRIGGERS, COMBAT_SIDES, CombatActionCategory, CombatActionCategoryOverride (+75 more)

### Community 26 - "actor-masteries-and-positioning.ts"
Cohesion: 0.18
Nodes (14): EquipmentSlot, ItemMaterialId, MAX_ATTUNED_ITEMS, assignActorWeaponMasteries(), attuneActorToItem(), hasActorMasteredWeapon(), retrainActorWeaponMasteryOnLongRest(), unattuneActorFromItem() (+6 more)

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
Cohesion: 0.38
Nodes (6): adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool, createWorldClock()

### Community 31 - "GameState"
Cohesion: 0.18
Nodes (12): 1. Enfoque General: Monolito Modular + Hexagonal + Comandos/Eventos, 2. Estructura de Directorios, 3. Determinismo Jerarquico y Prevencion de Seed Drift, 4. Visibilidad de Tiradas y Eventos Estructurados, 5. Persistencia Ironman y Cementerio, 6. Internacionalizacion (i18n) Preparada para Multilenguaje, Arquitectura Tecnica del Motor, Reglas de dependencia entre capas (+4 more)

### Community 32 - "ironman-types.ts"
Cohesion: 0.29
Nodes (5): IronmanSaveSummary, PERSISTENCE_DEPENDS_ON, PERSISTENCE_LAYER_ID, SaveNotFoundError, SyncIronmanResult

### Community 33 - "actor-commands.ts"
Cohesion: 0.22
Nodes (15): ApplyActorConditionCommand, ApplyActorDamageCommand, AttuneActorItemCommand, CastActorSpellCommand, CreateProtagonistCommand, EquipActorItemCommand, HealActorCommand, LearnActorSpellCommand (+7 more)

### Community 34 - "character-labels.ts"
Cohesion: 0.10
Nodes (19): SupportedLocale, getClassLabel(), getClassResourceLabel(), getClassTechniqueName(), getCombatPositionLabel(), getConditionLabel(), getLifeStateLabel(), getMartialTechniqueName() (+11 more)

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

### Community 41 - "mage-external-study.ts"
Cohesion: 0.60
Nodes (4): calculateProficiencyBonus(), MageExternalSpellStudyResult, resolveSpellConcentrationSaveOnDamage(), studyExternalSpellForMage()

### Community 42 - "combat-engine-scaling.test.ts"
Cohesion: 0.27
Nodes (12): equipActorItem(), instantiateItemTemplate(), createScaledEnemyActor(), ENEMY_ARCHETYPE_IDS, EnemyArchetypeId, createSystemsCommandRegistry(), buildSkeletonHeroWithBaseGear(), registerActorInState() (+4 more)

### Community 43 - "Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros"
Cohesion: 0.22
Nodes (8): 1.1 Alcance de Armas y Regla de Desventaja en Cuerpo a Cuerpo, 1. Sistema Tactico de 3 Posiciones sin Cuadricula (`MELEE`, `NEAR`, `FAR`), 2. Maestrias de Armas por Familia, Eleccion Explicita y Descanso Largo, 3. Catalogo de `88` Chasis, Reglas de Manos/Focos, Evolucion en 5 Grados y Sintonizacion (`Max 3`), 4.1 Reglas Globales de Costo de Mana, Concentracion y Posicionamiento, 4.2 Sets Exclusivos de las 10 Clases y Regla del Mago (Plan A + Plan C), 4. Compendio Curado de `159` Conjuros, `19` Variantes, Concentracion y Aprendizaje Tematico, Especificacion de Posicionamiento sin Cuadricula, Arsenal, Evolucion y Conjuros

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

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 553 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `GameState` connect `GameState` to `ironman-types.ts`, `ActorState`, `combat-engine-scaling.test.ts`, `engine-types.ts`, `GameCommand`, `ironman-storage.ts`, `combat-action-resolvers.ts`, `turn-execution-context.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `abilities-and-skills.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11822660098522167 - nodes in this community are weakly interconnected._
- **Why does `GameCommand` connect `GameCommand` to `actor-commands.ts`, `ActorState`, `actor-state.ts`, `CommandRejectedError`, `engine-types.ts`, `dispatchCommand`, `combat-action-resolvers.ts`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `class-registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05546218487394958 - nodes in this community are weakly interconnected._
- **Why does `CommandRejectedError` connect `CommandRejectedError` to `rules-registry.ts`, `actor-commands.ts`, `abilities-and-skills.ts`, `spell-catalog.ts`, `ActorState`, `actor-state.ts`, `combat-engine-scaling.test.ts`, `ancestries-and-classes.ts`, `engine-types.ts`, `mage-external-study.ts`, `mystic-block-audit.test.ts`, `clampPoolToAvailable`, `spell-casting-resources.ts`, `actor-factory.ts`, `combat-action-resolvers.ts`, `actor-masteries-and-positioning.ts`, `turn-execution-context.ts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `equipment-and-spells.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09230769230769231 - nodes in this community are weakly interconnected._