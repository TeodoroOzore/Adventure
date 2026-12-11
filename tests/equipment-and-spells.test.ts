import { describe, expect, it } from 'vitest';
import { COMBAT_POSITIONS } from '../src/core/contracts/abilities-and-skills.js';
import { CLASS_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import {
  ARMOR_WEIGHT_CLASSES,
  EQUIPMENT_SLOTS,
  ITEM_CATEGORIES,
  ITEM_MATERIAL_IDS,
  ITEM_RARITY_TIERS,
  MAX_ATTUNED_ITEMS,
  WEAPON_CATEGORIES,
  WEAPON_PROPERTIES,
} from '../src/core/contracts/combat-and-items.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../src/core/time/world-clock.js';
import { getCombatPositionLabel } from '../src/i18n/character-labels.js';
import {
  formatInventoryItemDisplayName,
  getArmorWeightClassLabel,
  getEquipmentSlotLabel,
  getItemCategoryLabel,
  getItemMaterialLabel,
  getItemRarityLabel,
  getItemTemplateName,
  getLegendaryLoreText,
  getSpellAcquisitionModeLabel,
  getSpellAreaPatternLabel,
  getSpellCastingTimeLabel,
  getSpellName,
  getSpellRangeModeLabel,
  getSpellSummary,
  getSpellTraditionLabel,
  getSpellVariantName,
  getWeaponCategoryLabel,
  getWeaponPropertyLabel,
} from '../src/i18n/items-and-spells-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import {
  assignActorWeaponMasteries,
  attuneActorToItem,
  hasActorMasteredWeapon,
  moveActorCombatPosition,
} from '../src/rules/actor/actor-masteries-and-positioning.js';
import {
  awardActorExperience,
  performActorRest,
} from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { getClassDefinition } from '../src/rules/classes/class-registry.js';
import { evaluateWeaponAttackPositioning } from '../src/rules/damage-and-weapons/combat-positioning.js';
import {
  isWeaponProficientForClass,
  resolveWeaponMasteryEffect,
} from '../src/rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import {
  EPIC_NAME_KEYS,
  LEGENDARY_NAMING_CATALOG,
  generateEvolvedEquipment,
} from '../src/rules/equipment-evolution/equipment-generator.js';
import { canEquipInSlot } from '../src/rules/inventory/equipment-slots.js';
import {
  BASE_ITEM_TEMPLATES,
  instantiateItemTemplate,
} from '../src/rules/inventory/item-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';
import { studyExternalSpellForMage } from '../src/rules/spells/mage-external-study.js';
import { resolveActorSpellCast } from '../src/rules/spells/spell-casting.js';
import {
  SPELL_CATALOG,
  SPELL_VARIANTS,
  evaluateSpellPositioning,
  getSpellDefinition,
  listSpellsForClass,
} from '../src/rules/spells/spell-catalog.js';
import {
  canActorLearnSpell,
  learnSpellForActor,
  unlockRewardSpellForActor,
} from '../src/rules/spells/spell-learning.js';
import {
  SPELL_AREA_PATTERNS,
  SPELL_CASTING_TIMES,
  SPELL_RANGE_MODES,
} from '../src/rules/spells/spell-types.js';
import {
  SPELLCASTING_CLASS_IDS,
  SPELL_ACQUISITION_MODES,
  SPELL_TRADITIONS,
} from '../src/rules/spells/spell-types.js';

describe('3-Band Positioning, Family Weapon Masteries, 87 Item Chassis, Attunement, and 136 Spells', () => {
  const stdMartialAttrs = { STR: 15, DEX: 14, CON: 13, INT: 10, WIS: 12, CHA: 8 } as const;
  const stdCasterAttrs = { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 } as const;

  it('defines all 121 base item chassis and 3-band/spell labels with 100% neutral Spanish coverage', () => {
    const allTemplates = Object.entries(BASE_ITEM_TEMPLATES);
    expect(allTemplates.length).toBe(121);

    expect(allTemplates.filter(([, t]) => t.category === 'WEAPON').length).toBe(27);
    expect(allTemplates.filter(([, t]) => t.category === 'FOCUS').length).toBe(10);
    expect(allTemplates.filter(([, t]) => t.category === 'ARMOR').length).toBe(17);
    expect(allTemplates.filter(([, t]) => t.category === 'SHIELD').length).toBe(3);
    expect(allTemplates.filter(([, t]) => t.category === 'TOOL').length).toBe(13);
    expect(allTemplates.filter(([, t]) => t.category === 'CONSUMABLE').length).toBe(30);

    for (const [tplId, tpl] of allTemplates) {
      const esName = getItemTemplateName(tpl.nameKey, 'es');
      expect(esName, `Missing Spanish translation for ${tplId}`).not.toBe(tpl.nameKey);
    }

    for (const pos of COMBAT_POSITIONS) {
      expect(getCombatPositionLabel(pos, 'es').length).toBeGreaterThan(3);
    }
    for (const ct of SPELL_CASTING_TIMES) {
      expect(getSpellCastingTimeLabel(ct, 'es').length).toBeGreaterThan(3);
    }
    for (const rm of SPELL_RANGE_MODES) {
      expect(getSpellRangeModeLabel(rm, 'es').length).toBeGreaterThan(3);
    }
    for (const ap of SPELL_AREA_PATTERNS) {
      expect(getSpellAreaPatternLabel(ap, 'es').length).toBeGreaterThan(3);
    }
    for (const cat of ITEM_CATEGORIES) {
      expect(getItemCategoryLabel(cat, 'es').length).toBeGreaterThan(2);
    }
    for (const slot of EQUIPMENT_SLOTS) {
      expect(getEquipmentSlotLabel(slot, 'es').length).toBeGreaterThan(2);
    }
    for (const weight of ARMOR_WEIGHT_CLASSES) {
      expect(getArmorWeightClassLabel(weight, 'es').length).toBeGreaterThan(2);
    }
    for (const wCat of WEAPON_CATEGORIES) {
      expect(getWeaponCategoryLabel(wCat, 'es').length).toBeGreaterThan(2);
    }
    for (const prop of WEAPON_PROPERTIES) {
      expect(getWeaponPropertyLabel(prop, 'es').length).toBeGreaterThan(2);
    }
    for (const tier of ITEM_RARITY_TIERS) {
      expect(getItemRarityLabel(tier, 'es').length).toBeGreaterThan(2);
    }
    for (const mat of ITEM_MATERIAL_IDS) {
      expect(getItemMaterialLabel(mat, 'es').length).toBeGreaterThan(2);
    }
    for (const epicKey of EPIC_NAME_KEYS) {
      const sampleEpic = {
        ...instantiateItemTemplate('LONGSWORD', 'ep_1'),
        rarityTier: 'EPIC' as const,
        customProperNameKey: epicKey,
      };
      expect(formatInventoryItemDisplayName(sampleEpic, 'es')).not.toContain('epic_name.');
    }
    for (const legend of LEGENDARY_NAMING_CATALOG) {
      expect(getLegendaryLoreText(legend.loreKey, 'es')).not.toBe(legend.loreKey);
    }
  });

  it('evaluates 3-band weapon positioning (MELEE / NEAR / FAR), melee ranged disadvantage, PUSH, and SLOW', () => {
    const longsword = instantiateItemTemplate('LONGSWORD', 'w_ls');
    const halberd = instantiateItemTemplate('HALBERD', 'w_hb');
    const javelin = instantiateItemTemplate('JAVELIN', 'w_jav');
    const pistol = instantiateItemTemplate('PISTOL', 'w_pis');
    const musket = instantiateItemTemplate('MUSKET', 'w_mus');
    const quarterstaff = instantiateItemTemplate('QUARTERSTAFF', 'w_staff');
    const arcaneOrb = instantiateItemTemplate('ARCANE_ORB', 'f_orb');

    expect(canEquipInSlot(musket, 'offHand')).toBe(false);

    for (const classId of CLASS_IDS) {
      const rule = getClassDefinition(classId).weaponProficiencyRule;
      const isManaCaster = (SPELLCASTING_CLASS_IDS as readonly string[]).includes(classId);
      expect(isWeaponProficientForClass(quarterstaff, rule)).toBe(true);
      expect(isWeaponProficientForClass(arcaneOrb, rule)).toBe(isManaCaster);
    }

    // Standard melee reaches only MELEE
    expect(
      evaluateWeaponAttackPositioning({
        weapon: longsword,
        attackerPosition: 'MELEE',
        targetPosition: 'MELEE',
      }).inRange,
    ).toBe(true);
    expect(
      evaluateWeaponAttackPositioning({
        weapon: longsword,
        attackerPosition: 'MELEE',
        targetPosition: 'NEAR',
      }).inRange,
    ).toBe(false);

    // REACH (Halberd) and THROWN (Javelin) reach NEAR without melee disadvantage
    const halberdNear = evaluateWeaponAttackPositioning({
      weapon: halberd,
      attackerPosition: 'MELEE',
      targetPosition: 'NEAR',
    });
    expect(halberdNear.inRange).toBe(true);
    expect(halberdNear.avoidsEngagementOnRetreat).toBe(true);
    expect(halberdNear.canInterceptAdvanceToMelee).toBe(true);
    expect(
      evaluateWeaponAttackPositioning({
        weapon: javelin,
        attackerPosition: 'MELEE',
        targetPosition: 'NEAR',
      }).inRange,
    ).toBe(true);

    // Pistol reaches NEAR cleanly, cannot reach FAR, and suffers Disadvantage in MELEE
    expect(
      evaluateWeaponAttackPositioning({
        weapon: pistol,
        attackerPosition: 'MELEE',
        targetPosition: 'MELEE',
      }).incursMeleeDisadvantage,
    ).toBe(true);
    expect(
      evaluateWeaponAttackPositioning({
        weapon: pistol,
        attackerPosition: 'MELEE',
        targetPosition: 'NEAR',
      }),
    ).toMatchObject({ inRange: true, incursMeleeDisadvantage: false });
    expect(
      evaluateWeaponAttackPositioning({
        weapon: pistol,
        attackerPosition: 'MELEE',
        targetPosition: 'FAR',
      }).inRange,
    ).toBe(false);

    // Musket / Longbow reaches FAR cleanly, and suffers Disadvantage in MELEE
    expect(
      evaluateWeaponAttackPositioning({
        weapon: musket,
        attackerPosition: 'NEAR',
        targetPosition: 'FAR',
      }),
    ).toMatchObject({ inRange: true, incursMeleeDisadvantage: false });
    expect(
      evaluateWeaponAttackPositioning({
        weapon: musket,
        attackerPosition: 'MELEE',
        targetPosition: 'MELEE',
      }).incursMeleeDisadvantage,
    ).toBe(true);

    // PUSH shifts target 1 band back (MELEE -> NEAR -> FAR); SLOW locks band movement!
    const warhammer = instantiateItemTemplate('WARHAMMER', 'wh_1');
    const pushFromMelee = resolveWeaponMasteryEffect({
      weapon: warhammer,
      attackOutcome: 'SUCCESS',
      attackAbilityModifier: 3,
      proficiencyBonus: 2,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
      targetPosition: 'MELEE',
    });
    expect(pushFromMelee.pushedTargetBack).toBe(true);
    expect(pushFromMelee.nextTargetPosition).toBe('NEAR');

    const slowHit = resolveWeaponMasteryEffect({
      weapon: musket,
      attackOutcome: 'SUCCESS',
      attackAbilityModifier: 3,
      proficiencyBonus: 2,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
      attackerPosition: 'NEAR',
      targetPosition: 'FAR',
    });
    expect(slowHit.locksTargetBandMovement).toBe(true);

    // Actor locked by SLOW cannot advance 1 band normally without spending full main action or teleporting
    let foe = createActor({
      id: 'foe_slowed',
      name: 'Bandit',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      combatPosition: 'FAR',
      baseAttributes: stdMartialAttrs,
      attributeMethod: 'STANDARD_ARRAY',
    });
    foe = {
      ...foe,
      activeClassStates: { ...foe.activeClassStates, slowedPositionLock: true },
    };
    expect(() => moveActorCombatPosition(foe, 'NEAR')).toThrow(/locked_by_slow/);
    foe = moveActorCombatPosition(foe, 'NEAR', { spendFullMainActionWhenSlowed: true });
    expect(foe.combatPosition).toBe('NEAR');
  });

  it('enforces explicit Weapon Mastery choice for players (auto-fill only for NPCs), family inheritance across all 5 tiers, level-up additions, and Long Rest retraining', () => {
    // Protagonist starts with 0 auto-filled masteries if none chosen, whereas NPC auto-fills defaults!
    let playerWarrior = createActor({
      id: 'pw_1',
      name: 'Derek',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      baseAttributes: stdMartialAttrs,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const npcWarrior = createActor({
      id: 'nw_1',
      name: 'Guardia',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      baseAttributes: stdMartialAttrs,
      attributeMethod: 'STANDARD_ARRAY',
    });

    expect(playerWarrior.weaponMasteries).toEqual([]);
    expect(npcWarrior.weaponMasteries.length).toBe(3);

    // Proficiency alone NEVER grants mastery: playerWarrior is proficient with DAGGER and LONGSWORD,
    // but until choosing 'DAGGER', neither weapon triggers mastery!
    const baseDagger = instantiateItemTemplate('DAGGER', 'dg_base');
    const baseLongsword = instantiateItemTemplate('LONGSWORD', 'ls_base');
    expect(
      isWeaponProficientForClass(baseDagger, getClassDefinition('WARRIOR').weaponProficiencyRule),
    ).toBe(true);
    expect(hasActorMasteredWeapon(playerWarrior, baseDagger)).toBe(false);

    // Selecting 'DAGGER' family applies mastery to ALL daggers from BASE to LEGENDARY, but NOT LONGSWORD!
    playerWarrior = assignActorWeaponMasteries(playerWarrior, ['DAGGER', 'WARHAMMER']);
    const rng = new RngCursor(createRngState('familia-dagas-55', 'loot'));
    const magicDagger = generateEvolvedEquipment({
      templateId: 'DAGGER',
      instanceId: 'dg_magic',
      targetTier: 'MAGIC',
      rng,
    });
    const legendaryDagger = generateEvolvedEquipment({
      templateId: 'DAGGER',
      instanceId: 'dg_legend',
      targetTier: 'LEGENDARY',
      rng,
    });

    expect(hasActorMasteredWeapon(playerWarrior, baseDagger)).toBe(true);
    expect(hasActorMasteredWeapon(playerWarrior, magicDagger)).toBe(true);
    expect(hasActorMasteredWeapon(playerWarrior, legendaryDagger)).toBe(true);
    expect(hasActorMasteredWeapon(playerWarrior, baseLongsword)).toBe(false);

    // Leveling Warrior from Lv 1 -> Lv 4 unlocks 4th mastery slot without silent auto-fill,
    // allowing explicit addition of 'HALBERD' and 'LONGBOW'
    playerWarrior = awardActorExperience(playerWarrior, 3_000, {
      4: {
        abilityIncreases: { STR: 2 },
        addedWeaponMasteries: ['HALBERD', 'LONGBOW'],
      },
    }).actor;
    expect(playerWarrior.level).toBe(4);
    expect(playerWarrior.weaponMasteries).toEqual(['DAGGER', 'WARHAMMER', 'HALBERD', 'LONGBOW']);

    // Retraining 1 mastery is rejected on SHORT_REST, but succeeds on LONG_REST!
    expect(() =>
      performActorRest(playerWarrior, 'SHORT_REST', {
        retrainWeaponMastery: { replaceTemplateId: 'DAGGER', withTemplateId: 'GREATSWORD' },
      }),
    ).toThrow(/retrain_requires_long_rest/);

    playerWarrior = performActorRest(playerWarrior, 'LONG_REST', {
      retrainWeaponMastery: { replaceTemplateId: 'DAGGER', withTemplateId: 'GREATSWORD' },
    });
    expect(playerWarrior.weaponMasteries).toEqual([
      'GREATSWORD',
      'WARHAMMER',
      'HALBERD',
      'LONGBOW',
    ]);
  });

  it('gates Epic and Legendary bonuses behind 1-hour Attunement (max 3) and prevents duplicate Legendaries', () => {
    const rng = new RngCursor(createRngState('sintonizacion-99', 'loot'));
    const epicCloak = generateEvolvedEquipment({
      templateId: 'SHADOW_MANTLE',
      instanceId: 'ep_cloak',
      targetTier: 'EPIC',
      rng,
    });
    const epicRing1 = generateEvolvedEquipment({
      templateId: 'SIGNET_RING',
      instanceId: 'ep_ring1',
      targetTier: 'EPIC',
      rng,
    });
    const epicRing2 = generateEvolvedEquipment({
      templateId: 'GEMMED_BAND',
      instanceId: 'ep_ring2',
      targetTier: 'EPIC',
      rng,
    });
    const legendOrb = generateEvolvedEquipment({
      templateId: 'ARCANE_ORB',
      instanceId: 'leg_orb',
      targetTier: 'LEGENDARY',
      rng,
    });

    const worldRegistry = new Set<string>([legendOrb.uniqueWorldKey ?? '']);
    expect(() =>
      generateEvolvedEquipment({
        templateId: 'ARCANE_ORB',
        instanceId: 'dup_orb',
        targetTier: 'LEGENDARY',
        rng: new RngCursor(createRngState('otra', 'loot')),
        existingWorldUniqueKeys: worldRegistry,
        explicitUniqueKey: legendOrb.uniqueWorldKey ?? '',
      }),
    ).toThrow(/already exists in this world seed/);

    const hero = createActor({
      id: 'att_hero',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'MAGE',
      level: 10,
      baseAttributes: stdCasterAttrs,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [epicCloak, epicRing1, epicRing2, legendOrb],
    });

    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({
      seed: 'sintonizacion-99',
      initialProtagonist: hero,
    });
    const mustHero = () => {
      const found = state.actors.att_hero;
      if (found === undefined) {
        throw new Error('Expected att_hero in state');
      }
      return found;
    };

    const baseAc = computeActorSheet(mustHero()).armorClass;
    const baseDc = computeActorSheet(mustHero()).spellSaveDc ?? 0;

    state = dispatchCommand(
      state,
      {
        type: 'EQUIP_ACTOR_ITEM',
        payload: { actorId: 'att_hero', instanceId: 'ep_cloak', slot: 'cloak' },
      },
      registry,
    ).state;
    state = dispatchCommand(
      state,
      {
        type: 'EQUIP_ACTOR_ITEM',
        payload: { actorId: 'att_hero', instanceId: 'leg_orb', slot: 'offHand' },
      },
      registry,
    ).state;

    // Dormant before attunement
    expect(computeActorSheet(mustHero()).armorClass).toBe(baseAc);
    expect(computeActorSheet(mustHero()).spellSaveDc).toBe(baseDc);

    const t0 = state.clock.totalSeconds;
    state = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_cloak' } },
      registry,
    ).state;
    expect(state.clock.totalSeconds - t0).toBe(TIME_SECONDS.ATTUNEMENT);

    state = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'leg_orb' } },
      registry,
    ).state;
    state = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_ring1' } },
      registry,
    ).state;

    expect(mustHero().attunedItemIds.length).toBe(MAX_ATTUNED_ITEMS);
    expect(computeActorSheet(mustHero()).armorClass).toBe(baseAc + 3);
    expect(computeActorSheet(mustHero()).spellSaveDc).toBe(baseDc + 3);
    expect(() => attuneActorToItem(mustHero(), 'ep_ring2')).toThrow(/max_slots_reached/);
  });

  it('validates all 159 spells, Reaction/Defensive spells, 3-band spell positioning, 10 class-exclusive sets, and Mage Plan A + C study', () => {
    const allSpells = Object.values(SPELL_CATALOG);
    expect(allSpells.length).toBe(159);
    expect(Object.values(SPELL_VARIANTS).length).toBe(19);

    const reactionSpells = allSpells.filter((s) => s.castingTime === 'REACTION');
    const defensiveSpells = allSpells.filter((s) => s.isDefensiveWard);
    expect(reactionSpells.length).toBeGreaterThanOrEqual(11);
    expect(defensiveSpells.length).toBeGreaterThanOrEqual(30);

    for (const sp of allSpells) {
      expect(getSpellName(sp.nameKey, 'es'), `Missing name for ${sp.id}`).not.toBe(sp.nameKey);
      expect(getSpellSummary(sp.summaryKey, 'es'), `Missing summary for ${sp.id}`).not.toBe(
        sp.summaryKey,
      );
      if (sp.rank === 5) {
        expect(sp.acquisitionMode).toBe('QUEST_OR_FACTION_REWARD');
      }
      if (sp.castingTime === 'REACTION') {
        expect(sp.reactionTrigger).not.toBeNull();
      }
    }

    for (const trad of SPELL_TRADITIONS) {
      expect(getSpellTraditionLabel(trad, 'es').length).toBeGreaterThan(3);
    }
    for (const mode of SPELL_ACQUISITION_MODES) {
      expect(getSpellAcquisitionModeLabel(mode, 'es').length).toBeGreaterThan(5);
    }
    for (const variant of Object.values(SPELL_VARIANTS)) {
      expect(getSpellVariantName(variant.nameKey, 'es')).not.toBe(variant.nameKey);
    }

    // Every single one of the 10 Mana classes has its own Exclusive Spell Set (>= 4 spells)!
    for (const casterClass of SPELLCASTING_CLASS_IDS) {
      const exclusives = listSpellsForClass(casterClass, { exclusiveOnly: true });
      expect(
        exclusives.length,
        `${casterClass} should have at least 4 exclusive spells`,
      ).toBeGreaterThanOrEqual(4);
    }

    // 3-Band Spell Positioning: ranged cantrips suffer Disadvantage in MELEE, whereas ALL_BANDS spells do NOT!
    const fireBolt = getSpellDefinition('FIRE_BOLT');
    const overloadBurst = getSpellDefinition('PRIMORDIAL_OVERLOAD_BURST');
    expect(
      evaluateSpellPositioning({
        spell: fireBolt,
        casterPosition: 'MELEE',
        targetPosition: 'MELEE',
      }).incursMeleeDisadvantage,
    ).toBe(true);
    expect(
      evaluateSpellPositioning({
        spell: fireBolt,
        casterPosition: 'NEAR',
        targetPosition: 'FAR',
      }).incursMeleeDisadvantage,
    ).toBe(false);
    expect(
      evaluateSpellPositioning({
        spell: overloadBurst,
        casterPosition: 'MELEE',
        targetPosition: 'MELEE',
      }).incursMeleeDisadvantage,
    ).toBe(false);

    // Movement spells (MIST_STEP = 1 band, RIFT_STEP = 2 bands) move freely across positions even if slowed!
    let mage = createActor({
      id: 'mage_study',
      name: 'Maren',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 20,
      combatPosition: 'MELEE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      skillExpertise: ['ARCANA'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    mage = {
      ...mage,
      activeClassStates: { ...mage.activeClassStates, slowedPositionLock: true },
    };
    mage = learnSpellForActor(mage, 'MIST_STEP');
    mage = learnSpellForActor(mage, 'RIFT_STEP');
    mage = learnSpellForActor(mage, 'FIRE_BOLT');
    mage = learnSpellForActor(mage, 'ARCANE_DARTS');

    // MIST_STEP moves 1 band (MELEE -> NEAR), rejects 2 bands (MELEE -> FAR); RIFT_STEP moves 2 bands (NEAR -> FAR or MELEE -> FAR)!
    expect(() => resolveActorSpellCast(mage, 'MIST_STEP', { repositionToBand: 'FAR' })).toThrow(
      /reposition_exceeds_range/,
    );
    mage = resolveActorSpellCast(mage, 'MIST_STEP', { repositionToBand: 'NEAR' }).actor;
    expect(mage.combatPosition).toBe('NEAR');
    expect(mage.activeClassStates.slowedPositionLock).toBe(false);
    mage = resolveActorSpellCast(mage, 'RIFT_STEP', { repositionToBand: 'MELEE' }).actor;
    mage = resolveActorSpellCast(mage, 'RIFT_STEP', { repositionToBand: 'FAR' }).actor;
    expect(mage.combatPosition).toBe('FAR');

    // Exclusive spells cannot be learned on level-up even by Bard Magical Secrets or Mage normal learning
    expect(canActorLearnSpell(mage, 'SANCTUARY_AUSTERE_WARD')).toBe(false); // Priest exclusive
    expect(canActorLearnSpell(mage, 'CUTTING_MOCKERY')).toBe(false); // Bard exclusive
    expect(canActorLearnSpell(mage, 'SUMMON_PACK_SENTINEL')).toBe(false); // Summoner exclusive

    const bard14 = createActor({
      id: 'b_14',
      name: 'Julian',
      raceId: 'HUMAN',
      classId: 'BARD',
      level: 14,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(canActorLearnSpell(bard14, 'CONFLAGRATION_ORB')).toBe(true); // Shared Mage/Sorcerer spell -> allowed via Magical Secrets
    expect(canActorLearnSpell(bard14, 'SANCTUARY_AUSTERE_WARD')).toBe(false); // Priest exclusive -> blocked for Bard!

    // Plan A + Plan C: ONLY MAGE can study external/exclusive spells from scrolls/codices!
    expect(() =>
      studyExternalSpellForMage(
        new RngCursor(createRngState('estudio-1', 'dice')),
        bard14,
        'SANCTUARY_AUSTERE_WARD',
      ),
    ).toThrow(/external_study_only_mage/);

    const studyRng = new RngCursor(createRngState('grimorio-erudito-1', 'dice'));
    for (const extSpellId of [
      'CUTTING_MOCKERY',
      'SANCTUARY_AUSTERE_WARD',
      'SUMMON_PACK_SENTINEL',
    ]) {
      let memorized = false;
      while (!memorized) {
        const res = studyExternalSpellForMage(studyRng, mage, extSpellId, {
          hasScrollOrTomeSource: true,
          effectiveIntScore: 20,
        });
        mage = res.actor;
        memorized = res.memorized;
      }
    }

    // Native Rank 0 cantrip (FIRE_BOLT) costs 0 Mana and grants +2 ERUDITION at Lv 11+ (+1 at Lv 1-10);
    // Studied non-Mage Rank 0 cantrip (CUTTING_MOCKERY) costs 1 Mana (+1 surcharge) and grants 0 ERUDITION!
    const erudStart = mage.classResources.secondary.current;
    const nativeCantrip = resolveActorSpellCast(mage, 'FIRE_BOLT');
    expect(nativeCantrip.manaSpent).toBe(0);
    expect(nativeCantrip.actor.classResources.secondary.current).toBe(erudStart + 2);
    mage = nativeCantrip.actor;

    const erudBeforeCross = mage.classResources.secondary.current;
    const crossCantrip = resolveActorSpellCast(mage, 'CUTTING_MOCKERY');
    expect(crossCantrip.isCrossClassMageCast).toBe(true);
    expect(crossCantrip.manaSpent).toBe(1);
    expect(crossCantrip.actor.classResources.secondary.current).toBe(erudBeforeCross); // +0 Erudition!
    mage = crossCantrip.actor;

    // Native Rank I spell (ARCANE_DARTS, base 3 Mana) at Lv 20 NEVER costs 0 Mana passively (costs 2 Mana via Lv 18 Grimoire Mastery),
    // and reaches 0 Mana ONLY when spending 1 ERUDITION!
    const nativeR1Passive = resolveActorSpellCast(mage, 'ARCANE_DARTS');
    expect(nativeR1Passive.manaSpent).toBe(2);
    mage = nativeR1Passive.actor;

    const nativeR1WithErudition = resolveActorSpellCast(mage, 'ARCANE_DARTS', {
      spendMageEruditionForManaDiscount: 1,
    });
    expect(nativeR1WithErudition.manaSpent).toBe(0);
    mage = nativeR1WithErudition.actor;

    // Studied Rank I Priest spell (SANCTUARY_AUSTERE_WARD) costs 3 + 1 = 4 Mana and rejects Erudition spend!
    expect(() =>
      resolveActorSpellCast(mage, 'SANCTUARY_AUSTERE_WARD', {
        spendMageEruditionForDcBoost: 1,
      }),
    ).toThrow(/erudition_requires_native_spell/);

    const crossR1 = resolveActorSpellCast(mage, 'SANCTUARY_AUSTERE_WARD');
    expect(crossR1.manaSpent).toBe(4); // Base 3 + 1 cross-class surcharge

    // Studied Summoner Bond spell (SUMMON_PACK_SENTINEL, Rank II, bond 2) costs 6 + 1 = 7 Mana AND reserves 2 * 5 = 10 max Mana!
    const crossSummon = resolveActorSpellCast(mage, 'SUMMON_PACK_SENTINEL');
    expect(crossSummon.manaSpent).toBe(7);
    expect(crossSummon.manaReservedForSummon).toBe(10);
    expect(crossSummon.actor.classResources.primary.reserved).toBe(10);

    // Rank V spells remain strictly gated behind QUEST_OR_FACTION_REWARD even for Mage external study!
    expect(() =>
      studyExternalSpellForMage(studyRng, mage, 'PILLAR_OF_ASHEN_JUDGMENT', {
        hasScrollOrTomeSource: true,
      }),
    ).toThrow(/quest_or_faction_unlock_required/);
    mage = unlockRewardSpellForActor(mage, 'ARCANE_SINGULARITY');
    expect(canActorLearnSpell(mage, 'ARCANE_SINGULARITY')).toBe(true);
  });
});
