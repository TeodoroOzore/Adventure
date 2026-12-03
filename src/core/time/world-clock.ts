/**
 * Unified deterministic World Clock in integer seconds.
 * Bridges 6-second tactical combat rounds with exploration turns (10m),
 * rituals and attunements (1h), trances (4h), long rests (8h), and multi-day travel,
 * using an original four-season fantasy calendar free of real-world month/weekday names.
 */

export const TIME_SECONDS = {
  SECOND: 1,
  COMBAT_ROUND: 6,
  MINUTE: 60,
  EXPLORATION_TURN: 600,
  HOUR: 3_600,
  SHORT_REST: 3_600,
  RITUAL: 3_600,
  ATTUNEMENT: 3_600,
  TRANCE: 14_400,
  LONG_REST: 28_800,
  DAY: 86_400,
  DAYS_PER_SEASON: 30,
  SEASONS_PER_YEAR: 4,
  SEASON: 86_400 * 30,
  YEAR: 86_400 * 120,
} as const;

export const SEASONS = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'] as const;
export type SeasonId = (typeof SEASONS)[number];

export const DAY_PHASES = ['DEEP_NIGHT', 'DAWN', 'MORNING', 'AFTERNOON', 'DUSK', 'NIGHT'] as const;
export type DayPhase = (typeof DAY_PHASES)[number];

export interface WorldClockState {
  readonly totalSeconds: number;
}

export interface CalendarSnapshot {
  readonly totalSeconds: number;
  readonly year: number;
  readonly season: SeasonId;
  readonly seasonIndex: number;
  readonly dayOfSeason: number;
  readonly absoluteDay: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly dayPhase: DayPhase;
}

export interface CreateWorldClockOptions {
  readonly year?: number;
  readonly seasonIndex?: 0 | 1 | 2 | 3;
  readonly dayOfSeason?: number;
  readonly hour?: number;
  readonly minute?: number;
  readonly second?: number;
}

export interface DurationParts {
  readonly days?: number;
  readonly hours?: number;
  readonly minutes?: number;
  readonly rounds?: number;
  readonly seconds?: number;
}

export interface ClockAdvanceResult {
  readonly previousClock: WorldClockState;
  readonly currentClock: WorldClockState;
  readonly deltaSeconds: number;
  readonly previousCalendar: CalendarSnapshot;
  readonly currentCalendar: CalendarSnapshot;
  readonly crossedMinutes: number;
  readonly crossedHours: number;
  readonly crossedDays: number;
  readonly crossedSeasons: number;
  readonly phaseChanged: boolean;
}

export function resolveDayPhase(hour: number): DayPhase {
  if (hour < 5) {
    return 'DEEP_NIGHT';
  }
  if (hour < 7) {
    return 'DAWN';
  }
  if (hour < 12) {
    return 'MORNING';
  }
  if (hour < 18) {
    return 'AFTERNOON';
  }
  if (hour < 20) {
    return 'DUSK';
  }
  return 'NIGHT';
}

export function createWorldClock(options?: CreateWorldClockOptions): WorldClockState {
  const year = options?.year ?? 1;
  const seasonIndex = options?.seasonIndex ?? 0;
  const dayOfSeason = options?.dayOfSeason ?? 1;
  const hour = options?.hour ?? 8;
  const minute = options?.minute ?? 0;
  const second = options?.second ?? 0;

  if (!Number.isSafeInteger(year) || year < 1) {
    throw new RangeError(`Invalid year: ${year}. Must be an integer >= 1.`);
  }
  if (
    !Number.isSafeInteger(dayOfSeason) ||
    dayOfSeason < 1 ||
    dayOfSeason > TIME_SECONDS.DAYS_PER_SEASON
  ) {
    throw new RangeError(
      `Invalid dayOfSeason: ${dayOfSeason}. Must be between 1 and ${TIME_SECONDS.DAYS_PER_SEASON}.`,
    );
  }
  if (!Number.isSafeInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError(`Invalid hour: ${hour}. Must be between 0 and 23.`);
  }
  if (!Number.isSafeInteger(minute) || minute < 0 || minute > 59) {
    throw new RangeError(`Invalid minute: ${minute}. Must be between 0 and 59.`);
  }
  if (!Number.isSafeInteger(second) || second < 0 || second > 59) {
    throw new RangeError(`Invalid second: ${second}. Must be between 0 and 59.`);
  }

  const totalSeconds =
    (year - 1) * TIME_SECONDS.YEAR +
    seasonIndex * TIME_SECONDS.SEASON +
    (dayOfSeason - 1) * TIME_SECONDS.DAY +
    hour * TIME_SECONDS.HOUR +
    minute * TIME_SECONDS.MINUTE +
    second;

  return { totalSeconds };
}

export function getCalendarSnapshot(clock: WorldClockState): CalendarSnapshot {
  if (!Number.isSafeInteger(clock.totalSeconds) || clock.totalSeconds < 0) {
    throw new RangeError(`Invalid WorldClock totalSeconds: ${clock.totalSeconds}.`);
  }

  const totalSeconds = clock.totalSeconds;
  const year = Math.floor(totalSeconds / TIME_SECONDS.YEAR) + 1;
  const remAfterYear = totalSeconds % TIME_SECONDS.YEAR;

  const seasonIndex = Math.floor(remAfterYear / TIME_SECONDS.SEASON);
  const season = SEASONS[seasonIndex] ?? 'SPRING';
  const remAfterSeason = remAfterYear % TIME_SECONDS.SEASON;

  const dayOfSeason = Math.floor(remAfterSeason / TIME_SECONDS.DAY) + 1;
  const absoluteDay = Math.floor(totalSeconds / TIME_SECONDS.DAY) + 1;
  const remAfterDay = remAfterSeason % TIME_SECONDS.DAY;

  const hour = Math.floor(remAfterDay / TIME_SECONDS.HOUR);
  const remAfterHour = remAfterDay % TIME_SECONDS.HOUR;

  const minute = Math.floor(remAfterHour / TIME_SECONDS.MINUTE);
  const second = remAfterHour % TIME_SECONDS.MINUTE;

  return {
    totalSeconds,
    year,
    season,
    seasonIndex,
    dayOfSeason,
    absoluteDay,
    hour,
    minute,
    second,
    dayPhase: resolveDayPhase(hour),
  };
}

export function durationToSeconds(parts: DurationParts): number {
  const days = parts.days ?? 0;
  const hours = parts.hours ?? 0;
  const minutes = parts.minutes ?? 0;
  const rounds = parts.rounds ?? 0;
  const seconds = parts.seconds ?? 0;

  const total =
    days * TIME_SECONDS.DAY +
    hours * TIME_SECONDS.HOUR +
    minutes * TIME_SECONDS.MINUTE +
    rounds * TIME_SECONDS.COMBAT_ROUND +
    seconds;

  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError(`Duration must resolve to a non-negative safe integer, got ${total}.`);
  }

  return total;
}

/**
 * Semantic builders for standard tactical, exploration, and downtime activities.
 */
export const TimeSpan = {
  seconds(count: number): number {
    return durationToSeconds({ seconds: count });
  },
  combatRounds(count: number): number {
    return durationToSeconds({ rounds: count });
  },
  minutes(count: number): number {
    return durationToSeconds({ minutes: count });
  },
  explorationTurns(count = 1): number {
    return durationToSeconds({ seconds: count * TIME_SECONDS.EXPLORATION_TURN });
  },
  hours(count: number): number {
    return durationToSeconds({ hours: count });
  },
  days(count: number): number {
    return durationToSeconds({ days: count });
  },
  ritual(hours = 1): number {
    return durationToSeconds({ seconds: Math.round(hours * TIME_SECONDS.HOUR) });
  },
  attunement(hours = 1): number {
    return durationToSeconds({ seconds: Math.round(hours * TIME_SECONDS.HOUR) });
  },
  shortRest(hours = 1): number {
    return durationToSeconds({ seconds: Math.round(hours * TIME_SECONDS.HOUR) });
  },
  trance(hours = 4): number {
    return durationToSeconds({ seconds: Math.round(hours * TIME_SECONDS.HOUR) });
  },
  longRest(hours = 8): number {
    return durationToSeconds({ seconds: Math.round(hours * TIME_SECONDS.HOUR) });
  },
} as const;

export function advanceWorldClock(
  clock: WorldClockState,
  deltaSeconds: number,
): ClockAdvanceResult {
  if (!Number.isSafeInteger(deltaSeconds) || deltaSeconds < 0) {
    throw new RangeError(`deltaSeconds must be a non-negative safe integer, got ${deltaSeconds}.`);
  }

  const previousCalendar = getCalendarSnapshot(clock);
  const nextTotalSeconds = clock.totalSeconds + deltaSeconds;
  if (!Number.isSafeInteger(nextTotalSeconds)) {
    throw new RangeError('WorldClock overflowed safe integer bounds.');
  }

  const currentClock: WorldClockState = { totalSeconds: nextTotalSeconds };
  const currentCalendar = getCalendarSnapshot(currentClock);

  const crossedMinutes =
    Math.floor(nextTotalSeconds / TIME_SECONDS.MINUTE) -
    Math.floor(clock.totalSeconds / TIME_SECONDS.MINUTE);
  const crossedHours =
    Math.floor(nextTotalSeconds / TIME_SECONDS.HOUR) -
    Math.floor(clock.totalSeconds / TIME_SECONDS.HOUR);
  const crossedDays =
    Math.floor(nextTotalSeconds / TIME_SECONDS.DAY) -
    Math.floor(clock.totalSeconds / TIME_SECONDS.DAY);
  const crossedSeasons =
    Math.floor(nextTotalSeconds / TIME_SECONDS.SEASON) -
    Math.floor(clock.totalSeconds / TIME_SECONDS.SEASON);

  return {
    previousClock: clock,
    currentClock,
    deltaSeconds,
    previousCalendar,
    currentCalendar,
    crossedMinutes,
    crossedHours,
    crossedDays,
    crossedSeasons,
    phaseChanged: previousCalendar.dayPhase !== currentCalendar.dayPhase,
  };
}
