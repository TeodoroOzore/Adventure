import {
  COMBAT_POSITIONS,
  type CombatPosition,
  type DamageType,
  type InventoryItem,
  type RollOutcome,
  type WeaponCategory,
  type WeaponMasteryId,
} from '../../core/index.js';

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

export interface ClassWeaponProficiencyRule {
  readonly categories: readonly WeaponCategory[];
  readonly allowsMartialFinesseOrLight: boolean;
  readonly specificTemplateIds: readonly string[];
}

export const TACTICAL_MASTER_ALTERNATIVES = ['PUSH', 'SAP', 'SLOW'] as const;
export type TacticalMasterOverride = (typeof TACTICAL_MASTER_ALTERNATIVES)[number];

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

export function isWeaponProficientForClass(
  item: InventoryItem,
  rule: ClassWeaponProficiencyRule,
): boolean {
  if (item.category === 'FOCUS') {
    return (
      rule.specificTemplateIds.includes(item.templateId) ||
      rule.categories.includes('ARCANE_FOCUS_STAFF')
    );
  }
  if (item.category !== 'WEAPON') {
    return true;
  }
  if (rule.specificTemplateIds.includes(item.templateId)) {
    return true;
  }
  const category = item.weaponCategory ?? 'SIMPLE_MELEE';
  if (rule.categories.includes(category)) {
    return true;
  }
  if (rule.allowsMartialFinesseOrLight && category === 'MARTIAL_MELEE') {
    const props = item.weaponProperties ?? [];
    if (item.isFinesseWeapon || props.includes('FINESSE') || props.includes('LIGHT')) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a character has mastered a weapon's family (`templateId`).
 * Weapon proficiency alone NEVER grants Weapon Mastery; the player must have selected
 * that weapon family (e.g. 'DAGGER'), which then applies to every weapon of that family
 * across all 5 rarity tiers (BASE -> ADVANCED -> MAGIC -> EPIC -> LEGENDARY).
 */
export function hasMasteredWeaponFamily(
  weapon: InventoryItem,
  masteredWeaponTemplateIds: readonly string[],
  classProficiencyRule: ClassWeaponProficiencyRule,
): boolean {
  if (
    weapon.category !== 'WEAPON' ||
    weapon.weaponMastery === null ||
    weapon.weaponMastery === undefined
  ) {
    return false;
  }
  if (!isWeaponProficientForClass(weapon, classProficiencyRule)) {
    return false;
  }
  return masteredWeaponTemplateIds.includes(weapon.templateId);
}

export interface WeaponMasteryResolutionInput {
  readonly weapon: InventoryItem;
  readonly attackOutcome: RollOutcome;
  readonly attackAbilityModifier: number;
  readonly proficiencyBonus: number;
  readonly targetActorId: string;
  readonly attackerHasMasteredWeapon?: boolean;
  readonly masteredWeaponTemplateIds?: readonly string[];
  readonly classProficiencyRule?: ClassWeaponProficiencyRule;
  readonly attackerPosition?: CombatPosition;
  readonly targetPosition?: CombatPosition;
  readonly attackerHasTacticalMaster?: boolean;
  readonly tacticalMasterOverride?: TacticalMasterOverride | null;
}

export interface WeaponMasteryResolutionResult {
  readonly masteryTriggered: WeaponMasteryId | null;
  readonly grazeDamageOnMiss: number;
  readonly grantsCleaveSecondaryAttack: boolean;
  readonly grantsNickFreeLightAttack: boolean;
  readonly pushedTargetBack: boolean;
  readonly nextTargetPosition: CombatPosition;
  readonly appliesSapDisadvantageToTarget: boolean;
  readonly appliesSlowPenaltyToTarget: boolean;
  readonly locksTargetBandMovement: boolean;
  readonly toppleSaveDcCon: number | null;
  readonly grantsVexAdvantageAgainstTargetId: string | null;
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

/**
 * Resolves D&D 5.5e (SRD 5.2) Weapon Mastery tactical effects adapted to the 3-band
 * gridless positional system (MELEE / NEAR / FAR):
 * - CLEAVE: secondary attack against another foe in MELEE when striking in MELEE.
 * - GRAZE: deals attackAbilityModifier on non-critical miss (never on Natural 1).
 * - NICK: folds light off-hand attack into main Attack action.
 * - PUSH: shifts target 1 band back (MELEE -> NEAR, NEAR -> FAR).
 * - SAP: imposes Disadvantage on target's next attack roll.
 * - SLOW: locks target's band movement on next turn unless spending full main action.
 * - TOPPLE: CON save (DC = 8 + attack mod + proficiency) or PRONE.
 * - VEX: grants Advantage on attacker's next attack against that target.
 */
export function resolveWeaponMasteryEffect(
  input: WeaponMasteryResolutionInput,
): WeaponMasteryResolutionResult {
  const attackerPos = input.attackerPosition ?? 'MELEE';
  const targetPos = input.targetPosition ?? 'MELEE';

  const emptyResult: WeaponMasteryResolutionResult = {
    masteryTriggered: null,
    grazeDamageOnMiss: 0,
    grantsCleaveSecondaryAttack: false,
    grantsNickFreeLightAttack: false,
    pushedTargetBack: false,
    nextTargetPosition: targetPos,
    appliesSapDisadvantageToTarget: false,
    appliesSlowPenaltyToTarget: false,
    locksTargetBandMovement: false,
    toppleSaveDcCon: null,
    grantsVexAdvantageAgainstTargetId: null,
  };

  const hasMastered =
    input.masteredWeaponTemplateIds !== undefined && input.classProficiencyRule !== undefined
      ? hasMasteredWeaponFamily(
          input.weapon,
          input.masteredWeaponTemplateIds,
          input.classProficiencyRule,
        )
      : input.attackerHasMasteredWeapon === true;

  if (!hasMastered || input.weapon.category !== 'WEAPON') {
    return emptyResult;
  }

  const baseMastery = input.weapon.weaponMastery ?? null;
  if (baseMastery === null) {
    return emptyResult;
  }

  const activeMastery: WeaponMasteryId =
    input.attackerHasTacticalMaster === true &&
    input.tacticalMasterOverride !== undefined &&
    input.tacticalMasterOverride !== null
      ? input.tacticalMasterOverride
      : baseMastery;

  const isHit = input.attackOutcome === 'SUCCESS' || input.attackOutcome === 'CRITICAL_SUCCESS';

  if (!isHit) {
    if (
      activeMastery === 'GRAZE' &&
      input.attackOutcome === 'FAILURE' &&
      input.attackAbilityModifier > 0
    ) {
      return {
        ...emptyResult,
        masteryTriggered: 'GRAZE',
        grazeDamageOnMiss: input.attackAbilityModifier,
      };
    }
    return emptyResult;
  }

  switch (activeMastery) {
    case 'CLEAVE': {
      const inMeleeSweep = resolveEffectiveCombatBand(attackerPos, targetPos) === 'MELEE';
      if (!inMeleeSweep) {
        return emptyResult;
      }
      return {
        ...emptyResult,
        masteryTriggered: 'CLEAVE',
        grantsCleaveSecondaryAttack: true,
      };
    }
    case 'NICK':
      return {
        ...emptyResult,
        masteryTriggered: 'NICK',
        grantsNickFreeLightAttack: true,
      };
    case 'PUSH':
      return {
        ...emptyResult,
        masteryTriggered: 'PUSH',
        pushedTargetBack: true,
        nextTargetPosition: pushCombatPositionBack(targetPos, 1),
      };
    case 'SAP':
      return {
        ...emptyResult,
        masteryTriggered: 'SAP',
        appliesSapDisadvantageToTarget: true,
      };
    case 'SLOW':
      return {
        ...emptyResult,
        masteryTriggered: 'SLOW',
        appliesSlowPenaltyToTarget: true,
        locksTargetBandMovement: true,
      };
    case 'TOPPLE':
      return {
        ...emptyResult,
        masteryTriggered: 'TOPPLE',
        toppleSaveDcCon: 8 + input.attackAbilityModifier + input.proficiencyBonus,
      };
    case 'VEX':
      return {
        ...emptyResult,
        masteryTriggered: 'VEX',
        grantsVexAdvantageAgainstTargetId: input.targetActorId,
      };
    case 'GRAZE':
      return emptyResult;
  }
}
