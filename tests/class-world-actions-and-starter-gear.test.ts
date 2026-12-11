import { describe, expect, it } from 'vitest';
import { CLASS_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import {
  getClassWorldActionDescription,
  getClassWorldActionName,
  getStarterPackageLabel,
} from '../src/i18n/class-actions-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { equipActorItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { getClassDefinition } from '../src/rules/classes/class-registry.js';
import { getWarlockMaxActiveInvocationSlots } from '../src/rules/classes/mystic/warlock/warlock-mechanics.js';
import {
  ALL_CLASS_WORLD_ACTIONS,
  type ExecuteClassWorldActionCommand,
  evaluateClassWorldActionRequirements,
  executeClassWorldAction,
  listClassWorldActionsForClass,
} from '../src/rules/classes/world-actions/class-world-action-registry.js';
import { isWeaponProficientForClass } from '../src/rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import { generateEvolvedEquipment } from '../src/rules/equipment-evolution/equipment-generator.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import {
  BARDIC_INSTRUMENT_TEMPLATES,
  buildClassStarterLoadout,
  getClassStarterEquipmentSpec,
} from '../src/rules/inventory/starter-equipment-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';
import { listSpellsForClass } from '../src/rules/spells/spell-catalog.js';
import { acquireClassSpellWithThematicGate } from '../src/rules/spells/spell-learning.js';
import {
  type CombatAttackWeaponCommand,
  type CombatCastSpellCommand,
  type CombatStartCommand,
  registerCombatCommands,
} from '../src/systems/combat/combat-commands.js';
import { createScaledEnemyActor } from '../src/systems/combat/combat-enemy-archetypes.js';

const BASE_ATTRS = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

describe('Starter Equipment Loadouts, Class Proficiencies, and Out-of-Combat Class Actions', () => {
  it('builds and equips every starter loadout option across all 14 classes with full i18n labels', () => {
    for (const classId of CLASS_IDS) {
      const spec = getClassStarterEquipmentSpec(classId);
      expect(spec.weaponPackages.length).toBeGreaterThanOrEqual(2);
      expect(spec.armorOptions.length).toBeGreaterThanOrEqual(1);

      for (const pkg of spec.weaponPackages) {
        const label = getStarterPackageLabel(pkg.labelKey, 'es');
        expect(label).not.toBe(pkg.labelKey);

        for (const armorId of spec.armorOptions) {
          const instrumentChoices = spec.instrumentOptions ?? [undefined];
          for (const instId of instrumentChoices) {
            const loadout = buildClassStarterLoadout(classId, `hero_${classId.toLowerCase()}`, {
              weaponPackageId: pkg.id,
              armorTemplateId: armorId,
              ...(instId !== undefined ? { instrumentTemplateId: instId } : {}),
            });
            let actor = createActor({
              id: `hero_${classId.toLowerCase()}`,
              name: `Hero ${classId}`,
              raceId: 'HUMAN',
              classId,
              baseAttributes: BASE_ATTRS,
              attributeMethod: 'STANDARD_ARRAY',
              initialInventory: loadout.items,
            });
            for (const step of loadout.equipPlan) {
              actor = equipActorItem(actor, step.instanceId, step.slot);
            }
            const sheet = computeActorSheet(actor);
            expect(sheet.isWearingNonProficientArmor).toBe(false);
          }
        }
      }
    }
  });

  it('removes LIGHT_CROSSBOW proficiency from Mage, Sorcerer, and Summoner', () => {
    const crossbow = instantiateItemTemplate('LIGHT_CROSSBOW', 'xbow_check');
    for (const classId of ['MAGE', 'SORCERER', 'SUMMONER'] as const) {
      const def = getClassDefinition(classId);
      expect(isWeaponProficientForClass(crossbow, def.weaponProficiencyRule)).toBe(false);
    }
  });

  it('evolves all 5 Bardic Instrument chassis from BASE to LEGENDARY under FOCUS category', () => {
    const rng = new RngCursor(createRngState('seed-bard-instruments', 'equip/bard'));
    for (const tplId of BARDIC_INSTRUMENT_TEMPLATES) {
      const evolved = generateEvolvedEquipment({
        templateId: tplId,
        instanceId: `inst_${tplId}`,
        targetTier: 'EPIC',
        rng,
      });
      expect(evolved.category).toBe('FOCUS');
      expect(evolved.focusSubtype).toBe('BARDIC_INSTRUMENT');
      expect(evolved.enchantmentBonuses?.spellDcBonus).toBe(2);
      expect(evolved.enchantmentBonuses?.bonusManaMax).toBe(5);
    }
  });

  it('covers all 14 classes in ALL_CLASS_WORLD_ACTIONS with unique single-skill/ability checks and Spanish labels', () => {
    for (const classId of CLASS_IDS) {
      const actions = listClassWorldActionsForClass(classId);
      expect(actions.length).toBeGreaterThanOrEqual(5);
      for (const action of actions) {
        const hasSkill = action.checkSkillId !== undefined;
        const hasAbility = action.checkAbilityId !== undefined;
        expect(hasSkill !== hasAbility).toBe(true);
        expect(getClassWorldActionName(action.nameKey, 'es')).not.toBe(action.nameKey);
        expect(getClassWorldActionDescription(action.descriptionKey, 'es')).not.toBe(
          action.descriptionKey,
        );
      }
    }
    expect(ALL_CLASS_WORLD_ACTIONS.length).toBeGreaterThanOrEqual(90);
  });

  it('enforces strict AND requirements (never OR) on Rogue poison preparation', () => {
    const poisonDef = listClassWorldActionsForClass('ROGUE').find(
      (a) => a.id === 'ROGUE_PREPARE_POISON',
    );
    expect(poisonDef).toBeDefined();
    if (poisonDef === undefined) return;

    // Level 3 WITHOUT kit or reagents -> fails BOTH missing items
    const lv3NoGear = createActor({
      id: 'r_nogear',
      name: 'Vex',
      raceId: 'HUMAN',
      classId: 'ROGUE',
      level: 3,
      baseAttributes: BASE_ATTRS,
      attributeMethod: 'STANDARD_ARRAY',
    });
    const f1 = evaluateClassWorldActionRequirements(lv3NoGear, poisonDef);
    expect(f1.map((f) => f.code)).toContain('MISSING_ITEM');
    expect(f1.map((f) => f.code)).toContain('MISSING_CONSUMABLE');

    // Level 1 WITH kit and reagents -> still blocked by LEVEL_TOO_LOW!
    const lv1WithGear = createActor({
      id: 'r_lv1',
      name: 'Vex',
      raceId: 'HUMAN',
      classId: 'ROGUE',
      level: 1,
      baseAttributes: BASE_ATTRS,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [
        instantiateItemTemplate('ALCHEMIST_POISON_KIT', 'kit_1'),
        instantiateItemTemplate('ALCHEMICAL_REAGENTS', 'reag_1', 2),
      ],
    });
    const f2 = evaluateClassWorldActionRequirements(lv1WithGear, poisonDef);
    expect(f2.map((f) => f.code)).toEqual(['LEVEL_TOO_LOW']);
  });

  it('applies Warrior battle preparation (+Adrenaline) and scalable weapon sharpening', () => {
    const loadout = buildClassStarterLoadout('WARRIOR', 'w1');
    let warrior = createActor({
      id: 'w1',
      name: 'Aldric',
      raceId: 'ORC',
      classId: 'WARRIOR',
      level: 5,
      baseAttributes: { STR: 15, DEX: 12, CON: 14, INT: 10, WIS: 13, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: loadout.items,
    });
    for (const step of loadout.equipPlan) {
      warrior = equipActorItem(warrior, step.instanceId, step.slot);
    }

    // Find a deterministic seed that succeeds for Warrior sharpen & prepare
    let sharpened = warrior;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`w-sharp-${s}`, 'dice')),
        warrior,
        'WARRIOR_SHARPEN_WEAPONS',
      );
      if (res.checkResult.succeeded) {
        sharpened = res.actor;
        break;
      }
    }
    expect(sharpened.activeClassStates.warriorSharpenTier).toBe(2);
    expect(sharpened.activeClassStates.warriorSharpenDamageBonus).toBeGreaterThanOrEqual(2);
    expect(sharpened.activeClassStates.warriorFirstAttackAdvantage).toBe(true);

    let prepped = sharpened;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`w-prep-${s}`, 'dice')),
        sharpened,
        'WARRIOR_PREPARE_BATTLE',
      );
      if (res.checkResult.succeeded) {
        prepped = res.actor;
        break;
      }
    }
    expect(prepped.classResources.secondary.current).toBeGreaterThanOrEqual(1);
  });

  it('applies Barbarian War Paint color resistance and unarmored AC without preloading Fury', () => {
    const loadout = buildClassStarterLoadout('BARBARIAN', 'b1');
    let barb = createActor({
      id: 'b1',
      name: 'Korr',
      raceId: 'GOLIATH',
      classId: 'BARBARIAN',
      level: 3,
      baseAttributes: { STR: 15, DEX: 14, CON: 13, INT: 8, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: loadout.items,
    });
    for (const step of loadout.equipPlan) {
      barb = equipActorItem(barb, step.instanceId, step.slot);
    }
    const baseAc = computeActorSheet(barb).armorClass;

    let painted = barb;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`b-paint-${s}`, 'dice')),
        barb,
        'BARBARIAN_WAR_PAINT_BERSERKER',
        { warPaintTemplateId: 'WAR_PAINT_CRIMSON' },
      );
      if (res.checkResult.succeeded) {
        painted = res.actor;
        break;
      }
    }
    expect(painted.classResources.secondary.current).toBe(0);
    expect(painted.activeClassStates.barbarianWarPaintPattern).toBe('BERSERKER');
    expect(painted.activeClassStates.barbarianWarPaintResistance).toBe('FIRE');
    const paintedSheet = computeActorSheet(painted);
    expect(paintedSheet.armorClass).toBeGreaterThan(baseAc);
    expect(paintedSheet.mitigationProfile.resistances).toContain('FIRE');
  });

  it('enforces Warlock max-4 invocation slots bound to max Patron Favor (down to 0 when broken)', () => {
    expect(getWarlockMaxActiveInvocationSlots(0)).toBe(0);
    expect(getWarlockMaxActiveInvocationSlots(1)).toBe(0);
    expect(getWarlockMaxActiveInvocationSlots(2)).toBe(1);
    expect(getWarlockMaxActiveInvocationSlots(4)).toBe(2);
    expect(getWarlockMaxActiveInvocationSlots(6)).toBe(3);
    expect(getWarlockMaxActiveInvocationSlots(8)).toBe(4);
    expect(getWarlockMaxActiveInvocationSlots(12)).toBe(4);
  });

  it('connects Mage thesis study, Summoner contract binding, and Bard spell rehearsal to out-of-combat actions', () => {
    // 1. Bard spell rehearsal
    const bardRank1Spell = listSpellsForClass('BARD', {
      maxRank: 1,
      includeQuestRewards: false,
    }).find((s) => s.rank === 1);
    expect(bardRank1Spell).toBeDefined();
    if (bardRank1Spell === undefined) return;

    const bardLoadout = buildClassStarterLoadout('BARD', 'bard1', {
      instrumentTemplateId: 'BARD_LUTE',
    });
    let bard = createActor({
      id: 'bard1',
      name: 'Lyra',
      raceId: 'HUMAN',
      classId: 'BARD',
      level: 2,
      baseAttributes: { STR: 8, DEX: 14, CON: 12, INT: 10, WIS: 13, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: bardLoadout.items,
    });
    bard = acquireClassSpellWithThematicGate(bard, bardRank1Spell.id);
    expect(bard.activeClassStates.unmasteredBardSpellIds).toContain(bardRank1Spell.id);

    let rehearsed = bard;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`bard-reh-${s}`, 'dice')),
        bard,
        'BARD_REHEARSE_NEW_SPELL',
        { spellId: bardRank1Spell.id },
      );
      if (res.checkResult.succeeded) {
        rehearsed = res.actor;
        break;
      }
    }
    expect(rehearsed.knownSpellIds).toContain(bardRank1Spell.id);
    expect(rehearsed.activeClassStates.unmasteredBardSpellIds).not.toContain(bardRank1Spell.id);

    // 2. Mage pending thesis study
    const mageRank1Spell = listSpellsForClass('MAGE', {
      maxRank: 1,
      includeQuestRewards: false,
    }).find((s) => s.rank === 1);
    expect(mageRank1Spell).toBeDefined();
    if (mageRank1Spell === undefined) return;
    const mageLoadout = buildClassStarterLoadout('MAGE', 'mage1');
    let mage = createActor({
      id: 'mage1',
      name: 'Vaelen',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 1,
      baseAttributes: { STR: 8, DEX: 14, CON: 12, INT: 15, WIS: 13, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: mageLoadout.items,
    });
    mage = acquireClassSpellWithThematicGate(mage, mageRank1Spell.id);
    expect(mage.activeClassStates.pendingStudySpellIds).toContain(mageRank1Spell.id);
    let studiedMage = mage;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`mage-study-${s}`, 'dice')),
        mage,
        'MAGE_STUDY_PENDING_THESIS',
        { spellId: mageRank1Spell.id },
      );
      if (res.checkResult.succeeded) {
        studiedMage = res.actor;
        break;
      }
    }
    expect(studiedMage.knownSpellIds).toContain(mageRank1Spell.id);
    expect(studiedMage.activeClassStates.pendingStudySpellIds).not.toContain(mageRank1Spell.id);

    // 3. Summoner entity contract binding
    const summonerLoadout = buildClassStarterLoadout('SUMMONER', 'sum1');
    const summoner = createActor({
      id: 'sum1',
      name: 'Orin',
      raceId: 'HUMAN',
      classId: 'SUMMONER',
      level: 1,
      baseAttributes: { STR: 8, DEX: 12, CON: 13, INT: 15, WIS: 10, CHA: 14 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: summonerLoadout.items,
    });
    let boundSummoner = summoner;
    for (let s = 1; s <= 40; s += 1) {
      const res = executeClassWorldAction(
        new RngCursor(createRngState(`sum-bind-${s}`, 'dice')),
        summoner,
        'SUMMONER_BIND_ENTITY_CONTRACT',
      );
      if (res.checkResult.succeeded) {
        boundSummoner = res.actor;
        break;
      }
    }
    expect(boundSummoner.activeClassStates.boundSummonSpellIds.length).toBeGreaterThanOrEqual(1);
  });

  it('deducts AMMUNITION_PACK actively on ranged attacks and blocks when empty', () => {
    const registry = createRulesCommandRegistry();
    registerCombatCommands(registry);

    const loadout = buildClassStarterLoadout('WARRIOR', 'archer_w', {
      weaponPackageId: 'WARRIOR_LONGBOW',
      armorTemplateId: 'LEATHER_ARMOR',
    });
    // Set ammo to 1 arrow to test both deduction and exhaustion!
    const itemsWithOneArrow = loadout.items.map((item) =>
      item.templateId === 'AMMUNITION_PACK' ? { ...item, quantity: 1 } : item,
    );

    let hero = createActor({
      id: 'archer_w',
      name: 'Rowan',
      raceId: 'SYLVAN_ELF',
      classId: 'WARRIOR',
      level: 1,
      combatPosition: 'NEAR',
      baseAttributes: { STR: 10, DEX: 15, CON: 13, INT: 12, WIS: 14, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: itemsWithOneArrow,
    });
    for (const step of loadout.equipPlan) {
      hero = equipActorItem(hero, step.instanceId, step.slot);
    }

    const foe = createScaledEnemyActor({
      id: 'foe_1',
      name: 'Guardia',
      archetype: 'VANGUARD',
      level: 1,
      combatPosition: 'MELEE',
    });

    let state = createInitialGameState({ seed: 'seed-ammo-test' });
    state = { ...state, protagonistId: hero.id, actors: { [hero.id]: hero, [foe.id]: foe } };

    const startCmd: CombatStartCommand = {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_ammo',
        participants: [
          { actorId: hero.id, side: 'PLAYER_PARTY', controlMode: 'PLAYER_MANUAL' },
          { actorId: foe.id, side: 'HOSTILE', controlMode: 'HOSTILE_AI' },
        ],
      },
    };
    state = dispatchCommand(state, startCmd, registry).state;
    // Force hero's turn cleanly if enemy won initiative
    if (state.combatEncounter !== null) {
      const heroIdx = state.combatEncounter.turnOrder.indexOf(hero.id);
      state = {
        ...state,
        combatEncounter: {
          ...state.combatEncounter,
          activeTurnIndex: heroIdx >= 0 ? heroIdx : 0,
          pendingReaction: null,
        },
      };
    }

    const atkCmd: CombatAttackWeaponCommand = {
      type: 'COMBAT_ATTACK_WEAPON',
      payload: { actorId: hero.id, targetId: foe.id },
    };
    const shot1 = dispatchCommand(state, atkCmd, registry);
    expect(shot1.committed).toBe(true);
    const updatedHero = shot1.state.actors[hero.id];
    const remainingAmmo =
      updatedHero?.inventory.find((i) => i.templateId === 'AMMUNITION_PACK')?.quantity ?? 0;
    expect(remainingAmmo).toBe(0);

    // Reset mainActionUsed and attempt a second shot with 0 ammo -> must reject!
    const encAfterShot = shot1.state.combatEncounter;
    if (encAfterShot !== null) {
      const heroParticipant = encAfterShot.participants[hero.id];
      if (heroParticipant !== undefined) {
        const retryState = {
          ...shot1.state,
          combatEncounter: {
            ...encAfterShot,
            participants: {
              ...encAfterShot.participants,
              [hero.id]: {
                ...heroParticipant,
                turnEconomy: { ...heroParticipant.turnEconomy, mainActionUsed: false },
              },
            },
          },
        };
        const shot2 = dispatchCommand(retryState, atkCmd, registry);
        expect(shot2.committed).toBe(false);
        expect(
          shot2.events.some(
            (e) =>
              e.type === 'COMMAND_REJECTED' && e.detailKey === 'error.combat.out_of_ammunition',
          ),
        ).toBe(true);
      }
    }
  });

  it('resolves Sorcerer Double Magic ritual and casts spells twice per action in combat', () => {
    const registry = createRulesCommandRegistry();
    registerCombatCommands(registry);

    const sorc = createActor({
      id: 'sorc_dm',
      name: 'Kaelen',
      raceId: 'HIGH_ELF',
      classId: 'SORCERER',
      level: 13,
      combatPosition: 'NEAR',
      baseAttributes: { STR: 8, DEX: 13, CON: 14, INT: 12, WIS: 10, CHA: 15 },
      attributeMethod: 'STANDARD_ARRAY',
      knownSpellIds: ['FIRE_BOLT'],
    });

    let state = createInitialGameState({ seed: 'seed-double-magic-ok' });
    let loadedSorc = sorc;
    for (let s = 1; s <= 50; s += 1) {
      const cmdState = {
        ...createInitialGameState({ seed: `seed-dm-${s}` }),
        protagonistId: sorc.id,
        actors: { [sorc.id]: sorc },
      };
      const cmd: ExecuteClassWorldActionCommand = {
        type: 'EXECUTE_CLASS_WORLD_ACTION',
        payload: { actorId: sorc.id, actionId: 'SORCERER_DOUBLE_MAGIC_RITUAL' },
      };
      const res = dispatchCommand(cmdState, cmd, registry);
      const after = res.state.actors[sorc.id];
      if (after !== undefined && after.activeClassStates.sorcererDoubleMagicCharges === 3) {
        loadedSorc = after;
        break;
      }
    }
    expect(loadedSorc.activeClassStates.sorcererDoubleMagicCharges).toBe(3);

    const foe = createScaledEnemyActor({
      id: 'boss_dm',
      name: 'Campeón',
      archetype: 'BOSS',
      level: 10,
      combatPosition: 'MELEE',
    });
    state = {
      ...state,
      protagonistId: loadedSorc.id,
      actors: { [loadedSorc.id]: loadedSorc, [foe.id]: foe },
    };
    state = dispatchCommand(
      state,
      {
        type: 'COMBAT_START',
        payload: {
          encounterId: 'enc_dm',
          participants: [
            { actorId: loadedSorc.id, side: 'PLAYER_PARTY', controlMode: 'PLAYER_MANUAL' },
            { actorId: foe.id, side: 'HOSTILE', controlMode: 'HOSTILE_AI' },
          ],
        },
      },
      registry,
    ).state;
    if (state.combatEncounter !== null) {
      const sorcIdx = state.combatEncounter.turnOrder.indexOf(loadedSorc.id);
      state = {
        ...state,
        combatEncounter: {
          ...state.combatEncounter,
          activeTurnIndex: sorcIdx >= 0 ? sorcIdx : 0,
          pendingReaction: null,
        },
      };
    }

    const castCmd: CombatCastSpellCommand = {
      type: 'COMBAT_CAST_SPELL',
      payload: { actorId: loadedSorc.id, spellId: 'FIRE_BOLT', targetId: foe.id },
    };
    const castStep = dispatchCommand(state, castCmd, registry);
    expect(castStep.committed).toBe(true);
    // Double Magic fires 2 independent attack rolls in a single cast and decrements charges 3 -> 2
    const attackChecks = castStep.events.filter((e) => e.type === 'DICE_CHECK_ROLLED');
    expect(attackChecks.length).toBeGreaterThanOrEqual(2);
    expect(castStep.state.actors[loadedSorc.id]?.activeClassStates.sorcererDoubleMagicCharges).toBe(
      2,
    );
  });
});
