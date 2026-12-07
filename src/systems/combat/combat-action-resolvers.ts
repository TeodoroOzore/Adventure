import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatActionCategory,
  CombatActionCategoryOverride,
  CombatEncounterState,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { removeConditionById, upsertConditionList } from '../../rules/actor/actor-types.js';
import { healActor } from '../../rules/actor/actor-vitality-and-saves.js';
import {
  HYBRID_TECHNIQUE_CATALOG,
  executeHybridTechnique,
} from '../../rules/classes/hybrid/hybrid-technique-runner.js';
import type { ExecuteHybridTechniqueInput } from '../../rules/classes/hybrid/hybrid-technique-types.js';
import { resolveMartialStrikeRound } from '../../rules/classes/martial/martial-strike-round.js';
import {
  CLASS_TECHNIQUE_CATALOG,
  executeMartialTechnique,
} from '../../rules/classes/martial/martial-technique-runner.js';
import type { ExecuteMartialTechniqueInput } from '../../rules/classes/martial/martial-technique-types.js';
import {
  MYSTIC_TECHNIQUE_CATALOG,
  executeMysticTechnique,
} from '../../rules/classes/mystic/mystic-technique-runner.js';
import type { ExecuteMysticTechniqueInput } from '../../rules/classes/mystic/mystic-technique-types.js';
import { createAppliedCondition } from '../../rules/conditions/condition-catalog.js';
import { getCombatBandDistance } from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check, rollDicePool } from '../../rules/dice/d20-resolution.js';
import type { CastSpellOptions } from '../../rules/spells/spell-casting-validation.js';
import { resolveActorSpellCast } from '../../rules/spells/spell-casting.js';
import {
  hasAliveHostileInBand,
  isActorIncapacitated,
  isTargetProtectedByFrontline,
  updateParticipantInEncounter,
} from './combat-state.js';

export type CombatMovementSource = 'FREE' | 'MAIN_ACTION_DASH' | 'BONUS_ACTION_FEATURE';
export type CombatUtilityActionKind = 'DODGE' | 'DISENGAGE' | 'HIDE';

export interface CombatActionOutcome {
  readonly encounter: CombatEncounterState;
  readonly updatedActors: Readonly<Record<string, ActorState>>;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly healingDone: number;
  readonly detailKey: string;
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
  if (pAttacker.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }
  if (target.vitality.lifeState !== 'ALIVE') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_not_alive');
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
  const hostileInMelee = hasAliveHostileInBand(encounter, actors, pAttacker.side, 'MELEE');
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

  // If actor is hidden, grant advantage against this target via vexAdvantageTargetId
  const preparedAttacker: ActorState = pAttacker.turnEconomy.isHidden
    ? {
        ...attacker,
        activeClassStates: {
          ...attacker.activeClassStates,
          vexAdvantageTargetId: target.id,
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
    ...(options?.usePrecisionLunge !== undefined
      ? { usePrecisionLunge: options.usePrecisionLunge }
      : {}),
    ...(maneuverChoice !== undefined ? { useMenacingOrSunderingManeuver: maneuverChoice } : {}),
    ...(options?.useCunningStrike !== undefined
      ? { rogueCunningStrike: options.useCunningStrike }
      : {}),
  });

  let workingTarget: ActorState = {
    ...target,
    combatPosition: roundRes.nextTargetPosition,
  };

  let totalDamageDealt = 0;
  const checkResults: D20CheckResult[] = [];

  const updatedActorsMap: Record<string, ActorState> = {};

  for (const strike of roundRes.strikes) {
    checkResults.push(strike.attackRoll);
    if (strike.damageDealt > 0 && workingTarget.vitality.lifeState !== 'DEAD') {
      const dmgRes = applyDamageToActor(workingTarget, strike.damageDealt, {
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
      // Secondary cleave strike against another alive hostile in MELEE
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
      bonusActionUsed: options?.offHandBonusStrike === true ? true : p.turnEconomy.bonusActionUsed,
      isHidden: false,
    },
  }));

  if (pAttacker.side === 'PLAYER_PARTY') {
    nextEncounter = {
      ...nextEncounter,
      totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + totalDamageDealt,
    };
  }

  updatedActorsMap[attackerId] = roundRes.attacker;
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

export function resolveCombatSpellCast(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  casterId: string,
  spellId: string,
  targetId: string | null,
  currentClockSeconds: number,
  options?: CastSpellOptions,
): CombatActionOutcome {
  const caster = actors[casterId];
  const pCaster = encounter.participants[casterId];
  if (caster === undefined || pCaster === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${casterId}`);
  }
  if (isActorIncapacitated(caster)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }

  const castRes = resolveActorSpellCast(caster, spellId, {
    ...options,
    inCombat: true,
  });

  if (castRes.effectiveCastingTime === 'ACTION' && pCaster.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }
  if (castRes.effectiveCastingTime === 'BONUS_ACTION' && pCaster.turnEconomy.bonusActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
  }
  if (castRes.effectiveCastingTime === 'REACTION' && pCaster.turnEconomy.reactionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.reaction_used');
  }

  let workingCaster = castRes.actor;
  if (options?.repositionToBand !== undefined) {
    workingCaster = {
      ...workingCaster,
      combatPosition: options.repositionToBand,
      activeClassStates: {
        ...workingCaster.activeClassStates,
        slowedPositionLock: false,
      },
    };
  }

  const updatedActors: Record<string, ActorState> = { [casterId]: workingCaster };
  const checkResults: D20CheckResult[] = [];
  let totalDamageDealt = 0;
  let totalHealingDone = 0;

  const casterSheet = computeActorSheet(workingCaster);
  const resolvedTargetId = targetId ?? casterId;
  const target = updatedActors[resolvedTargetId] ?? actors[resolvedTargetId];

  if (
    target !== undefined &&
    castRes.effectiveDiceCount > 0 &&
    castRes.effectiveDieSides !== null
  ) {
    const dicePool = rollDicePool(rng, {
      sides: castRes.effectiveDieSides,
      count: castRes.effectiveDiceCount,
    });
    const rolledBase =
      castRes.overchannelMaximized || castRes.healingMaximized
        ? castRes.effectiveDiceCount * castRes.effectiveDieSides
        : dicePool.total;
    const rawValue = Math.max(0, rolledBase + castRes.effectiveFlatBonus);

    if (castRes.spell.healsHp) {
      if (rawValue > 0 && target.vitality.lifeState !== 'DEAD') {
        const healed = healActor(target, rawValue);
        updatedActors[target.id] = healed;
        totalHealingDone = rawValue;
      }
    } else if (target.vitality.lifeState === 'ALIVE' && target.id !== casterId) {
      const isAreaSpell =
        castRes.spell.areaPattern !== 'SINGLE' && castRes.spell.areaPattern !== 'REPOSITION';
      const affectedTargets: ActorState[] = isAreaSpell
        ? Object.values(encounter.participants)
            .filter((p) => {
              if (p.side === pCaster.side) {
                return false;
              }
              const cand = updatedActors[p.actorId] ?? actors[p.actorId];
              if (cand === undefined || cand.vitality.lifeState !== 'ALIVE') {
                return false;
              }
              return (
                castRes.spell.rangeMode === 'ALL_BANDS' ||
                cand.combatPosition === target.combatPosition
              );
            })
            .map((p) => updatedActors[p.actorId] ?? actors[p.actorId])
            .filter((a): a is ActorState => a !== undefined)
        : [target];

      for (const curTarget of affectedTargets) {
        const targetSheet = computeActorSheet(curTarget);
        const pTarget = encounter.participants[curTarget.id];
        let finalRawDamage = rawValue;
        let hitConfirmed = true;
        let isCrit = false;

        if (castRes.spell.resolutionMode === 'SPELL_ATTACK') {
          const rangedInMelee =
            (castRes.spell.rangeMode === 'SHORT_NEAR' || castRes.spell.rangeMode === 'LONG_FAR') &&
            workingCaster.combatPosition === 'MELEE' &&
            hasAliveHostileInBand(encounter, actors, pCaster.side, 'MELEE');

          const atkRoll = rollD20Check(rng, {
            category: 'ATTACK_ROLL',
            modifiers: [
              { sourceKey: 'sheet.spell_attack', value: casterSheet.spellAttackBonus ?? 0 },
            ],
            advantageSources:
              (castRes.grantsSpellAttackAdvantage ? 1 : 0) + (pCaster.turnEconomy.isHidden ? 1 : 0),
            disadvantageSources:
              (rangedInMelee ? 1 : 0) + (pTarget?.turnEconomy.isDodging === true ? 1 : 0),
            targetDcOrAc: targetSheet.armorClass,
          });
          checkResults.push(atkRoll);
          if (atkRoll.outcome === 'FAILURE' || atkRoll.outcome === 'CRITICAL_FAILURE') {
            hitConfirmed = false;
          } else if (atkRoll.outcome === 'CRITICAL_SUCCESS') {
            isCrit = true;
            const extraCrit = rollDicePool(rng, {
              sides: castRes.effectiveDieSides,
              count: castRes.effectiveDiceCount,
            });
            finalRawDamage += extraCrit.total;
          }
        } else if (
          castRes.spell.resolutionMode === 'SAVING_THROW' &&
          castRes.spell.savingThrowAbility !== null
        ) {
          const saveAbility = castRes.spell.savingThrowAbility;
          const dc = (casterSheet.spellSaveDc ?? 10) + castRes.totalBonusSpellDc;
          const saveRoll = rollD20Check(rng, {
            category: 'SAVING_THROW',
            modifiers: [
              {
                sourceKey: `sheet.save.${saveAbility.toLowerCase()}`,
                value: targetSheet.savingThrowModifiers[saveAbility],
              },
            ],
            disadvantageSources: castRes.imposesHeightenedSaveDisadvantage ? 1 : 0,
            targetDcOrAc: dc,
          });
          checkResults.push(saveRoll);
          const succeeded =
            saveRoll.outcome === 'SUCCESS' || saveRoll.outcome === 'CRITICAL_SUCCESS';
          if (succeeded) {
            if (saveAbility === 'DEX' && targetSheet.progression.hasEvasion) {
              finalRawDamage = 0;
              hitConfirmed = false;
            } else {
              finalRawDamage = Math.floor(finalRawDamage / 2);
            }
          } else if (saveAbility === 'DEX' && targetSheet.progression.hasEvasion) {
            finalRawDamage = Math.floor(finalRawDamage / 2);
          }
        }

        if (hitConfirmed && finalRawDamage > 0) {
          const dmgRes = applyDamageToActor(curTarget, finalRawDamage, {
            ...(castRes.effectiveDamageType !== null
              ? { damageType: castRes.effectiveDamageType }
              : {}),
            isCriticalHit: isCrit,
            causeKey: `combat.spell:${spellId}`,
            currentClockSeconds,
            rng,
          });
          let nextTarget = dmgRes.actor;
          totalDamageDealt += dmgRes.effectiveDamage;
          if (
            dmgRes.concentrationCheckResult !== null &&
            dmgRes.concentrationCheckResult !== undefined
          ) {
            checkResults.push(dmgRes.concentrationCheckResult);
          }
          if (
            castRes.effectiveInflictsConditionId !== null &&
            nextTarget.vitality.lifeState === 'ALIVE'
          ) {
            nextTarget = {
              ...nextTarget,
              conditions: upsertConditionList(
                nextTarget.conditions,
                createAppliedCondition({
                  conditionId: castRes.effectiveInflictsConditionId,
                  severity: 1,
                  sourceKey: `spell:${spellId}`,
                  saveDc: (casterSheet.spellSaveDc ?? 12) + castRes.totalBonusSpellDc,
                }),
              ),
            };
          }
          updatedActors[curTarget.id] = nextTarget;
        }
      }
    }
  }

  let nextEncounter = updateParticipantInEncounter(encounter, casterId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed:
        castRes.effectiveCastingTime === 'ACTION' ? true : p.turnEconomy.mainActionUsed,
      bonusActionUsed:
        castRes.effectiveCastingTime === 'BONUS_ACTION' ? true : p.turnEconomy.bonusActionUsed,
      reactionUsed: castRes.effectiveCastingTime === 'REACTION' ? true : p.turnEconomy.reactionUsed,
      isHidden: !castRes.spell.healsHp && totalDamageDealt > 0 ? false : p.turnEconomy.isHidden,
    },
  }));

  if (pCaster.side === 'PLAYER_PARTY') {
    nextEncounter = {
      ...nextEncounter,
      totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + totalDamageDealt,
    };
  }

  return {
    encounter: nextEncounter,
    updatedActors,
    checkResults,
    damageDealt: totalDamageDealt,
    healingDone: totalHealingDone,
    detailKey: `combat.action.spell:${spellId}`,
  };
}

export function resolveCombatMoveBand(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  targetBand: CombatPosition,
  movementSource: CombatMovementSource,
  currentClockSeconds: number,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (actor.combatPosition === targetBand) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.already_in_band');
  }

  const dist = getCombatBandDistance(actor.combatPosition, targetBand);
  const nextEconomy = { ...pActor.turnEconomy };
  let workingActor = actor;

  if (movementSource === 'FREE') {
    if (dist > 1) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.combat.move_distance_exceeds_free',
      );
    }
    if (nextEconomy.freeMovementRemaining <= 0 || actor.activeClassStates.slowedPositionLock) {
      throw new CommandRejectedError(
        'ACTION_ECONOMY_EXHAUSTED',
        'error.combat.no_free_movement_available',
      );
    }
    nextEconomy.freeMovementRemaining -= 1;
  } else if (movementSource === 'MAIN_ACTION_DASH') {
    if (nextEconomy.mainActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
    }
    nextEconomy.mainActionUsed = true;
    workingActor = {
      ...workingActor,
      conditions: removeConditionById(workingActor.conditions, 'PRONE'),
      activeClassStates: {
        ...workingActor.activeClassStates,
        slowedPositionLock: false,
      },
    };
  } else {
    if (nextEconomy.bonusActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
    }
    const hasBonusMobility =
      actor.classId === 'ROGUE' || actor.classId === 'MONK' || actor.raceId === 'GOBLIN';
    if (!hasBonusMobility) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        'error.combat.no_bonus_mobility_feature',
      );
    }
    nextEconomy.bonusActionUsed = true;
    if (actor.raceId === 'GOBLIN' || actor.classId === 'ROGUE') {
      nextEconomy.hasDisengaged = true;
    }
  }

  const checkResults: D20CheckResult[] = [];
  let oppDamage = 0;

  // Leaving MELEE while an alive hostile is in MELEE without Disengage triggers an opportunity strike
  const leavingMelee = actor.combatPosition === 'MELEE' && targetBand !== 'MELEE';
  if (leavingMelee && !nextEconomy.hasDisengaged && actor.raceId !== 'GOBLIN') {
    const oppHostile = Object.values(encounter.participants).find((other) => {
      if (other.side === pActor.side || other.turnEconomy.reactionUsed) {
        return false;
      }
      const otherActor = actors[other.actorId];
      return (
        otherActor !== undefined &&
        otherActor.vitality.lifeState === 'ALIVE' &&
        otherActor.combatPosition === 'MELEE'
      );
    });

    if (oppHostile !== undefined) {
      const oppActor = actors[oppHostile.actorId];
      if (oppActor !== undefined) {
        const oppSheet = computeActorSheet(oppActor);
        const targetSheet = computeActorSheet(workingActor);
        const atkBonus =
          oppSheet.proficiencyBonus +
          Math.max(oppSheet.abilityModifiers.STR, oppSheet.abilityModifiers.DEX);
        const oppRoll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          modifiers: [{ sourceKey: 'combat.opportunity_attack', value: atkBonus }],
          disadvantageSources: nextEconomy.isDodging ? 1 : 0,
          targetDcOrAc: targetSheet.armorClass,
        });
        checkResults.push(oppRoll);
        if (oppRoll.outcome === 'SUCCESS' || oppRoll.outcome === 'CRITICAL_SUCCESS') {
          const dice = rollDicePool(rng, {
            sides: 6,
            count: oppRoll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1,
          });
          const rawDmg = Math.max(
            1,
            dice.total + Math.max(oppSheet.abilityModifiers.STR, oppSheet.abilityModifiers.DEX),
          );
          const dmgRes = applyDamageToActor(workingActor, rawDmg, {
            damageType: 'SLASHING',
            isCriticalHit: oppRoll.outcome === 'CRITICAL_SUCCESS',
            causeKey: `combat.opportunity:${oppActor.id}`,
            currentClockSeconds,
            rng,
          });
          workingActor = dmgRes.actor;
          oppDamage = dmgRes.effectiveDamage;
          if (
            dmgRes.concentrationCheckResult !== null &&
            dmgRes.concentrationCheckResult !== undefined
          ) {
            checkResults.push(dmgRes.concentrationCheckResult);
          }
        }
      }
    }
  }

  workingActor = {
    ...workingActor,
    combatPosition: targetBand,
  };

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: nextEconomy,
  }));
  if (pActor.side === 'PLAYER_PARTY' && oppDamage > 0) {
    nextEncounter = {
      ...nextEncounter,
      totalDamageTakenByPlayer: nextEncounter.totalDamageTakenByPlayer + oppDamage,
    };
  }

  return {
    encounter: nextEncounter,
    updatedActors: { [actorId]: workingActor },
    checkResults,
    damageDealt: 0,
    healingDone: 0,
    detailKey: `combat.action.move:${targetBand}`,
  };
}

export function resolveCombatUtilityAction(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  actionKind: CombatUtilityActionKind,
  useBonusAction = false,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }

  const canUseBonus =
    useBonusAction &&
    (actionKind === 'DISENGAGE' || actionKind === 'HIDE') &&
    (actor.classId === 'ROGUE' || actor.raceId === 'GOBLIN');

  if (canUseBonus) {
    if (pActor.turnEconomy.bonusActionUsed) {
      throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
    }
  } else if (pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }

  const checkResults: D20CheckResult[] = [];
  let nextHidden = pActor.turnEconomy.isHidden;

  if (actionKind === 'HIDE') {
    let highestPassivePerception = 10;
    for (const other of Object.values(encounter.participants)) {
      if (other.side === pActor.side) {
        continue;
      }
      const otherActor = actors[other.actorId];
      if (otherActor !== undefined && otherActor.vitality.lifeState === 'ALIVE') {
        const passive = 10 + computeActorSheet(otherActor).skillModifiers.PERCEPTION;
        if (passive > highestPassivePerception) {
          highestPassivePerception = passive;
        }
      }
    }
    const sheet = computeActorSheet(actor);
    const hideCheck = rollD20Check(rng, {
      category: 'SKILL_CHECK',
      modifiers: [{ sourceKey: 'sheet.skill.stealth', value: sheet.skillModifiers.STEALTH }],
      targetDcOrAc: highestPassivePerception,
    });
    checkResults.push(hideCheck);
    nextHidden = hideCheck.outcome === 'SUCCESS' || hideCheck.outcome === 'CRITICAL_SUCCESS';
  }

  const nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: canUseBonus ? p.turnEconomy.mainActionUsed : true,
      bonusActionUsed: canUseBonus ? true : p.turnEconomy.bonusActionUsed,
      isDodging: actionKind === 'DODGE' ? true : p.turnEconomy.isDodging,
      hasDisengaged: actionKind === 'DISENGAGE' ? true : p.turnEconomy.hasDisengaged,
      isHidden: nextHidden,
    },
  }));

  return {
    encounter: nextEncounter,
    updatedActors: {},
    checkResults,
    damageDealt: 0,
    healingDone: 0,
    detailKey: `combat.action.${actionKind.toLowerCase()}`,
  };
}

export function resolveCombatTacticalRetreat(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }

  const sheet = computeActorSheet(actor);
  const bestSkillMod = Math.max(
    sheet.skillModifiers.ATHLETICS,
    sheet.skillModifiers.ACROBATICS,
    sheet.skillModifiers.STEALTH,
  );

  const hostileInSameBand = hasAliveHostileInBand(
    encounter,
    actors,
    pActor.side,
    actor.combatPosition,
  );
  let dc = actor.combatPosition === 'FAR' ? 10 : actor.combatPosition === 'NEAR' ? 14 : 18;
  if (actor.activeClassStates.slowedPositionLock) {
    dc += 3;
  }
  if (actor.conditions.some((c) => c.conditionId === 'PRONE')) {
    dc += 2;
  }

  const hasAdvantage =
    (actor.combatPosition === 'FAR' && !hostileInSameBand) || pActor.turnEconomy.isHidden;
  const hasDisadvantage =
    actor.combatPosition === 'MELEE' && hostileInSameBand && !pActor.turnEconomy.hasDisengaged;

  const retreatCheck = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    modifiers: [{ sourceKey: 'combat.retreat_evasion', value: bestSkillMod }],
    advantageSources: hasAdvantage ? 1 : 0,
    disadvantageSources: hasDisadvantage ? 1 : 0,
    targetDcOrAc: dc,
  });

  const succeeded =
    retreatCheck.outcome === 'SUCCESS' || retreatCheck.outcome === 'CRITICAL_SUCCESS';

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: true,
      isHidden: retreatCheck.outcome === 'CRITICAL_FAILURE' ? false : p.turnEconomy.isHidden,
    },
  }));

  nextEncounter = {
    ...nextEncounter,
    retreatAttempts: nextEncounter.retreatAttempts + 1,
    status: succeeded ? 'RETREATED' : nextEncounter.status,
  };

  return {
    encounter: nextEncounter,
    updatedActors: {},
    checkResults: [retreatCheck],
    damageDealt: 0,
    healingDone: 0,
    detailKey: succeeded ? 'combat.retreat.succeeded' : 'combat.retreat.failed',
  };
}

function resolveOfficialTechniqueActionCategory(
  domain: 'MARTIAL' | 'MYSTIC' | 'HYBRID',
  payload: ExecuteMartialTechniqueInput | ExecuteMysticTechniqueInput | ExecuteHybridTechniqueInput,
  override?: CombatActionCategoryOverride,
): CombatActionCategory {
  let rawType: string;
  if (domain === 'MARTIAL') {
    const def = CLASS_TECHNIQUE_CATALOG[(payload as ExecuteMartialTechniqueInput).techniqueId];
    rawType = def.actionCost;
  } else if (domain === 'MYSTIC') {
    const def = MYSTIC_TECHNIQUE_CATALOG[(payload as ExecuteMysticTechniqueInput).techniqueId];
    rawType = def.actionType;
  } else {
    const def = HYBRID_TECHNIQUE_CATALOG[(payload as ExecuteHybridTechniqueInput).techniqueId];
    rawType = def.actionType;
  }

  let baseCategory: CombatActionCategory;
  if (rawType === 'ACTION') {
    baseCategory = 'MAIN_ACTION';
  } else if (rawType === 'BONUS_ACTION') {
    baseCategory = 'BONUS_ACTION';
  } else if (rawType === 'FREE' || rawType === 'FREE_TURN') {
    baseCategory = 'EXPLICIT_FREE';
  } else {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.combat.technique_not_executable_on_turn:${rawType}`,
    );
  }

  if (override !== undefined) {
    if (override.from !== baseCategory) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.combat.invalid_action_override:${override.reasonKey}`,
      );
    }
    return override.to;
  }
  return baseCategory;
}

export function resolveCombatClassTechnique(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  actorId: string,
  domain: 'MARTIAL' | 'MYSTIC' | 'HYBRID',
  payload: ExecuteMartialTechniqueInput | ExecuteMysticTechniqueInput | ExecuteHybridTechniqueInput,
  currentClockSeconds: number,
  actionCategoryOverride?: CombatActionCategoryOverride,
): CombatActionOutcome {
  const actor = actors[actorId];
  const pActor = encounter.participants[actorId];
  if (actor === undefined || pActor === undefined) {
    throw new CommandRejectedError('ACTOR_NOT_FOUND', `error.combat.actor_missing:${actorId}`);
  }
  if (isActorIncapacitated(actor)) {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.combat.actor_incapacitated');
  }

  const effectiveCategory = resolveOfficialTechniqueActionCategory(
    domain,
    payload,
    actionCategoryOverride,
  );
  if (effectiveCategory === 'MAIN_ACTION' && pActor.turnEconomy.mainActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.main_action_used');
  }
  if (effectiveCategory === 'BONUS_ACTION' && pActor.turnEconomy.bonusActionUsed) {
    throw new CommandRejectedError('ACTION_ECONOMY_EXHAUSTED', 'error.combat.bonus_action_used');
  }
  if (effectiveCategory === 'REACTION') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.reaction_only');
  }

  let updatedActor = actor;
  let updatedTarget: ActorState | null = null;
  let damageDealt = 0;
  let healingDone = 0;
  const checkResults: D20CheckResult[] = [];
  let detailKey = 'combat.action.technique';

  if (domain === 'MARTIAL') {
    const mPayload = payload as ExecuteMartialTechniqueInput;
    const res = executeMartialTechnique(rng, actor, {
      ...mPayload,
      inCombat: true,
      combatRound: encounter.roundNumber,
    });
    updatedActor = res.actor;
    healingDone = res.healedHp;
    if (res.checkOrSaveResult !== null) {
      checkResults.push(res.checkOrSaveResult);
    }
    if (res.counterDamageDealt > 0 && mPayload.targetActor !== undefined) {
      const target = actors[mPayload.targetActor.id] ?? mPayload.targetActor;
      const dmg = applyDamageToActor(target, res.counterDamageDealt, {
        damageType: 'SLASHING',
        causeKey: `combat.technique:${mPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${mPayload.techniqueId}`;
  } else if (domain === 'MYSTIC') {
    const myPayload = payload as ExecuteMysticTechniqueInput;
    const res = executeMysticTechnique(rng, actor, myPayload);
    updatedActor = res.actor;
    healingDone = res.healingDone;
    if (res.checkResult !== null) {
      checkResults.push(res.checkResult);
    }
    if (res.damageDealt > 0 && myPayload.targetActor !== undefined) {
      const target = actors[myPayload.targetActor.id] ?? myPayload.targetActor;
      const dmg = applyDamageToActor(target, res.damageDealt, {
        ...(res.damageType !== null ? { damageType: res.damageType } : {}),
        causeKey: `combat.technique:${myPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${myPayload.techniqueId}`;
  } else {
    const hPayload = payload as ExecuteHybridTechniqueInput;
    const res = executeHybridTechnique(rng, actor, {
      ...hPayload,
      inCombat: true,
    });
    updatedActor = res.actor;
    healingDone = res.healingDone;
    checkResults.push(...res.checkResults);
    if (res.damageDealt > 0 && hPayload.targetActor !== undefined) {
      const target = actors[hPayload.targetActor.id] ?? hPayload.targetActor;
      const dmg = applyDamageToActor(target, res.damageDealt, {
        ...(res.damageType !== null ? { damageType: res.damageType } : {}),
        causeKey: `combat.technique:${hPayload.techniqueId}`,
        currentClockSeconds,
        rng,
      });
      updatedTarget = dmg.actor;
      damageDealt = dmg.effectiveDamage;
    }
    detailKey = `combat.technique:${hPayload.techniqueId}`;
  }

  let nextEncounter = updateParticipantInEncounter(encounter, actorId, (p) => ({
    ...p,
    turnEconomy: {
      ...p.turnEconomy,
      mainActionUsed: effectiveCategory === 'MAIN_ACTION' ? true : p.turnEconomy.mainActionUsed,
      bonusActionUsed: effectiveCategory === 'BONUS_ACTION' ? true : p.turnEconomy.bonusActionUsed,
    },
  }));

  // Mark owned beast/summon participants as commanded this round so they never double-act
  const techId = 'techniqueId' in payload ? payload.techniqueId : '';
  if (
    techId === 'RANGER_COMPANION_COMMAND' ||
    techId === 'SUMMONER_COMMAND_COHORT' ||
    techId === 'SUMMONER_ENTITY_OVERDRIVE' ||
    techId === 'SUMMONER_GRAND_CONVERGENCE'
  ) {
    for (const participant of Object.values(nextEncounter.participants)) {
      if (
        participant.ownerActorId === actorId &&
        (participant.controlMode === 'BEAST_HYBRID' ||
          participant.controlMode === 'SUMMON_COMMANDED')
      ) {
        nextEncounter = updateParticipantInEncounter(nextEncounter, participant.actorId, (p) => ({
          ...p,
          commandedThisRound: true,
        }));
      }
    }
  }
  if (pActor.side === 'PLAYER_PARTY' && damageDealt > 0) {
    nextEncounter = {
      ...nextEncounter,
      totalDamageDealtByPlayer: nextEncounter.totalDamageDealtByPlayer + damageDealt,
    };
  }

  const updatedActors: Record<string, ActorState> = { [actorId]: updatedActor };
  if (updatedTarget !== null) {
    updatedActors[updatedTarget.id] = updatedTarget;
  }

  return {
    encounter: nextEncounter,
    updatedActors,
    checkResults,
    damageDealt,
    healingDone,
    detailKey,
  };
}
