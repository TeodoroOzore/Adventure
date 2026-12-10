import { COMBAT_POSITIONS } from '../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../core/contracts/actor-state.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import { type CommandRegistry, dispatchCommand } from '../core/engine/command-bus.js';
import type { DiceCheckRolledEvent, GameState } from '../core/engine/engine-types.js';
import {
  getCombatPositionLabel,
  getDamageTypeLabel,
  getLifeStateLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getCombatReactionLabel } from '../i18n/combat-labels.js';
import { formatInventoryItemDisplayName, getSpellName } from '../i18n/items-and-spells-labels.js';
import type {
  PerformActorCheckCommand,
  RollActorDeathSaveCommand,
} from '../rules/actor/actor-command-types.js';
import { computeActorSheet } from '../rules/actor/actor-sheet.js';
import { getSpellDefinition } from '../rules/spells/spell-catalog.js';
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

function getApparentEnemyStateLabel(foe: ActorState, locale: SupportedLocale): string {
  const dict = getCliDictionary(locale);
  if (foe.vitality.lifeState === 'DEAD') {
    return dict.combat.apparentStates.DEAD;
  }
  if (foe.vitality.lifeState === 'AGONY') {
    return dict.combat.apparentStates.AGONY;
  }
  const ratio = foe.vitality.hpBaseMax > 0 ? foe.vitality.hpCurrent / foe.vitality.hpBaseMax : 1;
  if (ratio >= 0.9) {
    return dict.combat.apparentStates.HEALTHY;
  }
  if (ratio >= 0.5) {
    return dict.combat.apparentStates.WOUNDED;
  }
  if (ratio >= 0.25) {
    return dict.combat.apparentStates.BLOODIED;
  }
  return dict.combat.apparentStates.CRITICAL;
}

function hasAvailableBonusActions(hero: ActorState): boolean {
  const hasOffHandWeapon =
    hero.equipment.offHand !== null &&
    hero.inventory.some((i) => i.instanceId === hero.equipment.offHand && i.category === 'WEAPON');
  const hasBonusSpell = hero.knownSpellIds.some(
    (id) => getSpellDefinition(id).castingTime === 'BONUS_ACTION',
  );
  return hasOffHandWeapon || hasBonusSpell;
}

async function resolveInteractiveAgonyLoop(
  io: CliTransport,
  registry: CommandRegistry,
  initialState: GameState,
  protagonistId: string,
  locale: SupportedLocale,
): Promise<GameState> {
  const dict = getCliDictionary(locale);
  let state = initialState;

  while (true) {
    const hero = state.actors[protagonistId];
    if (hero === undefined || hero.vitality.lifeState !== 'AGONY') {
      return state;
    }

    writeSectionDivider(io, dict.combat.agonyTitle);
    io.writeLine(
      formatCliText(dict.combat.agonyStatus, {
        successes: hero.vitality.deathSaves.successes,
        failures: hero.vitality.deathSaves.failures,
      }),
    );

    await promptNumberedChoice(
      io,
      dict.combat.agonyTitle,
      [{ value: 'ROLL', label: dict.combat.rollDeathSave }],
      locale,
    );

    const saveCmd: RollActorDeathSaveCommand = {
      type: 'ROLL_ACTOR_DEATH_SAVE',
      payload: { actorId: protagonistId, causeKey: 'death.combat' },
    };
    const step = dispatchCommand(state, saveCmd, registry);
    state = step.state;
    await renderEventLog(io, step.events, state, locale);

    const updated = state.actors[protagonistId];
    if (updated === undefined) {
      return state;
    }
    if (updated.vitality.lifeState === 'ALIVE') {
      await io.writeNarrative(dict.combat.agonyRevived);
      return state;
    }
    if (updated.vitality.lifeState === 'STABILIZED') {
      await io.writeNarrative(dict.combat.agonyStabilized);
      return state;
    }
    if (updated.vitality.lifeState === 'DEAD') {
      await io.writeNarrative(dict.combat.agonyDied);
      return state;
    }
  }
}

export async function runTacticalCombatTest(
  io: CliTransport,
  registry: CommandRegistry,
  initialState: GameState,
  locale: SupportedLocale = 'es',
  tacticalPrepBonus = 0,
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

  let enemyAnalyzed = false;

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
  await renderEventLog(io, step.events, state, locale);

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
      await renderEventLog(io, step.events, state, locale);
      continue;
    }

    const participant = encounter.participants[hero.id];
    const econ = participant?.turnEconomy;
    const mainUsed = econ?.mainActionUsed ?? false;
    const bonusUsed = econ?.bonusActionUsed ?? false;
    const moveUsed = (econ?.freeMovementRemaining ?? 0) <= 0;
    const canUseAnyBonus = hasAvailableBonusActions(hero);

    // Auto-end turn once all available actions and movement are spent
    if (mainUsed && moveUsed && (bonusUsed || !canUseAnyBonus)) {
      await io.writeNarrative(dict.combat.autoEndTurn);
      const endCmd: CombatEndTurnCommand = {
        type: 'COMBAT_END_TURN',
        payload: { actorId: hero.id },
      };
      step = dispatchCommand(state, endCmd, registry);
      state = step.state;
      await renderEventLog(io, step.events, state, locale);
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

    if (enemyAnalyzed) {
      const foeSheet = computeActorSheet(foe);
      io.writeLine(
        formatCliText(dict.combat.enemyAnalyzedLine, {
          name: foe.name,
          hp: foe.vitality.hpCurrent,
          hpMax: foe.vitality.hpBaseMax,
          ac: foeSheet.armorClass,
          position: getCombatPositionLabel(foe.combatPosition, locale),
          lifeState: getLifeStateLabel(foe.vitality.lifeState, locale),
        }),
      );
      const resList =
        foeSheet.mitigationProfile.resistances.length > 0
          ? foeSheet.mitigationProfile.resistances
              .map((d) => getDamageTypeLabel(d, locale))
              .join(', ')
          : dict.sheet.conditionsNone;
      const vulList =
        foeSheet.mitigationProfile.vulnerabilities.length > 0
          ? foeSheet.mitigationProfile.vulnerabilities
              .map((d) => getDamageTypeLabel(d, locale))
              .join(', ')
          : dict.sheet.conditionsNone;
      io.writeLine(
        formatCliText(dict.combat.enemyMitigationLine, {
          resistances: resList,
          vulnerabilities: vulList,
        }),
      );
    } else {
      io.writeLine(
        formatCliText(dict.combat.enemyHiddenLine, {
          name: foe.name,
          position: getCombatPositionLabel(foe.combatPosition, locale),
          apparent: getApparentEnemyStateLabel(foe, locale),
        }),
      );
    }

    const topChoice = await promptNumberedChoice(
      io,
      dict.combat.title,
      [
        {
          value: 'MAIN',
          label: formatCliText(dict.combat.mainActionMenu, {
            used: mainUsed ? dict.combat.usedTag : '',
          }),
        },
        {
          value: 'BONUS',
          label: formatCliText(dict.combat.bonusActionMenu, {
            used: bonusUsed ? dict.combat.usedTag : '',
          }),
        },
        {
          value: 'MOVE',
          label: formatCliText(dict.combat.movementMenu, {
            used: moveUsed ? dict.combat.usedMascTag : '',
          }),
        },
        { value: 'RETREAT', label: dict.combat.retreat },
        { value: 'END_TURN', label: dict.combat.endTurn },
      ],
      locale,
    );

    if (topChoice === 'MAIN') {
      const mainOptions: NumberedMenuOption<string>[] = [
        { value: 'ATTACK', label: dict.combat.attackWeapon },
      ];
      if (hero.knownSpellIds.length > 0) {
        mainOptions.push({ value: 'SPELL', label: dict.combat.castSpell });
      }
      if (!enemyAnalyzed) {
        mainOptions.push({ value: 'ANALYZE', label: dict.combat.analyzeEnemy });
      }
      mainOptions.push({ value: 'DODGE', label: dict.combat.dodge });
      const consumables = hero.inventory.filter((item) => item.category === 'CONSUMABLE');
      if (consumables.length > 0) {
        mainOptions.push({ value: 'ITEM', label: dict.combat.useItem });
      }
      mainOptions.push({ value: 'BACK', label: dict.mainMenu.back });

      const sub = await promptNumberedChoice(
        io,
        formatCliText(dict.combat.mainActionMenu, { used: '' }),
        mainOptions,
        locale,
      );

      if (sub === 'ATTACK') {
        const cmd: CombatAttackWeaponCommand = {
          type: 'COMBAT_ATTACK_WEAPON',
          payload: { actorId: hero.id, targetId: foe.id },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      } else if (sub === 'SPELL') {
        const spellId = await promptNumberedChoice(
          io,
          dict.combat.chooseSpell,
          hero.knownSpellIds.map((id) => ({
            value: id,
            label: getSpellName(getSpellDefinition(id).nameKey, locale),
          })),
          locale,
        );
        const cmd: CombatCastSpellCommand = {
          type: 'COMBAT_CAST_SPELL',
          payload: { actorId: hero.id, spellId, targetId: foe.id },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      } else if (sub === 'ANALYZE') {
        const checkCmd: PerformActorCheckCommand = {
          type: 'PERFORM_ACTOR_CHECK',
          payload: {
            actorId: hero.id,
            checkKey: 'combat_analyze_enemy',
            category: 'SKILL_CHECK',
            skillId: 'PERCEPTION',
            baseDcOrAc: 10 + Math.floor(foe.level / 2),
            ...(tacticalPrepBonus > 0
              ? { extraModifiers: [{ sourceKey: 'prep.tactical', value: tacticalPrepBonus }] }
              : {}),
          },
        };
        const checkStep = dispatchCommand(state, checkCmd, registry);
        state = checkStep.state;
        await renderEventLog(io, checkStep.events, state, locale);
        const rolled = checkStep.events.find(
          (ev): ev is DiceCheckRolledEvent => ev.type === 'DICE_CHECK_ROLLED',
        );
        if (
          rolled !== undefined &&
          (rolled.result.outcome === 'SUCCESS' || rolled.result.outcome === 'CRITICAL_SUCCESS')
        ) {
          enemyAnalyzed = true;
          await io.writeNarrative(dict.combat.analyzeSuccess);
        } else {
          await io.writeNarrative(dict.combat.analyzeFailure);
        }
      } else if (sub === 'DODGE') {
        const cmd: CombatUtilityCommand = {
          type: 'COMBAT_UTILITY_ACTION',
          payload: { actorId: hero.id, actionKind: 'DODGE' },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      } else if (sub === 'ITEM') {
        const itemId = await promptNumberedChoice(
          io,
          dict.inventory.chooseItem,
          consumables.map((item) => ({
            value: item.instanceId,
            label: `${formatInventoryItemDisplayName(item, locale)} (x${item.quantity})`,
          })),
          locale,
        );
        const cmd: CombatUseItemCommand = {
          type: 'COMBAT_USE_ITEM',
          payload: { actorId: hero.id, itemInstanceId: itemId, targetActorId: hero.id },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      }
    } else if (topChoice === 'BONUS') {
      const bonusOptions: NumberedMenuOption<string>[] = [];
      const hasOffHandWeapon =
        hero.equipment.offHand !== null &&
        hero.inventory.some(
          (i) => i.instanceId === hero.equipment.offHand && i.category === 'WEAPON',
        );
      if (hasOffHandWeapon) {
        bonusOptions.push({ value: 'OFFHAND', label: dict.combat.offHandAttack });
      }
      const bonusSpells = hero.knownSpellIds.filter(
        (id) => getSpellDefinition(id).castingTime === 'BONUS_ACTION',
      );
      if (bonusSpells.length > 0) {
        bonusOptions.push({ value: 'BONUS_SPELL', label: dict.combat.castSpell });
      }
      if (bonusOptions.length === 0) {
        await io.writeNarrative(dict.combat.noBonusActions);
        continue;
      }
      bonusOptions.push({ value: 'BACK', label: dict.mainMenu.back });
      const sub = await promptNumberedChoice(
        io,
        formatCliText(dict.combat.bonusActionMenu, { used: '' }),
        bonusOptions,
        locale,
      );
      if (sub === 'OFFHAND') {
        const cmd: CombatAttackWeaponCommand = {
          type: 'COMBAT_ATTACK_WEAPON',
          payload: { actorId: hero.id, targetId: foe.id, offHandBonusStrike: true },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      } else if (sub === 'BONUS_SPELL') {
        const spellId = await promptNumberedChoice(
          io,
          dict.combat.chooseSpell,
          bonusSpells.map((id) => ({
            value: id,
            label: getSpellName(getSpellDefinition(id).nameKey, locale),
          })),
          locale,
        );
        const cmd: CombatCastSpellCommand = {
          type: 'COMBAT_CAST_SPELL',
          payload: { actorId: hero.id, spellId, targetId: foe.id },
        };
        step = dispatchCommand(state, cmd, registry);
        state = step.state;
        await renderEventLog(io, step.events, state, locale);
      }
    } else if (topChoice === 'MOVE') {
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
      await renderEventLog(io, step.events, state, locale);
    } else if (topChoice === 'RETREAT') {
      const cmd: CombatRetreatCommand = {
        type: 'COMBAT_RETREAT',
        payload: { actorId: hero.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      await renderEventLog(io, step.events, state, locale);
    } else if (topChoice === 'END_TURN') {
      const cmd: CombatEndTurnCommand = {
        type: 'COMBAT_END_TURN',
        payload: { actorId: hero.id },
      };
      step = dispatchCommand(state, cmd, registry);
      state = step.state;
      await renderEventLog(io, step.events, state, locale);
    }
  }

  // Plan A: If solo hero dropped into AGONY, resolve interactive death saves before closing defeat
  const postHero = state.actors[protagonistId];
  if (postHero !== undefined && postHero.vitality.lifeState === 'AGONY') {
    state = await resolveInteractiveAgonyLoop(io, registry, state, protagonistId, locale);
  }

  const finalStatus = state.combatEncounter?.status;
  const finalHero = state.actors[protagonistId];
  if (finalStatus === 'VICTORY') {
    await io.writeNarrative(dict.combat.victory);
  } else if (finalStatus === 'RETREATED') {
    await io.writeNarrative(dict.combat.retreated);
  } else if (finalHero?.vitality.lifeState === 'DEAD') {
    await io.writeNarrative(dict.combat.defeat);
  }

  return state;
}
