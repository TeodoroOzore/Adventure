import type { AbilityId } from '../../core/contracts/abilities-and-skills.js';
import type { AppliedCondition, ConditionCategory } from '../../core/contracts/actor-state.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';

export interface ConditionDefinition {
  readonly id: string;
  readonly category: ConditionCategory;
  readonly maxSeverity: number;
  readonly defaultDurationSeconds: number | null;
  readonly abilityModifiersPerSeverity: Partial<Record<AbilityId, number>>;
  readonly acModifierPerSeverity: number;
  readonly maxHpModifierPerSeverity: number;
  readonly carryCapacityModifierPerSeverity: number;
  readonly checkDcPenaltyPerSeverity: number;
  readonly disadvantageOnChecks: boolean;
  readonly disadvantageOnAttacks: boolean;
  readonly disadvantageOnSaves: boolean;
  readonly blockedActionTags: readonly string[];
  readonly diseaseProgression?: {
    readonly intervalSeconds: number;
    readonly saveAbility: AbilityId;
    readonly baseSaveDc: number;
    readonly savesToCure: number;
  };
}

export const CONDITION_CATALOG: Readonly<Record<string, ConditionDefinition>> = {
  // Physical states
  AGONY: {
    id: 'AGONY',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: -4,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['SPRINT', 'HEAVY_LABOR', 'CALM_RITUAL'],
  },
  WOUNDED: {
    id: 'WOUNDED',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: TIME_SECONDS.LONG_REST,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: -1,
    carryCapacityModifierPerSeverity: -1,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: [],
  },
  EXHAUSTED: {
    id: 'EXHAUSTED',
    category: 'PHYSICAL',
    maxSeverity: 5,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: -2,
    carryCapacityModifierPerSeverity: -2,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['FORCED_MARCH'],
  },
  ENCUMBERED: {
    id: 'ENCUMBERED',
    category: 'PHYSICAL',
    maxSeverity: 1,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: { DEX: -2 },
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: true,
    blockedActionTags: ['SPRINT', 'STEALTH_APPROACH'],
  },
  NON_PROFICIENT_ARMOR: {
    id: 'NON_PROFICIENT_ARMOR',
    category: 'PHYSICAL',
    maxSeverity: 1,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: true,
    blockedActionTags: ['CAST_SPELL', 'ARCANE_CHANNELING', 'RITUAL_CASTING', 'SPIRIT_TRANCE'],
  },
  POISONED: {
    id: 'POISONED',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: 5 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: { CON: -1 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: -1,
    checkDcPenaltyPerSeverity: 0,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: [],
  },
  BLEEDING: {
    id: 'BLEEDING',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: 4 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['LONG_REST_UNBANDAGED'],
  },
  PRONE: {
    id: 'PRONE',
    category: 'PHYSICAL',
    maxSeverity: 1,
    defaultDurationSeconds: TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['SPRINT', 'CHARGE'],
  },
  FROZEN: {
    id: 'FROZEN',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: 3 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: { DEX: -3 },
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: -2,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: true,
    blockedActionTags: ['SPRINT', 'DODGE', 'ACROBATICS'],
  },
  PARALYZED: {
    id: 'PARALYZED',
    category: 'PHYSICAL',
    maxSeverity: 2,
    defaultDurationSeconds: 2 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: { STR: -4, DEX: -4 },
    acModifierPerSeverity: -4,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 4,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: true,
    blockedActionTags: ['MELEE_ATTACK', 'RANGED_ATTACK', 'CAST_SPELL', 'MOVE', 'SPRINT', 'DODGE'],
  },
  BURNED: {
    id: 'BURNED',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: 3 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: { CON: -1, DEX: -1 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: -2,
    carryCapacityModifierPerSeverity: -1,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['CALM_RITUAL'],
  },
  ELECTROCUTED: {
    id: 'ELECTROCUTED',
    category: 'PHYSICAL',
    maxSeverity: 3,
    defaultDurationSeconds: 3 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: { DEX: -2, INT: -1 },
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['REACTIONS', 'RITUAL_FOCUS', 'FINE_MANIPULATION'],
  },
  BLINDED: {
    id: 'BLINDED',
    category: 'PHYSICAL',
    maxSeverity: 1,
    defaultDurationSeconds: 2 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 2,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['RANGED_FAR_TARGETING', 'SIGHT_DEPENDENT'],
  },
  CORRODED: {
    id: 'CORRODED',
    category: 'PHYSICAL',
    maxSeverity: 2,
    defaultDurationSeconds: 3 * TIME_SECONDS.COMBAT_ROUND,
    abilityModifiersPerSeverity: {},
    acModifierPerSeverity: -2,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: [],
  },

  // Mental states
  SHAKEN: {
    id: 'SHAKEN',
    category: 'MENTAL',
    maxSeverity: 3,
    defaultDurationSeconds: 30 * TIME_SECONDS.MINUTE,
    abilityModifiersPerSeverity: { WIS: -1 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['INTIMIDATE_FOE'],
  },
  PARANOID: {
    id: 'PARANOID',
    category: 'MENTAL',
    maxSeverity: 3,
    defaultDurationSeconds: TIME_SECONDS.DAY,
    abilityModifiersPerSeverity: { CHA: -2 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 0,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['TRUST_STRANGER', 'SHARE_WATCH'],
  },
  STRESSED: {
    id: 'STRESSED',
    category: 'MENTAL',
    maxSeverity: 4,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: { INT: -1, WIS: -1 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: 0,
    carryCapacityModifierPerSeverity: 0,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: false,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['SPIRIT_TRANCE'],
  },

  // Diseases
  FEVER: {
    id: 'FEVER',
    category: 'DISEASE',
    maxSeverity: 4,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: { CON: -1, STR: -1 },
    acModifierPerSeverity: 0,
    maxHpModifierPerSeverity: -2,
    carryCapacityModifierPerSeverity: -2,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: false,
    disadvantageOnSaves: false,
    blockedActionTags: ['FORCED_MARCH'],
    diseaseProgression: {
      intervalSeconds: TIME_SECONDS.DAY,
      saveAbility: 'CON',
      baseSaveDc: 12,
      savesToCure: 2,
    },
  },
  ROT: {
    id: 'ROT',
    category: 'DISEASE',
    maxSeverity: 4,
    defaultDurationSeconds: null,
    abilityModifiersPerSeverity: { CON: -2 },
    acModifierPerSeverity: -1,
    maxHpModifierPerSeverity: -3,
    carryCapacityModifierPerSeverity: -2,
    checkDcPenaltyPerSeverity: 1,
    disadvantageOnChecks: true,
    disadvantageOnAttacks: true,
    disadvantageOnSaves: false,
    blockedActionTags: ['PUBLIC_DIPLOMACY'],
    diseaseProgression: {
      intervalSeconds: 12 * TIME_SECONDS.HOUR,
      saveAbility: 'CON',
      baseSaveDc: 13,
      savesToCure: 2,
    },
  },
} as const;

export function getConditionDefinition(conditionId: string): ConditionDefinition | undefined {
  return CONDITION_CATALOG[conditionId];
}

export interface CreateAppliedConditionInput {
  readonly conditionId: string;
  readonly severity?: number;
  readonly durationSeconds?: number | null;
  readonly sourceKey: string;
  readonly saveDc?: number;
}

export function createAppliedCondition(input: CreateAppliedConditionInput): AppliedCondition {
  const def = getConditionDefinition(input.conditionId);
  if (def === undefined) {
    throw new RangeError(`Unknown conditionId "${input.conditionId}".`);
  }

  const rawSeverity = input.severity ?? 1;
  if (!Number.isSafeInteger(rawSeverity) || rawSeverity < 1) {
    throw new RangeError(`Condition severity must be an integer >= 1, got ${rawSeverity}.`);
  }
  const severity = Math.min(def.maxSeverity, rawSeverity);

  const remainingSeconds =
    input.durationSeconds !== undefined ? input.durationSeconds : def.defaultDurationSeconds;

  if (
    remainingSeconds !== null &&
    (!Number.isSafeInteger(remainingSeconds) || remainingSeconds <= 0)
  ) {
    throw new RangeError('Condition durationSeconds must be null or integer > 0.');
  }

  return {
    conditionId: def.id,
    category: def.category,
    severity,
    remainingSeconds,
    elapsedDiseaseSeconds: 0,
    consecutiveSaves: 0,
    sourceKey: input.sourceKey,
    ...(input.saveDc !== undefined ? { saveDc: input.saveDc } : {}),
  };
}
