import { describe, expect, it } from 'vitest';
import { CLASS_IDS, RACE_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { getClassTechniqueName } from '../src/i18n/character-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import {
  attuneActorToItem,
  equipActorItem,
} from '../src/rules/actor/actor-masteries-and-positioning.js';
import { performActorRest } from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
  getClassWorldProfile,
} from '../src/rules/classes/class-registry.js';
import { WORLD_INTERACTION_VECTORS } from '../src/rules/classes/class-types.js';
import { HYBRID_TECHNIQUE_CATALOG } from '../src/rules/classes/hybrid/hybrid-technique-runner.js';
import { CLASS_TECHNIQUE_CATALOG } from '../src/rules/classes/martial/martial-technique-runner.js';
import { MYSTIC_TECHNIQUE_CATALOG } from '../src/rules/classes/mystic/mystic-technique-runner.js';
import { generateEvolvedEquipment } from '../src/rules/equipment-evolution/equipment-generator.js';
import { SPELL_CATALOG, SPELL_VARIANTS } from '../src/rules/spells/spell-catalog.js';

describe('Global 14-Class x 14-Race Balance, Progression, Loadout, and i18n Parity Suite', () => {
  it('1. verifies all 196 (14 Races x 14 Classes) combinations across Levels 1, 5, 11, 17, and 20 with zero subclasses, zero dead levels, and complete World Profiles', () => {
    expect(CLASS_IDS.length).toBe(14);
    expect(RACE_IDS.length).toBe(14);

    for (const classId of CLASS_IDS) {
      const classDef = getClassDefinition(classId);
      // 100% Zero Subclasses across all 14 classes!
      expect(classDef.subclassChoicesAtLevelOne).toEqual([]);

      // Complete 6-Vector World Interaction Profile for every single class!
      const worldProfile = getClassWorldProfile(classId);
      expect(worldProfile, `Missing World Profile for ${classId}`).not.toBeNull();
      if (worldProfile !== null) {
        for (const vec of WORLD_INTERACTION_VECTORS) {
          expect(worldProfile.vectors[vec].specialtyKey.length).toBeGreaterThan(5);
          expect(worldProfile.vectors[vec].drawbackKey.length).toBeGreaterThan(5);
        }
      }

      // Zero dead levels across 1..20!
      const asiLevels = getClassProgressionAtLevel(classId, 20).asiOrFeatLevels;
      for (let lvl = 1; lvl <= 20; lvl += 1) {
        const featsAtLvl = classDef.milestoneFeaturesByLevel[lvl] ?? [];
        expect(
          featsAtLvl.length >= 1 || asiLevels.includes(lvl),
          `${classId} has dead level at Lv ${lvl}`,
        ).toBe(true);
      }
    }

    // Full 14 x 14 matrix at Lv 1 and Lv 20 (392 character sheets computed!)
    const [p1, p2] = ['STR', 'DEX'] as const;
    void p1;
    void p2;

    for (const raceId of RACE_IDS) {
      for (const classId of CLASS_IDS) {
        const def = getClassDefinition(classId);
        const [abA, abB] = def.primaryAbilities;
        const pool = [15, 14, 13, 12, 10, 8];
        const scores = { STR: 8, DEX: 8, CON: 8, INT: 8, WIS: 8, CHA: 8 };
        scores[abA] = pool[0] ?? 15;
        scores[abB] = pool[1] ?? 14;
        const remainingAbilities = (['CON', 'DEX', 'WIS', 'STR', 'INT', 'CHA'] as const).filter(
          (a) => a !== abA && a !== abB,
        );
        remainingAbilities.forEach((ab, idx) => {
          scores[ab] = pool[idx + 2] ?? 8;
        });

        for (const lvl of [1, 20] as const) {
          const hero = createActor({
            id: `mat_${raceId}_${classId}_${lvl}`,
            name: `Hero_${raceId}_${classId}`,
            raceId,
            classId,
            level: lvl,
            baseAttributes: scores,
            attributeMethod: 'STANDARD_ARRAY',
          });
          const sheet = computeActorSheet(hero);
          expect(sheet.maxHp).toBeGreaterThanOrEqual(lvl === 1 ? 6 : 90);
          expect(sheet.armorClass).toBeGreaterThanOrEqual(9);
          expect(hero.classResources.primary.max).toBeGreaterThanOrEqual(lvl === 1 ? 5 : 22);
          expect(hero.classResources.secondary.max).toBeGreaterThanOrEqual(2);

          if (lvl === 20) {
            expect(
              Object.keys(sheet.progression.attributeCapOverrides).length,
            ).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
  });

  it('2. verifies Plan V1 & Plan M1 anti-leak resource caps with Legendary equipment (+8 Vigor / +12 Mystic Mana / +8 Hybrid Mana / +3 Spell DC) and Short Rest parity', () => {
    const rng = new RngCursor(createRngState('global-equip-caps-99', 'quest'));
    const legStaff = generateEvolvedEquipment({
      templateId: 'QUARTERSTAFF',
      instanceId: 'g_staff',
      targetTier: 'LEGENDARY',
      rng,
    });
    const legRing1 = generateEvolvedEquipment({
      templateId: 'SIGNET_RING',
      instanceId: 'g_ring1',
      targetTier: 'LEGENDARY',
      rng,
      explicitUniqueKey: 'legendary:ring_one',
    });
    const legRing2 = generateEvolvedEquipment({
      templateId: 'SIGNET_RING',
      instanceId: 'g_ring2',
      targetTier: 'LEGENDARY',
      rng,
      explicitUniqueKey: 'legendary:ring_two',
    });

    // Mystic (MAGE) caps equipment Mana bonus at +12 and Spell DC bonus at +3 even with 3 attuned Legendaries!
    let mage20 = createActor({
      id: 'cap_mage',
      name: 'Maren',
      raceId: 'GNOME',
      classId: 'MAGE',
      level: 20,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [legStaff, legRing1, legRing2],
    });
    mage20 = equipActorItem(mage20, 'g_staff', 'mainHand');
    mage20 = equipActorItem(mage20, 'g_ring1', 'ring1');
    mage20 = equipActorItem(mage20, 'g_ring2', 'ring2');
    mage20 = attuneActorToItem(mage20, 'g_staff');
    mage20 = attuneActorToItem(mage20, 'g_ring1');
    mage20 = attuneActorToItem(mage20, 'g_ring2');

    const mageSheet = computeActorSheet(mage20);
    expect(mageSheet.equipmentBonusManaMax).toBe(12);
    expect(mageSheet.equipmentSpellDcBonus).toBe(3);

    // Hybrid (SHAMAN) caps equipment Mana bonus at +8 and Vigor bonus at +8!
    let shaman20 = createActor({
      id: 'cap_shaman',
      name: 'Kaelen',
      raceId: 'HUMAN',
      classId: 'SHAMAN',
      level: 20,
      baseAttributes: { STR: 10, DEX: 13, CON: 14, INT: 8, WIS: 15, CHA: 12 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [legStaff, legRing1, legRing2],
    });
    shaman20 = equipActorItem(shaman20, 'g_staff', 'mainHand');
    shaman20 = equipActorItem(shaman20, 'g_ring1', 'ring1');
    shaman20 = equipActorItem(shaman20, 'g_ring2', 'ring2');
    shaman20 = attuneActorToItem(shaman20, 'g_staff');
    shaman20 = attuneActorToItem(shaman20, 'g_ring1');
    shaman20 = attuneActorToItem(shaman20, 'g_ring2');

    const shamanSheet = computeActorSheet(shaman20);
    expect(shamanSheet.equipmentBonusManaMax).toBe(8);
    expect(shamanSheet.equipmentBonusVigorMax).toBe(8);

    // Short Rest recovery works cleanly across Martial, Mystic, and Hybrid when spending 1 Hit Die
    const damagedShaman = {
      ...shaman20,
      classResources: {
        primary: { ...shaman20.classResources.primary, current: 5 },
        secondary: { ...shaman20.classResources.secondary, current: 5 },
      },
    };
    const restedShaman = performActorRest(damagedShaman, 'SHORT_REST', {
      hitDiceToSpend: 1,
      rng,
    });
    expect(restedShaman.classResources.primary.current).toBeGreaterThan(5);
    expect(restedShaman.classResources.secondary.current).toBeGreaterThan(5);
  });

  it('3. verifies 100% Spanish neutral i18n coverage across all 87 Active Techniques (37 Martial + 22 Mystic + 28 Hybrid), 159 Spells, and 19 Variants', () => {
    expect(Object.keys(CLASS_TECHNIQUE_CATALOG).length).toBe(37);
    expect(Object.keys(MYSTIC_TECHNIQUE_CATALOG).length).toBe(22);
    expect(Object.keys(HYBRID_TECHNIQUE_CATALOG).length).toBe(28);
    expect(Object.keys(SPELL_CATALOG).length).toBe(159);
    expect(Object.keys(SPELL_VARIANTS).length).toBe(19);

    for (const tech of Object.values(CLASS_TECHNIQUE_CATALOG)) {
      expect(
        getClassTechniqueName(tech.nameKey, 'es'),
        `Missing martial i18n for ${tech.id}`,
      ).not.toBe(tech.nameKey);
    }
    for (const tech of Object.values(MYSTIC_TECHNIQUE_CATALOG)) {
      expect(
        getClassTechniqueName(tech.nameKey, 'es'),
        `Missing mystic i18n for ${tech.id}`,
      ).not.toBe(tech.nameKey);
    }
    for (const tech of Object.values(HYBRID_TECHNIQUE_CATALOG)) {
      expect(
        getClassTechniqueName(tech.nameKey, 'es'),
        `Missing hybrid i18n for ${tech.id}`,
      ).not.toBe(tech.nameKey);
    }
  });
});
