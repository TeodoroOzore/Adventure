import { COMBAT_POSITIONS } from '../core/contracts/abilities-and-skills.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { GameState } from '../core/engine/engine-types.js';
import { getCombatPositionLabel, getLifeStateLabel } from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getCombatReactionLabel } from '../i18n/combat-labels.js';
import { formatInventoryItemDisplayName, getSpellName } from '../i18n/items-and-spells-labels.js';
import type {
  CombatAttackWeaponCommand,
  CombatCastSpellCommand,
  CombatEndTurnCommand,
  CombatMoveBandCommand,
  CombatResolveReactionCommand,
  CombatRetreatCommand,
  CombatStartCommand,
  CombatUseItemCommand,
  CombatUtilityCommand,
} from '../systems/combat/combat-commands.js';
import {
  ENEMY_ARCHETYPE_IDS,
  type EnemyArchetypeId,
  createScaledEnemyActor,
} from '../systems/combat/combat-enemy-archetypes.js';
import { renderEventLog, renderStatusHeader } from './cli-event-renderer.js';
import {
  type CliTransport,
  type NumberedMenuOption,
  promptNumberedChoice,
  writeSectionDivider,
} from './cli-io.js';

export async function runTacticalCombatTest(
  io: CliTransport,
  registry: CommandRegistry,
  initialState: GameState,
  locale: SupportedLocale = 'es',
): Promise<GameState> {
  const dict = getCliDictionary(locale);
  const protagonistId = initialState.protagonistId;
  if (protagonistId === null) {
    return initialState;
  }
  const protagonist = initialState.actors[protagonistId];
  if (protagonist === undefined) {
    return initialState;
  }

  const archetype: EnemyArchetypeId = await promptNumberedChoice(
    io,
    dict.combat.chooseArchetype,
    ENEMY_ARCHETYPE_IDS.map((id) => ({ value: id, label: dict.combat.archetypes[id] })),
    locale,
  );

  const enemyId = `enemy_${archetype.toLowerCase()}_${initialState.turnNumber}`;
  const enemy = createScaledEnemyActor({
    id: enemyId,
    name: dict.combat.archetypes[archetype],
    archetype,
    level: protagonist.level,
  });

  let state: GameState = {
    ...initialState,
    actors: {
      ...initialState.actors,
      [enemy.id]: enemy,
    },
  };

  const startCmd: CombatStartCommand = {
    type: 'COMBAT_START',
    payload: {
      encounterId: `enc_${initialState.turnNumber}`,
      participants: [
        { actorId: protagonistId, side: 'PLAYER_PARTY', controlMode: 'PLAYER_MANUAL' },
        { actorId: enemy.id, side: 'HOSTILE', controlMode: 'HOSTILE_AI' },
      ],
    },
  };

  let step = dispatchCommand(state, startCmd, registry);
  state = step.state;
  renderEventLog(io, step.events, state, locale);

  while (state.combatEncounter !== null && state.combatEncounter.status === 'ACTIVE') {
    const encounter = state.combatEncounter;
    const hero = state.actors[protagonistId];
    const foe = state.actors[enemy.id];
    if (hero === undefined || foe === undefined) {
      break;
    }

    if (encounter.pendingReaction !== null) {
      const pending = encounter.pendingReaction;
      const reactionChoice = await promptNumberedChoice(
        io,
        formatCliText(dict.combat.chooseReaction, {
          trigger: pending.triggerKind,
        }),
        pending.availableOptions.map((opt) => ({
          value: opt.optionId,
          label: getCombatReactionLabel(opt.optionId, locale),
        })),
        locale,
      );
      const reactCmd: CombatResolveReactionCommand = {
        type: 'COMBAT_RESOLVE_REACTION',
        payload: { optionId: reactionChoice },
      };
      step = dispatchCommand(state, reactCmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
      continue;
    }

    renderStatusHeader(io, state, hero, locale);
    writeSectionDivider(
      io,
      formatCliText(dict.combat.roundBanner, {
        round: encounter.roundNumber,
        position: getCombatPositionLabel(hero.combatPosition, locale),
      }),
    );
    io.writeLine(
      formatCliText(dict.combat.enemyLine, {
        name: foe.name,
        hp: foe.vitality.hpCurrent,
        hpMax: foe.vitality.hpBaseMax,
        position: getCombatPositionLabel(foe.combatPosition, locale),
        lifeState: getLifeStateLabel(foe.vitality.lifeState, locale),
      }),
    );

    const actionChoice = await promptNumberedChoice(
      io,
      dict.combat.title,
      [
        { value: 'ATTACK', label: dict.combat.attackWeapon },
        { value: 'SPELL', label: dict.combat.castSpell },
        { value: 'MOVE', label: dict.combat.moveBand },
        { value: 'DODGE', label: dict.combat.dodge },
        { value: 'ITEM', label: dict.combat.useItem },
        { value: 'RETREAT', label: dict.combat.retreat },
        { value: 'END_TURN', label: dict.combat.endTurn },
      ],
      locale,
    );

    if (actionChoice === 'ATTACK') {
      const cmd: CombatAttackWeaponCommand = {
        type: 'COMBAT_ATTACK_WEAPON',
        payload: { actorId: hero.id, targetId: foe.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'SPELL') {
      if (hero.knownSpellIds.length === 0) {
        io.writeLine(dict.combat.noSpells);
        continue;
      }
      const spellId = await promptNumberedChoice(
        io,
        dict.combat.chooseSpell,
        hero.knownSpellIds.map((id) => ({ value: id, label: getSpellName(id, locale) })),
        locale,
      );
      const cmd: CombatCastSpellCommand = {
        type: 'COMBAT_CAST_SPELL',
        payload: { actorId: hero.id, spellId, targetId: foe.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'MOVE') {
      const targetBand = await promptNumberedChoice(
        io,
        dict.combat.choosePosition,
        COMBAT_POSITIONS.map((pos) => ({
          value: pos,
          label: getCombatPositionLabel(pos, locale),
        })),
        locale,
      );
      const cmd: CombatMoveBandCommand = {
        type: 'COMBAT_MOVE_BAND',
        payload: { actorId: hero.id, targetBand },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'DODGE') {
      const cmd: CombatUtilityCommand = {
        type: 'COMBAT_UTILITY_ACTION',
        payload: { actorId: hero.id, actionKind: 'DODGE' },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'ITEM') {
      const consumables = hero.inventory.filter((item) => item.category === 'CONSUMABLE');
      if (consumables.length === 0) {
        io.writeLine(dict.combat.noConsumables);
        continue;
      }
      const options: NumberedMenuOption<string>[] = consumables.map((item) => ({
        value: item.instanceId,
        label: `${formatInventoryItemDisplayName(item, locale)} (x${item.quantity})`,
      }));
      const itemId = await promptNumberedChoice(io, dict.inventory.chooseItem, options, locale);
      const cmd: CombatUseItemCommand = {
        type: 'COMBAT_USE_ITEM',
        payload: { actorId: hero.id, itemInstanceId: itemId, targetActorId: hero.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'RETREAT') {
      const cmd: CombatRetreatCommand = {
        type: 'COMBAT_RETREAT',
        payload: { actorId: hero.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    } else if (actionChoice === 'END_TURN') {
      const cmd: CombatEndTurnCommand = {
        type: 'COMBAT_END_TURN',
        payload: { actorId: hero.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      renderEventLog(io, step.events, state, locale);
    }
  }

  const finalStatus = state.combatEncounter?.status;
  if (finalStatus === 'VICTORY') {
    io.writeLine(dict.combat.victory);
  } else if (finalStatus === 'RETREATED') {
    io.writeLine(dict.combat.retreated);
  } else if (finalStatus === 'DEFEAT') {
    io.writeLine(dict.combat.defeat);
  }

  return state;
}
