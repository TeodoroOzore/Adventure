import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type {
  CombatEncounterState,
  PendingReactionWindow,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { resolveMartialStrikeRound } from '../../rules/classes/martial/martial-strike-round.js';
import {
  evaluateWeaponAttackPositioning,
  getCombatBandDistance,
} from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check, rollDicePool } from '../../rules/dice/d20-resolution.js';
import { calculateSpellManaCost } from '../../rules/progression/level-and-feats.js';
import { resolveActorSpellCast } from '../../rules/spells/spell-casting.js';
import { SPELL_CATALOG } from '../../rules/spells/spell-catalog.js';
import { createPendingReactionWindow } from './combat-reactions.js';
import { hasAliveHostileInBand, updateParticipantInEncounter } from './combat-state.js';

export interface HostileTurnExecutionResult {
  readonly encounter: CombatEncounterState;
  readonly updatedActors: Readonly<Record<string, ActorState>>;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly targetActorId: string | null;
  readonly detailKey: string;
  readonly reactionPrompted: PendingReactionWindow | null;
}

function stepTowardsBand(current: CombatPosition, goal: CombatPosition): CombatPosition {
  if (current === goal) {
    return current;
  }
  if (current === 'MELEE') {
    return 'NEAR';
  }
  if (current === 'FAR') {
    return 'NEAR';
  }
  return goal;
}

function selectTargetForHostile(
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  hostile: ActorState,
): ActorState | null {
  const candidates: ActorState[] = [];
  for (const p of Object.values(encounter.participants)) {
    if (p.side !== 'PLAYER_PARTY') {
      continue;
    }
    const actor = actors[p.actorId];
    if (actor === undefined || actor.vitality.lifeState !== 'ALIVE') {
      continue;
    }
    if (p.turnEconomy.isHidden) {
      continue;
    }
    candidates.push(actor);
  }
  if (candidates.length === 0) {
    // Fallback if all player-side actors are hidden: pick closest alive principal
    for (const p of Object.values(encounter.participants)) {
      if (p.side !== 'PLAYER_PARTY') {
        continue;
      }
      const actor = actors[p.actorId];
      if (actor !== undefined && actor.vitality.lifeState === 'ALIVE') {
        candidates.push(actor);
      }
    }
  }
  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    const distA = getCombatBandDistance(hostile.combatPosition, a.combatPosition);
    const distB = getCombatBandDistance(hostile.combatPosition, b.combatPosition);
    if (distA !== distB) {
      return distA - distB;
    }
    return a.id.localeCompare(b.id);
  });
  return candidates[0] ?? null;
}

export function executeHostileCombatTurn(
  rng: RngCursor,
  encounter: CombatEncounterState,
  actors: Readonly<Record<string, ActorState>>,
  hostileId: string,
  currentClockSeconds: number,
): HostileTurnExecutionResult {
  let workingEncounter = encounter;
  const hostile = actors[hostileId];
  const pHostile = workingEncounter.participants[hostileId];
  if (hostile === undefined || pHostile === undefined || hostile.vitality.lifeState !== 'ALIVE') {
    return {
      encounter: workingEncounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.ai.skip',
      reactionPrompted: null,
    };
  }

  let workingHostile = hostile;
  const target = selectTargetForHostile(workingEncounter, actors, workingHostile);
  if (target === null) {
    return {
      encounter: workingEncounter,
      updatedActors: {},
      checkResults: [],
      damageDealt: 0,
      targetActorId: null,
      detailKey: 'combat.ai.no_target',
      reactionPrompted: null,
    };
  }

  const equippedMainForRole =
    workingHostile.equipment.mainHand !== null
      ? workingHostile.inventory.find((i) => i.instanceId === workingHostile.equipment.mainHand)
      : undefined;
  const mainWeaponProps = equippedMainForRole?.weaponProperties ?? [];
  const hasRangedWeapon = mainWeaponProps.includes('RANGED') || mainWeaponProps.includes('THROWN');
  const isCaster =
    workingHostile.classId === 'MAGE' ||
    workingHostile.classId === 'SORCERER' ||
    workingHostile.classId === 'WARLOCK';
  const isRanged = hasRangedWeapon || isCaster;

  // Step 1: Tactical band positioning
  // In the 3-band model, melee fighters hold/advance to MELEE; ranged fighters prefer NEAR/FAR.
  if (
    pHostile.turnEconomy.freeMovementRemaining > 0 &&
    !workingHostile.activeClassStates.slowedPositionLock
  ) {
    let desiredBand: CombatPosition = workingHostile.combatPosition;
    if (!isRanged && workingHostile.combatPosition !== 'MELEE') {
      desiredBand = stepTowardsBand(workingHostile.combatPosition, 'MELEE');
    } else if (isRanged && workingHostile.combatPosition === 'MELEE') {
      desiredBand = 'NEAR';
    }
    if (desiredBand !== workingHostile.combatPosition) {
      const leavingMelee = workingHostile.combatPosition === 'MELEE' && desiredBand !== 'MELEE';
      workingHostile = { ...workingHostile, combatPosition: desiredBand };
      workingEncounter = updateParticipantInEncounter(workingEncounter, hostileId, (p) => ({
        ...p,
        turnEconomy: {
          ...p.turnEconomy,
          freeMovementRemaining: Math.max(0, p.turnEconomy.freeMovementRemaining - 1),
        },
      }));

      // Leaving MELEE without Disengage provokes a voluntary Opportunity Attack from a player in MELEE
      if (
        leavingMelee &&
        !pHostile.turnEconomy.hasDisengaged &&
        workingHostile.raceId !== 'GOBLIN'
      ) {
        for (const candidate of Object.values(workingEncounter.participants)) {
          if (candidate.side !== 'PLAYER_PARTY' || candidate.controlMode !== 'PLAYER_MANUAL') {
            continue;
          }
          const playerActor = actors[candidate.actorId];
          if (
            playerActor === undefined ||
            playerActor.vitality.lifeState !== 'ALIVE' ||
            playerActor.combatPosition !== 'MELEE'
          ) {
            continue;
          }
          const oppWindow = createPendingReactionWindow(
            workingEncounter,
            playerActor,
            workingHostile.id,
            'ENEMY_LEAVING_MELEE',
            0,
            null,
            null,
            false,
          );
          if (oppWindow !== null) {
            workingEncounter = {
              ...workingEncounter,
              pendingReaction: oppWindow,
            };
            return {
              encounter: workingEncounter,
              updatedActors: { [hostileId]: workingHostile },
              checkResults: [],
              damageDealt: 0,
              targetActorId: playerActor.id,
              detailKey: 'combat.ai.leaving_melee_pending_reaction',
              reactionPrompted: oppWindow,
            };
          }
        }
      }
    }
  }

  const checkResults: D20CheckResult[] = [];
  let workingTarget = target;
  const pTarget = workingEncounter.participants[target.id];
  const targetSheet = computeActorSheet(workingTarget);

  // Step 2: Caster enemy prefers offensive spell if Mana allows
  if (isCaster) {
    const preferredSpells = ['CONFLAGRATION_ORB', 'SCORCHING_SALVO', 'ARCANE_DARTS', 'FIRE_BOLT'];
    const chosenSpellId = preferredSpells.find((sid) => {
      if (!workingHostile.knownSpellIds.includes(sid)) {
        return false;
      }
      const spec = SPELL_CATALOG[sid];
      if (spec === undefined) {
        return false;
      }
      const manaCost = calculateSpellManaCost(spec.rank);
      return workingHostile.classResources.primary.current >= manaCost;
    });

    if (chosenSpellId !== undefined) {
      const castRes = resolveActorSpellCast(workingHostile, chosenSpellId, { inCombat: true });
      workingHostile = castRes.actor;
      const casterSheet = computeActorSheet(workingHostile);
      let rawDamage = 0;
      let isCrit = false;
      let atkTotal: number | null = null;
      let hitConfirmed = true;

      if (castRes.effectiveDiceCount > 0 && castRes.effectiveDieSides !== null) {
        const pool = rollDicePool(rng, {
          sides: castRes.effectiveDieSides,
          count: castRes.effectiveDiceCount,
        });
        rawDamage = Math.max(0, pool.total + castRes.effectiveFlatBonus);

        if (castRes.spell.resolutionMode === 'SPELL_ATTACK') {
          const atkRoll = rollD20Check(rng, {
            category: 'ATTACK_ROLL',
            modifiers: [
              { sourceKey: 'sheet.spell_attack', value: casterSheet.spellAttackBonus ?? 0 },
            ],
            disadvantageSources: pTarget?.turnEconomy.isDodging === true ? 1 : 0,
            targetDcOrAc: targetSheet.armorClass,
          });
          checkResults.push(atkRoll);
          atkTotal = atkRoll.total;
          if (atkRoll.outcome === 'FAILURE' || atkRoll.outcome === 'CRITICAL_FAILURE') {
            hitConfirmed = false;
            rawDamage = 0;
          } else if (atkRoll.outcome === 'CRITICAL_SUCCESS') {
            isCrit = true;
            rawDamage += rollDicePool(rng, {
              sides: castRes.effectiveDieSides,
              count: castRes.effectiveDiceCount,
            }).total;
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
            targetDcOrAc: dc,
          });
          checkResults.push(saveRoll);
          const succeeded =
            saveRoll.outcome === 'SUCCESS' || saveRoll.outcome === 'CRITICAL_SUCCESS';
          if (succeeded) {
            rawDamage =
              saveAbility === 'DEX' && targetSheet.progression.hasEvasion
                ? 0
                : Math.floor(rawDamage / 2);
          } else if (saveAbility === 'DEX' && targetSheet.progression.hasEvasion) {
            rawDamage = Math.floor(rawDamage / 2);
          }
          hitConfirmed = rawDamage > 0;
        }
      }

      if (hitConfirmed && rawDamage > 0) {
        const rxWindow = createPendingReactionWindow(
          workingEncounter,
          workingTarget,
          workingHostile.id,
          castRes.spell.resolutionMode === 'SPELL_ATTACK' ? 'INCOMING_HIT' : 'INCOMING_SPELL',
          rawDamage,
          castRes.effectiveDamageType,
          atkTotal,
          isCrit,
        );
        if (rxWindow !== null) {
          workingEncounter = {
            ...workingEncounter,
            pendingReaction: rxWindow,
          };
          return {
            encounter: workingEncounter,
            updatedActors: { [hostileId]: workingHostile },
            checkResults,
            damageDealt: 0,
            targetActorId: workingTarget.id,
            detailKey: `combat.ai.spell_pending_reaction:${chosenSpellId}`,
            reactionPrompted: rxWindow,
          };
        }

        const dmgRes = applyDamageToActor(workingTarget, rawDamage, {
          ...(castRes.effectiveDamageType !== null
            ? { damageType: castRes.effectiveDamageType }
            : {}),
          isCriticalHit: isCrit,
          causeKey: `combat.ai.spell:${chosenSpellId}`,
          currentClockSeconds,
          rng,
        });
        workingTarget = dmgRes.actor;
        if (
          dmgRes.concentrationCheckResult !== null &&
          dmgRes.concentrationCheckResult !== undefined
        ) {
          checkResults.push(dmgRes.concentrationCheckResult);
        }
        workingEncounter = {
          ...workingEncounter,
          totalDamageTakenByPlayer:
            workingEncounter.totalDamageTakenByPlayer + dmgRes.effectiveDamage,
        };
        return {
          encounter: workingEncounter,
          updatedActors: {
            [hostileId]: workingHostile,
            [workingTarget.id]: workingTarget,
          },
          checkResults,
          damageDealt: dmgRes.effectiveDamage,
          targetActorId: workingTarget.id,
          detailKey: `combat.ai.spell:${chosenSpellId}`,
          reactionPrompted: null,
        };
      }

      return {
        encounter: workingEncounter,
        updatedActors: { [hostileId]: workingHostile },
        checkResults,
        damageDealt: 0,
        targetActorId: workingTarget.id,
        detailKey: `combat.ai.spell_miss:${chosenSpellId}`,
        reactionPrompted: null,
      };
    }
  }

  // Step 3: Weapon attack for non-caster (or fallback)
  const hostileInMelee = hasAliveHostileInBand(workingEncounter, actors, 'HOSTILE', 'MELEE');
  const equippedMain =
    workingHostile.equipment.mainHand !== null
      ? workingHostile.inventory.find((i) => i.instanceId === workingHostile.equipment.mainHand)
      : undefined;

  if (equippedMain !== undefined) {
    const posEval = evaluateWeaponAttackPositioning({
      weapon: equippedMain,
      attackerPosition: workingHostile.combatPosition,
      targetPosition: workingTarget.combatPosition,
      hasHostileInMeleeWithAttacker: workingHostile.combatPosition === 'MELEE' && hostileInMelee,
    });
    if (!posEval.inRange) {
      // Advance/close distance if not in MELEE yet; if already in MELEE against a kiting target,
      // perform an explicit Pursuit d20 Athletics check vs target's Athletics/Acrobatics DC.
      if (workingHostile.combatPosition !== 'MELEE') {
        const nextBand = stepTowardsBand(workingHostile.combatPosition, 'MELEE');
        workingHostile = { ...workingHostile, combatPosition: nextBand };
        return {
          encounter: workingEncounter,
          updatedActors: { [hostileId]: workingHostile },
          checkResults: [],
          damageDealt: 0,
          targetActorId: workingTarget.id,
          detailKey: `combat.ai.close_distance:${nextBand}`,
          reactionPrompted: null,
        };
      }

      const hostileSheet = computeActorSheet(workingHostile);
      const evasionDc =
        10 + Math.max(targetSheet.skillModifiers.ATHLETICS, targetSheet.skillModifiers.ACROBATICS);
      const pursuitCheck = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        modifiers: [
          { sourceKey: 'sheet.skill.athletics', value: hostileSheet.skillModifiers.ATHLETICS },
        ],
        targetDcOrAc: evasionDc,
      });
      const pursuitSucceeded =
        pursuitCheck.outcome === 'SUCCESS' || pursuitCheck.outcome === 'CRITICAL_SUCCESS';

      if (pursuitSucceeded && workingTarget.combatPosition !== 'MELEE') {
        const pulledTarget: ActorState = {
          ...workingTarget,
          combatPosition: stepTowardsBand(workingTarget.combatPosition, 'MELEE'),
        };
        return {
          encounter: workingEncounter,
          updatedActors: {
            [hostileId]: workingHostile,
            [pulledTarget.id]: pulledTarget,
          },
          checkResults: [pursuitCheck],
          damageDealt: 0,
          targetActorId: workingTarget.id,
          detailKey: 'combat.ai.pursuit_success',
          reactionPrompted: null,
        };
      }

      return {
        encounter: workingEncounter,
        updatedActors: { [hostileId]: workingHostile },
        checkResults: [pursuitCheck],
        damageDealt: 0,
        targetActorId: workingTarget.id,
        detailKey: 'combat.ai.pursuit_failed',
        reactionPrompted: null,
      };
    }
  }

  const strikeRound = resolveMartialStrikeRound(rng, workingHostile, {
    targetActorId: workingTarget.id,
    targetArmorClass: targetSheet.armorClass,
    targetPosition: workingTarget.combatPosition,
    targetIsSapped: pTarget?.turnEconomy.isDodging === true,
    targetCannotBeTargetedWithAdvantage: targetSheet.cannotBeTargetedWithAdvantage,
    combatRound: workingEncounter.roundNumber,
    hasHostileInMeleeWithAttacker: workingHostile.combatPosition === 'MELEE' && hostileInMelee,
  });
  workingHostile = strikeRound.attacker;

  let totalRawHitDamage = 0;
  let primaryDamageType = strikeRound.strikes[0]?.damageType ?? 'SLASHING';
  let highestHitAttackTotal: number | null = null;
  let anyCrit = false;

  for (const strike of strikeRound.strikes) {
    checkResults.push(strike.attackRoll);
    if (strike.damageDealt > 0) {
      totalRawHitDamage += strike.damageDealt;
      primaryDamageType = strike.damageType;
      if (highestHitAttackTotal === null || strike.attackRoll.total > highestHitAttackTotal) {
        highestHitAttackTotal = strike.attackRoll.total;
      }
      if (strike.attackRoll.outcome === 'CRITICAL_SUCCESS') {
        anyCrit = true;
      }
    }
  }

  if (totalRawHitDamage > 0) {
    const rxWindow = createPendingReactionWindow(
      workingEncounter,
      workingTarget,
      workingHostile.id,
      'INCOMING_HIT',
      totalRawHitDamage,
      primaryDamageType,
      highestHitAttackTotal,
      anyCrit,
    );
    if (rxWindow !== null) {
      workingEncounter = {
        ...workingEncounter,
        pendingReaction: rxWindow,
      };
      return {
        encounter: workingEncounter,
        updatedActors: { [hostileId]: workingHostile },
        checkResults,
        damageDealt: 0,
        targetActorId: workingTarget.id,
        detailKey: 'combat.ai.attack_pending_reaction',
        reactionPrompted: rxWindow,
      };
    }

    let totalEffectiveDamage = 0;
    for (const strike of strikeRound.strikes) {
      if (strike.damageDealt <= 0 || workingTarget.vitality.lifeState === 'DEAD') {
        continue;
      }
      const dmgRes = applyDamageToActor(workingTarget, strike.damageDealt, {
        damageType: strike.damageType,
        isCriticalHit: strike.isCriticalHit,
        causeKey: `combat.ai.weapon:${workingHostile.id}`,
        currentClockSeconds,
        rng,
      });
      workingTarget = dmgRes.actor;
      totalEffectiveDamage += dmgRes.effectiveDamage;
      if (
        dmgRes.concentrationCheckResult !== null &&
        dmgRes.concentrationCheckResult !== undefined
      ) {
        checkResults.push(dmgRes.concentrationCheckResult);
      }
    }
    workingEncounter = {
      ...workingEncounter,
      totalDamageTakenByPlayer: workingEncounter.totalDamageTakenByPlayer + totalEffectiveDamage,
    };
    return {
      encounter: workingEncounter,
      updatedActors: {
        [hostileId]: workingHostile,
        [workingTarget.id]: workingTarget,
      },
      checkResults,
      damageDealt: totalEffectiveDamage,
      targetActorId: workingTarget.id,
      detailKey: 'combat.ai.weapon_hit',
      reactionPrompted: null,
    };
  }

  return {
    encounter: workingEncounter,
    updatedActors: { [hostileId]: workingHostile },
    checkResults,
    damageDealt: 0,
    targetActorId: workingTarget.id,
    detailKey: 'combat.ai.weapon_miss',
    reactionPrompted: null,
  };
}
