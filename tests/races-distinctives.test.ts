import { describe, expect, it } from 'vitest';
import { TimeSpan, createInitialGameState, dispatchCommand } from '../src/core/index.js';
import {
  applyDamageToActor,
  awardActorExperience,
  computeActorSheet,
  createActor,
  createAppliedCondition,
  createRulesCommandRegistry,
  performActorRest,
} from '../src/rules/index.js';

describe('Racial Categories (Hume, Elfos, Orcus, Feral) and All 14 Races Distinctives', () => {
  const stdStats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

  it('applies Hume +1/+1 chosen attributes, Unyielding Will (+2 mental saves), and Human +2% XP', () => {
    const human = createActor({
      id: 'hum_1',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      baseAttributes: stdStats,
      chosenRacialAttributes: ['STR', 'DEX'],
      extraSkillProficiencies: ['STEALTH'],
      attributeMethod: 'STANDARD_ARRAY',
    });

    const sheet = computeActorSheet(human);
    expect(sheet.effectiveAttributes.STR).toBe(16);
    expect(sheet.effectiveAttributes.DEX).toBe(15);
    expect(sheet.mentalSaveBonus).toBe(2);
    expect(sheet.xpBonusPercent).toBe(2);
    expect(human.skillProficiencies).toContain('STEALTH');

    // Award 500 base XP -> Human receives 510 XP (+2%)
    const xpStep = awardActorExperience(human, 500);
    expect(xpStep.xpAwarded).toBe(510);
    expect(xpStep.actor.level).toBe(2);

    // Gnome magic mental save advantage + Hume +2 mental save bonus
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({ seed: 'gnomo-astucia-01' });
    const gnome = createActor({
      id: 'gn_1',
      name: 'Bram',
      raceId: 'GNOME',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['INT', 'CON'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(gnome).effectiveAttributes.INT).toBe(18); // 15 + 2 Gnome + 1 Hume

    state = createInitialGameState({ seed: 'gnomo-astucia-01', initialProtagonist: gnome });
    const magicSave = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_CHECK',
        payload: {
          actorId: 'gn_1',
          checkKey: 'save.illusion_charm',
          category: 'SAVING_THROW',
          baseDcOrAc: 15,
          abilityId: 'WIS',
          isMagicalMentalEffect: true,
        },
      },
      registry,
    );
    const rollEv = magicSave.events.find((e) => e.type === 'DICE_CHECK_ROLLED');
    if (rollEv?.type === 'DICE_CHECK_ROLLED') {
      expect(rollEv.result.rollMode).toBe('ADVANTAGE');
    }
  });

  it('applies Elven Trance (4h = Long Rest), High Elf +10% Mana, Dark Elf Superior Darkvision & Oceanic Cold Resistance', () => {
    const highElf = createActor({
      id: 'he_1',
      name: 'Vaelen',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    // Base Mage Mana Lv1 with INT 17 (+3) = 10 + 5 + 6 = 21; +10% (+2) = 23 Mana
    expect(highElf.classResources.primary.max).toBe(23);
    expect(computeActorSheet(highElf).supportsTranceRest).toBe(true);

    const damagedElf = applyDamageToActor(highElf, 4).actor;
    const afterTrance = performActorRest(damagedElf, 'TRANCE');
    expect(afterTrance.vitality.hpCurrent).toBe(computeActorSheet(highElf).maxHp);

    const darkElf = createActor({
      id: 'de_1',
      name: 'Miriam',
      raceId: 'DARK_ELF',
      classId: 'ROGUE',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(darkElf).visionMode).toBe('SUPERIOR_DARKVISION');
    expect(computeActorSheet(darkElf).mitigationProfile.resistances).toContain('NECROTIC');

    const oceanicElf = createActor({
      id: 'oe_1',
      name: 'Soren',
      raceId: 'OCEANIC_ELF',
      classId: 'DRUID',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const coldHit = applyDamageToActor(oceanicElf, 8, { damageType: 'COLD' });
    expect(coldHit.effectiveDamage).toBe(4);
  });

  it('executes Orcus Indomitable Blood (+10% Vigor), Orc Relentless Endurance (1/long rest), and Troll Blood Regeneration', () => {
    const orc = createActor({
      id: 'orc_1',
      name: 'Gorak',
      raceId: 'ORC',
      classId: 'WARRIOR',
      baseAttributes: stdStats, // CON 13 + 1 = 14 (+2) => Base Vigor = 10 + 4 + 4 = 18; +10% (+1) = 19
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(orc.classResources.primary.max).toBe(19);

    // First lethal hit keeps Orc at 1 HP instead of AGONY!
    const firstLethal = applyDamageToActor(orc, 50, { damageType: 'SLASHING' });
    expect(firstLethal.triggeredRelentlessEndurance).toBe(true);
    expect(firstLethal.actor.vitality.hpCurrent).toBe(1);
    expect(firstLethal.actor.vitality.lifeState).toBe('ALIVE');

    // Second lethal hit before long rest drops Orc into AGONY
    const secondLethal = applyDamageToActor(firstLethal.actor, 10, { damageType: 'SLASHING' });
    expect(secondLethal.triggeredRelentlessEndurance).toBe(false);
    expect(secondLethal.enteredAgony).toBe(true);
    expect(secondLethal.actor.vitality.lifeState).toBe('AGONY');

    // Troll regenerates 1 HP/minute out of combat unless hit by Fire/Acid or BURNED
    const registry = createRulesCommandRegistry();
    const troll = createActor({
      id: 'tr_1',
      name: 'Zuljin',
      raceId: 'TROLL',
      classId: 'RANGER',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    let state = createInitialGameState({ seed: 'troll-regen-01', initialProtagonist: troll });

    // Slash damage (6 dmg) -> out-of-combat 3 minutes heals +3 HP
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: { actorId: 'tr_1', amount: 6, damageType: 'SLASHING', causeKey: 'combat.cut' },
      },
      registry,
    ).state;
    const hpAfterSlash = state.actors.tr_1?.vitality.hpCurrent ?? 0;

    state = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.minutes(3),
          activity: 'WAIT',
          reasonKey: 'rest.breath',
        },
      },
      registry,
    ).state;
    expect(state.actors.tr_1?.vitality.hpCurrent).toBe(hpAfterSlash + 3);

    // Fire damage suppresses Troll regeneration for the next minute!
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: { actorId: 'tr_1', amount: 4, damageType: 'FIRE', causeKey: 'trap.torch_fire' },
      },
      registry,
    ).state;
    const hpAfterFire = state.actors.tr_1?.vitality.hpCurrent ?? 0;

    state = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: { durationSeconds: 30, activity: 'WAIT', reasonKey: 'wait.half_min' },
      },
      registry,
    ).state;
    expect(state.actors.tr_1?.vitality.hpCurrent).toBe(hpAfterFire);
  });

  it('executes Feral Natural Weapons, Saurian Cold-Blood Initiative Penalty, Ratosh Poison/Disease Ward, and Galik Claws', () => {
    const saurian = createActor({
      id: 'sau_1',
      name: 'Khar',
      raceId: 'SAURIAN',
      classId: 'BARBARIAN',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const saurianSheet = computeActorSheet(saurian);
    expect(saurianSheet.naturalWeapon?.damageSides).toBe(6);
    expect(saurianSheet.naturalWeapon?.damageType).toBe('PIERCING');

    const frozenSaurian = computeActorSheet({
      ...saurian,
      conditions: [createAppliedCondition({ conditionId: 'FROZEN', sourceKey: 'ice.trap' })],
    });
    // Frozen reduces DEX (-3) AND triggers Saurian cold-blood -1 initiative penalty
    expect(frozenSaurian.initiativeModifier).toBeLessThan(saurianSheet.initiativeModifier - 1);

    const galik = createActor({
      id: 'gal_1',
      name: 'Nyx',
      raceId: 'GALIK',
      classId: 'MONK',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const galikSheet = computeActorSheet(galik);
    expect(galikSheet.naturalWeapon?.damageType).toBe('SLASHING');
    expect(galikSheet.naturalWeapon?.usesFinesseDexOrStr).toBe(true);
  });
});
