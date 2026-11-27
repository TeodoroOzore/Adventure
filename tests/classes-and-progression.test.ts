import { describe, expect, it } from 'vitest';
import { CLASS_IDS, createInitialGameState, dispatchCommand } from '../src/core/index.js';
import { getClassResourceLabel, getDamageTypeLabel } from '../src/i18n/index.js';
import {
  activateBarbarianFuryState,
  adjustWarlockPatronFavor,
  applyDamageToActor,
  awardActorExperience,
  castDruidSpellAndChargeEssence,
  castMageSpellWithConcentration,
  castSorcererSpellWithMetamagic,
  chargeMageConcentration,
  computeActorSheet,
  createActor,
  createRulesCommandRegistry,
  executePaladinOathSmite,
  gainBarbarianFury,
  getClassDefinition,
  getClassProgressionAtLevel,
  meditateMonkVigorToKi,
  releaseSummonerBond,
  reserveSummonerBondForCreature,
  transformDruidWildShape,
  triggerRogueSubterfugeGain,
  triggerWarriorAdrenaline,
} from '../src/rules/index.js';

describe('All 14 Classes: Symmetric Dual Resources, Unique Mechanics, and Progression 1..20', () => {
  const stdStats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;
  const casterStats = { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 } as const;

  it('initializes exact symmetric 2-resource tuples and 1..20 milestones for all 14 classes', () => {
    for (const classId of CLASS_IDS) {
      const def = getClassDefinition(classId);
      const actor = createActor({
        id: `cls_${classId}`,
        name: `Hero_${classId}`,
        raceId: 'HUMAN',
        classId,
        baseAttributes: def.archetype === 'MYSTIC' ? casterStats : stdStats,
        attributeMethod: 'STANDARD_ARRAY',
      });

      expect(getClassResourceLabel(actor.classResources.primary.id, 'es').length).toBeGreaterThan(
        0,
      );
      expect(getClassResourceLabel(actor.classResources.secondary.id, 'es').length).toBeGreaterThan(
        0,
      );

      if (def.archetype === 'MARTIAL') {
        expect(actor.classResources.primary.id).toBe('VIGOR');
      } else if (def.archetype === 'MYSTIC') {
        expect(actor.classResources.primary.id).toBe('MANA');
      } else {
        expect(actor.classResources.primary.id).toBe('VIGOR');
        expect(actor.classResources.secondary.id).toBe('MANA');
      }

      const lv20Prog = getClassProgressionAtLevel(classId, 20);
      expect(lv20Prog.unlockedFeatureKeys.length).toBeGreaterThanOrEqual(7);
    }

    expect(getDamageTypeLabel('RADIANT', 'es')).toBe('Radiante');
    expect(getDamageTypeLabel('NECROTIC', 'es')).toBe('Necrótico');
  });

  it('executes Martial mechanics: Warrior Adrenaline & 4 attacks, Rogue Subterfuge/Reliable Talent, Monk Ki, Barbarian Fury 50% physical mitigation & Lv20 24 cap', () => {
    // Warrior: Adrenaline starts at 0, builds on hits/crits, Lv20 reaches 4 attacks and 19-20 crit
    let warrior = createActor({
      id: 'w_1',
      name: 'Garrick',
      raceId: 'DWARF',
      classId: 'WARRIOR',
      level: 20,
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(warrior.classResources.secondary.id).toBe('ADRENALINE');
    expect(warrior.classResources.secondary.current).toBe(0);
    warrior = triggerWarriorAdrenaline(warrior, 'CRITICAL_HIT');
    expect(warrior.classResources.secondary.current).toBe(2);
    expect(computeActorSheet(warrior).progression.attacksPerAction).toBe(4);
    expect(computeActorSheet(warrior).progression.criticalHitMinNaturalRoll).toBe(19);

    // Rogue: Expertise double proficiency, Sneak Attack 10d6 at Lv20, Reliable Talent floors 2..9 to 10 while preserving nat 1 CRITICAL_FAILURE
    let rogue = createActor({
      id: 'r_1',
      name: 'Kael',
      raceId: 'GOBLIN',
      classId: 'ROGUE',
      level: 11,
      baseAttributes: { STR: 8, DEX: 15, CON: 13, INT: 14, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(rogue).progression.sneakAttackDiceCount).toBe(6);
    expect(computeActorSheet(rogue).progression.hasReliableTalent).toBe(true);
    const maxSub = rogue.classResources.secondary.max;
    rogue = {
      ...rogue,
      classResources: {
        ...rogue.classResources,
        secondary: { ...rogue.classResources.secondary, current: maxSub - 1 },
      },
    };
    rogue = triggerRogueSubterfugeGain(rogue);
    expect(rogue.classResources.secondary.current).toBe(maxSub);

    // Monk: Vigor -> Ki meditation, Diamond Soul all 6 saves at Lv14+, d12 martial die at Lv20
    let monk = createActor({
      id: 'm_1',
      name: 'Shen',
      raceId: 'SYLVAN_ELF',
      classId: 'MONK',
      level: 20,
      baseAttributes: { STR: 10, DEX: 15, CON: 13, INT: 8, WIS: 14, CHA: 12 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    monk = {
      ...monk,
      classResources: {
        ...monk.classResources,
        secondary: { ...monk.classResources.secondary, current: 1 },
      },
    };
    monk = meditateMonkVigorToKi(monk, 2);
    expect(monk.classResources.secondary.current).toBe(2);
    expect(computeActorSheet(monk).progression.hasDiamondSoulAllSaves).toBe(true);
    expect(computeActorSheet(monk).progression.martialArtsDieSides).toBe(12);

    // Barbarian: Fury accumulates, activates 50% physical damage resistance, Lv20 allows STR/CON up to 24
    let barb = createActor({
      id: 'b_1',
      name: 'Torstein',
      raceId: 'GOLIATH',
      classId: 'BARBARIAN',
      level: 5,
      baseAttributes: stdStats,
      chosenRacialAttributes: ['STR', 'CON'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    barb = gainBarbarianFury(barb, 'BELOW_HALF_HP'); // +3 Fury
    barb = activateBarbarianFuryState(barb);
    expect(barb.activeClassStates.furyActive).toBe(true);
    const hitInFury = applyDamageToActor(barb, 9, { damageType: 'SLASHING' });
    expect(hitInFury.effectiveDamage).toBe(4); // 50% physical resistance floored!

    // Advance Barbarian to Lv20 with ASIs pushing STR beyond 20 up to 22 (under 24 cap!)
    const leveledBarb = awardActorExperience(barb, 400_000, {
      8: { abilityIncreases: { STR: 2 } },
      12: { abilityIncreases: { STR: 2 } },
      16: { abilityIncreases: { STR: 2 } },
      19: { featId: 'TOUGH' },
    }).actor;
    expect(leveledBarb.level).toBe(20);
    expect(computeActorSheet(leveledBarb).effectiveAttributes.STR).toBe(23); // 15 + 1 Goliath + 1 Hume + 6 ASI = 23 <= 24 cap!
  });

  it('executes Mystic mechanics: Mage Concentration recall, Sorcerer Metamagic molding, Warlock Patron Favor/Breach, Summoner Bond reservation, and Druid Wild Essence cycle', () => {
    // Mage: charges Concentration via cantrips/analysis and spends it to reduce Mana cost or raise DC
    let mage = createActor({
      id: 'mg_1',
      name: 'Rowan',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 9,
      baseAttributes: casterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(mage.classResources.secondary.current).toBe(0);
    mage = chargeMageConcentration(mage, 'ANALYZE_ENEMY'); // +2 Concentration
    mage = chargeMageConcentration(mage, 'CANTRIP'); // +1 Concentration => 3
    expect(mage.classResources.secondary.current).toBe(3);

    const castRes = castMageSpellWithConcentration(mage, 3, {
      spendConcentrationForManaDiscount: 2, // -4 Mana off base 10 = 6 Mana
      spendConcentrationForDcBoost: 1, // +1 DC
    });
    expect(castRes.manaSpent).toBe(6);
    expect(castRes.spellDcBonus).toBe(1);
    expect(castRes.actor.classResources.secondary.current).toBe(0);

    // Sorcerer: Metamagic molds damage, targets, altered states, or self-boons; Lv17+ allows dual metamagic
    const sorc = createActor({
      id: 'so_1',
      name: 'Lyra',
      raceId: 'DARK_ELF',
      classId: 'SORCERER',
      subclassOrPactId: 'BLOOD_IGNIS',
      level: 17,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(sorc).mitigationProfile.resistances).toContain('FIRE');
    const metaRes = castSorcererSpellWithMetamagic(sorc, 2, [
      'EMPOWER_DAMAGE',
      'INFLICT_ALTERED_STATE',
    ]);
    expect(metaRes.metamagicSpent).toBe(2);
    expect(metaRes.appliedMods).toEqual(['EMPOWER_DAMAGE', 'INFLICT_ALTERED_STATE']);

    // Warlock: Patron contract grants Favor on fulfillment and subtracts Favor on breach
    let warlock = createActor({
      id: 'wl_1',
      name: 'Malakor',
      raceId: 'HUMAN',
      classId: 'WARLOCK',
      subclassOrPactId: 'PATRON_ASH_COURT',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const startFavor = warlock.classResources.secondary.current;
    warlock = adjustWarlockPatronFavor(warlock, 'CLAUSE_FULFILLED');
    expect(warlock.classResources.secondary.current).toBe(startFavor + 2);
    warlock = adjustWarlockPatronFavor(warlock, 'CLAUSE_BREACHED');
    expect(warlock.classResources.secondary.current).toBe(startFavor);

    // Summoner: reserves Bond permanently per active creature, blocks summon if insufficient Bond, frees Bond on release
    let summoner = createActor({
      id: 'su_1',
      name: 'Vesper',
      raceId: 'GNOME',
      classId: 'SUMMONER',
      level: 5, // Bond max = 3 + 2 = 5
      baseAttributes: casterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    summoner = reserveSummonerBondForCreature(summoner, 4, 3);
    expect(summoner.classResources.secondary.reserved).toBe(3);
    expect(summoner.classResources.secondary.current).toBe(2);
    // Attempting to summon a major entity requiring 3 Bond fails when only 2 Bond is available
    expect(() => reserveSummonerBondForCreature(summoner, 4, 3)).toThrow();
    // Releasing the creature restores Bond capacity
    summoner = releaseSummonerBond(summoner, 3);
    expect(summoner.classResources.secondary.reserved).toBe(0);
    expect(summoner.classResources.secondary.current).toBe(5);

    // Druid: Wild Shape spends Wild Essence, and at Lv13+ casts spells & recharges Wild Essence while transformed!
    let druid = createActor({
      id: 'dr_1',
      name: 'Oren',
      raceId: 'SYLVAN_ELF',
      classId: 'DRUID',
      level: 13,
      baseAttributes: { STR: 10, DEX: 14, CON: 13, INT: 12, WIS: 15, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    druid = transformDruidWildShape(druid, 'SHADOW_STALKER_WOLF', 3);
    expect(druid.activeClassStates.wildShapeFormId).toBe('SHADOW_STALKER_WOLF');
    expect(druid.vitality.tempHp).toBe(39);
    const essenceAfterShift = druid.classResources.secondary.current;
    druid = castDruidSpellAndChargeEssence(druid, 1);
    expect(druid.classResources.secondary.current).toBe(essenceAfterShift + 2);
  });

  it('executes Hybrid dual-resource synergies (Paladin Smite & Charisma Aura, Bard Jack of All Trades, Shaman Trance & Totems)', () => {
    let paladin = createActor({
      id: 'pal_1',
      name: 'Helena',
      raceId: 'HUMAN',
      classId: 'PALADIN',
      subclassOrPactId: 'OATH_VIGIL',
      level: 6,
      baseAttributes: { STR: 15, DEX: 10, CON: 13, INT: 8, WIS: 12, CHA: 14 },
      chosenRacialAttributes: ['STR', 'CHA', 'CON'], // Human +1/+1/+1: CHA 15 (+2) => +2 to all saving throws!
      attributeMethod: 'STANDARD_ARRAY',
    });
    const palSheet = computeActorSheet(paladin);
    expect(palSheet.savingThrowModifiers.DEX).toBe(2); // DEX(0) + Aura(+2) = +2
    const smiteRes = executePaladinOathSmite(paladin, 2, 4);
    expect(smiteRes.bonusDamageDiceD8).toBe(3);
    paladin = smiteRes.actor;
    expect(paladin.classResources.primary.current).toBeLessThan(paladin.classResources.primary.max);
    expect(paladin.classResources.secondary.current).toBeLessThan(
      paladin.classResources.secondary.max,
    );

    // Bard Lv10: Jack of All Trades adds half proficiency (+2) to non-proficient skills & initiative
    const bard = createActor({
      id: 'brd_1',
      name: 'Julian',
      raceId: 'GALIK',
      classId: 'BARD',
      level: 10,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const bardSheet = computeActorSheet(bard);
    expect(bardSheet.progression.bardicInspirationDieSides).toBe(10);
    // STR is 8 (-1), non-proficient in ATHLETICS, Jack of All Trades at Lv10 (+4/2 = +2) => -1 + 2 = +1!
    expect(bardSheet.skillModifiers.ATHLETICS).toBe(1);

    // Shaman Lv20: 4 simultaneous totems & Spirit Trance support
    const shaman = createActor({
      id: 'shm_1',
      name: 'Kaelen',
      raceId: 'ORC',
      classId: 'SHAMAN',
      level: 20,
      baseAttributes: { STR: 12, DEX: 13, CON: 14, INT: 8, WIS: 15, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const shmSheet = computeActorSheet(shaman);
    expect(shmSheet.supportsTranceRest).toBe(true);
    expect(shmSheet.progression.maxActiveTotems).toBe(4);

    // Reliable Talent verification through Command Bus (Rogue Lv11)
    const registry = createRulesCommandRegistry();
    const rogueLv11 = createActor({
      id: 'rog_bus',
      name: 'Vex',
      raceId: 'RATOSH',
      classId: 'ROGUE',
      level: 11,
      baseAttributes: { STR: 8, DEX: 15, CON: 13, INT: 14, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    let state = createInitialGameState({
      seed: 'talento-fiable-99',
      initialProtagonist: rogueLv11,
    });
    for (let i = 0; i < 12; i += 1) {
      const step = dispatchCommand(
        state,
        {
          type: 'PERFORM_ACTOR_CHECK',
          payload: {
            actorId: 'rog_bus',
            checkKey: `stealth.test_${i}`,
            category: 'SKILL_CHECK',
            baseDcOrAc: 20,
            skillId: 'STEALTH',
          },
        },
        registry,
      );
      state = step.state;
      const rollEv = step.events.find((e) => e.type === 'DICE_CHECK_ROLLED');
      if (rollEv?.type === 'DICE_CHECK_ROLLED') {
        if (rollEv.result.outcome === 'CRITICAL_FAILURE') {
          expect(rollEv.result.naturalRoll).toBe(1);
        } else {
          expect(rollEv.result.naturalRoll).toBeGreaterThanOrEqual(10);
        }
      }
    }
  });
});
