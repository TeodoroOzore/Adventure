import { describe, expect, it } from 'vitest';
import {
  adjustResourceClamped,
  canSpendResource,
  createResourcePool,
} from '../src/core/resources/resource-pool.js';
import {
  TIME_SECONDS,
  TimeSpan,
  advanceWorldClock,
  createWorldClock,
  getCalendarSnapshot,
} from '../src/core/time/world-clock.js';
import { formatCalendarSnapshot } from '../src/i18n/system-formatters.js';

describe('Unified Seconds World Clock and Resource Pools', () => {
  it('tracks 6-second combat rounds and crosses minute boundaries accurately', () => {
    let clock = createWorldClock({ year: 1, seasonIndex: 0, dayOfSeason: 1, hour: 8, minute: 0 });
    expect(getCalendarSnapshot(clock).dayPhase).toBe('MORNING');

    for (let round = 1; round <= 9; round += 1) {
      const step = advanceWorldClock(clock, TimeSpan.combatRounds(1));
      expect(step.deltaSeconds).toBe(6);
      expect(step.crossedMinutes).toBe(0);
      clock = step.currentClock;
    }

    const tenthRound = advanceWorldClock(clock, TimeSpan.combatRounds(1));
    expect(tenthRound.crossedMinutes).toBe(1);
    expect(tenthRound.currentCalendar.minute).toBe(1);
    expect(tenthRound.currentCalendar.second).toBe(0);
  });

  it('supports extended RPG durations: rituals (1h), attunement (1h), trance (4h), and long rest (8h)', () => {
    expect(TimeSpan.ritual()).toBe(TIME_SECONDS.HOUR);
    expect(TimeSpan.attunement()).toBe(TIME_SECONDS.HOUR);
    expect(TimeSpan.shortRest()).toBe(TIME_SECONDS.HOUR);
    expect(TimeSpan.trance()).toBe(4 * TIME_SECONDS.HOUR);
    expect(TimeSpan.longRest()).toBe(8 * TIME_SECONDS.HOUR);

    let clock = createWorldClock({ hour: 17, minute: 30 });
    const afterRitual = advanceWorldClock(clock, TimeSpan.ritual());
    expect(afterRitual.crossedHours).toBe(1);
    expect(afterRitual.phaseChanged).toBe(true);
    expect(afterRitual.currentCalendar.dayPhase).toBe('DUSK');
    clock = afterRitual.currentClock;

    const afterTrance = advanceWorldClock(clock, TimeSpan.trance());
    expect(afterTrance.currentCalendar.hour).toBe(22);
    expect(afterTrance.currentCalendar.dayPhase).toBe('NIGHT');
    clock = afterTrance.currentClock;

    const afterLongRest = advanceWorldClock(clock, TimeSpan.longRest());
    expect(afterLongRest.crossedDays).toBe(1);
    expect(afterLongRest.currentCalendar.dayOfSeason).toBe(2);
    expect(afterLongRest.currentCalendar.hour).toBe(6);
    expect(afterLongRest.currentCalendar.dayPhase).toBe('DAWN');
  });

  it('rolls over 30-day fantasy seasons and 4-season years cleanly with neutral Spanish formatting', () => {
    const startOfLastSpringDay = createWorldClock({
      year: 1,
      seasonIndex: 0,
      dayOfSeason: 30,
      hour: 23,
    });
    const intoSummer = advanceWorldClock(startOfLastSpringDay, TimeSpan.hours(2));
    expect(intoSummer.crossedSeasons).toBe(1);
    expect(intoSummer.currentCalendar.season).toBe('SUMMER');
    expect(intoSummer.currentCalendar.dayOfSeason).toBe(1);

    const intoNextYear = advanceWorldClock(intoSummer.currentClock, TimeSpan.days(90));
    expect(intoNextYear.currentCalendar.year).toBe(2);
    expect(intoNextYear.currentCalendar.season).toBe('SPRING');

    const formatted = formatCalendarSnapshot(intoNextYear.currentCalendar, 'es');
    expect(formatted).toContain('Año 2, Primavera, Día 1');
  });

  it('validates and clamps bounded ResourcePools with overflow and depletion flags', () => {
    const rations = createResourcePool({ id: 'rations', current: 5, min: 0, max: 10 });
    expect(canSpendResource(rations, 5)).toBe(true);
    expect(canSpendResource(rations, 6)).toBe(false);

    const depletedStep = adjustResourceClamped(rations, -8);
    expect(depletedStep.pool.current).toBe(0);
    expect(depletedStep.appliedDelta).toBe(-5);
    expect(depletedStep.overflowDelta).toBe(-3);
    expect(depletedStep.depleted).toBe(true);

    const cappedStep = adjustResourceClamped(depletedStep.pool, 15);
    expect(cappedStep.pool.current).toBe(10);
    expect(cappedStep.appliedDelta).toBe(10);
    expect(cappedStep.overflowDelta).toBe(5);
    expect(cappedStep.capped).toBe(true);
  });
});
