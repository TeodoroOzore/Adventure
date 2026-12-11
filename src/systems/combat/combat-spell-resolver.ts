import type { CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import type { SpellRangeMode } from '../../core/contracts/ancestries-and-classes.js';
import type { CombatEncounterState } from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { upsertConditionList } from '../../rules/actor/actor-types.js';
import { healActor } from '../../rules/actor/actor-vitality-and-saves.js';
import { createAppliedCondition } from '../../rules/conditions/condition-catalog.js';
import {
  getCombatBandDistance,
  resolveEffectiveCombatBand,
} from '../../rules/damage-and-weapons/combat-positioning.js';
import { rollD20Check, rollDicePool } from '../../rules/dice/d20-resolution.js';
import type { CastSpellOptions } from '../../rules/spells/spell-casting-validation.js';
import { resolveActorSpellCast } from '../../rules/spells/spell-casting.js';
import type { CombatActionOutcome } from './combat-action-types.js';
import {
  hasAliveHostileInBand,
  isActorIncapacitated,
  updateParticipantInEncounter,
} from './combat-state.js';

export function isSpellTargetInRange(
  rangeMode: SpellRangeMode,
  casterPosition: CombatPosition,
  targetPosition: CombatPosition,
  isSameSide: boolean,
): boolean {
  switch (rangeMode) {
    case 'SELF':
      return isSameSide && casterPosition === targetPosition;
    case 'MELEE_TOUCH':
      if (isSameSide) {
        return getCombatBandDistance(casterPosition, targetPosition) === 0;
      }
      return resolveEffectiveCombatBand(casterPosition, targetPosition) === 'MELEE';
    case 'SHORT_NEAR':
      return resolveEffectiveCombatBand(casterPosition, targetPosition) !== 'FAR';
    case 'LONG_FAR':
    case 'ALL_BANDS':
      return true;
  }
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

  const resolvedTargetId = targetId ?? casterId;
  const initialTarget = actors[resolvedTargetId];
  const pInitialTarget = encounter.participants[resolvedTargetId];
  if (initialTarget !== undefined && resolvedTargetId !== casterId) {
    if (castRes.spell.rangeMode === 'SELF') {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.spell_self_only');
    }
    const isSameSide = pInitialTarget?.side === pCaster.side;
    if (
      !isSpellTargetInRange(
        castRes.spell.rangeMode,
        caster.combatPosition,
        initialTarget.combatPosition,
        isSameSide,
      )
    ) {
      throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.spell_out_of_range');
    }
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

  const doubleMagicTriggered =
    workingCaster.classId === 'SORCERER' &&
    workingCaster.activeClassStates.sorcererDoubleMagicCharges > 0;
  if (doubleMagicTriggered) {
    workingCaster = {
      ...workingCaster,
      activeClassStates: {
        ...workingCaster.activeClassStates,
        sorcererDoubleMagicCharges: workingCaster.activeClassStates.sorcererDoubleMagicCharges - 1,
      },
    };
  }

  const updatedActors: Record<string, ActorState> = { [casterId]: workingCaster };
  const checkResults: D20CheckResult[] = [];
  let totalDamageDealt = 0;
  let totalHealingDone = 0;

  const casterSheet = computeActorSheet(workingCaster);
  const castRepetitions = doubleMagicTriggered ? 2 : 1;

  for (let rep = 0; rep < castRepetitions; rep += 1) {
    const target = updatedActors[resolvedTargetId] ?? actors[resolvedTargetId];

    const hasMagnitudeRoll = castRes.effectiveDiceCount > 0 && castRes.effectiveDieSides !== null;
    let rawMagnitude = 0;
    if (hasMagnitudeRoll && castRes.effectiveDieSides !== null) {
      const dicePool = rollDicePool(rng, {
        sides: castRes.effectiveDieSides,
        count: castRes.effectiveDiceCount,
      });
      const rolledBase =
        castRes.overchannelMaximized || castRes.healingMaximized
          ? castRes.effectiveDiceCount * castRes.effectiveDieSides
          : dicePool.total;
      rawMagnitude = Math.max(0, rolledBase + castRes.effectiveFlatBonus);
    } else if (castRes.effectiveFlatBonus > 0) {
      rawMagnitude = castRes.effectiveFlatBonus;
    }

    if (target !== undefined) {
      if (castRes.spell.healsHp) {
        if (rawMagnitude > 0 && target.vitality.lifeState !== 'DEAD') {
          const healed = healActor(target, rawMagnitude);
          updatedActors[target.id] = healed;
          totalHealingDone += rawMagnitude;
        }
      } else if (
        target.vitality.lifeState === 'ALIVE' &&
        target.id !== casterId &&
        (rawMagnitude > 0 || castRes.effectiveInflictsConditionId !== null)
      ) {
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
          let finalRawDamage = rawMagnitude;
          let hitConfirmed = true;
          let conditionApplies = true;
          let isCrit = false;

          if (castRes.spell.resolutionMode === 'SPELL_ATTACK') {
            const rangedInMelee =
              (castRes.spell.rangeMode === 'SHORT_NEAR' ||
                castRes.spell.rangeMode === 'LONG_FAR') &&
              workingCaster.combatPosition === 'MELEE' &&
              hasAliveHostileInBand(encounter, actors, pCaster.side, 'MELEE');

            const atkRoll = rollD20Check(rng, {
              category: 'ATTACK_ROLL',
              modifiers: [
                { sourceKey: 'sheet.spell_attack', value: casterSheet.spellAttackBonus ?? 0 },
              ],
              advantageSources:
                (castRes.grantsSpellAttackAdvantage ? 1 : 0) +
                (pCaster.turnEconomy.isHidden ? 1 : 0),
              disadvantageSources:
                (rangedInMelee ? 1 : 0) + (pTarget?.turnEconomy.isDodging === true ? 1 : 0),
              targetDcOrAc: targetSheet.armorClass,
            });
            checkResults.push(atkRoll);
            if (atkRoll.outcome === 'FAILURE' || atkRoll.outcome === 'CRITICAL_FAILURE') {
              hitConfirmed = false;
              conditionApplies = false;
            } else if (
              atkRoll.outcome === 'CRITICAL_SUCCESS' &&
              hasMagnitudeRoll &&
              castRes.effectiveDieSides !== null
            ) {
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
              conditionApplies = false;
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

          let nextTarget = curTarget;
          let mutated = false;

          if (hitConfirmed && finalRawDamage > 0) {
            const dmgRes = applyDamageToActor(nextTarget, finalRawDamage, {
              ...(castRes.effectiveDamageType !== null
                ? { damageType: castRes.effectiveDamageType }
                : {}),
              isCriticalHit: isCrit,
              causeKey: `combat.spell:${spellId}`,
              currentClockSeconds,
              rng,
            });
            nextTarget = dmgRes.actor;
            mutated = true;
            totalDamageDealt += dmgRes.effectiveDamage;
            if (
              dmgRes.concentrationCheckResult !== null &&
              dmgRes.concentrationCheckResult !== undefined
            ) {
              checkResults.push(dmgRes.concentrationCheckResult);
            }
          }

          if (
            conditionApplies &&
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
            mutated = true;
          }

          if (mutated) {
            updatedActors[curTarget.id] = nextTarget;
          }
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
