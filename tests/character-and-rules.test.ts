import { describe, expect, it } from 'vitest';
import {
  CLASS_IDS,
  RACE_CATEGORIES,
  RACE_IDS,
} from '../src/core/contracts/ancestries-and-classes.js';
import { getClassLabel, getRaceCategoryLabel, getRaceLabel } from '../src/i18n/character-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { listRacesByCategory } from '../src/rules/ancestries/ancestry-registry.js';
import { validatePointBuy, validateStandardArray } from '../src/rules/attributes/ability-scores.js';
import { getClassDefinition } from '../src/rules/classes/class-registry.js';
import { computeUnarmoredBaseAc } from '../src/rules/inventory/carry-load-and-armor.js';
import { canEquipInSlot } from '../src/rules/inventory/equipment-slots.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';

describe('Character Creation, Attributes, 14 Races, 14 Classes, CLOTHING Armor, and Load', () => {
  it('validates Standard Array and 27-point Point Buy strictly', () => {
    expect(
      validateStandardArray({ STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 }).valid,
    ).toBe(true);
    expect(
      validateStandardArray({ STR: 15, DEX: 15, CON: 13, INT: 12, WIS: 10, CHA: 8 }).valid,
    ).toBe(false);

    // 15 (9) + 15 (9) + 15 (9) + 8 (0) + 8 (0) + 8 (0) = 27
    const minMaxPointBuy = validatePointBuy({ STR: 15, DEX: 15, CON: 15, INT: 8, WIS: 8, CHA: 8 });
    expect(minMaxPointBuy).toEqual({ valid: true, reasonKey: null, pointsSpent: 27 });

    // Unspent points rejected by default
    expect(validatePointBuy({ STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 }).valid).toBe(
      false,
    );

    // Out-of-bounds score (16 pre-racial) rejected
    expect(validatePointBuy({ STR: 16, DEX: 14, CON: 13, INT: 10, WIS: 10, CHA: 8 }).valid).toBe(
      false,
    );
  });

  it('covers all 4 racial categories (14 races) and all 14 classes with complete neutral Spanish i18n', () => {
    expect(RACE_CATEGORIES).toHaveLength(4);
    expect(listRacesByCategory('HUME').map((r) => r.id)).toEqual([
      'HUMAN',
      'DWARF',
      'GOLIATH',
      'GNOME',
    ]);
    expect(listRacesByCategory('ELF').map((r) => r.id)).toEqual([
      'HIGH_ELF',
      'DARK_ELF',
      'SYLVAN_ELF',
      'OCEANIC_ELF',
    ]);
    expect(listRacesByCategory('ORCUS').map((r) => r.id)).toEqual(['ORC', 'TROLL', 'GOBLIN']);
    expect(listRacesByCategory('FERAL').map((r) => r.id)).toEqual(['SAURIAN', 'RATOSH', 'GALIK']);
    expect(RACE_IDS).toHaveLength(14);
    expect(CLASS_IDS).toHaveLength(14);

    for (const cat of RACE_CATEGORIES) {
      expect(getRaceCategoryLabel(cat, 'es').length).toBeGreaterThan(0);
    }

    const baseStats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;
    for (let i = 0; i < RACE_IDS.length; i += 1) {
      const raceId = RACE_IDS[i];
      const classId = CLASS_IDS[i];
      if (raceId === undefined || classId === undefined) {
        continue;
      }

      expect(getRaceLabel(raceId, 'es').length).toBeGreaterThan(0);
      expect(getClassLabel(classId, 'es').length).toBeGreaterThan(0);

      const actor = createActor({
        id: `hero_${i}`,
        name: `TestHero_${i}`,
        raceId,
        classId,
        baseAttributes: baseStats,
        attributeMethod: 'STANDARD_ARRAY',
      });
      const sheet = computeActorSheet(actor);
      expect(sheet.maxHp).toBeGreaterThanOrEqual(6);
      expect(sheet.armorClass).toBeGreaterThanOrEqual(10);
    }
  });

  it('differentiates racial & class mechanics (Goliath load, Saurian scales, Monk/Barbarian AC, Summoner, Ratosh)', () => {
    const stats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

    const goliathBarb = createActor({
      id: 'goliath_1',
      name: 'Kaelen',
      raceId: 'GOLIATH',
      classId: 'BARBARIAN',
      baseAttributes: stats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const goliathSheet = computeActorSheet(goliathBarb);
    expect(goliathSheet.maxCarryLoad).toBe(29);
    expect(goliathSheet.armorClass).toBe(14);
    expect(goliathSheet.maxHp).toBe(12 + 2 + 1);

    const saurianSummoner = createActor({
      id: 'saurian_1',
      name: 'Vaelen',
      raceId: 'SAURIAN',
      classId: 'SUMMONER',
      baseAttributes: stats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const saurianSheet = computeActorSheet(saurianSummoner);
    expect(saurianSheet.armorClass).toBe(15);
    expect(saurianSheet.maxActiveSummons).toBe(1);

    const ratoshShaman = createActor({
      id: 'ratosh_1',
      name: 'Soren',
      raceId: 'RATOSH',
      classId: 'SHAMAN',
      baseAttributes: stats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const ratoshSheet = computeActorSheet(ratoshShaman);
    expect(ratoshSheet.diseaseSaveBonus).toBe(3);
    expect(ratoshSheet.supportsTranceRest).toBe(true);
  });

  it('uses unarmored mechanics for CLOTHING, marks CLOTHING preferred for magic classes, and penalizes non-proficient armor', () => {
    // Pure arcane casters and monks have CLOTHING as preferred armor class
    for (const casterClass of ['MAGE', 'SORCERER', 'SUMMONER', 'MONK'] as const) {
      const def = getClassDefinition(casterClass);
      expect(def.preferredArmorClass).toBe('CLOTHING');
      expect(def.armorProficiencies).toEqual(['CLOTHING']);
    }

    // Monk wearing WARDED_ROBES (+1 CLOTHING) preserves MONK_DEX_WIS (10 + DEX 2 + WIS 2 + 1 = 15)
    const monkStats = { STR: 10, DEX: 15, CON: 13, INT: 8, WIS: 14, CHA: 12 } as const;
    const plainRobes = instantiateItemTemplate('CLOTH_ROBES', 'robes_0');
    const wardedRobes = instantiateItemTemplate('WARDED_ROBES', 'robes_1');
    const heavyArmor = instantiateItemTemplate('CHAINMAIL', 'plate_1');
    const signetRing = instantiateItemTemplate('SIGNET_RING', 'ring_a');

    expect(canEquipInSlot(signetRing, 'ring1')).toBe(true);
    expect(canEquipInSlot(signetRing, 'ring2')).toBe(true);

    const monk = createActor({
      id: 'monk_1',
      name: 'Rowan',
      raceId: 'SYLVAN_ELF', // DEX +2 -> 17 (+3), WIS +1 -> 15 (+2) => Unarmored base = 15
      classId: 'MONK',
      baseAttributes: monkStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [plainRobes, wardedRobes],
    });

    const unarmoredBase = computeUnarmoredBaseAc(
      computeActorSheet(monk).effectiveAttributes,
      'MONK_DEX_WIS',
      null,
    );
    expect(unarmoredBase).toBe(15);

    const monkInPlainRobes = computeActorSheet({
      ...monk,
      equipment: { ...monk.equipment, armor: 'robes_0' },
    });
    expect(monkInPlainRobes.armorClass).toBe(15);
    expect(monkInPlainRobes.isWearingNonProficientArmor).toBe(false);

    const monkInWardedRobes = computeActorSheet({
      ...monk,
      equipment: { ...monk.equipment, armor: 'robes_1' },
    });
    expect(monkInWardedRobes.armorClass).toBe(16);
    expect(monkInWardedRobes.isWearingNonProficientArmor).toBe(false);

    // High Elf Mage equipping CHAINMAIL triggers NON_PROFICIENT_ARMOR penalties and blocks spellcasting
    const mage = createActor({
      id: 'mage_1',
      name: 'Helena',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      baseAttributes: { STR: 12, DEX: 14, CON: 13, INT: 15, WIS: 10, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [heavyArmor],
    });

    const armoredMageSheet = computeActorSheet({
      ...mage,
      equipment: { ...mage.equipment, armor: 'plate_1' },
    });
    expect(armoredMageSheet.isWearingNonProficientArmor).toBe(true);
    expect(armoredMageSheet.disadvantageOnChecks).toBe(true);
    expect(armoredMageSheet.disadvantageOnAttacks).toBe(true);
    expect(armoredMageSheet.disadvantageOnSaves).toBe(true);
    expect(armoredMageSheet.blockedActionTags).toContain('CAST_SPELL');
    expect(armoredMageSheet.blockedActionTags).toContain('RITUAL_CASTING');
  });

  it('computes integer Load batches and triggers ENCUMBERED automatically when overloaded', () => {
    const gnomeMage = createActor({
      id: 'gnome_1',
      name: 'Miriam',
      raceId: 'GNOME',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [
        instantiateItemTemplate('RATIONS', 'rat_1', 6),
        instantiateItemTemplate('CHAINMAIL', 'heavy_1', 1),
        instantiateItemTemplate('FULL_PLATE', 'heavy_2', 1),
      ],
    });

    const atLimitSheet = computeActorSheet(gnomeMage);
    expect(atLimitSheet.totalLoad).toBe(13);
    expect(atLimitSheet.maxCarryLoad).toBe(13);
    expect(atLimitSheet.isOverloaded).toBe(false);

    const overloadedActor = {
      ...gnomeMage,
      inventory: [...gnomeMage.inventory, instantiateItemTemplate('LONGSWORD', 'sw_1', 1)],
    };
    const overloadedSheet = computeActorSheet(overloadedActor);
    expect(overloadedSheet.totalLoad).toBe(15);
    expect(overloadedSheet.isOverloaded).toBe(true);
    expect(overloadedSheet.disadvantageOnChecks).toBe(true);
    expect(overloadedSheet.checkDcPenalty).toBe(2);
    expect(overloadedSheet.blockedActionTags).toContain('SPRINT');
  });
});
