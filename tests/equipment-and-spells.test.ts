import { describe, expect, it } from 'vitest';
import {
  ARMOR_WEIGHT_CLASSES,
  CLASS_IDS,
  EQUIPMENT_SLOTS,
  ITEM_CATEGORIES,
  ITEM_MATERIAL_IDS,
  ITEM_RARITY_TIERS,
  MAX_ATTUNED_ITEMS,
  RngCursor,
  TIME_SECONDS,
  WEAPON_CATEGORIES,
  WEAPON_PROPERTIES,
  createInitialGameState,
  createRngState,
  dispatchCommand,
} from '../src/core/index.js';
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
  getSpellName,
  getSpellSummary,
  getSpellTraditionLabel,
  getSpellVariantName,
  getWeaponCategoryLabel,
  getWeaponPropertyLabel,
} from '../src/i18n/index.js';
import {
  BASE_ITEM_TEMPLATES,
  EPIC_NAME_KEYS,
  LEGENDARY_NAMING_CATALOG,
  SPELLCASTING_CLASS_IDS,
  SPELL_ACQUISITION_MODES,
  SPELL_CATALOG,
  SPELL_TRADITIONS,
  SPELL_VARIANTS,
  attuneActorToItem,
  canActorLearnSpell,
  canEquipInSlot,
  computeActorSheet,
  createActor,
  createRulesCommandRegistry,
  generateEvolvedEquipment,
  getClassDefinition,
  instantiateItemTemplate,
  isWeaponProficientForClass,
  learnSpellForActor,
  listSpellsForClass,
  resolveActorSpellCast,
  unlockRewardSpellForActor,
} from '../src/rules/index.js';

describe('Equipment Chassis (87), 5-Tier Evolution, Attunement (Max 3), and Curated Spells (108)', () => {
  const stdMartialAttrs = { STR: 15, DEX: 14, CON: 13, INT: 10, WIS: 12, CHA: 8 } as const;
  const stdCasterAttrs = { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 } as const;

  it('defines all 87 base item chassis with complete neutral Spanish translations and zero fallback keys', () => {
    const allTemplates = Object.entries(BASE_ITEM_TEMPLATES);
    expect(allTemplates.length).toBe(87);

    const weapons = allTemplates.filter(([, t]) => t.category === 'WEAPON');
    const focuses = allTemplates.filter(([, t]) => t.category === 'FOCUS');
    const armors = allTemplates.filter(([, t]) => t.category === 'ARMOR');
    const shields = allTemplates.filter(([, t]) => t.category === 'SHIELD');
    const tools = allTemplates.filter(([, t]) => t.category === 'TOOL');
    const consumables = allTemplates.filter(([, t]) => t.category === 'CONSUMABLE');

    expect(weapons.length).toBe(27);
    expect(focuses.length).toBe(4);
    expect(armors.length).toBe(16);
    expect(shields.length).toBe(3);
    expect(tools.length).toBe(6);
    expect(consumables.length).toBe(10);

    for (const [tplId, tpl] of allTemplates) {
      const esName = getItemTemplateName(tpl.nameKey, 'es');
      expect(esName, `Missing Spanish translation for ${tplId} (${tpl.nameKey})`).not.toBe(
        tpl.nameKey,
      );
      expect(esName.length).toBeGreaterThan(2);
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

  it('enforces weapon & mystic focus proficiencies across all 14 classes including firearms and polearms/flails', () => {
    const pistol = instantiateItemTemplate('PISTOL', 'w_pistol');
    const musket = instantiateItemTemplate('MUSKET', 'w_musket');
    const flail = instantiateItemTemplate('FLAIL', 'w_flail');
    const morningstar = instantiateItemTemplate('MORNINGSTAR', 'w_mstar');
    const trident = instantiateItemTemplate('TRIDENT', 'w_trident');
    const javelin = instantiateItemTemplate('JAVELIN', 'w_javelin');
    const quarterstaff = instantiateItemTemplate('QUARTERSTAFF', 'w_staff');
    const arcaneOrb = instantiateItemTemplate('ARCANE_ORB', 'f_orb');

    // Two-handed weapons cannot be equipped in offHand, whereas 1H weapons and focuses can
    expect(canEquipInSlot(musket, 'mainHand')).toBe(true);
    expect(canEquipInSlot(musket, 'offHand')).toBe(false);
    expect(canEquipInSlot(arcaneOrb, 'offHand')).toBe(true);
    expect(canEquipInSlot(arcaneOrb, 'mainHand')).toBe(true);

    // Every single class can wield a Quarterstaff
    for (const classId of CLASS_IDS) {
      const rule = getClassDefinition(classId).weaponProficiencyRule;
      expect(
        isWeaponProficientForClass(quarterstaff, rule),
        `${classId} should be proficient with QUARTERSTAFF`,
      ).toBe(true);
    }

    // All 10 Mana classes are proficient with Mystic Focuses; the 4 non-Mana Martials are not
    for (const classId of CLASS_IDS) {
      const def = getClassDefinition(classId);
      const isManaCaster = (SPELLCASTING_CLASS_IDS as readonly string[]).includes(classId);
      expect(isWeaponProficientForClass(arcaneOrb, def.weaponProficiencyRule)).toBe(isManaCaster);
    }

    // Specific new weapons checks
    expect(
      isWeaponProficientForClass(pistol, getClassDefinition('ROGUE').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(musket, getClassDefinition('ROGUE').weaponProficiencyRule),
    ).toBe(false);
    expect(
      isWeaponProficientForClass(pistol, getClassDefinition('BARD').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(musket, getClassDefinition('WARRIOR').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(musket, getClassDefinition('RANGER').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(flail, getClassDefinition('PRIEST').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(morningstar, getClassDefinition('PRIEST').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(trident, getClassDefinition('DRUID').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(trident, getClassDefinition('SHAMAN').weaponProficiencyRule),
    ).toBe(true);
    expect(
      isWeaponProficientForClass(javelin, getClassDefinition('MONK').weaponProficiencyRule),
    ).toBe(true);
  });

  it('deterministically evolves equipment across all 5 tiers and prevents duplicate Legendary world artifacts', () => {
    const rngA = new RngCursor(createRngState('forja-ceniza-77', 'loot'));
    const rngB = new RngCursor(createRngState('forja-ceniza-77', 'loot'));

    const evolvedTiersA = ITEM_RARITY_TIERS.map((tier, idx) =>
      generateEvolvedEquipment({
        templateId: 'LONGSWORD',
        instanceId: `sw_${idx}`,
        targetTier: tier,
        rng: rngA,
      }),
    );
    const evolvedTiersB = ITEM_RARITY_TIERS.map((tier, idx) =>
      generateEvolvedEquipment({
        templateId: 'LONGSWORD',
        instanceId: `sw_${idx}`,
        targetTier: tier,
        rng: rngB,
      }),
    );

    expect(evolvedTiersA).toEqual(evolvedTiersB);

    const [baseItem, advItem, magicItem, epicItem, legendItem] = evolvedTiersA;
    expect(baseItem?.requiresAttunement).toBe(false);
    expect(advItem?.requiresAttunement).toBe(false);
    expect(advItem?.enchantmentBonuses?.attackAndDamageBonus).toBe(1);
    expect(magicItem?.requiresAttunement).toBe(false);
    expect(magicItem?.enchantmentBonuses?.bonusElementalDamageSides).toBe(4);
    expect(epicItem?.requiresAttunement).toBe(true);
    expect(epicItem?.enchantmentBonuses?.attackAndDamageBonus).toBe(2);
    expect(legendItem?.requiresAttunement).toBe(true);
    expect(legendItem?.enchantmentBonuses?.attackAndDamageBonus).toBe(3);
    expect(legendItem?.uniqueWorldKey).toBeTruthy();
    expect(legendItem?.loreHistoryKey).toBeTruthy();

    // Non-equippable consumables cannot be evolved
    expect(() =>
      generateEvolvedEquipment({
        templateId: 'RATIONS',
        instanceId: 'bad_1',
        targetTier: 'MAGIC',
        rng: rngA,
      }),
    ).toThrow(RangeError);

    // Legendary uniqueness per seed: attempting to generate an already-existing uniqueWorldKey throws
    const worldRegistry = new Set<string>([legendItem?.uniqueWorldKey ?? '']);
    expect(() =>
      generateEvolvedEquipment({
        templateId: 'LONGSWORD',
        instanceId: 'dup_legend',
        targetTier: 'LEGENDARY',
        rng: new RngCursor(createRngState('otra-semilla', 'loot')),
        existingWorldUniqueKeys: worldRegistry,
        explicitUniqueKey: legendItem?.uniqueWorldKey ?? '',
      }),
    ).toThrow(/already exists in this world seed/);
  });

  it('gates Epic and Legendary bonuses behind 1-hour Attunement and enforces the strict 3-item cap', () => {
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
    const legendStaff = generateEvolvedEquipment({
      templateId: 'ARCANE_ORB',
      instanceId: 'leg_orb',
      targetTier: 'LEGENDARY',
      rng,
    });

    const hero = createActor({
      id: 'att_hero',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'MAGE',
      level: 10,
      baseAttributes: stdCasterAttrs,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [epicCloak, epicRing1, epicRing2, legendStaff],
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

    // Equip Epic Cloak and Legendary Orb WITHOUT attuning: bonuses must stay dormant!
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

    const unattunedSheet = computeActorSheet(mustHero());
    expect(unattunedSheet.armorClass).toBe(baseAc);
    expect(unattunedSheet.spellSaveDc).toBe(baseDc);

    // Cannot attune while in combat!
    const combatState = dispatchCommand(
      state,
      { type: 'START_COMBAT', payload: {} },
      registry,
    ).state;
    const rejectedInCombat = dispatchCommand(
      combatState,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_cloak' } },
      registry,
    );
    expect(rejectedInCombat.committed).toBe(false);

    // Out of combat: attuning advances world clock by 1 hour (3,600s) and activates bonuses!
    const clockBefore = state.clock.totalSeconds;
    const attuneStep1 = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_cloak' } },
      registry,
    );
    expect(attuneStep1.committed).toBe(true);
    state = attuneStep1.state;
    expect(state.clock.totalSeconds - clockBefore).toBe(TIME_SECONDS.ATTUNEMENT);

    state = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'leg_orb' } },
      registry,
    ).state;

    const attunedSheet = computeActorSheet(mustHero());
    expect(attunedSheet.armorClass).toBe(baseAc + 2 + 1); // +2 Epic Cloak + 1 Legendary Orb
    expect(attunedSheet.spellSaveDc).toBe(baseDc + 3); // +3 Spell DC from Legendary Focus!

    // Attune 3rd item -> reaches MAX_ATTUNED_ITEMS (3)
    state = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_ring1' } },
      registry,
    ).state;
    expect(mustHero().attunedItemIds.length).toBe(MAX_ATTUNED_ITEMS);

    // 4th item must be rejected unless one of the 3 is unattuned first!
    const fourthAttempt = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_ring2' } },
      registry,
    );
    expect(fourthAttempt.committed).toBe(false);
    expect(() => attuneActorToItem(mustHero(), 'ep_ring2')).toThrow(/max_slots_reached/);

    // Unattuning frees the slot (taking 1h) and allows attuning the new ring
    state = dispatchCommand(
      state,
      { type: 'UNATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_ring1' } },
      registry,
    ).state;
    const afterUnattune = dispatchCommand(
      state,
      { type: 'ATTUNE_ACTOR_ITEM', payload: { actorId: 'att_hero', instanceId: 'ep_ring2' } },
      registry,
    );
    expect(afterUnattune.committed).toBe(true);
  });

  it('validates all 108 spells + 18 variants, neutral Spanish i18n, class lists, Bard Magical Secrets, and strict Rank V quest gating', () => {
    const allSpells = Object.values(SPELL_CATALOG);
    expect(allSpells.length).toBe(108);
    expect(Object.values(SPELL_VARIANTS).length).toBe(18);

    const rankCounts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const sp of allSpells) {
      rankCounts[sp.rank] += 1;
      const esName = getSpellName(sp.nameKey, 'es');
      const esSummary = getSpellSummary(sp.summaryKey, 'es');
      expect(esName, `Missing spell name for ${sp.id}`).not.toBe(sp.nameKey);
      expect(esSummary, `Missing spell summary for ${sp.id}`).not.toBe(sp.summaryKey);

      if (sp.rank === 5) {
        expect(sp.acquisitionMode).toBe('QUEST_OR_FACTION_REWARD');
      } else {
        expect(sp.acquisitionMode).toBe('LEVEL_PROGRESSION');
      }
    }
    expect(rankCounts).toEqual({ 0: 18, 1: 22, 2: 20, 3: 20, 4: 14, 5: 14 });

    for (const trad of SPELL_TRADITIONS) {
      expect(getSpellTraditionLabel(trad, 'es').length).toBeGreaterThan(3);
    }
    for (const mode of SPELL_ACQUISITION_MODES) {
      expect(getSpellAcquisitionModeLabel(mode, 'es').length).toBeGreaterThan(5);
    }
    for (const variant of Object.values(SPELL_VARIANTS)) {
      expect(SPELL_CATALOG[variant.baseSpellId]).toBeDefined();
      expect(getSpellVariantName(variant.nameKey, 'es')).not.toBe(variant.nameKey);
    }

    // Every one of the 10 Mana classes has an ample spell list; pure Martials cannot learn spells
    const warrior = createActor({
      id: 'w_nospell',
      name: 'Bram',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 20,
      baseAttributes: stdMartialAttrs,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(canActorLearnSpell(warrior, 'FIRE_BOLT')).toBe(false);

    for (const casterClass of SPELLCASTING_CLASS_IDS) {
      const available = listSpellsForClass(casterClass);
      expect(
        available.length,
        `${casterClass} should have at least 10 spells in catalog`,
      ).toBeGreaterThanOrEqual(10);
    }

    // CRITICAL RULE: Even at Level 20, a Mystic CANNOT learn or cast a Rank V spell until unlocked via Quest/Faction Reward!
    let archmage = createActor({
      id: 'mage_20',
      name: 'Maren',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 20,
      baseAttributes: stdCasterAttrs,
      attributeMethod: 'STANDARD_ARRAY',
    });

    expect(canActorLearnSpell(archmage, 'CONFLAGRATION_ORB')).toBe(true); // Rank III: allowed by level
    expect(canActorLearnSpell(archmage, 'HAILSTORM_CATACLYSM')).toBe(true); // Rank IV: allowed by level
    expect(canActorLearnSpell(archmage, 'CATACLYSM_STARFALL')).toBe(false); // Rank V: BLOCKED without quest unlock!
    expect(() => learnSpellForActor(archmage, 'CATACLYSM_STARFALL')).toThrow(
      /quest_or_faction_unlock_required/,
    );

    // Unlocking the Rank V arcanum via quest/sanctuary reward allows learning and casting it!
    archmage = unlockRewardSpellForActor(archmage, 'CATACLYSM_STARFALL');
    expect(canActorLearnSpell(archmage, 'CATACLYSM_STARFALL')).toBe(true);
    archmage = learnSpellForActor(archmage, 'CATACLYSM_STARFALL');
    archmage = learnSpellForActor(archmage, 'CONFLAGRATION_ORB');
    archmage = learnSpellForActor(archmage, 'DETECT_ARCANA_RITUAL');

    const starfallCast = resolveActorSpellCast(archmage, 'CATACLYSM_STARFALL');
    expect(starfallCast.manaSpent).toBe(22);
    expect(starfallCast.effectiveDamageType).toBe('FIRE');
    expect(starfallCast.effectiveDiceCount).toBe(10);

    // Variant mutation test: Ashen Conflagration mutates FIRE -> NECROTIC & BURNED -> SHAKEN (+1 Mana)
    const variantCast = resolveActorSpellCast(archmage, 'CONFLAGRATION_ORB', {
      variantId: 'ASHEN_CONFLAGRATION',
    });
    expect(variantCast.effectiveDamageType).toBe('NECROTIC');
    expect(variantCast.effectiveInflictsConditionId).toBe('SHAKEN');
    expect(variantCast.manaSpent).toBe(11);

    // 1-hour Ritual casting test via Command Bus (advances 3,600s)
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({
      seed: 'ritual-arcano-12',
      initialProtagonist: archmage,
    });
    const t0 = state.clock.totalSeconds;
    const ritualStep = dispatchCommand(
      state,
      {
        type: 'CAST_ACTOR_SPELL',
        payload: { actorId: 'mage_20', spellId: 'DETECT_ARCANA_RITUAL', asRitual: true },
      },
      registry,
    );
    expect(ritualStep.committed).toBe(true);
    state = ritualStep.state;
    expect(state.clock.totalSeconds - t0).toBe(TIME_SECONDS.RITUAL);

    // Bard Magical Secrets (Lv 10+): can learn up to 2 cross-class spells <= Rank III, never Rank V
    let bard = createActor({
      id: 'bard_14',
      name: 'Dorian',
      raceId: 'HUMAN',
      classId: 'BARD',
      level: 14,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(canActorLearnSpell(bard, 'CONFLAGRATION_ORB')).toBe(true); // Cross-class Rank III #1
    bard = learnSpellForActor(bard, 'CONFLAGRATION_ORB');
    expect(canActorLearnSpell(bard, 'LIGHTNING_LANCE')).toBe(true); // Cross-class Rank III #2
    bard = learnSpellForActor(bard, 'LIGHTNING_LANCE');
    expect(canActorLearnSpell(bard, 'CALL_STORM_TEMPEST')).toBe(false); // 3rd cross-class blocked!
    expect(canActorLearnSpell(bard, 'HYPNOTIC_WEAVE')).toBe(true); // Native Bard spell still allowed!
  });
});
