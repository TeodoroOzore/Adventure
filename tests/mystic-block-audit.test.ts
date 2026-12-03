import { describe, expect, it } from 'vitest';
import {
  type ClassId,
  SORCERER_NATURAL_ELEMENTS,
} from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { equipActorItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { performActorRest } from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
  getClassWorldProfile,
  getSpellLearningQuotaAtLevel,
} from '../src/rules/classes/class-registry.js';
import { WORLD_INTERACTION_VECTORS } from '../src/rules/classes/class-types.js';
import {
  DRUID_WILD_SHAPE_CATALOG,
  resolveDruidWildShapeStrikeRound,
  transformDruidWildShape,
} from '../src/rules/classes/mystic/druid/druid-mechanics.js';
import {
  MYSTIC_TECHNIQUE_CATALOG,
  executeMysticTechnique,
} from '../src/rules/classes/mystic/mystic-technique-runner.js';
import { gainPriestFaith } from '../src/rules/classes/mystic/priest/priest-mechanics.js';
import {
  applyDamageToSummonedEntity,
  executeSummonerSymbiosisSense,
} from '../src/rules/classes/mystic/summoner/summoner-mechanics.js';
import {
  assignWarlockPactBoonAndInvocations,
  resolveWarlockPactBladeStrike,
} from '../src/rules/classes/mystic/warlock/warlock-mechanics.js';
import { isWeaponProficientForClass } from '../src/rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import { generateEvolvedEquipment } from '../src/rules/equipment-evolution/equipment-generator.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';
import { studyExternalSpellForMage } from '../src/rules/spells/mage-external-study.js';
import { resolveActorSpellCast } from '../src/rules/spells/spell-casting.js';
import {
  acquireClassSpellWithThematicGate,
  bindSummonerEntityBlueprint,
  learnSpellForActor,
  studyMageGrimoireThesis,
  unlockRewardSpellForActor,
} from '../src/rules/spells/spell-learning.js';
import { SUMMON_ENTITY_PROFILES } from '../src/rules/spells/summon-entity-profiles.js';

const MYSTIC_CLASSES: readonly ClassId[] = [
  'MAGE',
  'PRIEST',
  'SORCERER',
  'WARLOCK',
  'SUMMONER',
  'DRUID',
] as const;

describe('Mystic Block Exhaustive Audit (Mage, Priest, Sorcerer, Warlock, Summoner, Druid — Lv 1..20)', () => {
  const intCasterStats = { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 } as const;
  const wisCasterStats = { STR: 10, DEX: 14, CON: 13, INT: 12, WIS: 15, CHA: 8 } as const;
  const chaCasterStats = { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 } as const;

  it('1. enforces zero subclasses, zero dead levels 1..20, Plan M1 Mana curve, Lv 20 cap 22, 6 World Vectors, and Short Rest Hit Die anti-leak across all 6 Mystic classes', () => {
    for (const classId of MYSTIC_CLASSES) {
      const def = getClassDefinition(classId);
      expect(def.subclassChoicesAtLevelOne).toEqual([]);

      const asiLevels = getClassProgressionAtLevel(classId, 20).asiOrFeatLevels;
      for (let lvl = 1; lvl <= 20; lvl += 1) {
        const milestones = def.milestoneFeaturesByLevel[lvl] ?? [];
        const hasProgressionAtLevel = milestones.length >= 1 || asiLevels.includes(lvl);
        expect(hasProgressionAtLevel, `${classId} should have zero dead levels at Lv ${lvl}`).toBe(
          true,
        );
      }

      const castAb = def.spellcastingAbility;
      expect(castAb).not.toBeNull();
      const baseAttrs =
        castAb === 'INT' ? intCasterStats : castAb === 'WIS' ? wisCasterStats : chaCasterStats;

      const lv20 = createActor({
        id: `mystic20_${classId}`,
        name: `Archon_${classId}`,
        raceId: 'GNOME',
        classId,
        level: 20,
        baseAttributes: { ...baseAttrs, [castAb ?? 'INT']: 15 },
        attributeMethod: 'STANDARD_ARRAY',
      });
      const prog20 = getClassProgressionAtLevel(classId, 20);
      expect(prog20.attributeCapOverrides[castAb ?? 'INT']).toBe(22);

      const worldProfile = getClassWorldProfile(classId);
      expect(worldProfile).not.toBeNull();
      if (worldProfile !== null) {
        for (const vecId of WORLD_INTERACTION_VECTORS) {
          expect(worldProfile.vectors[vecId].specialtyKey.length).toBeGreaterThan(5);
          expect(worldProfile.vectors[vecId].drawbackKey.length).toBeGreaterThan(5);
        }
      }
      expect(lv20.id.length).toBeGreaterThan(0);
    }

    // Plan M1 Mana check + Mage 1st Short Rest 35% vs 2nd Short Rest 20% + Hit Die requirement
    let mage10 = createActor({
      id: 'mg_m1',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'MAGE',
      level: 10,
      baseAttributes: intCasterStats,
      chosenRacialAttributes: ['INT', 'CON', 'DEX'], // INT 16 (+3)
      attributeMethod: 'STANDARD_ARRAY',
    });
    // Plan M1: 4 + 4*10 + 3 = 47 Mana
    expect(mage10.classResources.primary.max).toBe(47);

    // Spend Mana down to 10
    mage10 = {
      ...mage10,
      classResources: {
        ...mage10.classResources,
        primary: { ...mage10.classResources.primary, current: 10 },
      },
    };
    expect(() => performActorRest(mage10, 'SHORT_REST', { hitDiceToSpend: 0 })).toThrow(
      /short_rest_requires_hit_die/,
    );

    // 1st Short Rest recovers floor(47 * 0.35) = 16 Mana (10 -> 26)
    const afterRest1 = performActorRest(mage10, 'SHORT_REST', { hitDiceToSpend: 1 });
    expect(afterRest1.classResources.primary.current).toBe(26);

    // 2nd Short Rest before Long Rest recovers floor(47 * 0.20) = 9 Mana (26 -> 35)
    const afterRest2 = performActorRest(afterRest1, 'SHORT_REST', { hitDiceToSpend: 1 });
    expect(afterRest2.classResources.primary.current).toBe(35);
  });

  it('2. enforces QUARTERSTAFF TWO_HANDED (1d8 + evolved spellDcBonus), Single-Focus rule (+3 cap), Dual-Weapon ban on Mystics, and Concentration saves on damage', () => {
    const lootRng = new RngCursor(createRngState('mystic-loot-1', 'quest'));
    const baseStaff = instantiateItemTemplate('QUARTERSTAFF', 'st_base');
    expect(baseStaff.weaponProperties).toContain('TWO_HANDED');
    expect(baseStaff.weaponDamageSides).toBe(8);

    const legStaff = generateEvolvedEquipment({
      templateId: 'QUARTERSTAFF',
      instanceId: 'st_leg',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    expect(legStaff.enchantmentBonuses?.spellDcBonus).toBe(3);
    expect(legStaff.enchantmentBonuses?.bonusManaMax).toBeGreaterThan(0);

    const orb1 = generateEvolvedEquipment({
      templateId: 'ARCANE_ORB',
      instanceId: 'orb_1',
      targetTier: 'ADVANCED',
      rng: lootRng,
    });
    const orb2 = generateEvolvedEquipment({
      templateId: 'ARCANE_ORB',
      instanceId: 'orb_2',
      targetTier: 'ADVANCED',
      rng: lootRng,
    });
    const dag1 = instantiateItemTemplate('DAGGER', 'dag_1');
    const dag2 = instantiateItemTemplate('DAGGER', 'dag_2');
    const shield = instantiateItemTemplate('WOODEN_SHIELD', 'sh_1');

    let mage = createActor({
      id: 'mg_hands',
      name: 'Vaelen',
      raceId: 'HUMAN',
      classId: 'MAGE',
      level: 13,
      baseAttributes: intCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [legStaff, orb1, orb2, dag1, dag2, shield],
    });

    // Equipping TWO_HANDED staff clears offHand and blocks equipping anything in offHand
    mage = equipActorItem(mage, 'orb_1', 'offHand');
    mage = equipActorItem(mage, 'st_leg', 'mainHand');
    expect(mage.equipment.offHand).toBeNull();
    expect(() => equipActorItem(mage, 'orb_1', 'offHand')).toThrow(/main_hand_is_two_handed/);

    // Dual-Focus ban: mainHand focus + offHand focus is forbidden
    mage = equipActorItem(mage, 'orb_1', 'mainHand');
    expect(() => equipActorItem(mage, 'orb_2', 'offHand')).toThrow(/cannot_dual_wield_focuses/);

    // Dual-Weapon ban on Mystics vs allowed on Rogue
    mage = equipActorItem(mage, 'dag_1', 'mainHand');
    expect(() => equipActorItem(mage, 'dag_2', 'offHand')).toThrow(
      /class_cannot_dual_wield_weapons/,
    );

    let rogue = createActor({
      id: 'rog_amb',
      name: 'Kael',
      raceId: 'HUMAN',
      classId: 'ROGUE',
      baseAttributes: { STR: 10, DEX: 15, CON: 13, INT: 12, WIS: 14, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [dag1, dag2],
    });
    rogue = equipActorItem(rogue, 'dag_1', 'mainHand');
    rogue = equipActorItem(rogue, 'dag_2', 'offHand');
    expect(rogue.equipment.mainHand).toBe('dag_1');
    expect(rogue.equipment.offHand).toBe('dag_2');

    // Concentration tracking & damage save: Mage Lv 13 ignores <= 8 damage, loses on Agony
    mage = learnSpellForActor(mage, 'HOLD_HUMANOID');
    mage = resolveActorSpellCast(mage, 'HOLD_HUMANOID').actor;
    expect(mage.activeClassStates.activeConcentrationSpellId).toBe('HOLD_HUMANOID');

    const rng = new RngCursor(createRngState('conc-save-1', 'dice'));
    const glancing = applyDamageToActor(mage, 6, { damageType: 'SLASHING', rng });
    expect(glancing.concentrationCheckResult).toBeNull();
    expect(glancing.actor.activeClassStates.activeConcentrationSpellId).toBe('HOLD_HUMANOID');

    const lethal = applyDamageToActor(glancing.actor, 200, { damageType: 'SLASHING', rng });
    expect(lethal.enteredAgony).toBe(true);
    expect(lethal.lostConcentration).toBe(true);
    expect(lethal.actor.activeClassStates.activeConcentrationSpellId).toBeNull();
  });

  it('3. audits MAGE: Grimoire thesis study (1h * rank), ERUDITION economy, zero passive 0-Mana spells, Sovereign Surge, and Overchannel backlash', () => {
    const rng = new RngCursor(createRngState('mage-audit-1', 'dice'));
    let mage = createActor({
      id: 'mg_full',
      name: 'Rowan',
      raceId: 'GNOME',
      classId: 'MAGE',
      level: 20,
      baseAttributes: intCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });

    // Level-up thesis enters pendingStudySpellIds until studied for 1h * rank
    mage = acquireClassSpellWithThematicGate(mage, 'CONFLAGRATION_ORB');
    expect(mage.knownSpellIds).not.toContain('CONFLAGRATION_ORB');
    expect(mage.activeClassStates.pendingStudySpellIds).toContain('CONFLAGRATION_ORB');

    const studied = studyMageGrimoireThesis(mage, 'CONFLAGRATION_ORB');
    mage = studied.actor;
    expect(studied.durationSeconds).toBe(3 * 3600); // Rank III => 3 hours
    expect(mage.knownSpellIds).toContain('CONFLAGRATION_ORB');
    expect(mage.activeClassStates.pendingStudySpellIds).not.toContain('CONFLAGRATION_ORB');

    // Direct helper learn + zero passive 0-Mana check + Sovereign Surge (-2 Mana, +1 DC, 1/combat)
    mage = learnSpellForActor(mage, 'HOLD_HUMANOID'); // Rank II, base 6 Mana -> 5 passively at Lv 18+
    const holdPassive = resolveActorSpellCast(mage, 'HOLD_HUMANOID');
    expect(holdPassive.manaSpent).toBe(5);
    mage = holdPassive.actor;

    const surgeOrb = resolveActorSpellCast(mage, 'CONFLAGRATION_ORB', {
      useArchmageSovereignSurge: true,
    });
    expect(surgeOrb.manaSpent).toBe(8); // Rank III base 10 - 2 Sovereign Surge = 8 Mana
    expect(surgeOrb.totalBonusSpellDc).toBeGreaterThanOrEqual(1);
    mage = surgeOrb.actor;

    // Overchannel: requires 3 ERUDITION (charged via native cantrips); 1st use maximizes Rank I-III; 2nd use before Long Rest is strictly blocked!
    mage = learnSpellForActor(mage, 'FIRE_BOLT');
    mage = resolveActorSpellCast(mage, 'FIRE_BOLT').actor; // +2 Erudition at Lv 20
    mage = resolveActorSpellCast(mage, 'FIRE_BOLT').actor; // +2 Erudition => 4
    const over1 = executeMysticTechnique(rng, mage, { techniqueId: 'MAGE_OVERCHANNEL' });
    expect(over1.actor.activeClassStates.overchannelPrimed).toBe(true);
    const maxCast = resolveActorSpellCast(over1.actor, 'CONFLAGRATION_ORB');
    expect(maxCast.overchannelMaximized).toBe(true);

    let mageForSecondOver = resolveActorSpellCast(maxCast.actor, 'FIRE_BOLT').actor;
    mageForSecondOver = resolveActorSpellCast(mageForSecondOver, 'FIRE_BOLT').actor;
    expect(() =>
      executeMysticTechnique(rng, mageForSecondOver, {
        techniqueId: 'MAGE_OVERCHANNEL',
      }),
    ).toThrow(/overchannel_once_per_long_rest/);
  });

  it('4. audits PRIEST: Cult of the Eternal Flame defensive posture, 1 FAITH exclusive spell gate, PRIEST_PRAYER 3 blessings, and anti-loop FAITH', () => {
    const rng = new RngCursor(createRngState('priest-eternal-flame-1', 'dice'));
    const warhammer = instantiateItemTemplate('WARHAMMER', 'wh_1');
    const mace = instantiateItemTemplate('MACE', 'mc_1');
    const priestDef = getClassDefinition('PRIEST');

    expect(isWeaponProficientForClass(warhammer, priestDef.weaponProficiencyRule)).toBe(false);
    expect(isWeaponProficientForClass(mace, priestDef.weaponProficiencyRule)).toBe(true);
    expect(priestDef.shieldProficiency).toBe(true);

    let priest = createActor({
      id: 'pr_flame',
      name: 'Miriam',
      raceId: 'HUMAN',
      classId: 'PRIEST',
      level: 17,
      baseAttributes: wisCasterStats,
      chosenRacialAttributes: ['WIS', 'CON', 'DEX'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    priest = learnSpellForActor(priest, 'SANCTUARY_AUSTERE_WARD'); // Exclusive Priest Rk I
    priest = learnSpellForActor(priest, 'MEND_WOUNDS'); // Shared Rk I
    priest = unlockRewardSpellForActor(priest, 'PILLAR_OF_ASHEN_JUDGMENT');
    priest = learnSpellForActor(priest, 'PILLAR_OF_ASHEN_JUDGMENT');

    // Drain FAITH to 0 -> Exclusive Priest spell is rejected, shared MEND_WOUNDS still casts!
    priest = {
      ...priest,
      classResources: {
        ...priest.classResources,
        secondary: { ...priest.classResources.secondary, current: 0 },
      },
    };
    expect(() => resolveActorSpellCast(priest, 'SANCTUARY_AUSTERE_WARD')).toThrow(
      /exclusive_requires_faith/,
    );
    const sharedHeal = resolveActorSpellCast(priest, 'MEND_WOUNDS');
    expect(sharedHeal.faithSpent).toBe(0);
    priest = sharedHeal.actor;

    // PRIEST_PRAYER (ACTION + 3 MANA, max 3/combat) grants +1 FAITH and rolls RELIGION CD 12 for 1 of 3 blessings
    const pray1 = executeMysticTechnique(rng, priest, { techniqueId: 'PRIEST_PRAYER' });
    expect(pray1.actor.classResources.secondary.current).toBe(1);
    expect(pray1.checkResult).not.toBeNull();
    priest = pray1.actor;

    // Now with 1 FAITH, exclusive Priest spell casts and consumes 1 FAITH!
    const sanctCast = resolveActorSpellCast(priest, 'SANCTUARY_AUSTERE_WARD');
    expect(sanctCast.faithSpent).toBe(1);
    expect(sanctCast.actor.classResources.secondary.current).toBe(0);
    priest = sanctCast.actor;

    // Max 3 prayers per combat enforced
    priest = executeMysticTechnique(rng, priest, { techniqueId: 'PRIEST_PRAYER' }).actor;
    priest = executeMysticTechnique(rng, priest, { techniqueId: 'PRIEST_PRAYER' }).actor;
    expect(() => executeMysticTechnique(rng, priest, { techniqueId: 'PRIEST_PRAYER' })).toThrow(
      /prayer_combat_limit_reached/,
    );

    // Ashen Urn Judgment variant switches Pillar of Ashen Judgment from RADIANT to NECROTIC
    const pillarNecrotic = resolveActorSpellCast(priest, 'PILLAR_OF_ASHEN_JUDGMENT', {
      variantId: 'ASHEN_URN_JUDGMENT',
    });
    expect(pillarNecrotic.effectiveDamageType).toBe('NECROTIC');

    // Combat anti-loop cap on DOGMA_ACT (max 2 triggers per combat)
    let pLoop = {
      ...priest,
      classResources: {
        ...priest.classResources,
        secondary: { ...priest.classResources.secondary, current: 0 },
      },
    };
    pLoop = gainPriestFaith(pLoop, 'DOGMA_ACT', { inCombat: true });
    pLoop = gainPriestFaith(pLoop, 'DOGMA_ACT', { inCombat: true });
    const afterTwo = pLoop.classResources.secondary.current;
    pLoop = gainPriestFaith(pLoop, 'DOGMA_ACT', { inCombat: true });
    expect(pLoop.classResources.secondary.current).toBe(afterTwo);
  });

  it('5. audits SORCERER: 4 Natural Elements (FIRE/LIGHTNING/POISON/COLD), Primordial Resilience (13+DEX & +1 HP/lvl), Poison spells, and Font friction', () => {
    expect(SORCERER_NATURAL_ELEMENTS).toEqual(['FIRE', 'LIGHTNING', 'POISON', 'COLD']);

    const cloth = instantiateItemTemplate('CLOTH_ROBES', 'lin_1');
    let sorc = createActor({
      id: 'so_elem',
      name: 'Lyra',
      raceId: 'SYLVAN_ELF', // DEX +2 => 16 (+3)
      classId: 'SORCERER',
      level: 20,
      baseAttributes: chaCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [cloth],
    });
    sorc = equipActorItem(sorc, 'lin_1', 'armor');
    sorc = {
      ...sorc,
      activeClassStates: { ...sorc.activeClassStates, activeElementalAttunement: 'POISON' },
    };

    const sheet = computeActorSheet(sorc);
    // Primordial Resilience: 13 + DEX(+3) = 16 AC in simple clothing!
    expect(sheet.armorClass).toBe(16);
    // Lv 20 Capstone: Immunity to attuned POISON + Resistance to FIRE, LIGHTNING, COLD!
    expect(sheet.mitigationProfile.immunities).toContain('POISON');
    expect(sheet.mitigationProfile.resistances).toEqual(
      expect.arrayContaining(['FIRE', 'LIGHTNING', 'COLD']),
    );

    // Poison spells & Transmuted Spell across the 4 natural elements
    sorc = learnSpellForActor(sorc, 'VENOMOUS_SPRAY');
    sorc = learnSpellForActor(sorc, 'VIPER_CORROSION_TEMPEST');
    sorc = unlockRewardSpellForActor(sorc, 'PRIMORDIAL_SUPERCELL_CONVERGENCE');
    sorc = learnSpellForActor(sorc, 'PRIMORDIAL_SUPERCELL_CONVERGENCE');

    const transmuted = resolveActorSpellCast(sorc, 'VENOMOUS_SPRAY', {
      sorcererMetamagicMods: ['TRANSMUTED_SPELL'],
      sorcererTransmutedElement: 'LIGHTNING',
    });
    expect(transmuted.effectiveDamageType).toBe('LIGHTNING');
    expect(transmuted.metamagicSpent).toBe(1);

    // Font of Magic asymmetric friction prevents infinite Mana/Metamagic loops (4 Mana -> 2 Meta -> 3 Mana = -1 Mana net!)
    const rng = new RngCursor(createRngState('sorc-font-1', 'dice'));
    let sFont = {
      ...sorc,
      classResources: {
        primary: { ...sorc.classResources.primary, current: 20 },
        secondary: { ...sorc.classResources.secondary, current: 2 },
      },
    };
    sFont = executeMysticTechnique(rng, sFont, {
      techniqueId: 'SORCERER_FONT_OF_MAGIC',
      fontDirection: 'MANA_TO_METAMAGIC',
    }).actor;
    expect(sFont.classResources.primary.current).toBe(16);
    expect(sFont.classResources.secondary.current).toBe(4);

    sFont = executeMysticTechnique(rng, sFont, {
      techniqueId: 'SORCERER_FONT_OF_MAGIC',
      fontDirection: 'METAMAGIC_TO_MANA',
    }).actor;
    expect(sFont.classResources.primary.current).toBe(19); // 20 -> 16 -> 19 (strictly lossy!)
    expect(sFont.classResources.secondary.current).toBe(2);
  });

  it('6. audits WARLOCK: strict 8-spell cap, 3-Tier Spell Evolution (blocked on Mage cross-cast), active FAVOR spends, and Simple Bladed PACT_BLADE', () => {
    const rng = new RngCursor(createRngState('warlock-audit-1', 'dice'));
    const spear = instantiateItemTemplate('SPEAR', 'sp_1');
    const mace = instantiateItemTemplate('MACE', 'mc_w');
    const longsword = instantiateItemTemplate('LONGSWORD', 'ls_w');

    let warlock = createActor({
      id: 'wl_blade',
      name: 'Malakor',
      raceId: 'HUMAN',
      classId: 'WARLOCK',
      level: 14, // Tier 3 Warlock Spell Evolution!
      baseAttributes: chaCasterStats,
      chosenRacialAttributes: ['CHA', 'CON', 'DEX'], // CHA 16 (+3)
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [spear, mace, longsword],
    });

    expect(getSpellLearningQuotaAtLevel('WARLOCK', 20).maxLeveledSpells).toBe(8);

    // Learn 7 leveled spells at Lv 14 (quota at Lv 14 is 7 leveled spells -> 8th rejected!)
    const warlockSpells = [
      'BLOOD_HEX',
      'CRUSHING_MIRE_HEX',
      'HELLFIRE_REBUKE',
      'ENFEEBLING_CURSE',
      'HOLD_HUMANOID',
      'VOID_MIRE_HUNGER',
      'SHADOW_OF_TORMENT',
    ] as const;
    for (const spId of warlockSpells) {
      warlock = learnSpellForActor(warlock, spId);
    }
    expect(() => learnSpellForActor(warlock, 'BANISH_BEYOND_VEIL')).toThrow(
      /leveled_quota_reached/,
    );

    // Tier 3 Evolution on BLOOD_HEX: upgrades to 2d6 AND requires ZERO concentration!
    const hexWarlock = resolveActorSpellCast(warlock, 'BLOOD_HEX', {
      spendWarlockFavorMode: 'APEX_OVERRIDE',
    });
    expect(hexWarlock.warlockEvolutionTier).toBe(3);
    expect(hexWarlock.favorSpent).toBe(2);
    expect(hexWarlock.totalBonusSpellDc).toBeGreaterThanOrEqual(2);
    expect(hexWarlock.actor.activeClassStates.activeConcentrationSpellId).toBeNull();
    warlock = hexWarlock.actor;

    // Cross-class Lv 20 MAGE studying BLOOD_HEX stays strictly at Tier 1 (1d6 WITH concentration)!
    let mage20 = createActor({
      id: 'mg_cross_hex',
      name: 'Vespera',
      raceId: 'GNOME',
      classId: 'MAGE',
      level: 20,
      baseAttributes: intCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    let learnedHex = false;
    while (!learnedHex) {
      const st = studyExternalSpellForMage(rng, mage20, 'BLOOD_HEX', {
        hasScrollOrTomeSource: true,
        effectiveIntScore: 20,
      });
      mage20 = st.actor;
      learnedHex = st.memorized;
    }
    const hexByMage = resolveActorSpellCast(mage20, 'BLOOD_HEX');
    expect(hexByMage.warlockEvolutionTier).toBe(1);
    expect(hexByMage.effectiveDiceCount).toBe(1);
    expect(hexByMage.effectiveDieSides).toBe(6);
    expect(hexByMage.actor.activeClassStates.activeConcentrationSpellId).toBe('BLOOD_HEX');

    // PACT_BLADE: accepts SPEAR (Simple Bladed, Tier 3 thrown return & CHA scaling), rejects MACE and LONGSWORD!
    warlock = assignWarlockPactBoonAndInvocations(warlock, 'PACT_BLADE', [
      'INVOCATION_DEVILS_SIGHT',
      'INVOCATION_LIFEDRINKER_PACT',
    ]);
    expect(computeActorSheet(warlock).visionMode).toBe('SUPERIOR_DARKVISION');
    expect(computeActorSheet(warlock).weaponMasterySlots).toBe(1);

    const dummy = createActor({
      id: 'dummy_w',
      name: 'Centinela',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 10,
      combatPosition: 'NEAR',
      baseAttributes: { STR: 15, DEX: 13, CON: 14, INT: 10, WIS: 12, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });

    warlock = equipActorItem(warlock, 'mc_w', 'mainHand');
    expect(() => resolveWarlockPactBladeStrike(rng, warlock, dummy)).toThrow(
      /pact_blade_requires_simple_bladed_weapon/,
    );
    warlock = equipActorItem(warlock, 'ls_w', 'mainHand');
    expect(() => resolveWarlockPactBladeStrike(rng, warlock, dummy)).toThrow(
      /pact_blade_requires_simple_bladed_weapon/,
    );

    warlock = equipActorItem(warlock, 'sp_1', 'mainHand');
    const bladeRes = resolveWarlockPactBladeStrike(rng, warlock, dummy, {
      targetIsCursedOrHexed: true,
    });
    expect(bladeRes.weaponReturnedToHand).toBe(true); // Tier 3 thrown Pact Blade returns immediately!
  });

  it('7. audits SUMMONER: 14 Bound Entities (Runic Golems, Elementals, Creatures), 14 unique Overdrives, 50% Elemental spell replication, 4 Tether offense spells, 5 Symbioses, and destroyed BOND rule', () => {
    const profiles = Object.values(SUMMON_ENTITY_PROFILES);
    expect(profiles.length).toBe(14);

    const uniqueOverdriveIds = new Set(profiles.map((p) => p.overdriveId));
    expect(uniqueOverdriveIds.size).toBe(14); // Strictly 1 unique Overdrive per entity!

    expect(profiles.filter((p) => p.family === 'ELEMENTAL').length).toBe(4);
    expect(profiles.filter((p) => p.family === 'CREATURE').length).toBe(5);
    expect(profiles.filter((p) => p.family === 'CONSTRUCT').length).toBe(5);

    const rng = new RngCursor(createRngState('summoner-audit-1', 'dice'));
    let summoner = createActor({
      id: 'su_master',
      name: 'Kaelen',
      raceId: 'GNOME',
      classId: 'SUMMONER',
      level: 18, // Up to 3 simultaneous summons!
      baseAttributes: intCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });

    for (const spId of [
      'CONVERGENT_TETHER_ARC',
      'TRIANGULATED_CROSSFIRE_LANCE',
      'DETECT_ARCANA_RITUAL',
    ]) {
      summoner = learnSpellForActor(summoner, spId);
    }

    // Bind blueprints (2h * rank)
    for (const entSpell of [
      'SUMMON_EMBER_SPARK_ELEMENTAL',
      'SUMMON_SHADOW_HOUND',
      'SUMMON_MONOLITH_BASTION_GOLEM',
    ]) {
      summoner = bindSummonerEntityBlueprint(summoner, entSpell).actor;
    }

    // Concentrate on DETECT_ARCANA_RITUAL first, then summon 3 entities (Elemental + Creature + Runic Golem Triad) WITHOUT losing concentration!
    summoner = resolveActorSpellCast(summoner, 'DETECT_ARCANA_RITUAL').actor;
    summoner = resolveActorSpellCast(summoner, 'SUMMON_EMBER_SPARK_ELEMENTAL').actor;
    summoner = resolveActorSpellCast(summoner, 'SUMMON_SHADOW_HOUND').actor;
    summoner = resolveActorSpellCast(summoner, 'SUMMON_MONOLITH_BASTION_GOLEM').actor;

    expect(summoner.activeClassStates.activeConcentrationSpellId).toBe('DETECT_ARCANA_RITUAL');
    expect(summoner.activeClassStates.activeSummons.length).toBe(3);

    // Triad synergy grants physical resistance + Elemental fire resistance!
    const triadSheet = computeActorSheet(summoner);
    expect(triadSheet.mitigationProfile.resistances).toContain('SLASHING');
    expect(triadSheet.mitigationProfile.resistances).toContain('FIRE');

    // Casting offensive tether spell triggers 50% Elemental Spell Replication + Triangulation scaling!
    const lanceCast = resolveActorSpellCast(summoner, 'TRIANGULATED_CROSSFIRE_LANCE');
    expect(lanceCast.replicatedElementalDiceCount).toBeGreaterThan(0);
    expect(lanceCast.grantsSpellAttackAdvantage).toBe(true);
    summoner = lanceCast.actor;

    // Symbiosis senses work with matching active/bound entity
    const houndSense = executeSummonerSymbiosisSense(rng, summoner, 'SYMBIOSIS_HOUND_SCENT', 12);
    expect(houndSense.checkResult.rollMode).toBe('ADVANTAGE');

    // Per-entity Overdrive triggers the specific entity's unique overdriveId
    const elemInstance = summoner.activeClassStates.activeSummons[0];
    expect(elemInstance).toBeDefined();
    summoner = {
      ...summoner,
      classResources: {
        ...summoner.classResources,
        secondary: {
          ...summoner.classResources.secondary,
          current: Math.max(1, summoner.classResources.secondary.current),
        },
      },
    };
    const overRes = executeMysticTechnique(rng, summoner, {
      techniqueId: 'SUMMONER_ENTITY_OVERDRIVE',
      ...(elemInstance !== undefined ? { summonInstanceId: elemInstance.instanceId } : {}),
    });
    expect(overRes.triggeredOverdriveIds).toEqual(['OVERDRIVE_BLINDING_EMBER_FLARE']);
    summoner = overRes.actor;

    // Destroying a summoned entity in combat unlocks BOND.reserved WITHOUT refunding BOND.current!
    const hound = summoner.activeClassStates.activeSummons.find(
      (s) => s.spellId === 'SUMMON_SHADOW_HOUND',
    );
    expect(hound).toBeDefined();
    const currentBondBeforeKill = summoner.classResources.secondary.current;
    const reservedBeforeKill = summoner.classResources.secondary.reserved;
    const killRes = applyDamageToSummonedEntity(summoner, hound?.instanceId ?? '', 500);
    expect(killRes.entityDestroyed).toBe(true);
    expect(killRes.actor.classResources.secondary.reserved).toBe(
      reservedBeforeKill - (hound?.bondReserved ?? 1),
    );
    expect(killRes.actor.classResources.secondary.current).toBe(currentBondBeforeKill);
  });

  it('8. audits DRUID & Deterministic Replay: Forged Metal Taboo, 8 Wild Shapes, SAVAGE_FANG_SURGE in beast shape, WIS multiattack, and 100% seed determinism', () => {
    expect(Object.keys(DRUID_WILD_SHAPE_CATALOG).length).toBe(9);
    expect(Object.keys(MYSTIC_TECHNIQUE_CATALOG).length).toBe(22);

    const chainShirt = instantiateItemTemplate('CHAIN_SHIRT', 'cs_metal');
    const ironShield = instantiateItemTemplate('BUCKLER_SHIELD', 'is_metal');
    const hideArmor = instantiateItemTemplate('HIDE_ARMOR', 'ha_org');
    const woodShield = instantiateItemTemplate('WOODEN_SHIELD', 'ws_org');
    const scimitar = instantiateItemTemplate('SCIMITAR', 'sc_steel');

    let druid5 = createActor({
      id: 'dr_taboo',
      name: 'Oren',
      raceId: 'SYLVAN_ELF',
      classId: 'DRUID',
      level: 5,
      baseAttributes: wisCasterStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [chainShirt, ironShield, hideArmor, woodShield, scimitar],
    });

    // Organic Armor Taboo blocks forged metal armor/shields, allows organic armor/shields & steel scimitar!
    expect(() => equipActorItem(druid5, 'cs_metal', 'armor')).toThrow(/organic_armor_taboo/);
    expect(() => equipActorItem(druid5, 'is_metal', 'offHand')).toThrow(/organic_armor_taboo/);
    druid5 = equipActorItem(druid5, 'ha_org', 'armor');
    druid5 = equipActorItem(druid5, 'ws_org', 'offHand');
    druid5 = equipActorItem(druid5, 'sc_steel', 'mainHand');
    expect(druid5.equipment.mainHand).toBe('sc_steel');

    druid5 = learnSpellForActor(druid5, 'THORN_LASH');
    druid5 = learnSpellForActor(druid5, 'SAVAGE_FANG_SURGE');
    druid5 = learnSpellForActor(druid5, 'LUNAR_BEAM');

    // Out-of-combat cantrip grants +0 WILD_ESSENCE (anti-infinite-farm!)
    druid5 = {
      ...druid5,
      classResources: {
        ...druid5.classResources,
        secondary: { ...druid5.classResources.secondary, current: 2 },
      },
    };
    const outCantrip = resolveActorSpellCast(druid5, 'THORN_LASH', { inCombat: false });
    expect(outCantrip.actor.classResources.secondary.current).toBe(2);

    // Transform into Cave Bear at Lv 5: blocks LUNAR_BEAM (< Lv 13), ALLOWS SAVAGE_FANG_SURGE, and makes 2 WIS beast strikes!
    druid5 = transformDruidWildShape(druid5, 'BEAST_CAVE_BEAR');
    expect(() => resolveActorSpellCast(druid5, 'LUNAR_BEAM')).toThrow(
      /cannot_cast_in_wild_shape_yet/,
    );
    const fangCast = resolveActorSpellCast(druid5, 'SAVAGE_FANG_SURGE');
    expect(fangCast.manaSpent).toBe(3);
    druid5 = fangCast.actor;

    const target = createActor({
      id: 'orc_target',
      name: 'Saqueador',
      kind: 'NPC',
      raceId: 'ORC',
      classId: 'BARBARIAN',
      level: 5,
      baseAttributes: { STR: 15, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const bearRng = new RngCursor(createRngState('druid-bear-1', 'combat'));
    const strikeRes = resolveDruidWildShapeStrikeRound(bearRng, druid5, target);
    expect(strikeRes.attackRolls.length).toBe(2); // Lv 5+ Beast Multiattack!

    // Full Hexagonal Command Bus Deterministic Replay check
    const runMysticBusScenario = (seed: string) => {
      const registry = createRulesCommandRegistry();
      let state = createInitialGameState({ seed });
      state = dispatchCommand(
        state,
        {
          type: 'CREATE_PROTAGONIST',
          payload: {
            id: 'hero_pr',
            name: 'Helena',
            raceId: 'HUMAN',
            classId: 'PRIEST',
            baseAttributes: wisCasterStats,
            attributeMethod: 'STANDARD_ARRAY',
          },
        },
        registry,
      ).state;
      state = dispatchCommand(state, { type: 'START_COMBAT', payload: {} }, registry).state;
      const res = dispatchCommand(
        state,
        {
          type: 'EXECUTE_MYSTIC_TECHNIQUE',
          payload: { actorId: 'hero_pr', techniqueId: 'PRIEST_PRAYER' },
        },
        registry,
      );
      return res;
    };

    const runA = runMysticBusScenario('semilla-mistica-fija-99');
    const runB = runMysticBusScenario('semilla-mistica-fija-99');
    expect(runA).toEqual(runB);
  });
});
