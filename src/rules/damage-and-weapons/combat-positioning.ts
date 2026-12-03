import {
  COMBAT_POSITIONS,
  type CombatPosition,
} from '../../core/contracts/abilities-and-skills.js';
import type { InventoryItem } from '../../core/contracts/combat-and-items.js';

export const LONG_RANGE_WEAPON_TEMPLATE_IDS = ['LONGBOW', 'HEAVY_CROSSBOW', 'MUSKET'] as const;

export function getCombatPositionIndex(position: CombatPosition): 0 | 1 | 2 {
  switch (position) {
    case 'MELEE':
      return 0;
    case 'NEAR':
      return 1;
    case 'FAR':
      return 2;
  }
}

export function getCombatBandDistance(a: CombatPosition, b: CombatPosition): 0 | 1 | 2 {
  return Math.abs(getCombatPositionIndex(a) - getCombatPositionIndex(b)) as 0 | 1 | 2;
}

/**
 * Resolves the effective spatial band between two combatants in the 3-band theater-of-the-mind model:
 * - Both in MELEE => 'MELEE' (Cuerpo a Cuerpo)
 * - Neither in FAR, at least one in NEAR => 'NEAR' (Cercano)
 * - Either in FAR => 'FAR' (Lejano)
 */
export function resolveEffectiveCombatBand(
  attackerPosition: CombatPosition,
  targetPosition: CombatPosition,
): CombatPosition {
  const maxIdx = Math.max(
    getCombatPositionIndex(attackerPosition),
    getCombatPositionIndex(targetPosition),
  );
  return COMBAT_POSITIONS[maxIdx] ?? 'MELEE';
}

export function pushCombatPositionBack(position: CombatPosition, steps = 1): CombatPosition {
  const nextIdx = Math.min(2, getCombatPositionIndex(position) + Math.max(0, steps));
  return COMBAT_POSITIONS[nextIdx] ?? 'FAR';
}

export function pullCombatPositionForward(position: CombatPosition, steps = 1): CombatPosition {
  const nextIdx = Math.max(0, getCombatPositionIndex(position) - Math.max(0, steps));
  return COMBAT_POSITIONS[nextIdx] ?? 'MELEE';
}

export function getWeaponAllowedTargetBands(
  weapon: InventoryItem,
  options?: { readonly useThrownMode?: boolean },
): readonly CombatPosition[] {
  if (weapon.category !== 'WEAPON') {
    return [];
  }
  const props = weapon.weaponProperties ?? [];
  if ((LONG_RANGE_WEAPON_TEMPLATE_IDS as readonly string[]).includes(weapon.templateId)) {
    return ['MELEE', 'NEAR', 'FAR'];
  }
  if (props.includes('RANGED')) {
    return ['MELEE', 'NEAR'];
  }
  if (props.includes('REACH')) {
    return ['MELEE', 'NEAR'];
  }
  if (props.includes('THROWN') && options?.useThrownMode !== false) {
    return ['MELEE', 'NEAR'];
  }
  return ['MELEE'];
}

export interface WeaponAttackPositionEvaluation {
  readonly effectiveBand: CombatPosition;
  readonly allowedBands: readonly CombatPosition[];
  readonly inRange: boolean;
  readonly incursMeleeDisadvantage: boolean;
  readonly avoidsEngagementOnRetreat: boolean;
  readonly canInterceptAdvanceToMelee: boolean;
}

export function evaluateWeaponAttackPositioning(input: {
  readonly weapon: InventoryItem;
  readonly attackerPosition: CombatPosition;
  readonly targetPosition: CombatPosition;
  readonly hasHostileInMeleeWithAttacker?: boolean;
  readonly useThrownMode?: boolean;
}): WeaponAttackPositionEvaluation {
  const props = input.weapon.weaponProperties ?? [];
  const allowedBands = getWeaponAllowedTargetBands(
    input.weapon,
    input.useThrownMode !== undefined ? { useThrownMode: input.useThrownMode } : undefined,
  );
  const effectiveBand = resolveEffectiveCombatBand(input.attackerPosition, input.targetPosition);
  const inRange = allowedBands.includes(effectiveBand);

  const isRangedWeapon = props.includes('RANGED');
  const isReachWeapon = props.includes('REACH');
  const targetIsInMelee = input.targetPosition === 'MELEE' && input.attackerPosition === 'MELEE';
  const incursMeleeDisadvantage =
    isRangedWeapon && (targetIsInMelee || input.hasHostileInMeleeWithAttacker === true);

  return {
    effectiveBand,
    allowedBands,
    inRange,
    incursMeleeDisadvantage,
    avoidsEngagementOnRetreat: isReachWeapon,
    canInterceptAdvanceToMelee: isReachWeapon,
  };
}
