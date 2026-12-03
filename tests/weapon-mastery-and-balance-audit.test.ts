import { describe, expect, it } from 'vitest';
import { ABILITY_IDS } from '../src/core/contracts/abilities-and-skills.js';
import { CLASS_IDS, RACE_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { DAMAGE_TYPES, WEAPON_MASTERIES } from '../src/core/contracts/combat-and-items.js';
import {
  getConditionLabel,
  getDamageTypeLabel,
  getWeaponMasteryLabel,
} from '../src/i18n/character-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { assignActorWeaponMasteries } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { computeRaceAttributePointBudget } from '../src/rules/ancestries/ancestry-registry.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
} from '../src/rules/classes/class-registry.js';
import { useBardicInspirationAndFlourish } from '../src/rules/classes/hybrid/bard/bard-mechanics.js';
import {
  castRangerHuntersMark,
  executeRangerMarkedAttack,
} from '../src/rules/classes/hybrid/ranger/ranger-mechanics.js';
import {
  deployShamanSpiritTotem,
  imbueShamanWeapon,
} from '../src/rules/classes/hybrid/shaman/shaman-mechanics.js';
import { transformDruidWildShape } from '../src/rules/classes/mystic/druid/druid-mechanics.js';
import {
  channelPriestDogma,
  gainPriestFaith,
} from '../src/rules/classes/mystic/priest/priest-mechanics.js';
import { resolveWeaponMasteryEffect } from '../src/rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';

describe('D&D 5.5e Weapon Masteries and Quantitative Race/Class Balance Audit', () => {
  const stdStats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

  it('verifies all 13 Damage Types (including THUNDER), PRONE condition, and all 8 Weapon Masteries in i18n', () => {
    expect(DAMAGE_TYPES).toHaveLength(13);
    expect(getDamageTypeLabel('THUNDER', 'es')).toBe('Trueno');
    expect(getConditionLabel('PRONE', 'es')).toBe('Derribado');
    expect(WEAPON_MASTERIES).toHaveLength(8);

    for (const dt of DAMAGE_TYPES) {
      expect(getDamageTypeLabel(dt, 'es').length).toBeGreaterThan(0);
    }
    for (const wm of WEAPON_MASTERIES) {
      expect(getWeaponMasteryLabel(wm, 'es').length).toBeGreaterThan(0);
    }
  });

  it('resolves all 8 D&D 5.5e Weapon Masteries (Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex) + Fighter Tactical Master', () => {
    // 1. GRAZE: deals attack modifier on normal FAILURE, 0 on CRITICAL_FAILURE (natural 1)
    const greatsword = instantiateItemTemplate('GREATSWORD', 'gs_1');
    const grazeOnMiss = resolveWeaponMasteryEffect({
      weapon: greatsword,
      attackOutcome: 'FAILURE',
      attackAbilityModifier: 4,
      proficiencyBonus: 2,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
    });
    expect(grazeOnMiss.masteryTriggered).toBe('GRAZE');
    expect(grazeOnMiss.grazeDamageOnMiss).toBe(4);

    const grazeOnNatOne = resolveWeaponMasteryEffect({
      weapon: greatsword,
      attackOutcome: 'CRITICAL_FAILURE',
      attackAbilityModifier: 4,
      proficiencyBonus: 2,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
    });
    expect(grazeOnNatOne.grazeDamageOnMiss).toBe(0);

    // Fighter Lv9 Tactical Master swaps Greatsword hit to PUSH!
    const tacticalPush = resolveWeaponMasteryEffect({
      weapon: greatsword,
      attackOutcome: 'SUCCESS',
      attackAbilityModifier: 4,
      proficiencyBonus: 4,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
      attackerHasTacticalMaster: true,
      tacticalMasterOverride: 'PUSH',
    });
    expect(tacticalPush.masteryTriggered).toBe('PUSH');
    expect(tacticalPush.pushedTargetBack).toBe(true);

    // 2. CLEAVE, NICK, SAP, SLOW, TOPPLE, VEX
    expect(
      resolveWeaponMasteryEffect({
        weapon: instantiateItemTemplate('GREATAXE', 'ga_1'),
        attackOutcome: 'SUCCESS',
        attackAbilityModifier: 3,
        proficiencyBonus: 2,
        targetActorId: 'foe_1',
        attackerHasMasteredWeapon: true,
      }).grantsCleaveSecondaryAttack,
    ).toBe(true);

    expect(
      resolveWeaponMasteryEffect({
        weapon: instantiateItemTemplate('DAGGER', 'dg_1'),
        attackOutcome: 'SUCCESS',
        attackAbilityModifier: 3,
        proficiencyBonus: 2,
        targetActorId: 'foe_1',
        attackerHasMasteredWeapon: true,
      }).grantsNickFreeLightAttack,
    ).toBe(true);

    expect(
      resolveWeaponMasteryEffect({
        weapon: instantiateItemTemplate('LONGSWORD', 'ls_1'),
        attackOutcome: 'SUCCESS',
        attackAbilityModifier: 3,
        proficiencyBonus: 2,
        targetActorId: 'foe_1',
        attackerHasMasteredWeapon: true,
      }).appliesSapDisadvantageToTarget,
    ).toBe(true);

    expect(
      resolveWeaponMasteryEffect({
        weapon: instantiateItemTemplate('LONGBOW', 'lb_1'),
        attackOutcome: 'SUCCESS',
        attackAbilityModifier: 3,
        proficiencyBonus: 2,
        targetActorId: 'foe_1',
        attackerHasMasteredWeapon: true,
      }).appliesSlowPenaltyToTarget,
    ).toBe(true);

    const toppleRes = resolveWeaponMasteryEffect({
      weapon: instantiateItemTemplate('BATTLEAXE', 'ba_1'),
      attackOutcome: 'SUCCESS',
      attackAbilityModifier: 3,
      proficiencyBonus: 2,
      targetActorId: 'foe_1',
      attackerHasMasteredWeapon: true,
    });
    expect(toppleRes.toppleSaveDcCon).toBe(13); // 8 + 3 + 2

    const vexRes = resolveWeaponMasteryEffect({
      weapon: instantiateItemTemplate('RAPIER', 'rp_1'),
      attackOutcome: 'SUCCESS',
      attackAbilityModifier: 4,
      proficiencyBonus: 2,
      targetActorId: 'foe_boss',
      attackerHasMasteredWeapon: true,
    });
    expect(vexRes.grantsVexAdvantageAgainstTargetId).toBe('foe_boss');
  });

  it('enforces 5.5e Weapon Mastery slot scaling across Martial, Hybrid, Blade Warlock, and WEAPON_MASTER feat', () => {
    expect(getClassProgressionAtLevel('WARRIOR', 1).weaponMasterySlots).toBe(3);
    expect(getClassProgressionAtLevel('WARRIOR', 4).weaponMasterySlots).toBe(4);
    expect(getClassProgressionAtLevel('WARRIOR', 10).weaponMasterySlots).toBe(5);
    expect(getClassProgressionAtLevel('WARRIOR', 16).weaponMasterySlots).toBe(6);
    expect(getClassProgressionAtLevel('WARRIOR', 9).hasTacticalMaster).toBe(true);

    expect(getClassProgressionAtLevel('BARBARIAN', 1).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('BARBARIAN', 10).weaponMasterySlots).toBe(4);
    expect(getClassProgressionAtLevel('ROGUE', 1).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('ROGUE', 10).weaponMasterySlots).toBe(3);
    expect(getClassProgressionAtLevel('MONK', 1).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('PALADIN', 1).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('RANGER', 1).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('SHAMAN', 1).weaponMasterySlots).toBe(1);
    expect(getClassProgressionAtLevel('SHAMAN', 5).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('BARD', 1).weaponMasterySlots).toBe(1);
    expect(getClassProgressionAtLevel('BARD', 5).weaponMasterySlots).toBe(2);
    expect(getClassProgressionAtLevel('WARLOCK', 1).weaponMasterySlots).toBe(0);
    expect(getClassProgressionAtLevel('WARLOCK', 3, 'PACT_BLADE').weaponMasterySlots).toBe(1);
    expect(getClassProgressionAtLevel('MAGE', 1).weaponMasterySlots).toBe(0);

    // Mage taking WEAPON_MASTER feat unlocks 1 slot for proficient weapons (QUARTERSTAFF) and rejects non-proficient GREATAXE
    let battleMage = createActor({
      id: 'bm_1',
      name: 'avel',
      raceId: 'HUMAN',
      classId: 'MAGE',
      baseAttributes: { STR: 10, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
      feats: ['WEAPON_MASTER'],
    });
    expect(computeActorSheet(battleMage).weaponMasterySlots).toBe(1);
    battleMage = assignActorWeaponMasteries(battleMage, ['QUARTERSTAFF']);
    expect(battleMage.weaponMasteries).toEqual(['QUARTERSTAFF']);
    expect(() => assignActorWeaponMasteries(battleMage, ['GREATAXE'])).toThrow();
  });

  it('audits strict parity across all 14 Races (+3 attribute budget, max 17 Lv1 stat, >=1 skill, Dwarf heavy armor)', () => {
    for (const raceId of RACE_IDS) {
      expect(computeRaceAttributePointBudget(raceId)).toBe(3);

      const sampleActor = createActor({
        id: `audit_${raceId}`,
        name: `Audit_${raceId}`,
        raceId,
        classId: 'WARRIOR',
        baseAttributes: stdStats,
        attributeMethod: 'STANDARD_ARRAY',
      });
      const sheet = computeActorSheet(sampleActor);

      // No race may exceed 17 in any ability at Level 1 with Standard Array (max base 15 + max racial +2)
      for (const ab of ABILITY_IDS) {
        expect(sheet.effectiveAttributes[ab]).toBeLessThanOrEqual(17);
      }

      expect(sampleActor.skillProficiencies.length).toBeGreaterThanOrEqual(3);
    }

    // Dwarf heavy armor load reduction: CHAINMAIL (base 5 Load) costs only 3 Load when equipped by Dwarf
    const chainmail = instantiateItemTemplate('CHAINMAIL', 'cm_dwarf');
    const dwarf = createActor({
      id: 'dw_audit',
      name: 'Thrain',
      raceId: 'DWARF',
      classId: 'WARRIOR',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [chainmail],
    });
    expect(computeActorSheet(dwarf).totalLoad).toBe(5);
    const equippedDwarf = { ...dwarf, equipment: { ...dwarf.equipment, armor: 'cm_dwarf' } };
    expect(computeActorSheet(equippedDwarf).totalLoad).toBe(3);
  });

  it('audits all 14 Classes (>=3 skills, Ranger Expertise, Priest/Ranger/Shaman/Bard/Lv1-Druid active functions)', () => {
    for (const classId of CLASS_IDS) {
      const def = getClassDefinition(classId);
      expect(def.defaultSkillProficiencies.length).toBeGreaterThanOrEqual(3);
    }

    // Priest Faith gain & Eternal Flame dual-polarity channeling
    let priest = createActor({
      id: 'pr_1',
      name: 'Miriam',
      raceId: 'DWARF',
      classId: 'PRIEST',
      baseAttributes: { STR: 10, DEX: 12, CON: 14, INT: 8, WIS: 15, CHA: 13 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const channelRes = channelPriestDogma(priest, 'DOGMA_REBUKE', {
      faithCost: 2,
      polarity: 'NECROTIC',
    });
    expect(channelRes.damageType).toBe('NECROTIC');
    priest = gainPriestFaith(channelRes.actor, 'SAVED_DYING');
    expect(priest.classResources.secondary.current).toBe(
      channelRes.actor.classResources.secondary.current + 1,
    );

    // Ranger Expertise + Hunter's Mark + Marked Attack
    let ranger = createActor({
      id: 'rg_1',
      name: 'Rowan',
      raceId: 'SYLVAN_ELF',
      classId: 'RANGER',
      level: 9,
      baseAttributes: { STR: 12, DEX: 15, CON: 13, INT: 10, WIS: 14, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(ranger.skillExpertise).toHaveLength(2);
    ranger = castRangerHuntersMark(ranger, 'drake_boss');
    const markedShot = executeRangerMarkedAttack(ranger, 'drake_boss');
    expect(markedShot.isQuarryMarked).toBe(true);
    expect(markedShot.bonusMarkDieSides).toBe(8);
    expect(markedShot.ignoresCover).toBe(true);

    // Shaman Thunder imbue + Spirit Totem deployment
    let shaman = createActor({
      id: 'sh_1',
      name: 'Kaelen',
      raceId: 'ORC',
      classId: 'SHAMAN',
      level: 5,
      baseAttributes: { STR: 13, DEX: 12, CON: 14, INT: 8, WIS: 15, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    shaman = imbueShamanWeapon(shaman, 'THUNDER');
    expect(shaman.activeClassStates.imbuedElement).toBe('THUNDER');
    shaman = deployShamanSpiritTotem(shaman, 'TOTEM_STORM_CONDUCTOR');
    expect(shaman.activeClassStates.activeTotemIds).toEqual(['TOTEM_STORM_CONDUCTOR']);

    // Bard Inspiration & Blade Flourish
    const bard = createActor({
      id: 'bd_1',
      name: 'Julian',
      raceId: 'GALIK',
      classId: 'BARD',
      level: 5,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const flourish = useBardicInspirationAndFlourish(bard);
    expect(flourish.inspirationDieSides).toBe(8);
    expect(flourish.flourishAcBonus).toBe(2);

    // Druid Level 1 can spend Wild Essence on PRIMAL_ASPECT_MINOR while full beast form requires Lv3
    let lv1Druid = createActor({
      id: 'dr_lv1',
      name: 'Oren',
      raceId: 'OCEANIC_ELF',
      classId: 'DRUID',
      level: 1,
      baseAttributes: { STR: 10, DEX: 14, CON: 13, INT: 12, WIS: 15, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(() => transformDruidWildShape(lv1Druid, 'DIRE_WOLF')).toThrow();
    lv1Druid = transformDruidWildShape(lv1Druid, 'PRIMAL_ASPECT_MINOR');
    expect(lv1Druid.activeClassStates.wildShapeFormId).toBe('PRIMAL_ASPECT_MINOR');
  });
});
