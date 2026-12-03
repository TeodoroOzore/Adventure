import { describe, expect, it } from 'vitest';
import { CLASS_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { getClassResourceLabel, getDamageTypeLabel } from '../src/i18n/character-labels.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { awardActorExperience } from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
} from '../src/rules/classes/class-registry.js';
import { executePaladinOathSmite } from '../src/rules/classes/hybrid/paladin/paladin-mechanics.js';
import {
  activateBarbarianFuryState,
  gainBarbarianFury,
} from '../src/rules/classes/martial/barbarian/barbarian-mechanics.js';
import { meditateMonkVigorToKi } from '../src/rules/classes/martial/monk/monk-mechanics.js';
import { triggerRogueSubterfugeGain } from '../src/rules/classes/martial/rogue/rogue-mechanics.js';
import { triggerWarriorAdrenaline } from '../src/rules/classes/martial/warrior/warrior-mechanics.js';
import {
  castDruidSpellAndChargeEssence,
  transformDruidWildShape,
} from '../src/rules/classes/mystic/druid/druid-mechanics.js';
import {
  castMageSpellWithErudition,
  chargeMageErudition,
} from '../src/rules/classes/mystic/mage/mage-mechanics.js';
import { castSorcererSpellWithMetamagic } from '../src/rules/classes/mystic/sorcerer/sorcerer-mechanics.js';
import {
  releaseSummonerBond,
  reserveSummonerBondForCreature,
} from '../src/rules/classes/mystic/summoner/summoner-mechanics.js';
import { adjustWarlockPatronFavor } from '../src/rules/classes/mystic/warlock/warlock-mechanics.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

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
      } else if (classId === 'SHAMAN' || classId === 'BARD') {
        expect(actor.classResources.primary.id).toBe('MANA');
        expect(actor.classResources.secondary.id).toBe('VIGOR');
      } else {
        expect(actor.classResources.primary.id).toBe('VIGOR');
        expect(actor.classResources.secondary.id).toBe('MANA');
      }

      const lv20Prog = getClassProgressionAtLevel(classId, 20);
      expect(lv20Prog.unlockedFeatureKeys.length).toBeGreaterThanOrEqual(7);
    }

    expect(getDamageTypeLabel('RADIANT', 'es')).toBe('Sagrado');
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
    monk = meditateMonkVigorToKi(monk, 4);
    expect(monk.classResources.secondary.current).toBe(3);
    expect(computeActorSheet(monk).progression.hasDiamondSoulAllSaves).toBe(true);
    expect(computeActorSheet(monk).progression.martialArtsDieSides).toBe(12);

    // Barbarian: Fury ignites on Turn 1 via Vigor, activates 50% physical damage resistance, Lv20 Primal Champion grants +4 STR/CON up to 24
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

    // Advance Barbarian to Lv20 with ASIs + Primal Champion (+4 STR/CON) reaching exact 24 cap!
    const leveledBarb = awardActorExperience(barb, 400_000, {
      8: { abilityIncreases: { STR: 2 } },
      12: { abilityIncreases: { STR: 2 } },
      16: { abilityIncreases: { CON: 2 } },
      19: { featId: 'TOUGH' },
    }).actor;
    expect(leveledBarb.level).toBe(20);
    expect(computeActorSheet(leveledBarb).effectiveAttributes.STR).toBe(24); // 15 + 1 Goliath + 1 Hume + 4 ASI + 4 Primal Champion -> clamped to 24!
  });

  it('executes Mystic mechanics: Mage Erudition recall, Sorcerer Metamagic molding, Warlock Patron Favor/Breach, Summoner Bond reservation, and Druid Wild Essence cycle', () => {
    // Mage: charges Erudition via cantrips/analysis and spends it to reduce Mana cost or raise DC
    let mage = createActor({
      id: 'mg_1',
      name: 'Rowan',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 9,
      baseAttributes: casterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(mage.classResources.secondary.id).toBe('ERUDITION');
    expect(mage.classResources.secondary.current).toBe(0);
    mage = chargeMageErudition(mage, 'ANALYZE_ENEMY'); // +2 Erudition
    mage = chargeMageErudition(mage, 'CANTRIP'); // +1 Erudition => 3
    expect(mage.classResources.secondary.current).toBe(3);

    const castRes = castMageSpellWithErudition(mage, 3, {
      spendEruditionForManaDiscount: 2, // -4 Mana off base 10 = 6 Mana
      spendEruditionForDcBoost: 1, // +1 DC
    });
    expect(castRes.manaSpent).toBe(6);
    expect(castRes.spellDcBonus).toBe(1);
    expect(castRes.actor.classResources.secondary.current).toBe(0);

    // Sorcerer: Metamagic molds damage, targets, range, or heightened saves; Lv17+ allows dual metamagic
    const sorc = createActor({
      id: 'so_1',
      name: 'Lyra',
      raceId: 'DARK_ELF',
      classId: 'SORCERER',
      level: 17,
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(sorc).mitigationProfile.resistances).toContain('FIRE');
    const metaRes = castSorcererSpellWithMetamagic(sorc, 2, [
      'EMPOWERED_SPELL',
      'HEIGHTENED_SPELL',
    ]);
    expect(metaRes.metamagicSpent).toBe(3);
    expect(metaRes.appliedMods).toEqual(['EMPOWERED_SPELL', 'HEIGHTENED_SPELL']);

    // Warlock: Patron contract grants Favor on fulfillment and subtracts Favor on breach
    let warlock = createActor({
      id: 'wl_1',
      name: 'Malakor',
      raceId: 'HUMAN',
      classId: 'WARLOCK',
      level: 5,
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
      level: 5,
      baseAttributes: casterStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const maxBond = summoner.classResources.secondary.max;
    summoner = reserveSummonerBondForCreature(summoner, 4, maxBond - 1);
    expect(summoner.classResources.secondary.reserved).toBe(maxBond - 1);
    expect(summoner.classResources.secondary.current).toBe(1);
    // Attempting to summon an entity requiring 2 Bond fails when only 1 Bond is available
    expect(() => reserveSummonerBondForCreature(summoner, 4, 2)).toThrow();
    // Voluntarily releasing the creature restores Bond capacity
    summoner = releaseSummonerBond(summoner, maxBond - 1);
    expect(summoner.classResources.secondary.reserved).toBe(0);
    expect(summoner.classResources.secondary.current).toBe(maxBond);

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
    druid = transformDruidWildShape(druid, 'BEAST_DIRE_WOLF');
    expect(druid.activeClassStates.wildShapeFormId).toBe('BEAST_DIRE_WOLF');
    expect(druid.vitality.tempHp).toBeGreaterThanOrEqual(28);
    const essenceAfterShift = druid.classResources.secondary.current;
    druid = castDruidSpellAndChargeEssence(druid, 1);
    expect(druid.classResources.secondary.current).toBe(essenceAfterShift + 1);
  });

  it('executes Hybrid dual-resource synergies (Paladin Smite & Charisma Aura, Bard Jack of All Trades, Shaman Trance & Totems)', () => {
    let paladin = createActor({
      id: 'pal_1',
      name: 'Helena',
      raceId: 'HUMAN',
      classId: 'PALADIN',
      level: 7,
      baseAttributes: { STR: 15, DEX: 10, CON: 13, INT: 8, WIS: 12, CHA: 14 },
      chosenRacialAttributes: ['STR', 'CHA', 'CON'], // Human +1/+1/+1: CHA 15 (+2) => +2 to all saving throws!
      attributeMethod: 'STANDARD_ARRAY',
    });
    const palSheet = computeActorSheet(paladin);
    expect(palSheet.savingThrowModifiers.DEX).toBe(2); // DEX(0) + Aura(+2) = +2
    const smiteRes = executePaladinOathSmite(paladin, 2, { polarity: 'RADIANT' });
    expect(smiteRes.bonusDamageDiceCount).toBe(3);
    expect(smiteRes.bonusDamageDieSides).toBe(8);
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
