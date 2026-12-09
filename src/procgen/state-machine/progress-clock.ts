/**
 * Serializable Progress / Doom Clock for living-world fronts:
 * sieges, plagues, faction conspiracies, rituals, and time-pressured contracts.
 */

export interface ProgressClockThreshold {
  readonly atSegment: number;
  readonly thresholdId: string;
}

export interface ProgressClockState {
  readonly id: string;
  readonly labelKey: string;
  readonly maxSegments: number;
  readonly filledSegments: number;
  readonly completed: boolean;
  readonly thresholds: readonly ProgressClockThreshold[];
  readonly triggeredThresholdIds: readonly string[];
}

export interface ProgressClockDeltaResult {
  readonly previousSegments: number;
  readonly nextSegments: number;
  readonly newlyTriggeredThresholds: readonly string[];
  readonly justCompleted: boolean;
  readonly nextClock: ProgressClockState;
}

export function createProgressClock(input: {
  readonly id: string;
  readonly labelKey: string;
  readonly maxSegments: number;
  readonly initialSegments?: number;
  readonly thresholds?: readonly ProgressClockThreshold[];
}): ProgressClockState {
  if (!Number.isSafeInteger(input.maxSegments) || input.maxSegments <= 0) {
    throw new RangeError(
      `ProgressClock maxSegments must be a positive integer (${input.maxSegments}).`,
    );
  }
  const initial = Math.max(0, Math.min(input.maxSegments, input.initialSegments ?? 0));
  const thresholds = input.thresholds ?? [];
  const initiallyTriggered = thresholds
    .filter((t) => initial >= t.atSegment)
    .map((t) => t.thresholdId);

  return {
    id: input.id,
    labelKey: input.labelKey,
    maxSegments: input.maxSegments,
    filledSegments: initial,
    completed: initial >= input.maxSegments,
    thresholds,
    triggeredThresholdIds: initiallyTriggered,
  };
}

export function advanceProgressClock(
  clock: ProgressClockState,
  deltaSegments: number,
): ProgressClockDeltaResult {
  if (!Number.isSafeInteger(deltaSegments) || deltaSegments < 0) {
    throw new RangeError(
      `advanceProgressClock requires a non-negative integer (${deltaSegments}).`,
    );
  }

  const nextSegments = Math.min(clock.maxSegments, clock.filledSegments + deltaSegments);
  const alreadyTriggered = new Set(clock.triggeredThresholdIds);
  const newlyTriggered: string[] = [];

  for (const threshold of clock.thresholds) {
    if (nextSegments >= threshold.atSegment && !alreadyTriggered.has(threshold.thresholdId)) {
      newlyTriggered.push(threshold.thresholdId);
      alreadyTriggered.add(threshold.thresholdId);
    }
  }

  const completed = nextSegments >= clock.maxSegments;
  const justCompleted = !clock.completed && completed;

  return {
    previousSegments: clock.filledSegments,
    nextSegments,
    newlyTriggeredThresholds: newlyTriggered,
    justCompleted,
    nextClock: {
      ...clock,
      filledSegments: nextSegments,
      completed,
      triggeredThresholdIds: [...alreadyTriggered],
    },
  };
}

export function regressProgressClock(
  clock: ProgressClockState,
  deltaSegments: number,
): ProgressClockDeltaResult {
  if (!Number.isSafeInteger(deltaSegments) || deltaSegments < 0) {
    throw new RangeError(
      `regressProgressClock requires a non-negative integer (${deltaSegments}).`,
    );
  }

  const nextSegments = Math.max(0, clock.filledSegments - deltaSegments);
  return {
    previousSegments: clock.filledSegments,
    nextSegments,
    newlyTriggeredThresholds: [],
    justCompleted: false,
    nextClock: {
      ...clock,
      filledSegments: nextSegments,
      completed: nextSegments >= clock.maxSegments,
    },
  };
}
