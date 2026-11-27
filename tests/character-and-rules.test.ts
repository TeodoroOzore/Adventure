import { describe, expect, it } from 'vitest';
import { CLASS_IDS, RACE_CATEGORIES, RACE_IDS } from '../src/core/index.js';
import { getClassLabel, getRaceCategoryLabel, getRaceLabel } from '../src/i18n/index.js';
import {
  computeActorSheet,
  createActor,
  instantiateItemTemplate,
  listRacesByCategory,
  validatePointBuy,
  validateStandardArray,
} from '../src/rules/index.js';

describe('Character Creation, Attributes, 14 Races, 14 Classes, and Integer Load', () => {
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

    // Goliath Barbarian: STR 15+2=17, carryBonus +6 => maxCarryLoad 23; CON 13+1=14 (+2), DEX 14 (+2) => Unarmored AC 14
    const goliathBarb = createActor({
      id: 'goliath_1',
      name: 'Kaelen',
      raceId: 'GOLIATH',
      classId: 'BARBARIAN',
      baseAttributes: stats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const goliathSheet = computeActorSheet(goliathBarb);
    expect(goliathSheet.maxCarryLoad).toBe(23);
    expect(goliathSheet.armorClass).toBe(14);
    expect(goliathSheet.maxHp).toBe(12 + 2 + 1);

    // Saurian Summoner: natural scales 13 + DEX(+2) = AC 15 unarmored, maxActiveSummons = 1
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

    // Ratosh Shaman: diseaseSaveBonus +3, spirit trance support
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

  it('computes integer Load batches and triggers ENCUMBERED automatically when overloaded', () => {
    // Gnome Mage with base STR 8 (carryBonus -1 => maxCarryLoad = 7)
    const gnomeMage = createActor({
      id: 'gnome_1',
      name: 'Miriam',
      raceId: 'GNOME',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [
        instantiateItemTemplate('RATIONS', 'rat_1', 6), // ceil(6/5)*1 = 2 Load
        instantiateItemTemplate('CHAINMAIL', 'heavy_1', 1), // 5 Load => total 7 Load (at limit, not overloaded)
      ],
    });

    const atLimitSheet = computeActorSheet(gnomeMage);
    expect(atLimitSheet.totalLoad).toBe(7);
    expect(atLimitSheet.maxCarryLoad).toBe(7);
    expect(atLimitSheet.isOverloaded).toBe(false);

    // Add 1 Longeword (+2 Load => 9 > 7) -> automatically ENCUMBERED
    const overloadedActor = {
      ...gnomeMage,
      inventory: [...gnomeMage.inventory, instantiateItemTemplate('LONGSWORD', 'sw_1', 1)],
    };
    const overloadedSheet = computeActorSheet(overloadedActor);
    expect(overloadedSheet.totalLoad).toBe(9);
    expect(overloadedSheet.isOverloaded).toBe(true);
    expect(overloadedSheet.disadvantageOnChecks).toBe(true);
    expect(overloadedSheet.checkDcPenalty).toBe(2);
    expect(overloadedSheet.blockedActionTags).toContain('SPRINT');
  });
});
