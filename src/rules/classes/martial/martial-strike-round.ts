import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import type { RollModifier } from '../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import {
  evaluateWeaponAttackPositioning,
  getCombatBandDistance,
} from '../../damage-and-weapons/combat-positioning.js';
import { resolveWeaponMasteryEffect } from '../../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { evaluateD20Outcome, rollD20Check } from '../../dice/d20-resolution.js';
import { isItemEnchantmentActive } from '../../inventory/equipment-slots.js';
import { getClassDefinition } from '../class-registry.js';
import {
  type MartialHitTurnTracker,
  resolveConfirmedMartialHitDamage,
} from './martial-hit-damage.js';
import {
  type MartialStrikeRoundResult,
  type ResolveMartialStrikeRoundInput,
  type SingleStrikeResolution,
  prepareMartialAttackQueue,
} from './martial-strike-planning.js';
import { executeMartialTechnique } from './martial-technique-runner.js';
import { isMonkMartialWeapon } from './monk/monk-mechanics.js';

export type { MartialStrikeRoundResult, ResolveMartialStrikeRoundInput, SingleStrikeResolution };

export function resolveMartialStrikeRound(
  rng: RngCursor,
  attacker: ActorState,
  input: ResolveMartialStrikeRoundInput,
): MartialStrikeRoundResult {
  if (attacker.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${attacker.id}`);
  }

  const prepared = prepareMartialAttackQueue(rng, attacker, input);
  let workingAttacker = prepared.workingAttacker;
  const { attackQueue, precisionLungeBonus, monkMartialActive } = prepared;
  const classDef = getClassDefinition(workingAttacker.classId);

  const strikes: SingleStrikeResolution[] = [];
  let totalDamageDealt = 0;
  let currentTargetPosition = input.targetPosition;
  let masterstrokeUsed = false;
  const tracker: MartialHitTurnTracker = {
    sneakAttackUsedThisTurn: false,
    warriorHitAdrenalineGranted: false,
    warriorCritAdrenalineGranted: false,
    barbarianHitFuryGranted: false,
    cunningStrikeApplied: null,
    maneuverUsed: false,
  };

  for (let idx = 0; idx < attackQueue.length; idx += 1) {
    const planned = attackQueue[idx];
    if (planned === undefined) {
      continue;
    }

    const currentSheet = computeActorSheet(workingAttacker);
    const wpn = planned.weapon;
    const isUnarmed = planned.isUnarmedStrike || wpn === null;

    let inRange = false;
    let meleeRangedDisadv = false;
    if (isUnarmed) {
      const canProjectNear = workingAttacker.classId === 'MONK' && workingAttacker.level >= 11;
      inRange =
        currentTargetPosition === workingAttacker.combatPosition ||
        (workingAttacker.combatPosition === 'MELEE' && currentTargetPosition === 'MELEE') ||
        (canProjectNear &&
          getCombatBandDistance(workingAttacker.combatPosition, currentTargetPosition) <= 1);
    } else {
      const posEval = evaluateWeaponAttackPositioning({
        weapon: wpn,
        attackerPosition: workingAttacker.combatPosition,
        targetPosition: currentTargetPosition,
        ...(input.hasHostileInMeleeWithAttacker !== undefined
          ? { hasHostileInMeleeWithAttacker: input.hasHostileInMeleeWithAttacker }
          : {}),
      });
      inRange =
        posEval.inRange ||
        (idx === 0 &&
          precisionLungeBonus > 0 &&
          getCombatBandDistance(workingAttacker.combatPosition, currentTargetPosition) <= 1);
      meleeRangedDisadv = posEval.incursMeleeDisadvantage;
    }

    if (!inRange) {
      if (idx === 0) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          'error.combat.target_out_of_range',
        );
      }
      break;
    }

    const props = wpn?.weaponProperties ?? [];
    const isRanged = props.includes('RANGED');
    const usesDex =
      isRanged ||
      ((wpn?.isFinesseWeapon === true ||
        props.includes('FINESSE') ||
        (monkMartialActive && (isUnarmed || (wpn !== null && isMonkMartialWeapon(wpn))))) &&
        currentSheet.abilityModifiers.DEX > currentSheet.abilityModifiers.STR);

    const attackAbilityMod = usesDex
      ? currentSheet.abilityModifiers.DEX
      : currentSheet.abilityModifiers.STR;

    const itemBonuses =
      !isUnarmed &&
      wpn !== null &&
      wpn.enchantmentBonuses !== undefined &&
      wpn.enchantmentBonuses !== null &&
      isItemEnchantmentActive(wpn, workingAttacker.attunedItemIds)
        ? wpn.enchantmentBonuses
        : null;

    const enchantAtkBonus = isUnarmed
      ? monkMartialActive
        ? currentSheet.unarmedBracerAttackAndDamageBonus
        : 0
      : (itemBonuses?.attackAndDamageBonus ?? 0);

    const doctrineAtkBonus =
      isRanged && currentSheet.warriorDoctrine.doctrineId === 'MARKSMAN'
        ? currentSheet.warriorDoctrine.rangedAttackBonus
        : 0;

    const assessedBonus = workingAttacker.activeClassStates.tacticalAssessedTargetIds.includes(
      input.targetActorId,
    )
      ? currentSheet.proficiencyBonus
      : 0;

    const atkModifiers: RollModifier[] = [
      { sourceKey: usesDex ? 'ability.dex' : 'ability.str', value: attackAbilityMod },
      { sourceKey: 'proficiency', value: currentSheet.proficiencyBonus },
    ];
    if (enchantAtkBonus !== 0) {
      atkModifiers.push({ sourceKey: 'equipment.enchantment', value: enchantAtkBonus });
    }
    if (doctrineAtkBonus !== 0) {
      atkModifiers.push({ sourceKey: 'warrior.doctrine.marksman', value: doctrineAtkBonus });
    }
    if (idx === 0 && precisionLungeBonus > 0) {
      atkModifiers.push({ sourceKey: 'warrior.precision_lunge', value: precisionLungeBonus });
    }
    if (idx === 0 && assessedBonus > 0) {
      atkModifiers.push({ sourceKey: 'warrior.tactical_assessment', value: assessedBonus });
    }

    const hasVexAdv =
      workingAttacker.activeClassStates.vexAdvantageTargetId === input.targetActorId ||
      workingAttacker.activeClassStates.vexAdvantageTargetId === 'steady_aim_any' ||
      workingAttacker.activeClassStates.vexAdvantageTargetId === 'smoke_hidden';
    const hasRecklessAdv =
      workingAttacker.activeClassStates.recklessAssaultActive &&
      !usesDex &&
      !planned.suppressRecklessAdvantageForBrutal;

    const rawAdvSources = (hasVexAdv ? 1 : 0) + (hasRecklessAdv ? 1 : 0);
    const effectiveAdvSources =
      input.targetCannotBeTargetedWithAdvantage === true ? 0 : rawAdvSources;
    const disadvSources =
      (currentSheet.disadvantageOnAttacks ? 1 : 0) + (meleeRangedDisadv ? 1 : 0);

    let atkRoll = rollD20Check(rng, {
      category: 'ATTACK_ROLL',
      targetDcOrAc: input.targetArmorClass,
      modifiers: atkModifiers,
      advantageSources: effectiveAdvSources,
      disadvantageSources: disadvSources,
    });

    // Consume VEX single-attack advantage once rolled
    if (hasVexAdv) {
      workingAttacker = {
        ...workingAttacker,
        activeClassStates: {
          ...workingAttacker.activeClassStates,
          vexAdvantageTargetId: null,
        },
      };
    }

    // Warrior Superior Critical (19-20 at Lv 15+)
    if (
      atkRoll.naturalRoll >= currentSheet.progression.criticalHitMinNaturalRoll &&
      atkRoll.naturalRoll < 20
    ) {
      atkRoll = {
        ...atkRoll,
        outcome: 'CRITICAL_SUCCESS',
        succeeded: true,
      };
    }

    // Rogue Lv 20 Lethal Masterstroke: NEVER overrides Natural 1 CRITICAL_FAILURE!
    if (
      input.useRogueLethalMasterstroke === true &&
      !masterstrokeUsed &&
      workingAttacker.classId === 'ROGUE' &&
      workingAttacker.level >= 20 &&
      atkRoll.naturalRoll > 1
    ) {
      if (atkRoll.succeeded && effectiveAdvSources > disadvSources) {
        workingAttacker = executeMartialTechnique(rng, workingAttacker, {
          techniqueId: 'ROGUE_LETHAL_MASTERSTROKE',
        }).actor;
        masterstrokeUsed = true;
        atkRoll = {
          ...atkRoll,
          outcome: 'CRITICAL_SUCCESS',
          succeeded: true,
        };
      } else if (!atkRoll.succeeded) {
        workingAttacker = executeMartialTechnique(rng, workingAttacker, {
          techniqueId: 'ROGUE_LETHAL_MASTERSTROKE',
        }).actor;
        masterstrokeUsed = true;
        const forcedEval = evaluateD20Outcome(
          atkRoll.naturalRoll,
          input.targetArmorClass,
          input.targetArmorClass,
        );
        atkRoll = {
          ...atkRoll,
          total: input.targetArmorClass,
          outcome: forcedEval.outcome,
          succeeded: true,
        };
      }
    }

    const isCrit = atkRoll.outcome === 'CRITICAL_SUCCESS';
    const isNatOne = atkRoll.outcome === 'CRITICAL_FAILURE';
    const hit = atkRoll.succeeded;

    // Resolve Weapon Mastery (GRAZE on non-Nat-1 miss, VEX, PUSH, SLOW, TOPPLE, SAP, CLEAVE, NICK)
    const masteryRes =
      !isUnarmed && wpn !== null
        ? resolveWeaponMasteryEffect({
            weapon: wpn,
            attackOutcome: atkRoll.outcome,
            attackAbilityModifier: attackAbilityMod,
            proficiencyBonus: currentSheet.proficiencyBonus,
            targetActorId: input.targetActorId,
            masteredWeaponTemplateIds: currentSheet.activeWeaponMasteries,
            classProficiencyRule: classDef.weaponProficiencyRule,
            attackerPosition: workingAttacker.combatPosition,
            targetPosition: currentTargetPosition,
            attackerHasTacticalMaster: currentSheet.progression.hasTacticalMaster,
            ...(input.tacticalMasterOverride !== undefined
              ? { tacticalMasterOverride: input.tacticalMasterOverride }
              : {}),
          })
        : null;

    const baseDamageType: DamageType = isUnarmed
      ? workingAttacker.classId === 'MONK' &&
        workingAttacker.level >= 6 &&
        input.useMonkKiArcaneDamage === true
        ? 'ARCANE'
        : (currentSheet.naturalWeapon?.damageType ?? 'BLUDGEONING')
      : (wpn?.weaponDamageType ?? 'SLASHING');

    if (!hit) {
      const grazeDmg = !isNatOne ? (masteryRes?.grazeDamageOnMiss ?? 0) : 0;
      totalDamageDealt += grazeDmg;
      strikes.push({
        attackRoll: atkRoll,
        hit: false,
        isCriticalHit: false,
        isCriticalFailure: isNatOne,
        damageDealt: grazeDmg,
        grazeDamage: grazeDmg,
        damageType: baseDamageType,
        weaponDamageRolls: [],
        sneakAttackApplied: false,
        brutalStrikeApplied: false,
        masteryTriggered: masteryRes?.masteryTriggered ?? null,
      });
      continue;
    }

    const hitRes = resolveConfirmedMartialHitDamage({
      rng,
      workingAttacker,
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
      currentTargetPosition,
      effectiveAdvSources,
      disadvSources,
      masteryRes,
      tracker,
    });
    workingAttacker = hitRes.workingAttacker;
    currentTargetPosition = hitRes.currentTargetPosition;
    totalDamageDealt += hitRes.clampedDamage;

    strikes.push({
      attackRoll: atkRoll,
      hit: true,
      isCriticalHit: isCrit,
      isCriticalFailure: false,
      damageDealt: hitRes.clampedDamage,
      grazeDamage: 0,
      damageType: baseDamageType,
      weaponDamageRolls: hitRes.weaponDamageRolls,
      sneakAttackApplied: hitRes.appliedSneak,
      brutalStrikeApplied: hitRes.appliedBrutalStrike,
      masteryTriggered: masteryRes?.masteryTriggered ?? null,
    });
  }

  return {
    attacker: workingAttacker,
    strikes,
    totalDamageDealt,
    nextTargetPosition: currentTargetPosition,
    cunningStrikeApplied: tracker.cunningStrikeApplied,
  };
}
