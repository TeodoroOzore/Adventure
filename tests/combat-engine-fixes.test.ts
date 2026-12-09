import { describe, expect, it } from 'vitest';
import type { AbilityScores } from '../src/core/contracts/abilities-and-skills.js';
import type { ActorState } from '../src/core/contracts/actor-state.js';
import { type CommandRegistry, dispatchCommand } from '../src/core/engine/command-bus.js';
import type { EngineStepResult, GameCommand, GameState } from '../src/core/engine/engine-types.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import {
  getCombatActionDetailLabel,
  getCombatErrorLabel,
  getCombatReactionLabel,
  getCombatStatusLabel,
} from '../src/i18n/combat-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { equipActorItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import { createScaledEnemyActor } from '../src/systems/combat/combat-enemy-archetypes.js';
import { buildVoluntaryReactionOptions } from '../src/systems/combat/combat-reactions.js';
import { createSystemsCommandRegistry } from '../src/systems/systems-boundary.js';

const BASE_ATTRS: AbilityScores = {
  STR: 15,
  DEX: 14,
  CON: 13,
  INT: 12,
  WIS: 10,
  CHA: 8,
};

function withActors(seed: string, actors: readonly ActorState[], protagonistId: string): GameState {
  const base = createInitialGameState({ seed });
  const nextActors = { ...base.actors };
  for (const actor of actors) {
    nextActors[actor.id] = actor;
  }
  return {
    ...base,
    protagonistId,
    actors: nextActors,
  };
}

function run(state: GameState, registry: CommandRegistry, command: GameCommand): EngineStepResult {
  return dispatchCommand(state, command, registry);
}

describe('Combat Engine Bugfixes, Modular Resolvers, AI Pursuit & i18n', () => {
  it('consumes hostile reaction on Opportunity Attack when a player leaves MELEE', () => {
    const registry = createSystemsCommandRegistry();
    const sword = instantiateItemTemplate('LONGSWORD', 'hero_sword');
    let hero = createActor({
      id: 'hero_oa',
      name: 'Aldric',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 5,
      combatPosition: 'MELEE',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [sword],
    });
    hero = equipActorItem(hero, sword.instanceId, 'mainHand');

    const enemy = createScaledEnemyActor({
      id: 'enemy_oa',
      name: 'Vanguardia',
      archetype: 'VANGUARD',
      level: 3,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-oa-consume-reaction', [hero, enemy], hero.id);

    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_oa_consume',
        participants: [
          { actorId: hero.id, side: 'PLAYER_PARTY' },
          { actorId: enemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // Give enemy its reaction back so it can trigger an opportunity attack
    const enc = state.combatEncounter;
    expect(enc).not.toBeNull();
    if (enc !== null) {
      const pEnemy = enc.participants[enemy.id];
      if (pEnemy !== undefined) {
        state = {
          ...state,
          combatEncounter: {
            ...enc,
            participants: {
              ...enc.participants,
              [enemy.id]: {
                ...pEnemy,
                turnEconomy: {
                  ...pEnemy.turnEconomy,
                  reactionUsed: false,
                },
              },
            },
          },
        };
      }
    }

    const moveRes = run(state, registry, {
      type: 'COMBAT_MOVE_BAND',
      payload: { actorId: hero.id, targetBand: 'NEAR', movementSource: 'FREE' },
    });

    const oppChecks = moveRes.events.filter((e) => e.type === 'DICE_CHECK_ROLLED');
    expect(oppChecks.length).toBeGreaterThanOrEqual(1);
    expect(moveRes.state.combatEncounter?.participants[enemy.id]?.turnEconomy.reactionUsed).toBe(
      true,
    );
  });

  it('prompts voluntary OPPORTUNITY_ATTACK when a non-Goblin ranged hostile leaves MELEE', () => {
    const registry = createSystemsCommandRegistry();
    const sword = instantiateItemTemplate('LONGSWORD', 'hero_opp_sword');
    let hero = createActor({
      id: 'hero_player_oa',
      name: 'Aldric',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 5,
      combatPosition: 'MELEE',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [sword],
    });
    hero = equipActorItem(hero, sword.instanceId, 'mainHand');

    // Caster (HIGH_ELF MAGE) placed in MELEE will step back to NEAR on its turn
    const casterEnemy = createScaledEnemyActor({
      id: 'enemy_caster_melee',
      name: 'Acolito',
      archetype: 'CASTER',
      level: 3,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-player-oa-window', [hero, casterEnemy], hero.id);

    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_player_oa',
        participants: [
          { actorId: hero.id, side: 'PLAYER_PARTY' },
          { actorId: casterEnemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // Pass round 1 (enemy surprised), then end turn on round 2 so enemy tries to step out of MELEE
    state = run(state, registry, {
      type: 'COMBAT_END_TURN',
      payload: { actorId: hero.id },
    }).state;
    const endTurn2 = run(state, registry, {
      type: 'COMBAT_END_TURN',
      payload: { actorId: hero.id },
    });
    state = endTurn2.state;

    const pending = state.combatEncounter?.pendingReaction;
    expect(pending).not.toBeNull();
    expect(pending?.triggerKind).toBe('ENEMY_LEAVING_MELEE');
    expect(pending?.availableOptions.some((o) => o.optionId === 'OPPORTUNITY_ATTACK')).toBe(true);

    const rxRes = run(state, registry, {
      type: 'COMBAT_RESOLVE_REACTION',
      payload: { optionId: 'OPPORTUNITY_ATTACK' },
    });
    const attackChecks = rxRes.events.filter((e) => e.type === 'DICE_CHECK_ROLLED');
    expect(attackChecks.length).toBeGreaterThanOrEqual(1);
    expect(rxRes.state.combatEncounter?.pendingReaction).toBeNull();
  });

  it('activates INCOMING_SPELL only for Summoner with living summon and not for other classes', () => {
    const summoner = createActor({
      id: 'sum_1',
      name: 'Vaelen',
      kind: 'PROTAGONIST',
      raceId: 'HIGH_ELF',
      classId: 'SUMMONER',
      level: 5,
      combatPosition: 'FAR',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    const summonerWithEntity: ActorState = {
      ...summoner,
      activeClassStates: {
        ...summoner.activeClassStates,
        activeSummons: [
          {
            instanceId: 'ent_1',
            spellId: 'CONJURE_IRON_WARDEN',
            family: 'CONSTRUCT',
            rank: 1,
            hpCurrent: 20,
            hpMax: 20,
            tempHp: 0,
            armorClass: 15,
            position: 'MELEE',
            bondReserved: 1,
          },
        ],
      },
    };
    const warrior = createActor({
      id: 'war_1',
      name: 'Derek',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 5,
      combatPosition: 'MELEE',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });

    const sumOpts = buildVoluntaryReactionOptions(summonerWithEntity, 'INCOMING_SPELL');
    expect(sumOpts.some((o) => o.optionId === 'SUMMONER_LIVING_SHIELD')).toBe(true);

    const warOpts = buildVoluntaryReactionOptions(warrior, 'INCOMING_SPELL');
    expect(warOpts).toHaveLength(0);
  });

  it('validates spell band range and resolves 0-damage control spells (HOLD_HUMANOID)', () => {
    const registry = createSystemsCommandRegistry();
    const mage = createActor({
      id: 'hero_mage_ctrl',
      name: 'Helena',
      kind: 'PROTAGONIST',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level: 5,
      combatPosition: 'FAR',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      knownSpellIds: ['HOLD_HUMANOID'],
    });
    const enemyFar = createScaledEnemyActor({
      id: 'enemy_ctrl',
      name: 'Mercenario',
      archetype: 'VANGUARD',
      level: 1,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-control-spell-range', [mage, enemyFar], mage.id);
    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_ctrl_spell',
        participants: [
          { actorId: mage.id, side: 'PLAYER_PARTY' },
          { actorId: enemyFar.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // From FAR to MELEE, effectiveBand is FAR, so SHORT_NEAR spell HOLD_HUMANOID must be rejected
    const outOfRangeRes = run(state, registry, {
      type: 'COMBAT_CAST_SPELL',
      payload: { actorId: mage.id, spellId: 'HOLD_HUMANOID', targetId: enemyFar.id },
    });
    expect(
      outOfRangeRes.events.some(
        (e) => e.type === 'COMMAND_REJECTED' && e.detailKey === 'error.combat.spell_out_of_range',
      ),
    ).toBe(true);

    // Move Mage to NEAR so effectiveBand is NEAR (within SHORT_NEAR)
    state = run(state, registry, {
      type: 'COMBAT_MOVE_BAND',
      payload: { actorId: mage.id, targetBand: 'NEAR', movementSource: 'FREE' },
    }).state;

    const castRes = run(state, registry, {
      type: 'COMBAT_CAST_SPELL',
      payload: { actorId: mage.id, spellId: 'HOLD_HUMANOID', targetId: enemyFar.id },
    });

    const saveEvent = castRes.events.find(
      (e) => e.type === 'DICE_CHECK_ROLLED' && e.category === 'SAVING_THROW',
    );
    expect(saveEvent).toBeDefined();
    if (saveEvent !== undefined && saveEvent.type === 'DICE_CHECK_ROLLED') {
      const targetAfter = castRes.state.actors[enemyFar.id];
      const hasParalyzed =
        targetAfter?.conditions.some((c) => c.conditionId === 'PARALYZED') ?? false;
      const failedSave =
        saveEvent.result.outcome === 'FAILURE' || saveEvent.result.outcome === 'CRITICAL_FAILURE';
      expect(hasParalyzed).toBe(failedSave);
    }
  });

  it('consumes only Bonus Action on offHandBonusStrike and allows Main + Off-Hand in one turn', () => {
    const registry = createSystemsCommandRegistry();
    const daggerMain = instantiateItemTemplate('DAGGER', 'main_dag');
    const daggerOff = instantiateItemTemplate('DAGGER', 'off_dag');
    let rogue = createActor({
      id: 'hero_dual',
      name: 'Maren',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'ROGUE',
      level: 3,
      combatPosition: 'MELEE',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['DEX', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [daggerMain, daggerOff],
    });
    rogue = equipActorItem(rogue, daggerMain.instanceId, 'mainHand');
    rogue = equipActorItem(rogue, daggerOff.instanceId, 'offHand');

    const enemy = createScaledEnemyActor({
      id: 'enemy_dual',
      name: 'Guardia',
      archetype: 'VANGUARD',
      level: 3,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-offhand-bonus', [rogue, enemy], rogue.id);
    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_offhand',
        participants: [
          { actorId: rogue.id, side: 'PLAYER_PARTY' },
          { actorId: enemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // Main attack consumes Main Action, leaving Bonus Action available
    state = run(state, registry, {
      type: 'COMBAT_ATTACK_WEAPON',
      payload: { actorId: rogue.id, targetId: enemy.id },
    }).state;
    expect(state.combatEncounter?.participants[rogue.id]?.turnEconomy.mainActionUsed).toBe(true);
    expect(state.combatEncounter?.participants[rogue.id]?.turnEconomy.bonusActionUsed).toBe(false);

    // Off-hand bonus strike succeeds after main action and consumes Bonus Action
    const offRes = run(state, registry, {
      type: 'COMBAT_ATTACK_WEAPON',
      payload: { actorId: rogue.id, targetId: enemy.id, offHandBonusStrike: true },
    });
    expect(offRes.state.combatEncounter?.participants[rogue.id]?.turnEconomy.bonusActionUsed).toBe(
      true,
    );
  });

  it('uses an explicit d20 Pursuit check instead of silently pulling kiting players', () => {
    const registry = createSystemsCommandRegistry();
    const bow = instantiateItemTemplate('LONGBOW', 'hero_bow');
    let ranger = createActor({
      id: 'hero_kite',
      name: 'Rowan',
      kind: 'PROTAGONIST',
      raceId: 'SYLVAN_ELF',
      classId: 'RANGER',
      level: 3,
      combatPosition: 'FAR',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [bow],
    });
    ranger = equipActorItem(ranger, bow.instanceId, 'mainHand');

    const enemy = createScaledEnemyActor({
      id: 'enemy_pursuer',
      name: 'Bruto',
      archetype: 'VANGUARD',
      level: 3,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-pursuit-d20', [ranger, enemy], ranger.id);
    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_pursuit',
        participants: [
          { actorId: ranger.id, side: 'PLAYER_PARTY' },
          { actorId: enemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // End round 1 (enemy surprised), then end round 2 so enemy tries to pursue kiting Ranger in FAR
    state = run(state, registry, {
      type: 'COMBAT_END_TURN',
      payload: { actorId: ranger.id },
    }).state;
    const round2Res = run(state, registry, {
      type: 'COMBAT_END_TURN',
      payload: { actorId: ranger.id },
    });

    const pursuitAction = round2Res.events.find(
      (e) =>
        e.type === 'COMBAT_ACTION_RESOLVED' &&
        (e.detailKey === 'combat.ai.pursuit_success' || e.detailKey === 'combat.ai.pursuit_failed'),
    );
    const pursuitDice = round2Res.events.find(
      (e) => e.type === 'DICE_CHECK_ROLLED' && e.category === 'SKILL_CHECK',
    );
    expect(pursuitAction).toBeDefined();
    expect(pursuitDice).toBeDefined();
  });

  it('runs prepareActorForCombatStart on start and resetActorAfterCombat on retreat/victory', () => {
    const registry = createSystemsCommandRegistry();
    const hero = createActor({
      id: 'hero_lv17_war',
      name: 'Garrick',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 17,
      combatPosition: 'FAR',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    const enemy = createScaledEnemyActor({
      id: 'enemy_lifecycle',
      name: 'Centinela',
      archetype: 'VANGUARD',
      level: 1,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-combat-lifecycle', [hero, enemy], hero.id);
    expect(state.actors[hero.id]?.classResources.secondary.current).toBe(0);

    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_lifecycle',
        participants: [
          { actorId: hero.id, side: 'PLAYER_PARTY' },
          { actorId: enemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    // Lv 17 Warrior starts combat with at least 2 Adrenaline via prepareActorForCombatStart
    expect(state.actors[hero.id]?.classResources.secondary.current).toBeGreaterThanOrEqual(2);

    // Retreat from FAR (DC 10 with advantage) until RETREATED and verify Adrenaline resets to 0
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (state.combatEncounter?.status !== 'ACTIVE') {
        break;
      }
      const retRes = run(state, registry, {
        type: 'COMBAT_RETREAT',
        payload: { actorId: hero.id },
      });
      state = retRes.state;
      if (state.combatEncounter?.status === 'ACTIVE') {
        state = run(state, registry, {
          type: 'COMBAT_END_TURN',
          payload: { actorId: hero.id },
        }).state;
      }
    }

    expect(state.combatEncounter?.status).toBe('RETREATED');
    expect(state.actors[hero.id]?.classResources.secondary.current).toBe(0);
  });

  it('rejects unauthorized actionCategoryOverride and resolves neutral Spanish combat i18n labels', () => {
    const registry = createSystemsCommandRegistry();
    const warrior = createActor({
      id: 'hero_override',
      name: 'Aldric',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 5,
      combatPosition: 'MELEE',
      baseAttributes: BASE_ATTRS,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    const enemy = createScaledEnemyActor({
      id: 'enemy_override',
      name: 'Bandido',
      archetype: 'VANGUARD',
      level: 2,
      combatPosition: 'MELEE',
    });

    let state = withActors('seed-override-auth', [warrior, enemy], warrior.id);
    state = run(state, registry, {
      type: 'COMBAT_START',
      payload: {
        encounterId: 'enc_override',
        participants: [
          { actorId: warrior.id, side: 'PLAYER_PARTY' },
          { actorId: enemy.id, side: 'HOSTILE' },
        ],
        ambushSide: 'PLAYER_PARTY',
      },
    }).state;

    const overrideRes = run(state, registry, {
      type: 'COMBAT_USE_TECHNIQUE',
      payload: {
        actorId: warrior.id,
        domain: 'MARTIAL',
        actionCategoryOverride: {
          from: 'BONUS_ACTION',
          to: 'EXPLICIT_FREE',
          reasonKey: 'invalid.test',
        },
        payload: {
          techniqueId: 'WARRIOR_TACTICAL_ASSESSMENT',
          targetActor: enemy,
        },
      },
    });
    expect(
      overrideRes.events.some(
        (e) =>
          e.type === 'COMMAND_REJECTED' &&
          e.detailKey.startsWith('error.combat.unauthorized_action_override'),
      ),
    ).toBe(true);

    expect(getCombatStatusLabel('VICTORY')).toBe('Victoria');
    expect(getCombatReactionLabel('OPPORTUNITY_ATTACK')).toBe('Ataque de Oportunidad');
    expect(getCombatActionDetailLabel('combat.ai.pursuit_success')).toBe(
      'El enemigo persigue y acorta la distancia',
    );
    expect(getCombatErrorLabel('error.combat.spell_out_of_range')).toBe(
      'El objetivo esta fuera de la banda de alcance del conjuro.',
    );
  });
});
