import type { ActorState } from '../core/contracts/actor-state.js';
import type { SupportedLocale } from '../core/core-boundary.js';
import type { DiceCheckRolledEvent, GameEvent, GameState } from '../core/engine/engine-types.js';
import { getCalendarSnapshot } from '../core/time/world-clock.js';
import {
  getClassLabel,
  getClassResourceLabel,
  getConditionLabel,
  getLifeStateLabel,
  getRaceLabel,
} from '../i18n/character-labels.js';
import { formatCliText, getCliDictionary } from '../i18n/cli-labels.js';
import { getCombatActionDetailLabel, getCombatErrorLabel } from '../i18n/combat-labels.js';
import { formatCalendarSnapshot, formatRollOutcome } from '../i18n/system-formatters.js';
import { computeActorSheet } from '../rules/actor/actor-sheet.js';
import type { CliTransport } from './cli-io.js';

export function renderStatusHeader(
  io: CliTransport,
  state: GameState,
  protagonist: ActorState,
  locale: SupportedLocale = 'es',
): void {
  const dict = getCliDictionary(locale);
  const sheet = computeActorSheet(protagonist);
  const calendar = formatCalendarSnapshot(getCalendarSnapshot(state.clock), locale);

  const line1 = formatCliText(dict.session.headerLine1, {
    name: protagonist.name,
    race: getRaceLabel(protagonist.raceId, locale),
    class: getClassLabel(protagonist.classId, locale),
    level: protagonist.level,
    lifeState: getLifeStateLabel(protagonist.vitality.lifeState, locale),
  });
  const line2 = formatCliText(dict.session.headerLine2, {
    hp: protagonist.vitality.hpCurrent,
    hpMax: protagonist.vitality.hpBaseMax,
    ac: sheet.armorClass,
    primaryLabel: getClassResourceLabel(protagonist.classResources.primary.id, locale),
    primaryCur: protagonist.classResources.primary.current,
    primaryMax: protagonist.classResources.primary.max,
    secondaryLabel: getClassResourceLabel(protagonist.classResources.secondary.id, locale),
    secondaryCur: protagonist.classResources.secondary.current,
    secondaryMax: protagonist.classResources.secondary.max,
  });
  const line3 = formatCliText(dict.session.headerLine3, {
    calendar,
    turn: state.turnNumber,
  });

  io.writeLine('');
  io.writeLine('========================================================================');
  io.writeLine(line1);
  io.writeLine(line2);
  io.writeLine(line3);
  io.writeLine('========================================================================');
}

function resolveActorDisplayName(state: GameState, actorId: string): string {
  return state.actors[actorId]?.name ?? actorId;
}

function resolveCheckActionLabel(event: DiceCheckRolledEvent, locale: SupportedLocale): string {
  const key = event.checkKey;
  if (key.startsWith('combat.')) {
    return getCombatActionDetailLabel(key, locale);
  }
  if (key.startsWith('class_action.')) {
    return 'Acción de clase';
  }
  if (key.startsWith('combat_analyze')) {
    return 'Análisis de enemigo';
  }
  switch (event.category) {
    case 'ATTACK_ROLL':
      return 'Tirada de ataque';
    case 'SAVING_THROW':
      return 'Tirada de salvación';
    case 'DEATH_SAVE':
      return 'Salvación contra la muerte';
    case 'INITIATIVE':
      return 'Iniciativa';
    case 'SKILL_CHECK':
      return 'Prueba de habilidad';
    case 'ABILITY_CHECK':
      return 'Prueba de atributo';
    case 'CONTEST':
      return 'Prueba enfrentada';
  }
}

export function formatReadableDiceCheck(
  event: DiceCheckRolledEvent,
  locale: SupportedLocale = 'es',
): string {
  const dict = getCliDictionary(locale);
  const check = event.result;
  const action = resolveCheckActionLabel(event, locale);
  const outcome = formatRollOutcome(check.outcome, locale);
  const modText =
    check.modifiersTotal === 0
      ? ''
      : check.modifiersTotal > 0
        ? ` + ${check.modifiersTotal}`
        : ` - ${Math.abs(check.modifiersTotal)}`;

  return formatCliText(dict.events.checkFormatted, {
    action,
    outcome,
    natural: check.naturalRoll,
    modText,
    total: check.total,
    target: check.targetDcOrAc,
  });
}

export function formatGameEventLine(
  event: GameEvent,
  state: GameState,
  locale: SupportedLocale = 'es',
): string | null {
  const dict = getCliDictionary(locale);

  switch (event.type) {
    case 'DICE_CHECK_ROLLED':
      return formatReadableDiceCheck(event, locale);

    case 'TIME_ADVANCED': {
      const minutes = Math.max(1, Math.round(event.deltaSeconds / 60));
      return formatCliText(dict.events.timeAdvanced, {
        minutes,
        calendar: formatCalendarSnapshot(event.calendar, locale),
      });
    }

    case 'ACTOR_VITALITY_CHANGED':
      return formatCliText(dict.events.vitalityChanged, {
        actor: resolveActorDisplayName(state, event.actorId),
        prevHp: event.previousHp,
        curHp: event.currentHp,
        lifeState: getLifeStateLabel(event.currentLifeState, locale),
      });

    case 'ACTOR_CONDITION_CHANGED':
      return formatCliText(dict.events.conditionChanged, {
        actor: resolveActorDisplayName(state, event.actorId),
        condition: getConditionLabel(event.conditionId, locale),
        change: event.change,
      });

    case 'COMBAT_ACTION_RESOLVED': {
      const dmg =
        event.damageDealt > 0
          ? formatCliText(dict.events.damageSuffix, { amount: event.damageDealt })
          : '';
      const heal =
        event.healingDone > 0
          ? formatCliText(dict.events.healSuffix, { amount: event.healingDone })
          : '';
      return formatCliText(dict.events.combatResolved, {
        actor: resolveActorDisplayName(state, event.actorId),
        detail: getCombatActionDetailLabel(event.detailKey, locale),
        dmg,
        heal,
      });
    }

    case 'COMMAND_REJECTED':
      return formatCliText(dict.events.commandRejected, {
        reason: getCombatErrorLabel(event.detailKey, locale),
      });

    case 'ACTOR_DIED_PERMANENTLY':
      return formatCliText(dict.events.actorDied, {
        actor: resolveActorDisplayName(state, event.actorId),
      });

    default:
      return null;
  }
}

export async function renderEventLog(
  io: CliTransport,
  events: readonly GameEvent[],
  state: GameState,
  locale: SupportedLocale = 'es',
): Promise<void> {
  const lines: string[] = [];
  for (const event of events) {
    const formatted = formatGameEventLine(event, state, locale);
    if (formatted !== null) {
      lines.push(formatted);
    }
  }
  if (lines.length === 0) {
    return;
  }

  const dict = getCliDictionary(locale);
  io.writeLine('');
  io.writeLine(`[${dict.events.logTitle}]`);
  for (const line of lines) {
    await io.writeNarrative(`  * ${line}`);
  }
}
