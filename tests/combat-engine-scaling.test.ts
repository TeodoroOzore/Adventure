import { describe, expect, it } from 'vitest';
import type { AbilityScores, CombatPosition } from '../src/core/contracts/abilities-and-skills.js';
import type { ActorState } from '../src/core/contracts/actor-state.js';
import type { ClassId } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import type { GameState } from '../src/core/engine/engine-types.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { getConditionLabel } from '../src/i18n/character-labels.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { equipActorItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import { createAppliedCondition } from '../src/rules/conditions/condition-catalog.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import { calculateSpellManaCost } from '../src/rules/progression/level-and-feats.js';
import { SPELL_CATALOG } from '../src/rules/spells/spell-catalog.js';
import {
  type EnemyArchetypeId,
  createScaledEnemyActor,
} from '../src/systems/combat/combat-enemy-archetypes.js';
import { buildVoluntaryReactionOptions } from '../src/systems/combat/combat-reactions.js';
import { createSystemsCommandRegistry } from '../src/systems/systems-boundary.js';

const SCALING_LEVELS = [1, 5, 10, 15, 20] as const;
const SKELETON_CLASSES = ['WARRIOR', 'MAGE', 'ROGUE', 'RANGER'] as const;
type SkeletonClassId = (typeof SKELETON_CLASSES)[number];

/**
 * Builds one of the 4 skeleton classes with strictly BASE equipment at the requested level.
 */
function buildSkeletonHeroWithBaseGear(
  classId: SkeletonClassId,
  level: number,
  id = `hero_${classId.toLowerCase()}_lv${level}`,
): ActorState {
  if (classId === 'WARRIOR') {
    const attrs: AbilityScores = {
      STR: 15,
      DEX: 12,
      CON: 14,
      INT: 10,
      WIS: 13,
      CHA: 8,
    };
    const sword = instantiateItemTemplate('LONGSWORD', `${id}_sword`);
    const shield = instantiateItemTemplate('WOODEN_SHIELD', `${id}_shield`);
    const armor = instantiateItemTemplate('CHAINMAIL', `${id}_armor`);
    let hero = createActor({
      id,
      name: 'Aldric',
      kind: 'PROTAGONIST',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level,
      combatPosition: 'MELEE',
      baseAttributes: attrs,
      chosenRacialAttributes: ['STR', 'CON', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      weaponMasteries: ['LONGSWORD'],
      initialInventory: [sword, shield, armor],
    });
    hero = equipActorItem(hero, sword.instanceId, 'mainHand');
    hero = equipActorItem(hero, shield.instanceId, 'offHand');
    hero = equipActorItem(hero, armor.instanceId, 'armor');
    return hero;
  }

  if (classId === 'MAGE') {
    const attrs: AbilityScores = {
      STR: 8,
      DEX: 14,
      CON: 13,
      INT: 15,
      WIS: 12,
      CHA: 10,
    };
    const staff = instantiateItemTemplate('QUARTERSTAFF', `${id}_staff`);
    const robe = instantiateItemTemplate('CLOTH_ROBES', `${id}_robe`);
    const knownSpells = ['FIRE_BOLT', 'ARCANE_DARTS', 'ARCANE_AEGIS'];
    if (level >= 5) {
      knownSpells.push('SCORCHING_SALVO');
    }
    if (level >= 10) {
      knownSpells.push('CONFLAGRATION_ORB');
    }
    let hero = createActor({
      id,
      name: 'Helena',
      kind: 'PROTAGONIST',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level,
      combatPosition: 'FAR',
      baseAttributes: attrs,
      chosenRacialAttributes: ['WIS'],
      attributeMethod: 'STANDARD_ARRAY',
      knownSpellIds: knownSpells,
      initialInventory: [staff, robe],
    });
    hero = equipActorItem(hero, staff.instanceId, 'mainHand');
    hero = equipActorItem(hero, robe.instanceId, 'armor');
    return hero;
  }

  if (classId === 'ROGUE') {
    const attrs: AbilityScores = {
      STR: 8,
      DEX: 15,
      CON: 13,
      INT: 14,
      WIS: 12,
      CHA: 10,
    };
    const rapier = instantiateItemTemplate('RAPIER', `${id}_rapier`);
    const armor = instantiateItemTemplate('LEATHER_ARMOR', `${id}_armor`);
    let hero = createActor({
      id,
      name: 'Maren',
      kind: 'PROTAGONIST',
      raceId: 'GOBLIN',
      classId: 'ROGUE',
      level,
      combatPosition: 'NEAR',
      baseAttributes: attrs,
      attributeMethod: 'STANDARD_ARRAY',
      weaponMasteries: ['RAPIER'],
      initialInventory: [rapier, armor],
    });
    hero = equipActorItem(hero, rapier.instanceId, 'mainHand');
    hero = equipActorItem(hero, armor.instanceId, 'armor');
    return hero;
  }

  // RANGER
  const attrs: AbilityScores = {
    STR: 10,
    DEX: 15,
    CON: 13,
    INT: 12,
    WIS: 14,
    CHA: 8,
  };
  const bow = instantiateItemTemplate('LONGBOW', `${id}_bow`);
  const ammo = instantiateItemTemplate('AMMUNITION_PACK', `${id}_ammo`, 40);
  const armor = instantiateItemTemplate('LEATHER_ARMOR', `${id}_armor`);
  let hero = createActor({
    id,
    name: 'Derek',
    kind: 'PROTAGONIST',
    raceId: 'SYLVAN_ELF',
    classId: 'RANGER',
    level,
    combatPosition: 'FAR',
    baseAttributes: attrs,
    attributeMethod: 'STANDARD_ARRAY',
    weaponMasteries: ['LONGBOW'],
    initialInventory: [bow, ammo, armor],
  });
  hero = equipActorItem(hero, bow.instanceId, 'mainHand');
  hero = equipActorItem(hero, armor.instanceId, 'armor');
  return hero;
}

function registerActorInState(state: GameState, actor: ActorState): GameState {
  return {
    ...state,
    actors: {
      ...state.actors,
      [actor.id]: actor,
    },
  };
}

interface SimulationSummary {
  readonly classId: ClassId;
  readonly level: number;
  readonly finalStatus: string;
  readonly rounds: number;
  readonly heroHpEnd: number;
  readonly heroHpMax: number;
  readonly damageDealtByPlayer: number;
  readonly damageTakenByPlayer: number;
  readonly voluntaryReactionsUsed: number;
  readonly finalState: GameState;
}

function runDeterministicCombatLoop(
  seed: string,
  classId: SkeletonClassId,
  level: number,
  enemyArchetype: EnemyArchetypeId,
): SimulationSummary {
  const registry = createSystemsCommandRegistry();
  const hero = buildSkeletonHeroWithBaseGear(classId, level);
  const enemy = createScaledEnemyActor({
    id: `foe_${enemyArchetype.toLowerCase()}_lv${level}`,
    name: 'Centinela Hostil',
    archetype: enemyArchetype,
    level,
    combatPosition: enemyArchetype === 'VANGUARD' ? 'MELEE' : 'NEAR',
  });

  let state = createInitialGameState({
    seed,
    initialProtagonist: hero,
  });
  state = registerActorInState(state, enemy);

  const startRes = dispatchCommand(
    state,
    {
      type: 'COMBAT_START',
      payload: {
        encounterId: `enc_${classId}_${level}`,
        participants: [
          { actorId: hero.id, side: 'PLAYER_PARTY', ownerActorId: null },
          { actorId: enemy.id, side: 'HOSTILE', ownerActorId: null },
        ],
      },
    },
    registry,
  );
  expect(startRes.committed, `${classId} lv${level}: ${JSON.stringify(startRes.events)}`).toBe(
    true,
  );
  state = startRes.state;

  let voluntaryReactionsUsed = 0;
  let guard = 0;

  while (state.combatEncounter?.status === 'ACTIVE' && guard < 80) {
    guard += 1;
    const enc = state.combatEncounter;

    // 1) Resolve voluntary reaction window if enemy triggered one
    if (enc.pendingReaction !== null) {
      const preferredOption =
        enc.pendingReaction.availableOptions.find((o) => o.optionId !== 'DECLINE')?.optionId ??
        'DECLINE';
      if (preferredOption !== 'DECLINE') {
        voluntaryReactionsUsed += 1;
      }
      const rxStep = dispatchCommand(
        state,
        {
          type: 'COMBAT_RESOLVE_REACTION',
          payload: { optionId: preferredOption },
        },
        registry,
      );
      expect(rxStep.committed).toBe(true);
      state = rxStep.state;
      continue;
    }

    const activeId = enc.turnOrder[enc.activeTurnIndex];
    if (activeId !== hero.id) {
      break;
    }

    const currentHero = state.actors[hero.id];
    const currentEnemy = state.actors[enemy.id];
    if (currentHero === undefined || currentEnemy === undefined) {
      break;
    }

    // 2) Class-specific deterministic player turn policy
    if (classId === 'WARRIOR') {
      // Close distance to enemy if not in same band
      if (
        currentHero.combatPosition !== currentEnemy.combatPosition &&
        (enc.participants[hero.id]?.turnEconomy.freeMovementRemaining ?? 0) > 0
      ) {
        const nextBand: CombatPosition =
          currentHero.combatPosition === 'FAR' ? 'NEAR' : currentEnemy.combatPosition;
        const mv = dispatchCommand(
          state,
          { type: 'COMBAT_MOVE_BAND', payload: { actorId: hero.id, targetBand: nextBand } },
          registry,
        );
        if (mv.committed) {
          state = mv.state;
        }
      }
      // Bonus action Second Wind if below 60% HP
      const hNow = state.actors[hero.id];
      if (
        hNow !== undefined &&
        hNow.vitality.hpCurrent < Math.floor(hNow.vitality.hpBaseMax * 0.6) &&
        hNow.classResources.primary.current >= 2 &&
        !(state.combatEncounter?.participants[hero.id]?.turnEconomy.bonusActionUsed ?? true)
      ) {
        const sw = dispatchCommand(
          state,
          {
            type: 'COMBAT_USE_TECHNIQUE',
            payload: {
              actorId: hero.id,
              domain: 'MARTIAL',
              payload: { techniqueId: 'WARRIOR_SECOND_WIND' },
            },
          },
          registry,
        );
        if (sw.committed) {
          state = sw.state;
        }
      }
      // Main action weapon attack if in melee range
      const hAtk = state.actors[hero.id];
      const eAtk = state.actors[enemy.id];
      if (
        hAtk !== undefined &&
        eAtk !== undefined &&
        hAtk.combatPosition === eAtk.combatPosition &&
        !(state.combatEncounter?.participants[hero.id]?.turnEconomy.mainActionUsed ?? true)
      ) {
        const atk = dispatchCommand(
          state,
          { type: 'COMBAT_ATTACK_WEAPON', payload: { actorId: hero.id, targetId: enemy.id } },
          registry,
        );
        expect(atk.committed).toBe(true);
        state = atk.state;
      }
    } else if (classId === 'MAGE') {
      const mNow = state.actors[hero.id];
      const mana = mNow?.classResources.primary.current ?? 0;
      const preferredSpells = ['CONFLAGRATION_ORB', 'SCORCHING_SALVO', 'ARCANE_DARTS', 'FIRE_BOLT'];
      const spellToCast =
        preferredSpells.find((sid) => {
          if (!(mNow?.knownSpellIds.includes(sid) ?? false)) {
            return false;
          }
          const spec = SPELL_CATALOG[sid];
          return spec !== undefined && mana >= calculateSpellManaCost(spec.rank);
        }) ?? 'FIRE_BOLT';

      const cast = dispatchCommand(
        state,
        {
          type: 'COMBAT_CAST_SPELL',
          payload: { actorId: hero.id, spellId: spellToCast, targetId: enemy.id },
        },
        registry,
      );
      expect(cast.committed, `${classId} lv${level}: ${JSON.stringify(cast.events)}`).toBe(true);
      state = cast.state;
    } else if (classId === 'ROGUE') {
      // Bonus action Hide for Sneak Attack advantage
      if (!(state.combatEncounter?.participants[hero.id]?.turnEconomy.bonusActionUsed ?? true)) {
        const hide = dispatchCommand(
          state,
          {
            type: 'COMBAT_UTILITY_ACTION',
            payload: { actorId: hero.id, actionKind: 'HIDE', useBonusAction: true },
          },
          registry,
        );
        if (hide.committed) {
          state = hide.state;
        }
      }
      // Close to MELEE band using free movement if needed for Rapier
      const rNow = state.actors[hero.id];
      const eNow = state.actors[enemy.id];
      if (
        rNow !== undefined &&
        eNow !== undefined &&
        rNow.combatPosition !== 'MELEE' &&
        (state.combatEncounter?.participants[hero.id]?.turnEconomy.freeMovementRemaining ?? 0) > 0
      ) {
        const mv = dispatchCommand(
          state,
          {
            type: 'COMBAT_MOVE_BAND',
            payload: { actorId: hero.id, targetBand: 'MELEE' },
          },
          registry,
        );
        if (mv.committed) {
          state = mv.state;
        }
      }
      const rAtk = state.actors[hero.id];
      const eAtk = state.actors[enemy.id];
      if (
        rAtk !== undefined &&
        eAtk !== undefined &&
        rAtk.combatPosition === 'MELEE' &&
        eAtk.combatPosition === 'MELEE' &&
        !(state.combatEncounter?.participants[hero.id]?.turnEconomy.mainActionUsed ?? true)
      ) {
        const atk = dispatchCommand(
          state,
          { type: 'COMBAT_ATTACK_WEAPON', payload: { actorId: hero.id, targetId: enemy.id } },
          registry,
        );
        expect(atk.committed).toBe(true);
        state = atk.state;
      }
    } else {
      // RANGER: Mark target on round 1 if Mana allows, then fire Longbow from FAR
      const rgNow = state.actors[hero.id];
      if (
        rgNow !== undefined &&
        !rgNow.activeClassStates.markedTargetIds.includes(enemy.id) &&
        rgNow.classResources.secondary.current >= 2 &&
        !(state.combatEncounter?.participants[hero.id]?.turnEconomy.bonusActionUsed ?? true)
      ) {
        const mk = dispatchCommand(
          state,
          {
            type: 'COMBAT_USE_TECHNIQUE',
            payload: {
              actorId: hero.id,
              domain: 'HYBRID',
              payload: {
                techniqueId: 'RANGER_HUNTERS_MARK',
                targetActor: currentEnemy,
              },
            },
          },
          registry,
        );
        if (mk.committed) {
          state = mk.state;
        }
      }
      if (!(state.combatEncounter?.participants[hero.id]?.turnEconomy.mainActionUsed ?? true)) {
        const atk = dispatchCommand(
          state,
          { type: 'COMBAT_ATTACK_WEAPON', payload: { actorId: hero.id, targetId: enemy.id } },
          registry,
        );
        expect(atk.committed).toBe(true);
        state = atk.state;
      }
    }

    if (state.combatEncounter?.status !== 'ACTIVE') {
      break;
    }

    const endStep = dispatchCommand(
      state,
      { type: 'COMBAT_END_TURN', payload: { actorId: hero.id } },
      registry,
    );
    expect(endStep.committed).toBe(true);
    state = endStep.state;
  }

  const finalEnc = state.combatEncounter;
  const finalHero = state.actors[hero.id];
  return {
    classId,
    level,
    finalStatus: finalEnc?.status ?? 'NONE',
    rounds: finalEnc?.roundNumber ?? 0,
    heroHpEnd: finalHero?.vitality.hpCurrent ?? 0,
    heroHpMax: finalHero?.vitality.hpBaseMax ?? 0,
    damageDealtByPlayer: finalEnc?.totalDamageDealtByPlayer ?? 0,
    damageTakenByPlayer: finalEnc?.totalDamageTakenByPlayer ?? 0,
    voluntaryReactionsUsed,
    finalState: state,
  };
}

describe('Combat Engine Core: Turn Economy, Voluntary Reactions, Retreat & 1-20 Scaling (BASE gear)', () => {
  it('is 100% deterministic for identical seed and command sequence', () => {
    const runA = runDeterministicCombatLoop('combat-det-seed-01', 'WARRIOR', 5, 'VANGUARD');
    const runB = runDeterministicCombatLoop('combat-det-seed-01', 'WARRIOR', 5, 'VANGUARD');

    expect(runA.finalStatus).toBe(runB.finalStatus);
    expect(runA.rounds).toBe(runB.rounds);
    expect(runA.damageDealtByPlayer).toBe(runB.damageDealtByPlayer);
    expect(runA.damageTakenByPlayer).toBe(runB.damageTakenByPlayer);
    expect(runA.finalState).toEqual(runB.finalState);
  });

  it('enforces action economy, free movement fallback to Dash, and rejects duplicate main actions', () => {
    const registry = createSystemsCommandRegistry();
    const hero = buildSkeletonHeroWithBaseGear('WARRIOR', 5);
    const foe = createScaledEnemyActor({
      id: 'foe_econ',
      name: 'Guardia',
      archetype: 'VANGUARD',
      level: 5,
      combatPosition: 'FAR',
    });

    let state = createInitialGameState({ seed: 'econ-test-seed', initialProtagonist: hero });
    state = registerActorInState(state, foe);
    const started = dispatchCommand(
      state,
      {
        type: 'COMBAT_START',
        payload: {
          encounterId: 'enc_econ',
          participants: [
            { actorId: hero.id, side: 'PLAYER_PARTY' },
            { actorId: foe.id, side: 'HOSTILE' },
          ],
        },
      },
      registry,
    );
    state = started.state;

    // Advance until hero turn if enemy won initiative
    if (state.combatEncounter?.pendingReaction !== null && state.combatEncounter !== null) {
      state = dispatchCommand(
        state,
        { type: 'COMBAT_RESOLVE_REACTION', payload: { optionId: 'DECLINE' } },
        registry,
      ).state;
    }

    // 1st move: uses FREE movement (MELEE -> NEAR)
    const freeMove = dispatchCommand(
      state,
      {
        type: 'COMBAT_MOVE_BAND',
        payload: { actorId: hero.id, targetBand: 'NEAR', movementSource: 'FREE' },
      },
      registry,
    );
    expect(freeMove.committed).toBe(true);
    state = freeMove.state;
    expect(state.combatEncounter?.participants[hero.id]?.turnEconomy.freeMovementRemaining).toBe(0);

    // 2nd FREE move must fail with ACTION_ECONOMY_EXHAUSTED
    const secondFree = dispatchCommand(
      state,
      {
        type: 'COMBAT_MOVE_BAND',
        payload: { actorId: hero.id, targetBand: 'FAR', movementSource: 'FREE' },
      },
      registry,
    );
    expect(secondFree.committed).toBe(false);
    expect(secondFree.events[0]?.type).toBe('COMMAND_REJECTED');

    // Moving via MAIN_ACTION_DASH succeeds and consumes Main Action
    const dashMove = dispatchCommand(
      state,
      {
        type: 'COMBAT_MOVE_BAND',
        payload: { actorId: hero.id, targetBand: 'FAR', movementSource: 'MAIN_ACTION_DASH' },
      },
      registry,
    );
    expect(dashMove.committed).toBe(true);
    state = dashMove.state;
    expect(state.combatEncounter?.participants[hero.id]?.turnEconomy.mainActionUsed).toBe(true);

    // Attacking after Main Action is spent must be rejected
    const extraAttack = dispatchCommand(
      state,
      { type: 'COMBAT_ATTACK_WEAPON', payload: { actorId: hero.id, targetId: foe.id } },
      registry,
    );
    expect(extraAttack.committed).toBe(false);
  });

  it('pauses on voluntary player reaction window and blocks other commands until resolved', () => {
    const registry = createSystemsCommandRegistry();
    // High-level Warrior vs Vanguard so enemy hits trigger WARRIOR_DEFENSIVE_PARRY prompt
    let promptedEncounterState: GameState | null = null;

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const baseHero = buildSkeletonHeroWithBaseGear('WARRIOR', 5, `war_rx_${attempt}`);
      const hero: ActorState = {
        ...baseHero,
        classResources: {
          ...baseHero.classResources,
          secondary: {
            ...baseHero.classResources.secondary,
            current: 2,
          },
        },
      };
      const foe = createScaledEnemyActor({
        id: `foe_rx_${attempt}`,
        name: 'Bruto',
        archetype: 'VANGUARD',
        level: 5,
        combatPosition: 'MELEE',
      });
      let st = createInitialGameState({ seed: `rx-seed-${attempt}`, initialProtagonist: hero });
      st = registerActorInState(st, foe);
      st = dispatchCommand(
        st,
        {
          type: 'COMBAT_START',
          payload: {
            encounterId: `enc_rx_${attempt}`,
            participants: [
              { actorId: hero.id, side: 'PLAYER_PARTY' },
              { actorId: foe.id, side: 'HOSTILE' },
            ],
          },
        },
        registry,
      ).state;

      if (st.combatEncounter?.pendingReaction !== null) {
        promptedEncounterState = st;
        break;
      }
      if (st.combatEncounter?.status === 'ACTIVE') {
        const end = dispatchCommand(
          st,
          { type: 'COMBAT_END_TURN', payload: { actorId: hero.id } },
          registry,
        );
        if (end.state.combatEncounter?.pendingReaction !== null) {
          promptedEncounterState = end.state;
          break;
        }
      }
    }

    expect(promptedEncounterState).not.toBeNull();
    const pending = promptedEncounterState?.combatEncounter?.pendingReaction;
    expect(pending).not.toBeNull();
    expect(pending?.availableOptions.some((o) => o.optionId === 'WARRIOR_DEFENSIVE_PARRY')).toBe(
      true,
    );
    expect(pending?.availableOptions.some((o) => o.optionId === 'DECLINE')).toBe(true);

    // Trying to end turn while reaction is pending must be rejected
    if (promptedEncounterState !== null && pending !== null && pending !== undefined) {
      const blocked = dispatchCommand(
        promptedEncounterState,
        { type: 'COMBAT_END_TURN', payload: { actorId: pending.reactorActorId } },
        registry,
      );
      expect(blocked.committed).toBe(false);
      expect(
        blocked.events[0]?.type === 'COMMAND_REJECTED' &&
          blocked.events[0].reasonCode === 'COMBAT_REACTION_PENDING',
      ).toBe(true);

      // Resolving voluntarily with WARRIOR_DEFENSIVE_PARRY clears window and consumes reaction
      const resolved = dispatchCommand(
        promptedEncounterState,
        { type: 'COMBAT_RESOLVE_REACTION', payload: { optionId: 'WARRIOR_DEFENSIVE_PARRY' } },
        registry,
      );
      expect(resolved.committed).toBe(true);
      expect(resolved.state.combatEncounter?.pendingReaction).toBeNull();
    }
  });

  it('supports tactical retreat from FAR band via d20 check and cleanly ends combat on success', () => {
    const registry = createSystemsCommandRegistry();
    let retreatedSuccessfully = false;

    for (let attempt = 1; attempt <= 15; attempt += 1) {
      const hero = buildSkeletonHeroWithBaseGear('RANGER', 5, `rng_ret_${attempt}`);
      const foe = createScaledEnemyActor({
        id: `foe_ret_${attempt}`,
        name: 'Acechador',
        archetype: 'VANGUARD',
        level: 5,
        combatPosition: 'MELEE',
      });
      let st = createInitialGameState({
        seed: `retreat-seed-${attempt}`,
        initialProtagonist: hero,
      });
      st = registerActorInState(st, foe);
      st = dispatchCommand(
        st,
        {
          type: 'COMBAT_START',
          payload: {
            encounterId: `enc_ret_${attempt}`,
            participants: [
              { actorId: hero.id, side: 'PLAYER_PARTY' },
              { actorId: foe.id, side: 'HOSTILE' },
            ],
          },
        },
        registry,
      ).state;

      if (st.combatEncounter?.pendingReaction !== null) {
        st = dispatchCommand(
          st,
          { type: 'COMBAT_RESOLVE_REACTION', payload: { optionId: 'DECLINE' } },
          registry,
        ).state;
      }

      if (st.combatEncounter?.status === 'ACTIVE') {
        const ret = dispatchCommand(
          st,
          { type: 'COMBAT_RETREAT', payload: { actorId: hero.id } },
          registry,
        );
        expect(ret.committed).toBe(true);
        expect(ret.events.some((e) => e.type === 'DICE_CHECK_ROLLED')).toBe(true);
        if (ret.state.combatEncounter?.status === 'RETREATED') {
          expect(ret.state.combatRound).toBeNull();
          retreatedSuccessfully = true;
          break;
        }
      }
    }

    expect(retreatedSuccessfully).toBe(true);
  });

  it('runs scaling simulations for WARRIOR, MAGE, ROGUE, and RANGER across levels 1, 5, 10, 15, and 20 with BASE gear', () => {
    const summaries: SimulationSummary[] = [];

    for (const classId of SKELETON_CLASSES) {
      let prevMaxHp = 0;
      for (const level of SCALING_LEVELS) {
        const enemyType: EnemyArchetypeId =
          classId === 'MAGE' ? 'CASTER' : classId === 'RANGER' ? 'SKIRMISHER' : 'VANGUARD';
        const res = runDeterministicCombatLoop(
          `scale-${classId.toLowerCase()}-lv${level}`,
          classId,
          level,
          enemyType,
        );
        summaries.push(res);

        // Encounter must resolve cleanly (never stuck) and scale HP monotonically
        expect(['VICTORY', 'DEFEAT']).toContain(res.finalStatus);
        expect(res.rounds).toBeGreaterThanOrEqual(1);
        expect(res.heroHpMax).toBeGreaterThan(prevMaxHp);
        prevMaxHp = res.heroHpMax;

        // Verify resources remain within legal non-negative bounds
        const heroActor = res.finalState.actors[`hero_${classId.toLowerCase()}_lv${level}`];
        expect(heroActor).toBeDefined();
        expect(heroActor?.classResources.primary.current ?? -1).toBeGreaterThanOrEqual(0);
        expect(heroActor?.classResources.secondary.current ?? -1).toBeGreaterThanOrEqual(0);
      }
    }

    expect(summaries).toHaveLength(20);
  });

  it('supports ambush/surprise, frontline boss protection, multi-target AoE, consumables, and condition ticks', () => {
    const registry = createSystemsCommandRegistry();
    const tonic = instantiateItemTemplate('HEALING_TONIC', 'hero_tonic_1');
    const mageBase = buildSkeletonHeroWithBaseGear('MAGE', 10, 'mage_boss_test');
    const mage: ActorState = {
      ...mageBase,
      inventory: [...mageBase.inventory, tonic],
      vitality: {
        ...mageBase.vitality,
        hpCurrent: Math.max(1, mageBase.vitality.hpBaseMax - 10),
      },
    };
    const warrior = buildSkeletonHeroWithBaseGear('WARRIOR', 10, 'war_boss_test');
    const guard1 = createScaledEnemyActor({
      id: 'guard_1',
      name: 'Guardia Izquierdo',
      archetype: 'VANGUARD',
      level: 5,
      combatPosition: 'MELEE',
    });
    const guard2Base = createScaledEnemyActor({
      id: 'guard_2',
      name: 'Guardia Derecho',
      archetype: 'VANGUARD',
      level: 5,
      combatPosition: 'MELEE',
    });
    const guard2: ActorState = {
      ...guard2Base,
      conditions: [
        createAppliedCondition({
          conditionId: 'PARALYZED',
          severity: 1,
          sourceKey: 'test.paralyzed',
        }),
      ],
    };
    const boss = createScaledEnemyActor({
      id: 'boss_archmage',
      name: 'Archimago de Ceniza',
      archetype: 'BOSS',
      level: 10,
      combatPosition: 'FAR',
    });

    let state = createInitialGameState({
      seed: 'boss-frontline-ambush-seed',
      initialProtagonist: warrior,
    });
    state = registerActorInState(state, mage);
    state = registerActorInState(state, guard1);
    state = registerActorInState(state, guard2);
    state = registerActorInState(state, boss);

    // 1) Ambush by PLAYER_PARTY: hostiles start surprised, players start hidden
    const start = dispatchCommand(
      state,
      {
        type: 'COMBAT_START',
        payload: {
          encounterId: 'enc_boss_ambush',
          ambushSide: 'PLAYER_PARTY',
          participants: [
            { actorId: warrior.id, side: 'PLAYER_PARTY' },
            { actorId: mage.id, side: 'PLAYER_PARTY' },
            { actorId: guard1.id, side: 'HOSTILE' },
            { actorId: guard2.id, side: 'HOSTILE' },
            { actorId: boss.id, side: 'HOSTILE', isBoss: true },
          ],
        },
      },
      registry,
    );
    expect(start.committed).toBe(true);
    state = start.state;
    expect(state.combatEncounter?.ambushSide).toBe('PLAYER_PARTY');
    expect(state.combatEncounter?.participants[boss.id]?.isBoss).toBe(true);

    // Ensure we have warrior's turn (if mage went first, test mage AoE + consumable first)
    const activeFirst =
      state.combatEncounter?.turnOrder[state.combatEncounter.activeTurnIndex] ?? '';
    expect([warrior.id, mage.id]).toContain(activeFirst);

    const runHeroTurn = (actorId: string) => {
      if (actorId === warrior.id) {
        // Frontline blocks melee weapon attack directly against FAR Boss while guards live in MELEE
        const blockedBossAtk = dispatchCommand(
          state,
          { type: 'COMBAT_ATTACK_WEAPON', payload: { actorId: warrior.id, targetId: boss.id } },
          registry,
        );
        expect(blockedBossAtk.committed).toBe(false);
        expect(
          blockedBossAtk.events[0]?.type === 'COMMAND_REJECTED' &&
            blockedBossAtk.events[0].detailKey === 'error.combat.blocked_by_frontline',
        ).toBe(true);

        // Mandatory action category rejects REACTION technique via COMBAT_USE_TECHNIQUE
        const badRxTech = dispatchCommand(
          state,
          {
            type: 'COMBAT_USE_TECHNIQUE',
            payload: {
              actorId: warrior.id,
              domain: 'MARTIAL',
              payload: { techniqueId: 'WARRIOR_DEFENSIVE_PARRY' },
            },
          },
          registry,
        );
        expect(badRxTech.committed).toBe(false);

        const endW = dispatchCommand(
          state,
          { type: 'COMBAT_END_TURN', payload: { actorId: warrior.id } },
          registry,
        );
        expect(endW.committed).toBe(true);
        state = endW.state;
      } else if (actorId === mage.id) {
        // Use HEALING_TONIC as BONUS_ACTION on self
        const hpBefore = state.actors[mage.id]?.vitality.hpCurrent ?? 0;
        const drink = dispatchCommand(
          state,
          {
            type: 'COMBAT_USE_ITEM',
            payload: { actorId: mage.id, itemInstanceId: tonic.instanceId },
          },
          registry,
        );
        expect(drink.committed).toBe(true);
        state = drink.state;
        expect(state.actors[mage.id]?.vitality.hpCurrent ?? 0).toBeGreaterThan(hpBefore);
        expect(state.combatEncounter?.participants[mage.id]?.turnEconomy.bonusActionUsed).toBe(
          true,
        );

        // Cast FIREBALL on guard1 -> AoE hits BOTH guard1 and guard2 in MELEE!
        const g1HpBefore = state.actors[guard1.id]?.vitality.hpCurrent ?? 0;
        const g2HpBefore = state.actors[guard2.id]?.vitality.hpCurrent ?? 0;
        const fb = dispatchCommand(
          state,
          {
            type: 'COMBAT_CAST_SPELL',
            payload: { actorId: mage.id, spellId: 'CONFLAGRATION_ORB', targetId: guard1.id },
          },
          registry,
        );
        expect(fb.committed, JSON.stringify(fb.events)).toBe(true);
        state = fb.state;
        expect(state.actors[guard1.id]?.vitality.hpCurrent ?? 0).toBeLessThan(g1HpBefore);
        expect(state.actors[guard2.id]?.vitality.hpCurrent ?? 0).toBeLessThan(g2HpBefore);

        const endM = dispatchCommand(
          state,
          { type: 'COMBAT_END_TURN', payload: { actorId: mage.id } },
          registry,
        );
        expect(endM.committed).toBe(true);
        state = endM.state;
      }
    };

    runHeroTurn(activeFirst);
    const activeSecond =
      state.combatEncounter?.turnOrder[state.combatEncounter.activeTurnIndex] ?? '';
    if (activeSecond === warrior.id || activeSecond === mage.id) {
      runHeroTurn(activeSecond);
    }
  });

  it('supports automatic NPC allies, hybrid Ranger beast instinct, Summoner Living Shield reaction, and ELECTROCUTED reaction lock', () => {
    const registry = createSystemsCommandRegistry();

    // 1) ELECTROCUTED blocks voluntary reactions
    const baseWar = buildSkeletonHeroWithBaseGear('WARRIOR', 5, 'war_elec');
    const electroWar: ActorState = {
      ...baseWar,
      classResources: {
        ...baseWar.classResources,
        secondary: { ...baseWar.classResources.secondary, current: 2 },
      },
      conditions: [
        createAppliedCondition({
          conditionId: 'ELECTROCUTED',
          severity: 1,
          sourceKey: 'test.elec',
        }),
      ],
    };
    expect(buildVoluntaryReactionOptions(electroWar, 'INCOMING_HIT')).toHaveLength(0);

    // 2) Automatic NPC Ally + Hybrid Beast companion acting in combat alongside Ranger
    const ranger = buildSkeletonHeroWithBaseGear('RANGER', 5, 'ranger_ally_test');
    const npcAlly = createScaledEnemyActor({
      id: 'ally_knight',
      name: 'Escudero Tomas',
      archetype: 'VANGUARD',
      level: 5,
      combatPosition: 'MELEE',
    });
    const beast = createActor({
      id: 'beast_wolf',
      name: 'Colmillo Gris',
      kind: 'FAMILIAR',
      ownerActorId: ranger.id,
      raceId: 'GALIK',
      classId: 'WARRIOR',
      level: 5,
      combatPosition: 'MELEE',
      baseAttributes: { STR: 14, DEX: 15, CON: 13, INT: 8, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const hostile = createScaledEnemyActor({
      id: 'hostile_orc',
      name: 'Saqueador',
      archetype: 'VANGUARD',
      level: 5,
      combatPosition: 'MELEE',
    });

    let state = createInitialGameState({
      seed: 'ally-hybrid-beast-seed',
      initialProtagonist: ranger,
    });
    state = registerActorInState(state, npcAlly);
    state = registerActorInState(state, beast);
    state = registerActorInState(state, hostile);

    const startRes = dispatchCommand(
      state,
      {
        type: 'COMBAT_START',
        payload: {
          encounterId: 'enc_allies_test',
          participants: [
            { actorId: ranger.id, side: 'PLAYER_PARTY', controlMode: 'PLAYER_MANUAL' },
            { actorId: npcAlly.id, side: 'PLAYER_PARTY', controlMode: 'ALLY_AUTO_AI' },
            {
              actorId: beast.id,
              side: 'PLAYER_PARTY',
              controlMode: 'BEAST_HYBRID',
              ownerActorId: ranger.id,
            },
            { actorId: hostile.id, side: 'HOSTILE', controlMode: 'HOSTILE_AI' },
          ],
        },
      },
      registry,
    );
    expect(startRes.committed).toBe(true);
    state = startRes.state;
    // All living allies (NPC + hybrid beast) are present and active in turnOrder
    expect(state.combatEncounter?.turnOrder).toContain(npcAlly.id);
    expect(state.combatEncounter?.turnOrder).toContain(beast.id);

    // End ranger's turn -> NPC Ally & Hybrid Beast must execute automatically without pausing for manual menu
    if (state.combatEncounter?.pendingReaction !== null && state.combatEncounter !== null) {
      state = dispatchCommand(
        state,
        { type: 'COMBAT_RESOLVE_REACTION', payload: { optionId: 'DECLINE' } },
        registry,
      ).state;
    }
    if (state.combatEncounter?.status === 'ACTIVE') {
      const endRes = dispatchCommand(
        state,
        { type: 'COMBAT_END_TURN', payload: { actorId: ranger.id } },
        registry,
      );
      expect(endRes.committed).toBe(true);
      const sawAllyOrBeastAuto =
        startRes.events.some(
          (e) =>
            e.type === 'COMBAT_ACTION_RESOLVED' &&
            (e.actionKind === 'ALLY_AUTO_AI' || e.actionKind === 'BEAST_HYBRID'),
        ) ||
        endRes.events.some(
          (e) =>
            e.type === 'COMBAT_ACTION_RESOLVED' &&
            (e.actionKind === 'ALLY_AUTO_AI' || e.actionKind === 'BEAST_HYBRID'),
        );
      expect(sawAllyOrBeastAuto).toBe(true);
    }

    // 3) Summoner Living Shield voluntary reaction option appears when active summon is alive
    const summonerBase = createActor({
      id: 'sum_rx_test',
      name: 'Kaelen',
      kind: 'PROTAGONIST',
      raceId: 'HIGH_ELF',
      classId: 'SUMMONER',
      level: 5,
      combatPosition: 'FAR',
      baseAttributes: { STR: 8, DEX: 14, CON: 13, INT: 15, WIS: 12, CHA: 10 },
      chosenRacialAttributes: ['CHA'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    const summonerWithEntity: ActorState = {
      ...summonerBase,
      activeClassStates: {
        ...summonerBase.activeClassStates,
        activeSummons: [
          {
            instanceId: 'sum_ent_1',
            spellId: 'SUMMON_STONE_WARDEN',
            family: 'CONSTRUCT',
            rank: 1,
            hpCurrent: 25,
            hpMax: 25,
            tempHp: 0,
            armorClass: 14,
            position: 'MELEE',
            bondReserved: 1,
          },
        ],
      },
    };
    const sumRxOpts = buildVoluntaryReactionOptions(summonerWithEntity, 'INCOMING_HIT');
    expect(sumRxOpts.some((o) => o.optionId === 'SUMMONER_LIVING_SHIELD')).toBe(true);
  });

  it('uses shortened periodic condition durations and floors out-of-combat residual damage at 1 HP', () => {
    const registry = createSystemsCommandRegistry();
    const baseHero = buildSkeletonHeroWithBaseGear('WARRIOR', 1, 'war_dot_floor');
    const woundedHero: ActorState = {
      ...baseHero,
      vitality: {
        ...baseHero.vitality,
        hpCurrent: 3,
      },
      conditions: [
        createAppliedCondition({ conditionId: 'BLEEDING', severity: 1, sourceKey: 'test.bleed' }),
        createAppliedCondition({ conditionId: 'POISONED', severity: 1, sourceKey: 'test.poison' }),
      ],
    };

    expect(woundedHero.conditions[0]?.remainingSeconds).toBe(24);
    expect(woundedHero.conditions[1]?.remainingSeconds).toBe(30);

    const state = createInitialGameState({
      seed: 'dot-floor-out-of-combat',
      initialProtagonist: woundedHero,
    });

    const step = dispatchCommand(
      state,
      {
        type: 'ADVANCE_TIME',
        payload: {
          durationSeconds: 60,
          activity: 'EXPLORATION',
          reasonKey: 'world.walk_market',
        },
      },
      registry,
    );
    expect(step.committed).toBe(true);
    const afterHero = step.state.actors[woundedHero.id];
    expect(afterHero?.vitality.lifeState).toBe('ALIVE');
    expect(afterHero?.vitality.hpCurrent).toBe(1);
    expect(afterHero?.conditions).toHaveLength(0);

    // Verify BLINDED (RADIANT / Blinding Dust) and CORRODED (ACID) conditions + i18n labels
    expect(getConditionLabel('BLINDED', 'es')).toBe('Cegado');
    expect(getConditionLabel('CORRODED', 'es')).toBe('Corroído');
    const baseAc = computeActorSheet(baseHero).armorClass;
    const corrodedSheet = computeActorSheet({
      ...baseHero,
      conditions: [
        createAppliedCondition({
          conditionId: 'CORRODED',
          severity: 1,
          sourceKey: 'spell:CAUSTIC_ARROW',
        }),
      ],
    });
    expect(corrodedSheet.armorClass).toBe(baseAc - 2);
    const blindedSheet = computeActorSheet({
      ...baseHero,
      conditions: [
        createAppliedCondition({
          conditionId: 'BLINDED',
          severity: 1,
          sourceKey: 'rogue.blinding_dust',
        }),
      ],
    });
    expect(blindedSheet.disadvantageOnAttacks).toBe(true);
    expect(blindedSheet.blockedActionTags).toContain('RANGED_FAR_TARGETING');
  });
});
