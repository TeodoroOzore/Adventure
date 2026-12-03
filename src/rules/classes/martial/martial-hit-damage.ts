import type { CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type {
  InventoryItem,
  ItemEnchantmentBonuses,
  WeaponProperty,
} from '../../../core/contracts/combat-and-items.js';
import type { DieSides } from '../../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import type { ComputedActorSheet } from '../../actor/actor-types.js';
import { pushCombatPositionBack } from '../../damage-and-weapons/combat-positioning.js';
import type { WeaponMasteryResolutionResult } from '../../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { rollDicePool } from '../../dice/d20-resolution.js';
import { gainBarbarianFury } from './barbarian/barbarian-mechanics.js';
import {
  type PlannedMartialAttack,
  type ResolveMartialStrikeRoundInput,
  rollWeaponBaseDiceWithFloor,
} from './martial-strike-planning.js';
import { executeMartialTechnique } from './martial-technique-runner.js';
import type { RogueCunningStrikeId } from './martial-technique-types.js';
import { isMonkMartialWeapon } from './monk/monk-mechanics.js';
import {
  DEBILITATING_SNEAK_CONDITIONS,
  canRogueTriggerSneakAttack,
  getRogueCunningStrikeDiceCost,
  triggerRogueSubterfugeGain,
} from './rogue/rogue-mechanics.js';
import { triggerWarriorAdrenaline } from './warrior/warrior-mechanics.js';

export interface MartialHitTurnTracker {
  sneakAttackUsedThisTurn: boolean;
  warriorHitAdrenalineGranted: boolean;
  warriorCritAdrenalineGranted: boolean;
  barbarianHitFuryGranted: boolean;
  cunningStrikeApplied: RogueCunningStrikeId | null;
  maneuverUsed: boolean;
}

export function resolveConfirmedMartialHitDamage(params: {
  readonly rng: RngCursor;
  readonly workingAttacker: ActorState;
  readonly currentSheet: ComputedActorSheet;
  readonly planned: PlannedMartialAttack;
  readonly wpn: InventoryItem | null;
  readonly isUnarmed: boolean;
  readonly monkMartialActive: boolean;
  readonly isCrit: boolean;
  readonly attackAbilityMod: number;
  readonly enchantAtkBonus: number;
  readonly assessedBonus: number;
  readonly strikeIndex: number;
  readonly itemBonuses: ItemEnchantmentBonuses | null;
  readonly usesDex: boolean;
  readonly isRanged: boolean;
  readonly props: readonly WeaponProperty[];
  readonly input: ResolveMartialStrikeRoundInput;
  readonly currentTargetPosition: CombatPosition;
  readonly effectiveAdvSources: number;
  readonly disadvSources: number;
  readonly masteryRes: WeaponMasteryResolutionResult | null;
  readonly tracker: MartialHitTurnTracker;
}): {
  readonly workingAttacker: ActorState;
  readonly currentTargetPosition: CombatPosition;
  readonly clampedDamage: number;
  readonly weaponDamageRolls: readonly number[];
  readonly appliedSneak: boolean;
  readonly appliedBrutalStrike: boolean;
} {
  const {
    rng,
    currentSheet,
    planned,
    wpn,
    isUnarmed,
    monkMartialActive,
    isCrit,
    attackAbilityMod,
    enchantAtkBonus,
    assessedBonus,
    strikeIndex: idx,
    itemBonuses,
    usesDex,
    isRanged,
    props,
    input,
    effectiveAdvSources,
    disadvSources,
    masteryRes,
    tracker,
  } = params;
  let workingAttacker = params.workingAttacker;
  let currentTargetPosition = params.currentTargetPosition;

  let dieSides: DieSides = 6;
  let dieCount = 1;
  if (isUnarmed) {
    dieSides = (currentSheet.progression.martialArtsDieSides ??
      currentSheet.naturalWeapon?.damageSides ??
      4) as DieSides;
  } else if (wpn !== null) {
    const versatileTwoHanded =
      (wpn.weaponProperties ?? []).includes('VERSATILE') &&
      workingAttacker.equipment.offHand === null &&
      wpn.weaponVersatileDamageSides !== undefined &&
      wpn.weaponVersatileDamageSides !== null;
    const rawWpnSides = versatileTwoHanded
      ? (wpn.weaponVersatileDamageSides ?? 8)
      : (wpn.weaponDamageSides ?? 6);
    const monkScaledSides =
      monkMartialActive && isMonkMartialWeapon(wpn)
        ? Math.max(rawWpnSides, currentSheet.progression.martialArtsDieSides ?? 6)
        : rawWpnSides;
    dieSides = monkScaledSides as DieSides;
    dieCount = wpn.weaponDamageCount > 0 ? wpn.weaponDamageCount : 1;
  }

  const dieFloor: 1 | 3 =
    !isUnarmed && currentSheet.warriorDoctrine.doctrineId === 'GREAT_WEAPON'
      ? currentSheet.warriorDoctrine.weaponDamageDieMinimum
      : 1;

  const weaponRoll = rollWeaponBaseDiceWithFloor(
    rng,
    dieSides,
    dieCount,
    isCrit,
    currentSheet.progression.brutalCriticalExtraDice,
    dieFloor,
  );

  const includesAbilityMod =
    !planned.isOffHandNick || currentSheet.warriorDoctrine.addsAbilityModToOffHandLightStrike;
  let strikeDamage =
    weaponRoll.subtotal +
    (includesAbilityMod ? attackAbilityMod : 0) +
    enchantAtkBonus +
    (!isUnarmed && currentSheet.warriorDoctrine.doctrineId === 'DUELIST'
      ? currentSheet.warriorDoctrine.oneHandedDamageBonus
      : 0) +
    (idx === 0 && assessedBonus > 0 ? assessedBonus : 0);

  const elemSides = isUnarmed
    ? monkMartialActive
      ? currentSheet.unarmedBracerElementalDamageSides
      : null
    : (itemBonuses?.bonusElementalDamageSides ?? null);
  if (elemSides !== null) {
    strikeDamage += rollDicePool(rng, {
      sides: elemSides,
      count: 1,
      isCritical: isCrit,
    }).total;
  }

  if (
    workingAttacker.classId === 'BARBARIAN' &&
    workingAttacker.activeClassStates.furyActive &&
    !usesDex &&
    !isRanged
  ) {
    strikeDamage += currentSheet.progression.barbarianFuryDamageBonus;
  }

  let appliedBrutalStrike = false;
  if (planned.suppressRecklessAdvantageForBrutal) {
    const brutalCount = currentSheet.progression.barbarianBrutalStrikeDiceCount;
    if (brutalCount > 0) {
      appliedBrutalStrike = true;
      strikeDamage += rollDicePool(rng, {
        sides: 10,
        count: brutalCount,
        isCritical: isCrit,
      }).total;
      const brutalMode =
        input.brutalStrikeMode ?? (props.includes('THROWN') ? 'FORCEFUL_PUSH' : 'HAMSTRING_SUNDER');
      if (brutalMode === 'FORCEFUL_PUSH') {
        currentTargetPosition = pushCombatPositionBack(currentTargetPosition, 1);
      }
    }
  }

  if (
    !tracker.maneuverUsed &&
    input.useMenacingOrSunderingManeuver !== undefined &&
    workingAttacker.classId === 'WARRIOR'
  ) {
    tracker.maneuverUsed = true;
    workingAttacker = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: input.useMenacingOrSunderingManeuver,
    }).actor;
    const manDie = (currentSheet.progression.warriorManeuverDieSides ?? 8) as DieSides;
    strikeDamage += rollDicePool(rng, {
      sides: manDie,
      count: 1,
      isCritical: isCrit,
    }).total;
  }

  let appliedSneak = false;
  if (
    !tracker.sneakAttackUsedThisTurn &&
    wpn !== null &&
    canRogueTriggerSneakAttack({
      attacker: workingAttacker,
      weapon: wpn,
      hasAdvantage: effectiveAdvSources > 0,
      hasDisadvantage: disadvSources > 0,
      ...(input.targetConditions !== undefined ? { targetConditions: input.targetConditions } : {}),
      ...(input.targetIsSapped !== undefined ? { targetIsSapped: input.targetIsSapped } : {}),
      ...(input.combatRound !== undefined ? { combatRound: input.combatRound } : {}),
      ...(input.attackerActsBeforeTarget !== undefined
        ? { attackerActsBeforeTarget: input.attackerActsBeforeTarget }
        : {}),
      ...(input.hasAllyInMeleeWithTarget !== undefined
        ? { hasAllyInMeleeWithTarget: input.hasAllyInMeleeWithTarget }
        : {}),
    })
  ) {
    tracker.sneakAttackUsedThisTurn = true;
    appliedSneak = true;
    let sneakDice = currentSheet.progression.sneakAttackDiceCount;

    if (input.rogueCunningStrike !== undefined) {
      const isDevious =
        input.rogueCunningStrike === 'BLINDING_DUST' ||
        input.rogueCunningStrike === 'CONCUSSIVE_DAZE';
      if (
        (!isDevious && currentSheet.progression.rogueHasCunningStrike) ||
        (isDevious && currentSheet.progression.rogueHasDeviousStrike)
      ) {
        const costDice = getRogueCunningStrikeDiceCost(input.rogueCunningStrike);
        if (sneakDice >= costDice) {
          sneakDice -= costDice;
          tracker.cunningStrikeApplied = input.rogueCunningStrike;
        }
      }
    }

    if (sneakDice > 0) {
      strikeDamage += rollDicePool(rng, {
        sides: 6,
        count: sneakDice,
        isCritical: isCrit,
      }).total;
    }

    const targetAlreadyCompromised =
      input.targetIsSapped === true ||
      (input.targetConditions ?? []).some((c) => DEBILITATING_SNEAK_CONDITIONS.has(c));
    if (targetAlreadyCompromised && currentSheet.progression.rogueVitalAnatomyBonus > 0) {
      strikeDamage += currentSheet.progression.rogueVitalAnatomyBonus;
    }

    if (isCrit) {
      workingAttacker = triggerRogueSubterfugeGain(workingAttacker);
    }
  }

  if (workingAttacker.activeClassStates.swiftToxinCharges > 0) {
    const toxDice = workingAttacker.level >= 17 ? 3 : workingAttacker.level >= 11 ? 2 : 1;
    strikeDamage += rollDicePool(rng, {
      sides: 6,
      count: toxDice,
      isCritical: isCrit,
    }).total;
    workingAttacker = {
      ...workingAttacker,
      activeClassStates: {
        ...workingAttacker.activeClassStates,
        swiftToxinCharges: workingAttacker.activeClassStates.swiftToxinCharges - 1,
      },
    };
  }

  if (workingAttacker.classId === 'WARRIOR') {
    if (isCrit && !tracker.warriorCritAdrenalineGranted) {
      tracker.warriorCritAdrenalineGranted = true;
      workingAttacker = triggerWarriorAdrenaline(workingAttacker, 'CRITICAL_HIT');
    } else if (!tracker.warriorHitAdrenalineGranted) {
      tracker.warriorHitAdrenalineGranted = true;
      workingAttacker = triggerWarriorAdrenaline(workingAttacker, 'HIT');
    }
  } else if (
    workingAttacker.classId === 'BARBARIAN' &&
    !usesDex &&
    !tracker.barbarianHitFuryGranted
  ) {
    tracker.barbarianHitFuryGranted = true;
    workingAttacker = gainBarbarianFury(
      workingAttacker,
      isCrit || workingAttacker.activeClassStates.recklessAssaultActive
        ? 'RECKLESS_OR_CRITICAL_HIT'
        : 'DEALT_HIT',
    );
  }

  if (masteryRes?.grantsVexAdvantageAgainstTargetId !== null && masteryRes !== null) {
    workingAttacker = {
      ...workingAttacker,
      activeClassStates: {
        ...workingAttacker.activeClassStates,
        vexAdvantageTargetId: masteryRes.grantsVexAdvantageAgainstTargetId,
      },
    };
  }
  if (masteryRes?.pushedTargetBack === true) {
    currentTargetPosition = masteryRes.nextTargetPosition;
  }

  return {
    workingAttacker,
    currentTargetPosition,
    clampedDamage: Math.max(1, strikeDamage),
    weaponDamageRolls: weaponRoll.rolls,
    appliedSneak,
    appliedBrutalStrike,
  };
}
