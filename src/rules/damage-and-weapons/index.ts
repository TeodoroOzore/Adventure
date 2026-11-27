import type { DamageType, InventoryItem, WeaponProficiencyGroup } from '../../core/index.js';

export interface DamageMitigationProfile {
  readonly immunities: readonly DamageType[];
  readonly resistances: readonly DamageType[];
  readonly vulnerabilities: readonly DamageType[];
}

export interface ResolvedDamageResult {
  readonly rawDamage: number;
  readonly effectiveDamage: number;
  readonly damageType: DamageType;
  readonly modifierApplied: 'IMMUNE' | 'RESISTANT' | 'VULNERABLE' | 'NORMAL';
}

/**
 * Resolves damage mitigation according to open SRD rules:
 * - Immunity reduces damage to 0.
 * - Simultaneous Resistance and Vulnerability cancel each other out to NORMAL.
 * - Resistance halves damage (floored).
 * - Vulnerability doubles damage.
 */
export function resolveDamageMitigation(
  rawDamage: number,
  damageType: DamageType,
  profile: DamageMitigationProfile,
): ResolvedDamageResult {
  if (!Number.isSafeInteger(rawDamage) || rawDamage < 0) {
    throw new RangeError(`rawDamage must be a non-negative integer, got ${rawDamage}.`);
  }

  if (rawDamage === 0) {
    return { rawDamage: 0, effectiveDamage: 0, damageType, modifierApplied: 'NORMAL' };
  }

  if (profile.immunities.includes(damageType)) {
    return { rawDamage, effectiveDamage: 0, damageType, modifierApplied: 'IMMUNE' };
  }

  const isResistant = profile.resistances.includes(damageType);
  const isVulnerable = profile.vulnerabilities.includes(damageType);

  if (isResistant && !isVulnerable) {
    return {
      rawDamage,
      effectiveDamage: Math.floor(rawDamage / 2),
      damageType,
      modifierApplied: 'RESISTANT',
    };
  }

  if (isVulnerable && !isResistant) {
    return {
      rawDamage,
      effectiveDamage: rawDamage * 2,
      damageType,
      modifierApplied: 'VULNERABLE',
    };
  }

  return { rawDamage, effectiveDamage: rawDamage, damageType, modifierApplied: 'NORMAL' };
}

export function isWeaponProficient(
  item: InventoryItem,
  allowedGroups: readonly WeaponProficiencyGroup[],
): boolean {
  if (item.category !== 'WEAPON') {
    return true;
  }
  const group = item.weaponProficiencyGroup ?? (item.isFinesseWeapon ? 'FINESSE' : 'SIMPLE');
  if (allowedGroups.includes(group)) {
    return true;
  }
  if (item.isFinesseWeapon && allowedGroups.includes('FINESSE')) {
    return true;
  }
  return false;
}
