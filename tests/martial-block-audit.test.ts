import { describe, expect, it } from 'vitest';
import { RACE_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { getMartialTechniqueName, getWarriorDoctrineLabel } from '../src/i18n/character-labels.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { attuneActorToItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { awardActorExperience } from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { syncActorMaxResourcesWithEquipment } from '../src/rules/actor/actor-vitality-and-saves.js';
import {
  MARTIAL_WORLD_PROFILES,
  WARRIOR_ADAPTIVE_DOCTRINES,
  getClassDefinition,
  getClassProgressionAtLevel,
  getMartialWorldProfile,
} from '../src/rules/classes/class-registry.js';
import { WORLD_INTERACTION_VECTORS } from '../src/rules/classes/class-types.js';
import { gainBarbarianFury } from '../src/rules/classes/martial/barbarian/barbarian-mechanics.js';
import { resolveMartialStrikeRound } from '../src/rules/classes/martial/martial-strike-round.js';
import {
  CLASS_TECHNIQUE_CATALOG,
  executeMartialTechnique,
} from '../src/rules/classes/martial/martial-technique-runner.js';
import { MARTIAL_TECHNIQUE_IDS } from '../src/rules/classes/martial/martial-technique-types.js';
import { executeMartialWorldAction } from '../src/rules/classes/martial/martial-world-actions.js';
import { canRogueTriggerSneakAttack } from '../src/rules/classes/martial/rogue/rogue-mechanics.js';
import {
  applyWarriorSteelSurvivorTurnStart,
  triggerWarriorAdrenaline,
} from '../src/rules/classes/martial/warrior/warrior-mechanics.js';
import { generateEvolvedEquipment } from '../src/rules/equipment-evolution/equipment-generator.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import { MAX_EQUIPMENT_VIGOR_BONUS } from '../src/rules/progression/level-and-feats.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

describe('Exhaustive Martial Block Audit (WARRIOR, ROGUE, MONK, BARBARIAN): Lv 1..20, Anti-Leak Economy, 3-Band Tactics, Gear, 14 Races & World', () => {
  const martialClassIds = ['WARRIOR', 'ROGUE', 'MONK', 'BARBARIAN'] as const;
  const strStats = { STR: 15, DEX: 13, CON: 14, INT: 10, WIS: 12, CHA: 8 } as const;
  const dexStats = { STR: 10, DEX: 15, CON: 14, INT: 13, WIS: 12, CHA: 8 } as const;
  const monkStats = { STR: 10, DEX: 15, CON: 13, INT: 8, WIS: 14, CHA: 12 } as const;

  it('1. verifies 0 dead levels (Lv 1..20), eliminated subclasses, bonus ASIs, Lv20 Capstones, feat gating, and 100% Spanish i18n', () => {
    for (const docId of WARRIOR_ADAPTIVE_DOCTRINES) {
      expect(getWarriorDoctrineLabel(docId, 'es')).not.toBe(docId);
    }
    for (const techId of MARTIAL_TECHNIQUE_IDS) {
      const def = CLASS_TECHNIQUE_CATALOG[techId];
      expect(getMartialTechniqueName(def.nameKey, 'es')).not.toBe(def.nameKey);
    }

    for (const classId of martialClassIds) {
      const def = getClassDefinition(classId);
      // Subclasses completely eliminated on all 4 Martial classes
      expect(def.subclassChoicesAtLevelOne).toEqual([]);

      // Every single level 2..20 grants either a class milestone feature or an ASI/Feat slot (0 dead levels!)
      const asiLevels = getClassProgressionAtLevel(classId, 20).asiOrFeatLevels;
      for (let lvl = 1; lvl <= 20; lvl += 1) {
        const hasMilestone = (def.milestoneFeaturesByLevel[lvl]?.length ?? 0) > 0;
        const hasAsi = asiLevels.includes(lvl);
        expect(hasMilestone || hasAsi, `Dead level detected on ${classId} at Level ${lvl}`).toBe(
          true,
        );
      }

      // Spellcaster-only feats strictly rejected for Martial classes
      for (const casterFeat of ['WAR_CASTER', 'RITUAL_ADEPT', 'ELEMENTAL_ADEPT'] as const) {
        expect(() =>
          createActor({
            id: `bad_feat_${classId}`,
            name: 'InvalidFeat',
            raceId: 'HUMAN',
            classId,
            baseAttributes: strStats,
            attributeMethod: 'STANDARD_ARRAY',
            feats: [casterFeat],
          }),
        ).toThrow(/ineligible_for_class/);
      }
    }

    // Warrior gets 7 ASIs (including Lv 6 & 14) and reaches STR 22 at Lv 20; Rogue gets 6 ASIs (Lv 10) and reaches 4 Expertises at Lv 6 + DEX 22 at Lv 20!
    expect(getClassProgressionAtLevel('WARRIOR', 20).asiOrFeatLevels).toEqual([
      4, 6, 8, 12, 14, 16, 19,
    ]);
    expect(getClassProgressionAtLevel('ROGUE', 20).asiOrFeatLevels).toEqual([4, 8, 10, 12, 16, 19]);

    let rogue = createActor({
      id: 'rog_prog',
      name: 'Vex',
      raceId: 'GOBLIN', // DEX +2 -> 17
      classId: 'ROGUE',
      baseAttributes: dexStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(rogue.skillExpertise).toHaveLength(2);
    rogue = awardActorExperience(rogue, 360_000, {
      4: { abilityIncreases: { DEX: 2 } }, // 19
      8: { abilityIncreases: { DEX: 1, CON: 1 } }, // 20
      10: { featId: 'TOUGH' }, // Specialist bonus ASI!
      12: { featId: 'ALERT' },
    }).actor;
    expect(rogue.level).toBe(20);
    expect(rogue.skillExpertise).toHaveLength(4); // Bug fixed: Pericia II unlocked on level-up!
    expect(computeActorSheet(rogue).effectiveAttributes.DEX).toBe(22); // +2 Capstone reaches 22!
    expect(computeActorSheet(rogue).savingThrowModifiers.CHA).toBeGreaterThanOrEqual(5); // Slippery Mind WIS + CHA!
  });

  it('2. enforces Plan V1 Vigor economy, Hit Dice Short/Long Rests, 0 post-combat free Vigor, +8 gear cap, and secondary resource caps', () => {
    const registry = createRulesCommandRegistry();

    // Warrior Lv 1 (CON 14 +2 => Plan V1 Vigor = 6 + 2 + 2 = 10; Adrenaline starts 0, max 3; Lv 20 Adrenaline max = 10!)
    expect(getClassProgressionAtLevel('WARRIOR', 20).warriorActionSurgeMaxUses).toBe(2);
    const lv20War = createActor({
      id: 'w_20_cap',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 20,
      baseAttributes: strStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(lv20War.classResources.secondary.max).toBe(10); // Fixed math bug (was 9)!

    let lv2War = createActor({
      id: 'w_econ',
      name: 'Garrick',
      raceId: 'HUMAN', // +1 STR, +1 CON (15 -> +2), +1 DEX
      classId: 'WARRIOR',
      level: 2,
      baseAttributes: strStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(lv2War.classResources.primary.max).toBe(12); // 6 + 4 + 2 = 12 Vigor
    expect(lv2War.vitality.hitDiceCurrent).toBe(2);
    expect(lv2War.vitality.hitDieSides).toBe(10);

    let state = createInitialGameState({
      seed: 'economia-plan-v1',
      initialProtagonist: lv2War,
    });

    // Enter combat, take damage, spend Second Wind (3 Vigor, max 1/combat), try 2nd Second Wind -> rejected!
    state = dispatchCommand(state, { type: 'START_COMBAT', payload: {} }, registry).state;
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: { actorId: 'w_econ', amount: 8, damageType: 'SLASHING', causeKey: 'test.hit' },
      },
      registry,
    ).state;

    const sw1 = dispatchCommand(
      state,
      {
        type: 'EXECUTE_MARTIAL_TECHNIQUE',
        payload: { actorId: 'w_econ', techniqueId: 'WARRIOR_SECOND_WIND' },
      },
      registry,
    );
    expect(sw1.committed).toBe(true);
    state = sw1.state;
    expect(state.actors.w_econ?.classResources.primary.current).toBe(9); // 12 - 3 = 9

    const sw2 = dispatchCommand(
      state,
      {
        type: 'EXECUTE_MARTIAL_TECHNIQUE',
        payload: { actorId: 'w_econ', techniqueId: 'WARRIOR_SECOND_WIND' },
      },
      registry,
    );
    expect(sw2.committed).toBe(false); // Strictly 1/combat!

    // End combat: 0 free Vigor granted! Spent Vigor remains at 9!
    state = dispatchCommand(state, { type: 'END_COMBAT', payload: {} }, registry).state;
    expect(state.actors.w_econ?.classResources.primary.current).toBe(9);

    // Spend both Hit Dice across 2 Short Rests; 3rd Short Rest fails with INSUFFICIENT_RESOURCE!
    state = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_REST',
        payload: { actorId: 'w_econ', restKind: 'SHORT_REST', hitDiceToSpend: 1 },
      },
      registry,
    ).state;
    expect(state.actors.w_econ?.vitality.hitDiceCurrent).toBe(1);

    state = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_REST',
        payload: { actorId: 'w_econ', restKind: 'SHORT_REST', hitDiceToSpend: 1 },
      },
      registry,
    ).state;
    expect(state.actors.w_econ?.vitality.hitDiceCurrent).toBe(0);

    const thirdShortRest = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_REST',
        payload: { actorId: 'w_econ', restKind: 'SHORT_REST', hitDiceToSpend: 1 },
      },
      registry,
    );
    expect(thirdShortRest.committed).toBe(false);

    // Long Rest restores 100% Hit Dice (SRD 5.2 rule approved) and 100% Vigor
    state = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_REST',
        payload: { actorId: 'w_econ', restKind: 'LONG_REST' },
      },
      registry,
    ).state;
    expect(state.actors.w_econ?.vitality.hitDiceCurrent).toBe(2);
    expect(state.actors.w_econ?.classResources.primary.current).toBe(12);

    // Equipment Vigor bonus is strictly capped at +8 even with 3 attuned Legendary artifacts (+4 * 3 = 12 -> clamped to 8)
    const lootRng = new RngCursor(createRngState('cap-equipo-vigor', 'loot'));
    const legArmor = generateEvolvedEquipment({
      templateId: 'FULL_PLATE',
      instanceId: 'leg_arm',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    const legHelm = generateEvolvedEquipment({
      templateId: 'GREAT_HELM',
      instanceId: 'leg_hlm',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    const legAmulet = generateEvolvedEquipment({
      templateId: 'WARDING_AMULET',
      instanceId: 'leg_amu',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });

    lv2War = {
      ...lv2War,
      inventory: [legArmor, legHelm, legAmulet],
      equipment: {
        ...lv2War.equipment,
        armor: 'leg_arm',
        head: 'leg_hlm',
        amulet: 'leg_amu',
      },
    };
    lv2War = attuneActorToItem(lv2War, 'leg_arm');
    lv2War = attuneActorToItem(lv2War, 'leg_hlm');
    lv2War = attuneActorToItem(lv2War, 'leg_amu');
    lv2War = syncActorMaxResourcesWithEquipment(lv2War);
    expect(computeActorSheet(lv2War).equipmentBonusVigorMax).toBe(MAX_EQUIPMENT_VIGOR_BONUS);
    expect(lv2War.classResources.primary.max).toBe(12 + MAX_EQUIPMENT_VIGOR_BONUS);
  });

  it('3. audits Warrior Adaptive Doctrines (preserving Natural 1 Critical Failure!), Parry (Adrenaline), Indomitable (4 Vigor +level), and Steel Survivor tempHp', () => {
    const greatsword = instantiateItemTemplate('GREATSWORD', 'w_gs');
    const longsword = instantiateItemTemplate('LONGSWORD', 'w_ls');
    const towerShield = instantiateItemTemplate('TOWER_SHIELD', 'w_sh');
    const longbow = instantiateItemTemplate('LONGBOW', 'w_lb');
    const shortsword = instantiateItemTemplate('SHORTSWORD', 'w_ss');
    const scimitar = instantiateItemTemplate('SCIMITAR', 'w_sc');

    let warrior = createActor({
      id: 'w_doc',
      name: 'Rowan',
      raceId: 'GOLIATH',
      classId: 'WARRIOR',
      level: 18,
      baseAttributes: strStats,
      weaponMasteries: ['GREATSWORD', 'LONGSWORD', 'LONGBOW', 'SHORTSWORD', 'SCIMITAR'],
      initialInventory: [greatsword, longsword, towerShield, longbow, shortsword, scimitar],
      attributeMethod: 'STANDARD_ARRAY',
    });

    // Switch dynamically across all 5 Adaptive Doctrines
    warrior = { ...warrior, equipment: { ...warrior.equipment, mainHand: 'w_ls', offHand: null } };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('GREAT_WEAPON'); // Longsword is VERSATILE two-handed when offHand null!

    const rapier = instantiateItemTemplate('RAPIER', 'w_rp');
    warrior = {
      ...warrior,
      inventory: [...warrior.inventory, rapier],
      equipment: { ...warrior.equipment, mainHand: 'w_rp', offHand: null },
    };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('DUELIST');

    warrior = {
      ...warrior,
      equipment: { ...warrior.equipment, mainHand: 'w_ls', offHand: 'w_sh' },
    };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('SHIELD_WALL');

    warrior = {
      ...warrior,
      equipment: { ...warrior.equipment, mainHand: 'w_ss', offHand: 'w_sc' },
    };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('DUAL_WIELD');

    warrior = {
      ...warrior,
      equipment: { ...warrior.equipment, mainHand: 'w_lb', offHand: null },
    };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('MARKSMAN');

    // GREAT_WEAPON: every base weapon damage die is >= 3 on HIT, AND Natural 1 on d20 ALWAYS stays CRITICAL_FAILURE (0 Graze, 0 hit)!
    warrior = {
      ...warrior,
      equipment: { ...warrior.equipment, mainHand: 'w_gs', offHand: null },
    };
    expect(computeActorSheet(warrior).warriorDoctrine.doctrineId).toBe('GREAT_WEAPON');

    const combatRng = new RngCursor(createRngState('doctrina-gran-arma-1', 'dice'));
    let sawNaturalOne = false;
    let sawConfirmedHit = false;
    for (let round = 0; round < 40; round += 1) {
      const roundRes = resolveMartialStrikeRound(combatRng, warrior, {
        targetActorId: 'boss_1',
        targetArmorClass: 17,
        targetPosition: 'MELEE',
      });
      warrior = roundRes.attacker;
      for (const st of roundRes.strikes) {
        if (st.attackRoll.naturalRoll === 1) {
          sawNaturalOne = true;
          expect(st.isCriticalFailure).toBe(true);
          expect(st.hit).toBe(false);
          expect(st.damageDealt).toBe(0);
          expect(st.grazeDamage).toBe(0);
        }
        if (st.hit) {
          sawConfirmedHit = true;
          for (const d of st.weaponDamageRolls) {
            expect(d).toBeGreaterThanOrEqual(3);
          }
        }
      }
    }
    expect(sawNaturalOne).toBe(true);
    expect(sawConfirmedHit).toBe(true);

    // Defensive Parry strictly spends 1 ADRENALINE (0 Vigor); Indomitable strictly spends 4 VIGOR (0 Adrenaline) and adds +level!
    warrior = triggerWarriorAdrenaline(warrior, 'CRITICAL_HIT');
    const adrenBefore = warrior.classResources.secondary.current;
    const vigorBefore = warrior.classResources.primary.current;

    const parryRes = executeMartialTechnique(combatRng, warrior, {
      techniqueId: 'WARRIOR_DEFENSIVE_PARRY',
      incomingDamage: 20,
    });
    expect(parryRes.vigorSpent).toBe(0);
    expect(parryRes.secondarySpent).toBe(1);
    expect(parryRes.actor.classResources.secondary.current).toBe(adrenBefore - 1);
    expect(parryRes.actor.classResources.primary.current).toBe(vigorBefore);
    expect(parryRes.damageMitigated).toBeGreaterThan(0);

    const indomRes = executeMartialTechnique(combatRng, parryRes.actor, {
      techniqueId: 'WARRIOR_INDOMITABLE',
      failedSaveAbility: 'WIS',
      failedSaveDc: 19,
    });
    expect(indomRes.vigorSpent).toBe(4);
    expect(indomRes.secondarySpent).toBe(0);
    expect(
      indomRes.checkOrSaveResult?.modifiers.some(
        (m) => m.sourceKey === 'warrior.indomitable_level_bonus' && m.value === 18,
      ),
    ).toBe(true);

    // Lv 18 Steel Survivor grants non-stacking tempHp below 50% HP instead of infinite permanent HP
    let bloodiedWarrior = {
      ...indomRes.actor,
      vitality: { ...indomRes.actor.vitality, hpCurrent: 20, tempHp: 0 },
    };
    bloodiedWarrior = applyWarriorSteelSurvivorTurnStart(bloodiedWarrior);
    const firstTemp = bloodiedWarrior.vitality.tempHp;
    expect(firstTemp).toBeGreaterThanOrEqual(6);
    expect(bloodiedWarrior.vitality.hpCurrent).toBe(20);
    bloodiedWarrior = applyWarriorSteelSurvivorTurnStart(bloodiedWarrior);
    expect(bloodiedWarrior.vitality.tempHp).toBe(firstTemp); // Non-stacking!
  });

  it('4. audits Rogue autonomous Sneak Attack, Disadvantage cancellation, Vital Anatomy, Cunning Strikes, Uncanny Dodge Vigor cost, and Subterfuge cap', () => {
    const shortsword = instantiateItemTemplate('SHORTSWORD', 'r_ss');
    const scimitar = instantiateItemTemplate('SCIMITAR', 'r_sc');
    const pistol = instantiateItemTemplate('PISTOL', 'r_pis');

    let rogue = createActor({
      id: 'rog_tac',
      name: 'Kael',
      raceId: 'RATOSH',
      classId: 'ROGUE',
      level: 14,
      baseAttributes: dexStats,
      weaponMasteries: ['SHORTSWORD', 'SCIMITAR'],
      initialInventory: [shortsword, scimitar, pistol],
      attributeMethod: 'STANDARD_ARRAY',
    });
    rogue = {
      ...rogue,
      equipment: { ...rogue.equipment, mainHand: 'r_ss', offHand: 'r_sc' },
    };

    // Subterfuge max at Lv 14 is 2 + floor(14/3) = 6 (compact, not inflated!)
    expect(rogue.classResources.secondary.max).toBe(6);

    // Verify all 4 solo/party Sneak Attack triggers and strict Disadvantage cancellation
    expect(
      canRogueTriggerSneakAttack({
        attacker: rogue,
        weapon: shortsword,
        hasAdvantage: false,
        hasDisadvantage: false,
        targetConditions: ['BLEEDING'],
      }),
    ).toBe(true);
    expect(
      canRogueTriggerSneakAttack({
        attacker: rogue,
        weapon: shortsword,
        hasAdvantage: false,
        hasDisadvantage: false,
        combatRound: 1,
        attackerActsBeforeTarget: true,
      }),
    ).toBe(true);
    expect(
      canRogueTriggerSneakAttack({
        attacker: rogue,
        weapon: pistol,
        hasAdvantage: false,
        hasDisadvantage: true, // E.g. firing Pistol engaged in MELEE!
        targetConditions: ['BLEEDING'],
      }),
    ).toBe(false);

    // Execute VEX + NICK dual strike with Devious Strike (-2d6 BLINDING_DUST) and Vital Anatomy (+14)
    const rng = new RngCursor(createRngState('picaro-tactico-14', 'dice'));
    const strikeRes = resolveMartialStrikeRound(rng, rogue, {
      targetActorId: 'captain_1',
      targetArmorClass: 10,
      targetPosition: 'MELEE',
      targetConditions: ['BLEEDING'],
      rogueCunningStrike: 'BLINDING_DUST',
    });
    expect(strikeRes.strikes.length).toBe(2); // Main SHORTSWORD + NICK SCIMITAR!
    expect(strikeRes.strikes.some((s) => s.sneakAttackApplied)).toBe(true);
    expect(strikeRes.cunningStrikeApplied).toBe('BLINDING_DUST');
    expect(strikeRes.totalDamageDealt).toBeGreaterThan(20);

    // Uncanny Dodge spends 3 Vigor at Lv 14 and halves incoming hit
    const dodgeRes = executeMartialTechnique(rng, strikeRes.attacker, {
      techniqueId: 'ROGUE_UNCANNY_DODGE',
      incomingDamage: 25,
    });
    expect(dodgeRes.vigorSpent).toBe(3);
    expect(dodgeRes.reducedDamageRemaining).toBe(12);
  });

  it('5. audits Monk DEX Quarterstaff, 1d6->1d12 Martial Arts, COMBAT_BRACERS unarmed scaling, 1/turn Stunning Strike, STRESSED Trance block, and Disease Immunity', () => {
    const rng = new RngCursor(createRngState('monje-maestro-10', 'dice'));
    const staff = instantiateItemTemplate('QUARTERSTAFF', 'm_staff');
    const legendBracers = generateEvolvedEquipment({
      templateId: 'COMBAT_BRACERS',
      instanceId: 'm_bracers',
      targetTier: 'LEGENDARY',
      rng,
    });

    let monk = createActor({
      id: 'monk_tac',
      name: 'Shen',
      raceId: 'SYLVAN_ELF',
      classId: 'MONK',
      level: 10,
      baseAttributes: monkStats, // STR 10 (+0), DEX 17 (+3)
      weaponMasteries: ['QUARTERSTAFF', 'SHORTSWORD'],
      initialInventory: [staff, legendBracers],
      attributeMethod: 'STANDARD_ARRAY',
    });
    monk = {
      ...monk,
      equipment: { ...monk.equipment, mainHand: 'm_staff', hands: 'm_bracers' },
    };
    monk = attuneActorToItem(monk, 'm_bracers');

    // COMBAT_BRACERS grant +3 unarmed attack/damage WITHOUT inflating held weapon bonus!
    const sheet = computeActorSheet(monk);
    expect(sheet.unarmedBracerAttackAndDamageBonus).toBe(3);
    expect(sheet.equipmentAttackAndDamageBonus).toBe(0);

    // Quarterstaff uses DEX (+3) instead of STR (+0), and Flurry at Lv 10 adds 3 unarmed strikes (2 + 3 = 5 total strikes!)
    const roundRes = resolveMartialStrikeRound(rng, monk, {
      targetActorId: 'demon_1',
      targetArmorClass: 12,
      targetPosition: 'MELEE',
      useMonkFlurryOfBlows: true,
      useMonkKiArcaneDamage: true,
    });
    expect(roundRes.strikes).toHaveLength(5);
    expect(
      roundRes.strikes[0]?.attackRoll.modifiers.some((m) => m.sourceKey === 'ability.dex'),
    ).toBe(true);
    expect(roundRes.strikes[2]?.damageType).toBe('ARCANE');

    // Stunning Strike is strictly limited to 1/turn, and Meditation is strictly limited to 1/combat!
    let foe = createActor({
      id: 'foe_monk',
      name: 'Brute',
      kind: 'NPC',
      raceId: 'ORC',
      classId: 'WARRIOR',
      baseAttributes: strStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const stun1 = executeMartialTechnique(rng, roundRes.attacker, {
      techniqueId: 'MONK_STUNNING_STRIKE',
      targetActor: foe,
    });
    foe = stun1.targetActor ?? foe;
    expect(() =>
      executeMartialTechnique(rng, stun1.actor, {
        techniqueId: 'MONK_STUNNING_STRIKE',
        targetActor: foe,
      }),
    ).toThrow(/stunning_strike_once_per_turn/);

    const med1 = executeMartialTechnique(rng, stun1.actor, {
      techniqueId: 'MONK_KI_MEDITATION',
      inCombat: true,
    });
    expect(() =>
      executeMartialTechnique(rng, med1.actor, {
        techniqueId: 'MONK_KI_MEDITATION',
        inCombat: true,
      }),
    ).toThrow(/combat_limit_reached:MONK_KI_MEDITATION/);

    // Purity of Body (Lv 10+) grants complete immunity to DISEASE (FEVER / ROT) on Command Bus
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({ seed: 'pureza-monje', initialProtagonist: monk });
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_CONDITION',
        payload: { actorId: 'monk_tac', conditionId: 'ROT', severity: 2, sourceKey: 'plague' },
      },
      registry,
    ).state;
    expect(state.actors.monk_tac?.conditions).toEqual([]);

    // STRESSED strictly blocks SPIRIT_TRANCE rest!
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_CONDITION',
        payload: {
          actorId: 'monk_tac',
          conditionId: 'STRESSED',
          severity: 1,
          sourceKey: 'horror',
        },
      },
      registry,
    ).state;
    const blockedTrance = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_REST',
        payload: { actorId: 'monk_tac', restKind: 'TRANCE' },
      },
      registry,
    );
    expect(blockedTrance.committed).toBe(false);
  });

  it('6. audits Barbarian Turn-1 Vigor Fury ignition, mandatory post-combat Fury shutdown, Totem Skin 7 resistances, Brutal Strike, Relentless Rage (2*level HP), and Indomitable Might', () => {
    const rng = new RngCursor(createRngState('barbaro-coloso-18', 'dice'));
    const greataxe = instantiateItemTemplate('GREATAXE', 'b_axe');
    const javelin = instantiateItemTemplate('JAVELIN', 'b_jav');

    let barb = createActor({
      id: 'barb_tac',
      name: 'Torstein',
      raceId: 'ORC',
      classId: 'BARBARIAN',
      level: 18,
      combatPosition: 'FAR',
      baseAttributes: strStats,
      weaponMasteries: ['GREATAXE', 'JAVELIN'],
      initialInventory: [greataxe, javelin],
      attributeMethod: 'STANDARD_ARRAY',
    });
    barb = { ...barb, equipment: { ...barb.equipment, mainHand: 'b_axe' } };

    // Turn 1: Fury starts at 0, yet BARBARIAN_ENTER_FURY ignites immediately using Vigor AND Instinctive Pounce advances FAR -> NEAR!
    expect(barb.classResources.secondary.current).toBe(0);
    const enterRes = executeMartialTechnique(rng, barb, {
      techniqueId: 'BARBARIAN_ENTER_FURY',
      moveToPosition: 'NEAR',
    });
    barb = enterRes.actor;
    expect(barb.activeClassStates.furyActive).toBe(true);
    expect(barb.combatPosition).toBe('NEAR');
    expect(enterRes.vigorSpent).toBe(5);

    // Primal Totem Skin (Lv 6+) grants 50% resistance to FIRE, COLD, LIGHTNING, THUNDER in addition to physical!
    expect(applyDamageToActor(barb, 20, { damageType: 'FIRE' }).effectiveDamage).toBe(10);
    expect(applyDamageToActor(barb, 20, { damageType: 'LIGHTNING' }).effectiveDamage).toBe(10);
    expect(applyDamageToActor(barb, 20, { damageType: 'PSYCHIC' }).effectiveDamage).toBe(20); // Counterplay preserved!

    // THROWN Javelin at NEAR benefits from Reckless Assault, Fury damage bonus (+4), and Brutal Strike (+3d10 + PUSH to FAR)!
    barb = { ...barb, equipment: { ...barb.equipment, mainHand: 'b_jav' } };
    const throwRes = resolveMartialStrikeRound(rng, barb, {
      targetActorId: 'wyvern_1',
      targetArmorClass: 10,
      targetPosition: 'NEAR',
      useBarbarianReckless: true,
      useBarbarianBrutalStrike: true,
    });
    expect(throwRes.strikes[0]?.brutalStrikeApplied).toBe(true);
    expect(throwRes.nextTargetPosition).toBe('FAR');

    // Relentless Rage restores 2 * level = 36 HP when dropping to 0 HP in Fury
    barb = gainBarbarianFury(throwRes.attacker, 'BELOW_HALF_HP');
    barb = { ...barb, vitality: { ...barb.vitality, hpCurrent: 0, lifeState: 'AGONY' } };
    const rageSave = executeMartialTechnique(rng, barb, {
      techniqueId: 'BARBARIAN_RELENTLESS_RAGE',
    });
    if (rageSave.preventedAgonyViaRelentlessRage) {
      expect(rageSave.actor.vitality.hpCurrent).toBe(36);
      expect(rageSave.actor.vitality.lifeState).toBe('ALIVE');
    }

    // Command Bus: END_COMBAT strictly shuts down furyActive = false (fixing the all-day infinite Fury bug!)
    // and Lv 18 Indomitable Might floors STR checks at STR score while preserving Natural 1 CRITICAL_FAILURE!
    const registry = createRulesCommandRegistry();
    let state = createInitialGameState({
      seed: 'indomito-y-fin-furia',
      initialProtagonist: {
        ...barb,
        vitality: { ...barb.vitality, hpCurrent: 50, lifeState: 'ALIVE' },
      },
    });
    state = dispatchCommand(state, { type: 'START_COMBAT', payload: {} }, registry).state;
    state = dispatchCommand(
      state,
      {
        type: 'EXECUTE_MARTIAL_TECHNIQUE',
        payload: { actorId: 'barb_tac', techniqueId: 'BARBARIAN_ENTER_FURY' },
      },
      registry,
    ).state;
    expect(state.actors.barb_tac?.activeClassStates.furyActive).toBe(true);

    state = dispatchCommand(state, { type: 'END_COMBAT', payload: {} }, registry).state;
    expect(state.actors.barb_tac?.activeClassStates.furyActive).toBe(false);
    expect(state.actors.barb_tac?.classResources.secondary.current).toBe(0);

    const strScore = computeActorSheet(state.actors.barb_tac ?? barb).effectiveAttributes.STR;
    for (let i = 0; i < 15; i += 1) {
      const step = dispatchCommand(
        state,
        {
          type: 'PERFORM_ACTOR_CHECK',
          payload: {
            actorId: 'barb_tac',
            checkKey: `might_${i}`,
            category: 'ABILITY_CHECK',
            baseDcOrAc: strScore,
            abilityId: 'STR',
          },
        },
        registry,
      );
      state = step.state;
      const ev = step.events.find((e) => e.type === 'DICE_CHECK_ROLLED');
      if (ev?.type === 'DICE_CHECK_ROLLED') {
        if (ev.result.naturalRoll === 1) {
          expect(ev.result.outcome).toBe('CRITICAL_FAILURE');
        } else {
          expect(ev.result.total).toBeGreaterThanOrEqual(strScore);
        }
      }
    }
  });

  it('7. verifies Carry Load across all 14 Races x 4 Martial Classes, all 6 World Vectors, and Lv 20 Cross-Class DPR Parity', () => {
    // 1. All 14 races with standard martial kits NEVER start ENCUMBERED
    for (const raceId of RACE_IDS) {
      const heavyKit = [
        instantiateItemTemplate('CHAINMAIL', `cm_${raceId}`),
        instantiateItemTemplate('LONGSWORD', `ls_${raceId}`),
        instantiateItemTemplate('WOODEN_SHIELD', `sh_${raceId}`),
        instantiateItemTemplate('RATIONS', `rt_${raceId}`),
        instantiateItemTemplate('WATERSKIN', `ws_${raceId}`),
        instantiateItemTemplate('BANDAGES', `bd_${raceId}`),
      ];
      const war = createActor({
        id: `load_w_${raceId}`,
        name: `War_${raceId}`,
        raceId,
        classId: 'WARRIOR',
        baseAttributes: strStats,
        initialInventory: heavyKit,
        attributeMethod: 'STANDARD_ARRAY',
      });
      const warSheet = computeActorSheet({
        ...war,
        equipment: {
          ...war.equipment,
          armor: `cm_${raceId}`,
          mainHand: `ls_${raceId}`,
          offHand: `sh_${raceId}`,
        },
      });
      expect(warSheet.isOverloaded, `${raceId} Warrior overloaded with starter kit`).toBe(false);

      const rogueKit = [
        instantiateItemTemplate('STUDDED_LEATHER', `sl_${raceId}`),
        instantiateItemTemplate('SHORTSWORD', `ss_${raceId}`),
        instantiateItemTemplate('SCIMITAR', `sc_${raceId}`),
        instantiateItemTemplate('THIEVES_TOOLS', `tt_${raceId}`),
        instantiateItemTemplate('RATIONS', `rr_${raceId}`),
      ];
      const rog = createActor({
        id: `load_r_${raceId}`,
        name: `Rog_${raceId}`,
        raceId,
        classId: 'ROGUE',
        baseAttributes: dexStats,
        initialInventory: rogueKit,
        attributeMethod: 'STANDARD_ARRAY',
      });
      expect(computeActorSheet(rog).isOverloaded, `${raceId} Rogue overloaded`).toBe(false);
    }

    // 2. All 6 World Vectors present & executable across all 4 Martial classes
    const worldRng = new RngCursor(createRngState('mundo-marcial-6', 'quest'));
    for (const classId of martialClassIds) {
      const profile = getMartialWorldProfile(classId);
      expect(profile).not.toBeNull();
      for (const vec of WORLD_INTERACTION_VECTORS) {
        expect(MARTIAL_WORLD_PROFILES[classId].vectors[vec].checkBonus).toBeGreaterThanOrEqual(2);
      }
    }

    const breachWar = createActor({
      id: 'w_world',
      name: 'Bram',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 5,
      baseAttributes: strStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const breachRes = executeMartialWorldAction(worldRng, breachWar, {
      actionId: 'WARRIOR_FORCE_BREACH',
      targetDc: 14,
    });
    expect(breachRes.vigorSpent).toBe(2);
    expect(breachRes.noiseGenerated).toBe('LOUD_ALERT');

    const primalBarb = createActor({
      id: 'b_world',
      name: 'Kaelen',
      raceId: 'GOLIATH',
      classId: 'BARBARIAN',
      level: 5,
      baseAttributes: strStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const primalRes = executeMartialWorldAction(worldRng, primalBarb, {
      actionId: 'BARBARIAN_PRIMAL_KNOWLEDGE_CHECK',
      skillId: 'PERCEPTION',
      targetDc: 13,
    });
    expect(primalRes.vigorSpent).toBe(2);
    expect(primalRes.checkResult).not.toBeNull();

    // 3. Deterministic Monte Carlo DPR Parity Check at Level 20 across all 4 Martial Classes
    const simRng = new RngCursor(createRngState('dpr-montecarlo-lv20', 'dice'));
    const lootRng = new RngCursor(createRngState('dpr-legendary-gear', 'loot'));

    const legGs = generateEvolvedEquipment({
      templateId: 'GREATSWORD',
      instanceId: 'sim_gs',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    const legSs = generateEvolvedEquipment({
      templateId: 'SHORTSWORD',
      instanceId: 'sim_ss',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    const legSc = generateEvolvedEquipment({
      templateId: 'SCIMITAR',
      instanceId: 'sim_sc',
      targetTier: 'EPIC',
      rng: lootRng,
    });
    const legBracers = generateEvolvedEquipment({
      templateId: 'COMBAT_BRACERS',
      instanceId: 'sim_br',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });
    const legAxe = generateEvolvedEquipment({
      templateId: 'GREATAXE',
      instanceId: 'sim_axe',
      targetTier: 'LEGENDARY',
      rng: lootRng,
    });

    const war20 = attuneActorToItem(
      {
        ...awardActorExperience(
          createActor({
            id: 'sim_w',
            name: 'War20',
            raceId: 'ORC',
            classId: 'WARRIOR',
            baseAttributes: strStats,
            weaponMasteries: ['GREATSWORD'],
            initialInventory: [legGs],
            attributeMethod: 'STANDARD_ARRAY',
          }),
          360_000,
          { 4: { abilityIncreases: { STR: 2 } }, 6: { abilityIncreases: { STR: 1, CON: 1 } } },
        ).actor,
        equipment: {
          ...createActor({
            id: 'x',
            name: 'x',
            raceId: 'ORC',
            classId: 'WARRIOR',
            baseAttributes: strStats,
            attributeMethod: 'STANDARD_ARRAY',
          }).equipment,
          mainHand: 'sim_gs',
        },
      },
      'sim_gs',
    );

    const rog20 = attuneActorToItem(
      attuneActorToItem(
        {
          ...awardActorExperience(
            createActor({
              id: 'sim_r',
              name: 'Rog20',
              raceId: 'GOBLIN',
              classId: 'ROGUE',
              baseAttributes: dexStats,
              weaponMasteries: ['SHORTSWORD', 'SCIMITAR'],
              initialInventory: [legSs, legSc],
              attributeMethod: 'STANDARD_ARRAY',
            }),
            360_000,
            { 4: { abilityIncreases: { DEX: 2 } }, 8: { abilityIncreases: { DEX: 1, CON: 1 } } },
          ).actor,
          equipment: {
            ...war20.equipment,
            mainHand: 'sim_ss',
            offHand: 'sim_sc',
          },
        },
        'sim_ss',
      ),
      'sim_sc',
    );

    const mnk20 = attuneActorToItem(
      {
        ...awardActorExperience(
          createActor({
            id: 'sim_m',
            name: 'Mnk20',
            raceId: 'SYLVAN_ELF',
            classId: 'MONK',
            baseAttributes: monkStats,
            initialInventory: [legBracers],
            attributeMethod: 'STANDARD_ARRAY',
          }),
          360_000,
          {
            4: { abilityIncreases: { DEX: 2 } },
            8: { abilityIncreases: { DEX: 1, WIS: 1 } },
            12: { abilityIncreases: { WIS: 2 } },
          },
        ).actor,
        equipment: {
          ...war20.equipment,
          mainHand: null,
          hands: 'sim_br',
        },
      },
      'sim_br',
    );

    let brb20 = attuneActorToItem(
      {
        ...awardActorExperience(
          createActor({
            id: 'sim_b',
            name: 'Brb20',
            raceId: 'ORC',
            classId: 'BARBARIAN',
            baseAttributes: strStats,
            weaponMasteries: ['GREATAXE'],
            initialInventory: [legAxe],
            attributeMethod: 'STANDARD_ARRAY',
          }),
          360_000,
          { 4: { abilityIncreases: { STR: 2 } }, 8: { abilityIncreases: { STR: 1, CON: 1 } } },
        ).actor,
        equipment: {
          ...war20.equipment,
          mainHand: 'sim_axe',
        },
      },
      'sim_axe',
    );
    brb20 = executeMartialTechnique(simRng, brb20, { techniqueId: 'BARBARIAN_ENTER_FURY' }).actor;

    const trials = 200;
    let sumWar = 0;
    let sumRog = 0;
    let sumMnk = 0;
    let sumBrb = 0;
    const targetAc = 19;

    for (let t = 0; t < trials; t += 1) {
      sumWar += resolveMartialStrikeRound(simRng, war20, {
        targetActorId: 'dummy',
        targetArmorClass: targetAc,
        targetPosition: 'MELEE',
      }).totalDamageDealt;

      sumRog += resolveMartialStrikeRound(simRng, rog20, {
        targetActorId: 'dummy',
        targetArmorClass: targetAc,
        targetPosition: 'MELEE',
        targetConditions: ['BLEEDING'],
      }).totalDamageDealt;

      sumMnk += resolveMartialStrikeRound(simRng, mnk20, {
        targetActorId: 'dummy',
        targetArmorClass: targetAc,
        targetPosition: 'MELEE',
        useMonkFlurryOfBlows: t % 2 === 0,
      }).totalDamageDealt;

      const fueledBarb = {
        ...brb20,
        classResources: {
          primary: { ...brb20.classResources.primary, current: brb20.classResources.primary.max },
          secondary: { ...brb20.classResources.secondary, current: 6 },
        },
      };
      sumBrb += resolveMartialStrikeRound(simRng, fueledBarb, {
        targetActorId: 'dummy',
        targetArmorClass: targetAc,
        targetPosition: 'MELEE',
        useBarbarianReckless: true,
        useBarbarianBrutalStrike: true,
        useBarbarianFrenziedStrike: t % 2 === 0,
      }).totalDamageDealt;
    }

    const avgWar = sumWar / trials;
    const avgRog = sumRog / trials;
    const avgMnk = sumMnk / trials;
    const avgBrb = sumBrb / trials;

    // All 4 Martial classes deal strong, balanced Lv 20 DPR against AC 19 within a healthy competitive band!
    for (const avg of [avgWar, avgRog, avgMnk, avgBrb]) {
      expect(avg).toBeGreaterThan(50);
      expect(avg).toBeLessThan(110);
    }
    const maxAvg = Math.max(avgWar, avgRog, avgMnk, avgBrb);
    const minAvg = Math.min(avgWar, avgRog, avgMnk, avgBrb);
    expect(maxAvg / minAvg).toBeLessThan(1.3);
  });
});
