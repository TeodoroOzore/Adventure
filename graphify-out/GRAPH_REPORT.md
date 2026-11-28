# Graph Report - Adventure  (2026-11-28)

## Corpus Check
- 58 files · ~54,414 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 764 nodes · 1873 edges · 36 communities (33 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Physical, Mental & Disease States
- Ironman Save & Cemetery
- 136 Spells, Exclusives & Mage Study
- 136 Spells, Exclusives & Mage Study
- 136 Spells, Exclusives & Mage Study
- Neutral Spanish i18n
- 136 Spells, Exclusives & Mage Study
- Project Module 7
- Actor Sheet, Rest & Attunement
- 3-Band Positioning & Masteries
- Core Deterministic PRNG
- 136 Spells, Exclusives & Mage Study
- Physical, Mental & Disease States
- Transactional Command Bus
- Dual Class Resources & Mechanics
- Project Module 15
- 136 Spells, Exclusives & Mage Study
- 87 Item Chassis & AC
- 5-Tier Equipment Evolution
- 14 Classes & Progression
- 136 Spells, Exclusives & Mage Study
- 14 Races (+3 Parity)
- Actor Sheet, Rest & Attunement
- 87 Item Chassis & AC
- Dual Class Resources & Mechanics
- Unified World Clock
- 3-Band Positioning & Masteries
- Project Module 27
- Unified World Clock
- Actor Sheet, Rest & Attunement
- Transactional Command Bus
- Ironman Save & Cemetery
- Physical, Mental & Disease States
- 136 Spells, Exclusives & Mage Study
- Neutral Spanish i18n
- Dual Class Resources & Mechanics

## God Nodes (most connected - your core abstractions)
1. `CommandRejectedError` - 52 edges
2. `registerActorCommands()` - 34 edges
3. `computeActorSheet()` - 31 edges
4. `TurnExecutionContext` - 26 edges
5. `clampPoolToAvailable()` - 23 edges
6. `getClassDefinition()` - 21 edges
7. `compilerOptions` - 20 edges
8. `AbilityId` - 19 edges
9. `RngCursor` - 19 edges
10. `createActor()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `runSimulation()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createInitialGameState()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `runSimulation()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/engine-bus.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `dispatchCommand()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/core/engine/index.ts
- `buildGameWithHero()` --calls--> `createRulesCommandRegistry()`  [EXTRACTED]
  tests/ironman-persistence.test.ts → src/rules/index.ts

## Import Cycles
- None detected.

## Communities (36 total, 3 thin omitted)

### Community 0 - "Physical, Mental & Disease States"
Cohesion: 0.08
Nodes (18): createInitialGameState(), deepFreeze(), dispatchCommand(), GameCommand, CORE_LAYER_ID, SupportedLocale, createWorldClock(), TimeSpan (+10 more)

### Community 1 - "Ironman Save & Cemetery"
Cohesion: 0.08
Nodes (32): vitest, CLI_DEPENDS_ON, runCliBootstrap(), getBootstrapMessage(), main(), CharacterAlreadyFallenError, computeMemorialHash(), computeSaveHash() (+24 more)

### Community 2 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.07
Nodes (23): CHECK_CATEGORIES, CheckCategory, D20CheckResult, DicePoolResult, DIE_SIDES, DieSides, ROLL_MODES, ROLL_OUTCOMES (+15 more)

### Community 3 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.07
Nodes (20): getCantripDiceMultiplier(), BARD_MAGICAL_SECRETS_MAX_CROSS_SPELLS, calculateCrossClassMageManaSurcharge(), canActorLearnSpell(), clampPool(), defineSpell(), getSpellDefinition(), isNativeClassSpell() (+12 more)

### Community 4 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.07
Nodes (22): DEFAULT_LOCALE, formatCalendarSnapshot(), formatD20CheckBreakdown(), formatFallenHeroEpitaph(), formatRollOutcome(), getArmorWeightClassLabel(), getClassLabel(), getCombatPositionLabel() (+14 more)

### Community 5 - "Neutral Spanish i18n"
Cohesion: 0.07
Nodes (7): CLASS_IDS, DAMAGE_TYPES, RACE_CATEGORIES, RACE_IDS, WEAPON_MASTERIES, getRaceCategoryLabel(), getWeaponMasteryLabel()

### Community 7 - "Project Module 7"
Cohesion: 0.07
Nodes (29): files, ignore, ignoreUnknown, formatter, enabled, indentStyle, indentWidth, lineEnding (+21 more)

### Community 8 - "Actor Sheet, Rest & Attunement"
Cohesion: 0.07
Nodes (29): ACTOR_KINDS, ActorActiveClassStates, ActorVitalityState, ARMOR_WEIGHT_CLASSES, ATTRIBUTE_GENERATION_METHODS, CLASS_ARCHETYPES, CLASS_RESOURCE_IDS, ClassResourceState (+21 more)

### Community 9 - "3-Band Positioning & Masteries"
Cohesion: 0.08
Nodes (25): ActorKind, AppliedCondition, AttributeGenerationMethod, ClassId, ApplyActorConditionCommand, ApplyActorDamageCommand, AttuneActorItemCommand, CastActorSpellCommand (+17 more)

### Community 10 - "Core Deterministic PRNG"
Cohesion: 0.11
Nodes (13): createRngState(), forkRngState(), hashSeedToUint32Quad(), InvalidSeedError, nextFloat(), nextInt(), nextUint32(), normalizeSeed() (+5 more)

### Community 11 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.11
Nodes (24): COMBAT_POSITIONS, CombatPosition, InventoryItem, WeaponMasteryId, RollOutcome, evaluateWeaponAttackPositioning(), getCombatBandDistance(), getCombatPositionIndex() (+16 more)

### Community 12 - "Physical, Mental & Disease States"
Cohesion: 0.08
Nodes (28): ConditionCategory, LifeState, ActorConditionChangedEvent, ActorCreatedEvent, ActorDiedPermanentlyEvent, ActorVitalityChangedEvent, AdjustResourceCommand, AdvanceTimeActivity (+20 more)

### Community 13 - "Transactional Command Bus"
Cohesion: 0.07
Nodes (27): description, devDependencies, @biomejs/biome, tsx, @types/node, typescript, vitest, engines (+19 more)

### Community 14 - "Dual Class Resources & Mechanics"
Cohesion: 0.19
Nodes (22): CommandRejectedError, activateBarbarianFuryState(), adjustWarlockPatronFavor(), castRangerHuntersMark(), castSorcererSpellWithMetamagic(), channelPriestDogma(), chargeMageConcentration(), clampPoolToAvailable() (+14 more)

### Community 15 - "Project Module 15"
Cohesion: 0.09
Nodes (22): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution, noEmit (+14 more)

### Community 16 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.15
Nodes (10): ActorState, TurnExecutionContext, advanceActorConditionsOnTimeHook(), attuneActorToItem(), DamageOutcome, moveActorCombatPosition(), registerActorCommands(), unattuneActorFromItem() (+2 more)

### Community 17 - "87 Item Chassis & AC"
Cohesion: 0.13
Nodes (14): AbilityScores, EQUIPMENT_SLOTS, EquipmentSlot, EquippedItems, UnarmoredDefenseFormula, BASE_ITEM_TEMPLATES, calculateItemLoad(), calculateTotalInventoryLoad() (+6 more)

### Community 18 - "5-Tier Equipment Evolution"
Cohesion: 0.13
Nodes (14): ItemEnchantmentBonuses, ItemMaterialId, ItemRarityTier, BASE_MATERIALS, CONDITION_ON_HIT_BY_ELEMENT, ELEMENTAL_AND_MYSTIC_DAMAGE_TYPES, emptyBonuses(), EPIC_NAME_KEYS (+6 more)

### Community 20 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.20
Nodes (15): AbilityId, DamageType, SpellAcquisitionMode, SpellAreaPattern, SpellCastingTime, SpellRangeMode, SpellTradition, LevelAdvancementChoice (+7 more)

### Community 21 - "14 Races (+3 Parity)"
Cohesion: 0.19
Nodes (10): RaceCategoryId, RaceId, VisionMode, IronmanSaveSummary, computeRaceAttributePointBudget(), listRacesByCategory(), RACE_CATALOG, RACE_CATEGORY_CATALOG (+2 more)

### Community 22 - "Actor Sheet, Rest & Attunement"
Cohesion: 0.16
Nodes (9): ABILITY_IDS, AttributeValidationResult, POINT_BUY_BUDGET, POINT_BUY_COSTS, SKILL_GOVERNING_ABILITY, STANDARD_ARRAY, validateBaseAttributes(), validatePointBuy() (+1 more)

### Community 23 - "87 Item Chassis & AC"
Cohesion: 0.21
Nodes (14): applyDamageToActor(), assignActorWeaponMasteries(), computeActorSheet(), hasActorMasteredWeapon(), removeConditionById(), resolveSorcererBloodlineElement(), rollActorDeathSave(), upsertConditionList() (+6 more)

### Community 24 - "Dual Class Resources & Mechanics"
Cohesion: 0.34
Nodes (14): awardActorExperience(), computeHpMaxForLevel(), createActor(), resolveValidatedRacialChoices(), resolveValidatedWeaponMasteries(), getRaceCategoryDefinition(), getRaceDefinition(), getClassDefinition() (+6 more)

### Community 25 - "Unified World Clock"
Cohesion: 0.18
Nodes (4): CommandRegistry, createCoreCommandRegistry(), ClockAdvanceResult, registerDiceCommands()

### Community 26 - "3-Band Positioning & Masteries"
Cohesion: 0.23
Nodes (7): ArmorWeightClass, ClassArchetype, ClassResourceId, WeaponCategory, CLASS_CATALOG, ClassDefinition, ClassWeaponProficiencyRule

### Community 27 - "Project Module 27"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, declaration, noEmit, outDir, rootDir, sourceMap, exclude (+2 more)

### Community 28 - "Unified World Clock"
Cohesion: 0.22
Nodes (9): advanceWorldClock(), DAY_PHASES, DayPhase, DurationParts, getCalendarSnapshot(), resolveDayPhase(), SeasonId, SEASONS (+1 more)

### Community 29 - "Actor Sheet, Rest & Attunement"
Cohesion: 0.22
Nodes (9): SkillId, ASI_OR_FEAT_LEVELS, BASE_MANA_COST_BY_SPELL_RANK, calculateAwardedXp(), FEAT_CATALOG, FeatDefinition, MAX_CHARACTER_LEVEL, resolveLevelFromXp() (+1 more)

### Community 30 - "Transactional Command Bus"
Cohesion: 0.36
Nodes (5): adjustResourceClamped(), canSpendResource(), createResourcePool(), ResourceAdjustmentResult, ResourcePool

### Community 31 - "Ironman Save & Cemetery"
Cohesion: 0.29
Nodes (6): GameState, TimeAdvancedEvent, RngState, CalendarSnapshot, WorldClockState, IronmanSaveEnvelope

### Community 33 - "136 Spells, Exclusives & Mage Study"
Cohesion: 0.40
Nodes (6): getClassProgressionAtLevel(), castDruidSpellAndChargeEssence(), castMageSpellWithConcentration(), useBardicInspirationAndFlourish(), calculateSpellManaCost(), studyExternalSpellForMage()

### Community 34 - "Neutral Spanish i18n"
Cohesion: 0.40
Nodes (5): formatInventoryItemDisplayName(), getDamageTypeLabel(), getItemMaterialLabel(), getItemRarityLabel(), getItemTemplateName()

### Community 35 - "Dual Class Resources & Mechanics"
Cohesion: 0.50
Nodes (4): healActor(), performActorRest(), retrainActorWeaponMasteryOnLongRest(), recoverDualResourcesOnRest()

## Knowledge Gaps
- **5 isolated node(s):** `@biomejs/biome`, `@types/node`, `tsx`, `typescript`, `./tsconfig.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 292 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Ironman Save & Cemetery` to `Physical, Mental & Disease States`, `136 Spells, Exclusives & Mage Study`, `Neutral Spanish i18n`, `136 Spells, Exclusives & Mage Study`, `Core Deterministic PRNG`, `Transactional Command Bus`, `14 Classes & Progression`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `registerActorCommands()` (e.g. with `.register()` and `.registerTimeHook()`) actually correct?**
  _`registerActorCommands()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **What connects `@biomejs/biome`, `@types/node`, `tsx` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Physical, Mental & Disease States` be split into smaller, more focused modules?**
  _Cohesion score 0.07955596669750231 - nodes in this community are weakly interconnected._
- **Why does `CommandRejectedError` connect `Dual Class Resources & Mechanics` to `136 Spells, Exclusives & Mage Study`, `136 Spells, Exclusives & Mage Study`, `Dual Class Resources & Mechanics`, `136 Spells, Exclusives & Mage Study`, `3-Band Positioning & Masteries`, `Core Deterministic PRNG`, `Physical, Mental & Disease States`, `136 Spells, Exclusives & Mage Study`, `87 Item Chassis & AC`, `Dual Class Resources & Mechanics`, `Unified World Clock`, `Transactional Command Bus`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `Ironman Save & Cemetery` be split into smaller, more focused modules?**
  _Cohesion score 0.08405797101449275 - nodes in this community are weakly interconnected._
- **Why does `RngCursor` connect `Core Deterministic PRNG` to `Physical, Mental & Disease States`, `136 Spells, Exclusives & Mage Study`, `136 Spells, Exclusives & Mage Study`, `136 Spells, Exclusives & Mage Study`, `3-Band Positioning & Masteries`, `Physical, Mental & Disease States`, `5-Tier Equipment Evolution`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._