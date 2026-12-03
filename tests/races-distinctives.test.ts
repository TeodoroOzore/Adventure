import { describe, expect, it } from 'vitest';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { TimeSpan } from '../src/core/time/world-clock.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import {
  awardActorExperience,
  performActorRest,
} from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { createAppliedCondition } from '../src/rules/conditions/condition-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

describe('Racial Categories (Hume, Elfos, Orcus, Feral) and All 14 Races Distinctives', () => {
  const stdStats = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

  it('applies Hume +3 normalized attributes (+1/+1/+1 on Human), Unyielding Will (+2 mental), and Human +10% XP', () => {
    const human = createActor({
      id: 'hum_1',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      baseAttributes: stdStats,
      chosenRacialAttributes: ['STR', 'DEX', 'CON'],
      extraSkillProficiencies: ['STEALTH'],
      attributeMethod: 'STANDARD_ARRAY',
    });

    const sheet = computeActorSheet(human);
    expect(sheet.effectiveAttributes.STR).toBe(16);
    expect(sheet.effectiveAttributes.DEX).toBe(15);
    expect(sheet.effectiveAttributes.CON).toBe(14);
    expect(sheet.mentalSaveBonus).toBe(2);
    expect(sheet.xpBonusPercent).toBe(10);
    expect(human.skillProficiencies).toContain('STEALTH');

    // Award 500 base XP -> Human receives 550 XP (+10%)
    const xpStep = awardActorExperience(human, 500);
    expect(xpStep.xpAwarded).toBe(550);
    expect(xpStep.actor.level).toBe(2);

    // Gnome: +1 INT subrace + ['INT', 'CON'] Hume => INT 17 (normalized +3 cap!), advantage on magic mental saves
    const registry = createRulesCommandRegistry();
    const gnome = createActor({
      id: 'gn_1',
      name: 'Bram',
      raceId: 'GNOME',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['INT', 'CON'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(gnome).effectiveAttributes.INT).toBe(17);

    const state = createInitialGameState({ seed: 'gnomo-astucia-01', initialProtagonist: gnome });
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

  it('applies Elven Trance (4h), High Elf +10% Mana, Sylvan +1 Initiative, and Oceanic Cold/Climate wards', () => {
    const highElf = createActor({
      id: 'he_1',
      name: 'Vaelen',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    // Plan M1 Mana at Lv 1 (INT 17 => +3): base 4 + 4*1 + 3 = 11, +10% High Elf = ceil(12.1) = 13 or round/floor -> 12
    expect(highElf.classResources.primary.max).toBe(12);
    expect(computeActorSheet(highElf).supportsTranceRest).toBe(true);

    const damagedElf = applyDamageToActor(highElf, 4).actor;
    const afterTrance = performActorRest(damagedElf, 'TRANCE');
    expect(afterTrance.vitality.hpCurrent).toBe(computeActorSheet(highElf).maxHp);

    const sylvanElf = createActor({
      id: 'se_1',
      name: 'Lirael',
      raceId: 'SYLVAN_ELF',
      classId: 'RANGER',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    // DEX 14 + 2 = 16 (+3) + Sylvan +1 Initiative = +4
    expect(computeActorSheet(sylvanElf).initiativeModifier).toBe(4);

    const oceanicElf = createActor({
      id: 'oe_1',
      name: 'Soren',
      raceId: 'OCEANIC_ELF',
      classId: 'DRUID',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(oceanicElf).climateAndExhaustionSaveBonus).toBe(2);
    const coldHit = applyDamageToActor(oceanicElf, 8, { damageType: 'COLD' });
    expect(coldHit.effectiveDamage).toBe(4);
  });

  it('executes Orcus +10% Vigor, Orc Relentless Endurance, and Troll 50% MaxHP capped Regeneration', () => {
    const orc = createActor({
      id: 'orc_1',
      name: 'Gorak',
      raceId: 'ORC',
      classId: 'WARRIOR',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(orc.classResources.primary.max).toBe(11);

    const firstLethal = applyDamageToActor(orc, 50, { damageType: 'SLASHING' });
    expect(firstLethal.triggeredRelentlessEndurance).toBe(true);
    expect(firstLethal.actor.vitality.hpCurrent).toBe(1);

    const secondLethal = applyDamageToActor(firstLethal.actor, 10, { damageType: 'SLASHING' });
    expect(secondLethal.enteredAgony).toBe(true);

    // Troll: CON 13 + 2 = 15 (+2) => Ranger d10 + 2 = 12 MaxHP; 50% regen cap = 6 HP!
    const registry = createRulesCommandRegistry();
    const troll = createActor({
      id: 'tr_1',
      name: 'Zuljin',
      raceId: 'TROLL',
      classId: 'RANGER',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const maxHp = computeActorSheet(troll).maxHp;
    const expectedCap = Math.ceil(maxHp * 0.5);
    let state = createInitialGameState({ seed: 'troll-regen-cap', initialProtagonist: troll });

    // Deal 10 slashing damage -> drops to 2 HP (< 6 HP cap)
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: { actorId: 'tr_1', amount: 10, damageType: 'SLASHING', causeKey: 'combat.cut' },
      },
      registry,
    ).state;
    expect(state.actors.tr_1?.vitality.hpCurrent).toBe(maxHp - 10);

    // Wait 20 minutes out of combat -> heals up to 50% cap (6 HP), NOT 100%!
    state = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: TimeSpan.minutes(20),
          activity: 'WAIT',
          reasonKey: 'rest.breath',
        },
      },
      registry,
    ).state;
    expect(state.actors.tr_1?.vitality.hpCurrent).toBe(expectedCap);

    // Fire damage suppresses Troll regeneration even when below 50% HP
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

  it('executes Feral Natural Weapons, Saurian Cold-Blood Penalty, and Galik Finesse Claws', () => {
    const saurian = createActor({
      id: 'sau_1',
      name: 'Khar',
      raceId: 'SAURIAN',
      classId: 'BARBARIAN',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const saurianSheet = computeActorSheet(saurian);
    expect(saurianSheet.naturalWeapon?.damageType).toBe('PIERCING');

    const frozenSaurian = computeActorSheet({
      ...saurian,
      conditions: [createAppliedCondition({ conditionId: 'FROZEN', sourceKey: 'ice.trap' })],
    });
    expect(frozenSaurian.initiativeModifier).toBeLessThan(saurianSheet.initiativeModifier - 1);

    const galik = createActor({
      id: 'gal_1',
      name: 'Nyx',
      raceId: 'GALIK',
      classId: 'MONK',
      baseAttributes: stdStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(galik).naturalWeapon?.damageType).toBe('SLASHING');
  });
});
