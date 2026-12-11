import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { WarlockPactBoonId } from '../../../../core/contracts/ancestries-and-classes.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { evaluateWeaponAttackPositioning } from '../../../damage-and-weapons/combat-positioning.js';
import { resolveWeaponMasteryEffect } from '../../../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { calculateAbilityModifier, rollD20Check } from '../../../dice/d20-resolution.js';
import { WARLOCK_SIMPLE_BLADED_WEAPONS } from '../../../inventory/equipment-slots.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export const WARLOCK_INVOCATION_IDS = [
  'INVOCATION_AGONIZING_REPULSION',
  'INVOCATION_DEVILS_SIGHT',
  'INVOCATION_FIENDISH_VIGOR',
  'INVOCATION_MASK_OF_MANY_FACES',
  'INVOCATION_ELDRITCH_MIND',
  'INVOCATION_WHISPERS_OF_THE_GRAVE',
  'INVOCATION_CHAINS_OF_THE_VOID',
  'INVOCATION_LIFEDRINKER_PACT',
] as const;
export type WarlockInvocationId = (typeof WARLOCK_INVOCATION_IDS)[number];

export const WARLOCK_MAX_SIMULTANEOUS_INVOCATIONS = 4 as const;

/**
 * Computes active Warlock invocation slot capacity from current maximum Patron Favor.
 * Breaking pact clauses can reduce max Favor down to 0-1, yielding 0 active slots.
 * Hard cap is strictly 4 simultaneous invocations (always less than the 8-item catalog).
 */
export function getWarlockMaxActiveInvocationSlots(maxFavor: number): 0 | 1 | 2 | 3 | 4 {
  if (maxFavor <= 1) {
    return 0;
  }
  if (maxFavor <= 3) {
    return 1;
  }
  if (maxFavor <= 5) {
    return 2;
  }
  if (maxFavor <= 7) {
    return 3;
  }
  return 4;
}

export function adjustWarlockPatronFavor(
  actor: ActorState,
  event: 'COMMUNION_RITUAL' | 'CLAUSE_FULFILLED' | 'CLAUSE_BREACHED' | 'HEXED_FOE_SLAIN',
): ActorState {
  if (actor.classId !== 'WARLOCK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warlock');
  }
  if (event === 'HEXED_FOE_SLAIN') {
    const hexUses = actor.activeClassStates.combatTechniqueUses.warlock_hex_favor_gain ?? 0;
    if (hexUses >= 2) {
      return actor;
    }
    return {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        combatTechniqueUses: {
          ...actor.activeClassStates.combatTechniqueUses,
          warlock_hex_favor_gain: hexUses + 1,
        },
      },
      classResources: {
        ...actor.classResources,
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current + 1,
        ),
      },
    };
  }

  const delta = event === 'CLAUSE_BREACHED' ? -2 : event === 'CLAUSE_FULFILLED' ? 2 : 1;
  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + delta,
      ),
    },
  };
}

export function spendWarlockPatronFavor(
  actor: ActorState,
  mode: 'SPELL_IMPOSITION' | 'PACT_EXACTION' | 'OMEN_SHIELD' | 'APEX_OVERRIDE',
): {
  readonly actor: ActorState;
  readonly favorSpent: number;
  readonly manaRestored: number;
  readonly tempHpGranted: number;
  readonly bonusSpellDc: number;
  readonly bonusDamageDiceCount: number;
} {
  if (actor.classId !== 'WARLOCK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warlock');
  }
  const chaMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.CHA));

  if (mode === 'PACT_EXACTION') {
    if (actor.level < 2) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.warlock.exaction_locked');
    }
    const maxUses = actor.level >= 18 ? 2 : 1;
    const uses = actor.activeClassStates.combatTechniqueUses.WARLOCK_PACT_EXACTION ?? 0;
    if (uses >= maxUses) {
      throw new CommandRejectedError(
        'COMBAT_STATE_CONFLICT',
        'error.warlock.exaction_combat_limit_reached',
      );
    }
    if (actor.classResources.secondary.current < 2) {
      throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FAVOR');
    }
    const manaGain = actor.level * 2 + chaMod;
    return {
      actor: {
        ...actor,
        activeClassStates: {
          ...actor.activeClassStates,
          combatTechniqueUses: {
            ...actor.activeClassStates.combatTechniqueUses,
            WARLOCK_PACT_EXACTION: uses + 1,
          },
        },
        classResources: {
          primary: clampPoolToAvailable(
            actor.classResources.primary,
            actor.classResources.primary.current + manaGain,
          ),
          secondary: clampPoolToAvailable(
            actor.classResources.secondary,
            actor.classResources.secondary.current - 2,
          ),
        },
      },
      favorSpent: 2,
      manaRestored: manaGain,
      tempHpGranted: 0,
      bonusSpellDc: 0,
      bonusDamageDiceCount: 0,
    };
  }

  if (mode === 'OMEN_SHIELD' && actor.level < 9) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.warlock.omen_shield_locked');
  }
  if (mode === 'APEX_OVERRIDE' && actor.level < 14) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.warlock.apex_override_locked');
  }

  const cost = mode === 'APEX_OVERRIDE' ? 2 : 1;
  if (actor.classResources.secondary.current < cost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:FAVOR');
  }

  const tempGrant = mode === 'SPELL_IMPOSITION' ? actor.level + chaMod : 0;
  return {
    actor: {
      ...actor,
      vitality:
        tempGrant > 0
          ? { ...actor.vitality, tempHp: Math.max(actor.vitality.tempHp, tempGrant) }
          : actor.vitality,
      classResources: {
        ...actor.classResources,
        secondary: clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - cost,
        ),
      },
    },
    favorSpent: cost,
    manaRestored: 0,
    tempHpGranted: tempGrant,
    bonusSpellDc: mode === 'SPELL_IMPOSITION' ? 1 : mode === 'APEX_OVERRIDE' ? 2 : 0,
    bonusDamageDiceCount: mode === 'APEX_OVERRIDE' ? 2 : 0,
  };
}

export function assignWarlockPactBoonAndInvocations(
  actor: ActorState,
  pactBoon: WarlockPactBoonId | null,
  invocations: readonly WarlockInvocationId[],
): ActorState {
  if (actor.classId !== 'WARLOCK') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_warlock');
  }
  if (pactBoon !== null && actor.level < 3) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.warlock.pact_boon_requires_level_3',
    );
  }
  const sheet = computeActorSheet(actor);
  const uniqueInv = [...new Set(invocations)];
  if (uniqueInv.length > sheet.progression.warlockMaxInvocations) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.warlock.invocation_slots_exceeded:${sheet.progression.warlockMaxInvocations}`,
    );
  }
  for (const inv of uniqueInv) {
    if (inv === 'INVOCATION_CHAINS_OF_THE_VOID' && actor.level < 7) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.warlock.inv_locked:${inv}`);
    }
    if (inv === 'INVOCATION_LIFEDRINKER_PACT' && actor.level < 11) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', `error.warlock.inv_locked:${inv}`);
    }
  }

  return {
    ...actor,
    subclassOrPactId: pactBoon,
    activeClassStates: {
      ...actor.activeClassStates,
      activePactBoon: pactBoon,
      unlockedWarlockInvocations: uniqueInv,
    },
  };
}

export interface PactBladeStrikeOutcome {
  readonly attacker: ActorState;
  readonly target: ActorState;
  readonly attackRoll: D20CheckResult;
  readonly totalDamage: number;
  readonly weaponReturnedToHand: boolean;
  readonly masteryTriggered: string | null;
}

export function resolveWarlockPactBladeStrike(
  rng: RngCursor,
  attacker: ActorState,
  target: ActorState,
  options?: { readonly targetIsCursedOrHexed?: boolean },
): PactBladeStrikeOutcome {
  if (
    attacker.classId !== 'WARLOCK' ||
    attacker.activeClassStates.activePactBoon !== 'PACT_BLADE'
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.warlock.requires_pact_blade_boon',
    );
  }
  const mainId = attacker.equipment.mainHand;
  const weapon =
    mainId !== null ? attacker.inventory.find((i) => i.instanceId === mainId) : undefined;
  if (
    weapon === undefined ||
    !(WARLOCK_SIMPLE_BLADED_WEAPONS as readonly string[]).includes(weapon.templateId)
  ) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.warlock.pact_blade_requires_simple_bladed_weapon',
    );
  }

  const posEval = evaluateWeaponAttackPositioning({
    weapon,
    attackerPosition: attacker.combatPosition,
    targetPosition: target.combatPosition,
  });
  if (!posEval.inRange) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_out_of_range');
  }

  const sheet = computeActorSheet(attacker);
  const targetSheet = computeActorSheet(target);
  const chaMod = sheet.abilityModifiers.CHA;
  const bladeTier = attacker.level >= 14 ? 3 : attacker.level >= 6 ? 2 : 1;

  const attackRoll = rollD20Check(rng, {
    category: 'ATTACK_ROLL',
    targetDcOrAc: targetSheet.armorClass,
    modifiers: [
      { sourceKey: 'pact_blade.cha', value: chaMod },
      { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
      ...(sheet.equipmentAttackAndDamageBonus !== 0
        ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
        : []),
    ],
  });

  const mastery = resolveWeaponMasteryEffect({
    weapon,
    attackOutcome: attackRoll.outcome,
    attackAbilityModifier: chaMod,
    proficiencyBonus: sheet.proficiencyBonus,
    targetActorId: target.id,
    attackerHasMasteredWeapon: true,
    attackerPosition: attacker.combatPosition,
    targetPosition: target.combatPosition,
  });

  if (!attackRoll.succeeded) {
    return {
      attacker,
      target,
      attackRoll,
      totalDamage: mastery.grazeDamageOnMiss,
      weaponReturnedToHand: bladeTier === 3 && attacker.combatPosition !== target.combatPosition,
      masteryTriggered: mastery.masteryTriggered,
    };
  }

  const baseSides = weapon.weaponDamageSides ?? 4;
  let dmg = rng.nextInt(1, baseSides) + chaMod + sheet.equipmentAttackAndDamageBonus;
  if (bladeTier === 2) {
    const bonusSides = options?.targetIsCursedOrHexed === true ? 8 : 6;
    dmg += rng.nextInt(1, bonusSides);
  } else if (bladeTier === 3) {
    dmg += rng.nextInt(1, 6) + rng.nextInt(1, 6) + Math.max(0, chaMod);
  }
  if (attackRoll.outcome === 'CRITICAL_SUCCESS') {
    dmg += rng.nextInt(1, baseSides);
  }

  const nextAttacker: ActorState =
    bladeTier === 3 && options?.targetIsCursedOrHexed === true
      ? {
          ...attacker,
          vitality: {
            ...attacker.vitality,
            tempHp: Math.max(attacker.vitality.tempHp, Math.max(1, chaMod)),
          },
        }
      : attacker;

  const nextTarget: ActorState = {
    ...target,
    activeClassStates: {
      ...target.activeClassStates,
      slowedPositionLock: bladeTier >= 2 ? true : target.activeClassStates.slowedPositionLock,
      sappedNextAttackDisadvantage:
        mastery.appliesSapDisadvantageToTarget ||
        target.activeClassStates.sappedNextAttackDisadvantage,
    },
  };

  return {
    attacker: nextAttacker,
    target: nextTarget,
    attackRoll,
    totalDamage: Math.max(1, dmg),
    weaponReturnedToHand: bladeTier === 3 && attacker.combatPosition !== target.combatPosition,
    masteryTriggered: mastery.masteryTriggered,
  };
}
