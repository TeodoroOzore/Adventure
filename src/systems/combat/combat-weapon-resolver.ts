import type { ActorState } from '../../core/contracts/actor-state.js';
import type { DamageType, InventoryItem } from '../../core/contracts/combat-and-items.js';
import type { CombatEncounterState } from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { upsertConditionList } from '../../rules/actor/actor-types.js';
import { resolveMartialStrikeRound } from '../../rules/classes/martial/martial-strike-round.js';
import { isMonkMartialWeapon } from '../../rules/classes/martial/monk/monk-mechanics.js';
import {
  consumeTemplateFromInventory,
  countTemplateInInventory,
} from '../../rules/classes/world-actions/class-world-action-types.js';
import { createAppliedCondition } from '../../rules/conditions/condition-catalog.js';
import { evaluateWeaponAttackPositioning } from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check, rollDicePool } from '../../rules/dice/d20-resolution.js';
import { isItemEnchantmentActive } from '../../rules/inventory/equipment-slots.js';
import type { CombatActionOutcome } from './combat-action-types.js';
import {
  hasAliveHostileInBand,
  isActorIncapacitated,
  isTargetProtectedByFrontline,
  updateParticipantInEncounter,
} from './combat-state.js';

export interface SingleWeaponStrikeResult {
  readonly target: ActorState;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly hit: boolean;
  readonly isCritical: boolean;
}

/**
 * Resolves a single deterministic weapon (or unarmed) strike using the attacker's actual
 * equipped weapon stats, proficiency, finesse/STR/DEX, and active enchantments.
 * Used for opportunity attacks (both player and hostile) and off-hand bonus strikes.
 */
export function resolveSingleWeaponStrike(
  rng: RngCursor,
  attacker: ActorState,
  target: ActorState,
  weapon: InventoryItem | undefined,
  options: {
    readonly causeKey: string;
    readonly sourceKey: string;
    readonly currentClockSeconds: number;
    readonly addAbilityModToDamage?: boolean;
    readonly advantageSources?: number;
    readonly disadvantageSources?: number;
  },
): SingleWeaponStrikeResult {
  const atkSheet = computeActorSheet(attacker);
  const tgtSheet = computeActorSheet(target);
  const props = weapon?.weaponProperties ?? [];
  const isRanged = props.includes('RANGED');
  const isFinesse = weapon?.isFinesseWeapon === true || props.includes('FINESSE');
  const isMonkWeapon =
    attacker.classId === 'MONK' && (weapon === undefined || isMonkMartialWeapon(weapon));

  const usesDex =
    isRanged ||
    ((isFinesse || isMonkWeapon) && atkSheet.abilityModifiers.DEX > atkSheet.abilityModifiers.STR);
  const abilityMod = usesDex ? atkSheet.abilityModifiers.DEX : atkSheet.abilityModifiers.STR;

  const enchantActive =
    weapon !== undefined &&
    weapon.enchantmentBonuses !== undefined &&
    weapon.enchantmentBonuses !== null &&
    isItemEnchantmentActive(weapon, attacker.attunedItemIds);
  const enchantBonus = enchantActive ? (weapon.enchantmentBonuses?.attackAndDamageBonus ?? 0) : 0;

  const atkRoll = rollD20Check(rng, {
    category: 'ATTACK_ROLL',
    modifiers: [
      { sourceKey: options.sourceKey, value: atkSheet.proficiencyBonus + abilityMod },
      ...(enchantBonus !== 0 ? [{ sourceKey: 'item.enchantment', value: enchantBonus }] : []),
    ],
    advantageSources: options.advantageSources ?? 0,
    disadvantageSources: options.disadvantageSources ?? 0,
    targetDcOrAc: tgtSheet.armorClass,
  });

  const checkResults: D20CheckResult[] = [atkRoll];
  if (atkRoll.outcome === 'FAILURE' || atkRoll.outcome === 'CRITICAL_FAILURE') {
    return {
      target,
      checkResults,
      damageDealt: 0,
      hit: false,
      isCritical: false,
    };
  }

  const isCrit = atkRoll.outcome === 'CRITICAL_SUCCESS';
  const baseSides = weapon?.weaponDamageSides ?? 4;
  const baseCount = Math.max(1, weapon?.weaponDamageCount ?? 1);
  const diceCount = isCrit ? baseCount * 2 : baseCount;
  const dice = rollDicePool(rng, { sides: baseSides, count: diceCount });

  const addMod = options.addAbilityModToDamage !== false;
  const damageBonus = (addMod ? abilityMod : Math.min(0, abilityMod)) + enchantBonus;
  const rawDamage = Math.max(1, dice.total + damageBonus);
  const damageType: DamageType = weapon?.weaponDamageType ?? 'BLUDGEONING';

  const dmgRes = applyDamageToActor(target, rawDamage, {
    damageType,
    isCriticalHit: isCrit,
    causeKey: options.causeKey,
    currentClockSeconds: options.currentClockSeconds,
    rng,
  });
  if (dmgRes.concentrationCheckResult !== null && dmgRes.concentrationCheckResult !== undefined) {
    checkResults.push(dmgRes.concentrationCheckResult);
  }

  return {
    target: dmgRes.actor,
    checkResults,
    damageDealt: dmgRes.effectiveDamage,
    hit: true,
    isCritical: isCrit,
  };
}

export function resolveCombatWeaponAttack(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  attackerId: string,
  targetId: string,
  currentClockSeconds: number,
  options?: {
    readonly offHandBonusStrike?: boolean;
    readonly useRecklessAssault?: boolean;
    readonly usePrecisionLunge?: boolean;
    readonly useMenacingBlow?: boolean;
    readonly useSunderingStrike?: boolean;
    readonly useCunningStrike?:
      | 'ARTERIAL_BLEED'
      | 'SWEEP_PRONE'
      | 'ELUSIVE_WITHDRAW'
      | 'BLINDING_DUST'
      | 'CONCUSSIVE_DAZE';
  },
): CombatActionOutcome {
  const attacker = actors[attackerId];
  const target = actors[targetId];
  const pAttacker = encounter.participants[attackerId];
  const pTarget = encounter.participants[targetId];
  if (
    attacker === undefined ||
    target === undefined ||
    pAttacker === undefined ||
    pTarget === undefined
  ) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${attackerId}`);
  }
  if (isActorIncapacitated(attacker)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }
  if (target.vitality.lifeState !== 'ALIVE') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_not_alive');
  }

  const hostileInMelee = hasAliveHostileInBand(encounter, actors, pAttacker.side, 'MELEE');

  // Off-hand bonus strike consumes ONLY Bonus Action and uses the off-hand weapon
  if (options?.offHandBonusStrike === true) {
    if (pAttacker.turnEconomy.bonusActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
    }
    const offHandWeapon =
      attacker.equipment.offHand !== null
        ? attacker.inventory.find((i) => i.instanceId === attacker.equipment.offHand)
        : undefined;
    if (offHandWeapon === undefined || offHandWeapon.category !== 'WEAPON') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.no_offhand_weapon');
    }

    const offProps = offHandWeapon.weaponProperties ?? [];
    const offRangedOrReach =
      offProps.includes('RANGED') || offProps.includes('THROWN') || offProps.includes('REACH');
    if (
      !offRangedOrReach &&
      isTargetProtectedByFrontline(encounter, actors, pAttacker.side, target.combatPosition)
    ) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.combat.blocked_by_frontline',
      );
    }

    const posEval = evaluateWeaponAttackPositioning({
      weapon: offHandWeapon,
      attackerPosition: attacker.combatPosition,
      targetPosition: target.combatPosition,
      hasHostileInMeleeWithAttacker: attacker.combatPosition === 'MELEE' && hostileInMelee,
    });
    if (!posEval.inRange) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_out_of_range');
    }

    let offHandAttacker = attacker;
    if (offProps.includes('RANGED')) {
      if (countTemplateInInventory(attacker.inventory, 'AMMUNITION_PACK') < 1) {
        throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.combat.out_of_ammunition');
      }
      offHandAttacker = {
        ...attacker,
        inventory: consumeTemplateFromInventory(attacker.inventory, 'AMMUNITION_PACK', 1),
      };
    }

    const strikeRes = resolveSingleWeaponStrike(rng, offHandAttacker, target, offHandWeapon, {
      causeKey: `combat.offhand:${attacker.id}`,
      sourceKey: 'combat.offhand_attack',
      currentClockSeconds,
      addAbilityModToDamage: false,
      advantageSources: pAttacker.turnEconomy.isHidden ? 1 : 0,
      disadvantageSources:
        (posEval.incursMeleeDisadvantage ? 1 : 0) + (pTarget.turnEconomy.isDodging ? 1 : 0),
    });

    let nextEncounter = updateParticipantInEncounter(encounter, attackerId, (p) => ({
      ...p,
      turnEconomy: {
        ...p.turnEconomy,
        bonusActionUsed: true,
        isHidden: false,
      },
    }));
    if (pAttacker.side === 'PLAYER_PARTY') {
      nextEncounter = {
        ...nextEncounter,
        totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + strikeRes.damageDealt,
      };
    }

    return {
      encounter: nextEncounter,
      updatedActors: {
        ...(offHandAttacker !== attacker ? { [attackerId]: offHandAttacker } : {}),
        [targetId]: strikeRes.target,
      },
      checkResults: strikeRes.checkResults,
      damageDealt: strikeRes.damageDealt,
      healingDone: 0,
      detailKey: 'combat.action.offhand_attack',
    };
  }

  if (pAttacker.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }

  // Frontline guard rule: melee-only weapons cannot bypass living frontline defenders in MELEE
  const mainWeapon =
    attacker.equipment.mainHand !== null
      ? attacker.inventory.find((i) => i.instanceId === attacker.equipment.mainHand)
      : undefined;
  const wProps = mainWeapon?.weaponProperties ?? [];
  const isRangedOrReachWeapon =
    wProps.includes('RANGED') || wProps.includes('THROWN') || wProps.includes('REACH');
  if (
    !isRangedOrReachWeapon &&
    isTargetProtectedByFrontline(encounter, actors, pAttacker.side, target.combatPosition)
  ) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.blocked_by_frontline');
  }

  const targetSheet = computeActorSheet(target);
  const hasAllyInMeleeWithTarget = Object.values(encounter.participants).some((other) => {
    if (other.actorId === attackerId || other.side !== pAttacker.side) {
      return false;
    }
    const otherActor = actors[other.actorId];
    return (
      otherActor !== undefined &&
      otherActor.vitality.lifeState === 'ALIVE' &&
      otherActor.combatPosition === target.combatPosition
    );
  });
  const maneuverChoice: 'WARRIOR_MENACING_BLOW' | 'WARRIOR_SUNDERING_STRIKE' | undefined =
    options?.useMenacingBlow === true
      ? 'WARRIOR_MENACING_BLOW'
      : options?.useSunderingStrike === true
        ? 'WARRIOR_SUNDERING_STRIKE'
        : undefined;

  const requiresAmmunition = wProps.includes('RANGED');
  if (requiresAmmunition && countTemplateInInventory(attacker.inventory, 'AMMUNITION_PACK') < 1) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.combat.out_of_ammunition');
  }

  // If actor is hidden or has prepared opening advantage, grant advantage against this target via vexAdvantageTargetId
  const hasOpeningAdvantage =
    pAttacker.turnEconomy.isHidden ||
    attacker.activeClassStates.warriorFirstAttackAdvantage ||
    attacker.activeClassStates.prepFirstAttackAdvantage;
  const sharpenDamageBonus = attacker.activeClassStates.warriorSharpenDamageBonus;
  let remainingPrepFirstHitDice = attacker.activeClassStates.prepFirstHitBonusDice;

  const preparedAttacker: ActorState = hasOpeningAdvantage
    ? {
        ...attacker,
        activeClassStates: {
          ...attacker.activeClassStates,
          vexAdvantageTargetId: target.id,
          warriorFirstAttackAdvantage: false,
          prepFirstAttackAdvantage: false,
        },
      }
    : attacker;

  const roundRes = resolveMartialStrikeRound(rng, preparedAttacker, {
    targetActorId: target.id,
    targetArmorClass: targetSheet.armorClass,
    targetPosition: target.combatPosition,
    targetConditions: target.conditions.map((c) => c.conditionId),
    targetIsSapped: pTarget.turnEconomy.isDodging,
    targetCannotBeTargetedWithAdvantage: targetSheet.cannotBeTargetedWithAdvantage,
    combatRound: encounter.roundNumber,
    hasAllyInMeleeWithTarget,
    hasHostileInMeleeWithAttacker: attacker.combatPosition === 'MELEE' && hostileInMelee,
    ...(options?.useRecklessAssault !== undefined
      ? { useBarbarianReckless: options.useRecklessAssault }
      : {}),
    ...(options?.usePrecisionLunge !== undefined
      ? { usePrecisionLunge: options.usePrecisionLunge }
      : {}),
    ...(maneuverChoice !== undefined ? { useMenacingOrSunderingManeuver: maneuverChoice } : {}),
    ...(options?.useCunningStrike !== undefined
      ? { rogueCunningStrike: options.useCunningStrike }
      : {}),
  });

  let finalAttacker = roundRes.attacker;
  if (requiresAmmunition) {
    const ammoUsed = Math.max(1, roundRes.strikes.length);
    finalAttacker = {
      ...finalAttacker,
      inventory: consumeTemplateFromInventory(finalAttacker.inventory, 'AMMUNITION_PACK', ammoUsed),
    };
  }

  let workingTarget: ActorState = {
    ...target,
    combatPosition: roundRes.nextTargetPosition,
  };

  let totalDamageDealt = 0;
  const checkResults: D20CheckResult[] = [];
  const updatedActorsMap: Record<string, ActorState> = {};

  for (const strike of roundRes.strikes) {
    checkResults.push(strike.attackRoll);
    let effectiveStrikeDamage = strike.damageDealt;
    if (effectiveStrikeDamage > 0 && strike.attackRoll.succeeded) {
      if (sharpenDamageBonus > 0) {
        effectiveStrikeDamage += sharpenDamageBonus;
      }
      if (remainingPrepFirstHitDice > 0) {
        const prepBonusRoll = rollDicePool(rng, { sides: 6, count: remainingPrepFirstHitDice });
        effectiveStrikeDamage += prepBonusRoll.total;
        remainingPrepFirstHitDice = 0;
      }
    }
    if (effectiveStrikeDamage > 0 && workingTarget.vitality.lifeState !== 'DEAD') {
      const dmgRes = applyDamageToActor(workingTarget, effectiveStrikeDamage, {
        damageType: strike.damageType,
        isCriticalHit: strike.isCriticalHit,
        causeKey: `combat.weapon:${attacker.id}`,
        currentClockSeconds,
        rng,
      });
      workingTarget = dmgRes.actor;
      totalDamageDealt += dmgRes.effectiveDamage;
      if (
        dmgRes.concentrationCheckResult !== null &&
        dmgRes.concentrationCheckResult !== undefined
      ) {
        checkResults.push(dmgRes.concentrationCheckResult);
      }
    }

    if (strike.masteryTriggered === 'CLEAVE' && mainWeapon !== undefined) {
      const cleavePeer = Object.values(encounter.participants).find((other) => {
        if (other.side === pAttacker.side || other.actorId === targetId) {
          return false;
        }
        const peerActor = updatedActorsMap[other.actorId] ?? actors[other.actorId];
        return (
          peerActor !== undefined &&
          peerActor.vitality.lifeState === 'ALIVE' &&
          peerActor.combatPosition === 'MELEE'
        );
      });
      if (cleavePeer !== undefined) {
        const peerActor = updatedActorsMap[cleavePeer.actorId] ?? actors[cleavePeer.actorId];
        if (
          peerActor !== undefined &&
          mainWeapon.weaponDamageSides !== undefined &&
          mainWeapon.weaponDamageSides !== null
        ) {
          const cleavePool = rollDicePool(rng, {
            sides: mainWeapon.weaponDamageSides,
            count: Math.max(1, mainWeapon.weaponDamageCount ?? 1),
          });
          const cleaveDmg = applyDamageToActor(peerActor, cleavePool.total, {
            damageType: strike.damageType,
            causeKey: `combat.cleave:${attacker.id}`,
            currentClockSeconds,
            rng,
          });
          updatedActorsMap[peerActor.id] = cleaveDmg.actor;
          totalDamageDealt += cleaveDmg.effectiveDamage;
        }
      }
    } else if (strike.masteryTriggered === 'SLOW') {
      workingTarget = {
        ...workingTarget,
        activeClassStates: {
          ...workingTarget.activeClassStates,
          slowedPositionLock: true,
        },
      };
    } else if (
      strike.masteryTriggered === 'TOPPLE' &&
      workingTarget.vitality.lifeState === 'ALIVE'
    ) {
      const tSheet = computeActorSheet(workingTarget);
      const aSheet = computeActorSheet(roundRes.attacker);
      const dc =
        8 +
        aSheet.proficiencyBonus +
        Math.max(aSheet.abilityModifiers.STR, aSheet.abilityModifiers.DEX);
      const saveRoll = rollD20Check(rng, {
        category: 'SAVING_THROW',
        modifiers: [{ sourceKey: 'sheet.save.con', value: tSheet.savingThrowModifiers.CON }],
        targetDcOrAc: dc,
      });
      checkResults.push(saveRoll);
      if (saveRoll.outcome === 'FAILURE' || saveRoll.outcome === 'CRITICAL_FAILURE') {
        workingTarget = {
          ...workingTarget,
          conditions: upsertConditionList(
            workingTarget.conditions,
            createAppliedCondition({
              conditionId: 'PRONE',
              severity: 1,
              sourceKey: 'mastery.topple',
              saveDc: dc,
            }),
          ),
        };
      }
    }
  }

  if (
    roundRes.cunningStrikeApplied === 'BLINDING_DUST' &&
    workingTarget.vitality.lifeState === 'ALIVE'
  ) {
    const tSheet = computeActorSheet(workingTarget);
    const aSheet = computeActorSheet(roundRes.attacker);
    const blindDc = 8 + aSheet.proficiencyBonus + aSheet.abilityModifiers.DEX;
    const blindSave = rollD20Check(rng, {
      category: 'SAVING_THROW',
      modifiers: [{ sourceKey: 'sheet.save.con', value: tSheet.savingThrowModifiers.CON }],
      targetDcOrAc: blindDc,
    });
    checkResults.push(blindSave);
    if (blindSave.outcome === 'FAILURE' || blindSave.outcome === 'CRITICAL_FAILURE') {
      workingTarget = {
        ...workingTarget,
        conditions: upsertConditionList(
          workingTarget.conditions,
          createAppliedCondition({
            conditionId: 'BLINDED',
            severity: 1,
            sourceKey: 'rogue.blinding_dust',
            saveDc: blindDc,
          }),
        ),
      };
    }
  }

  let nextEncounter = updateParticipantInEncounter(encounter, attackerId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: true,
      isHidden: false,
    },
  }));

  if (pAttacker.side === 'PLAYER_PARTY') {
    nextEncounter = {
      ...nextEncounter,
      totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + totalDamageDealt,
    };
  }

  if (remainingPrepFirstHitDice !== finalAttacker.activeClassStates.prepFirstHitBonusDice) {
    finalAttacker = {
      ...finalAttacker,
      activeClassStates: {
        ...finalAttacker.activeClassStates,
        prepFirstHitBonusDice: remainingPrepFirstHitDice,
      },
    };
  }
  updatedActorsMap[attackerId] = finalAttacker;
  updatedActorsMap[targetId] = workingTarget;

  return {
    encounter: nextEncounter,
    updatedActors: updatedActorsMap,
    checkResults,
    damageDealt: totalDamageDealt,
    healingDone: 0,
    detailKey: 'combat.action.weapon_attack',
  };
}
