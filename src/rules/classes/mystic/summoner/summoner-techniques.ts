import type { CombatPosition } from '../../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../../core/contracts/actor-state.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { SUMMON_ENTITY_PROFILES } from '../../../spells/summon-entity-profiles.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';
import { applyDamageToSummonedEntity } from './summoner-mechanics.js';

export const SUMMONER_TECHNIQUES = {
  SUMMONER_COMMAND_COHORT: {
    id: 'SUMMONER_COMMAND_COHORT',
    classId: 'SUMMONER',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.summoner_command_cohort',
  },
  SUMMONER_MEND_ENTITY: {
    id: 'SUMMONER_MEND_ENTITY',
    classId: 'SUMMONER',
    minLevel: 2,
    actionType: 'ACTION',
    nameKey: 'technique.name.summoner_mend_entity',
  },
  SUMMONER_ENTITY_OVERDRIVE: {
    id: 'SUMMONER_ENTITY_OVERDRIVE',
    classId: 'SUMMONER',
    minLevel: 3,
    actionType: 'ACTION',
    nameKey: 'technique.name.summoner_entity_overdrive',
  },
  SUMMONER_SACRIFICIAL_TRANSPOSITION: {
    id: 'SUMMONER_SACRIFICIAL_TRANSPOSITION',
    classId: 'SUMMONER',
    minLevel: 13,
    actionType: 'REACTION',
    nameKey: 'technique.name.summoner_sacrificial_transposition',
  },
  SUMMONER_GRAND_CONVERGENCE: {
    id: 'SUMMONER_GRAND_CONVERGENCE',
    classId: 'SUMMONER',
    minLevel: 20,
    actionType: 'ACTION',
    nameKey: 'technique.name.summoner_grand_convergence',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executeSummonerTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'SUMMONER_COMMAND_COHORT': {
      const summons = actor.activeClassStates.activeSummons;
      if (summons.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.summoner.no_active_summons');
      }
      const targetAc =
        input.targetActor !== undefined ? computeActorSheet(input.targetActor).armorClass : 13;
      const check = rollD20Check(rng, {
        category: 'ATTACK_ROLL',
        targetDcOrAc: targetAc,
        modifiers: [{ sourceKey: 'summoner.cohort_attack', value: sheet.spellAttackBonus ?? 4 }],
      });
      if (!check.succeeded) {
        return { ...baseEmpty, checkResult: check };
      }

      let totalDmg = 0;
      const intMod = Math.max(0, sheet.abilityModifiers.INT);
      const empBonus = actor.level >= 5 ? sheet.proficiencyBonus : 0;
      for (const s of summons) {
        const dieSides = s.family === 'CREATURE' ? 8 : 6;
        const count = s.rank >= 3 ? 2 : 1;
        for (let i = 0; i < count; i += 1) {
          totalDmg += rng.nextInt(1, dieSides);
        }
        totalDmg += intMod + empBonus;
      }

      const leadProfile = SUMMON_ENTITY_PROFILES[summons[0]?.spellId ?? ''];
      return {
        ...baseEmpty,
        checkResult: check,
        damageDealt: check.outcome === 'CRITICAL_SUCCESS' ? totalDmg * 2 - intMod : totalDmg,
        damageType: leadProfile?.overdriveDamageType ?? 'ARCANE',
      };
    }

    case 'SUMMONER_MEND_ENTITY': {
      if (actor.activeClassStates.activeSummons.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.summoner.no_active_summons');
      }
      if (actor.classResources.primary.current < 3) {
        throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
      }
      const mendRoll =
        rng.nextInt(1, 8) +
        rng.nextInt(1, 8) +
        actor.level +
        Math.max(0, sheet.abilityModifiers.INT);
      const targetInstId =
        input.summonInstanceId ?? actor.activeClassStates.activeSummons[0]?.instanceId;
      const nextSummons = actor.activeClassStates.activeSummons.map((s) =>
        s.instanceId === targetInstId
          ? { ...s, hpCurrent: Math.min(s.hpMax, s.hpCurrent + mendRoll) }
          : s,
      );
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          activeClassStates: { ...actor.activeClassStates, activeSummons: nextSummons },
          classResources: {
            ...actor.classResources,
            primary: clampPool(
              actor.classResources.primary,
              actor.classResources.primary.current - 3,
            ),
          },
        },
        healingDone: mendRoll,
      };
    }

    case 'SUMMONER_ENTITY_OVERDRIVE': {
      const summons = actor.activeClassStates.activeSummons;
      if (summons.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.summoner.no_active_summons');
      }
      const chosen =
        input.summonInstanceId !== undefined
          ? summons.find((s) => s.instanceId === input.summonInstanceId)
          : summons[0];
      if (chosen === undefined) {
        throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.summoner.entity_not_found');
      }
      const profile = SUMMON_ENTITY_PROFILES[chosen.spellId];
      if (profile === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.summoner.missing_profile');
      }

      const bondCost = chosen.spellId === 'SUMMON_SOVEREIGN_AVATAR' ? 2 : 1;
      if (actor.classResources.secondary.current < bondCost) {
        throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
      }

      let dmg = 0;
      for (let i = 0; i < profile.overdriveDiceCount; i += 1) {
        dmg += rng.nextInt(1, profile.overdriveDieSides);
      }
      dmg += Math.max(0, sheet.abilityModifiers.INT);

      let foe = input.targetActor ?? null;
      if (foe !== null) {
        let nextFoePos: CombatPosition = foe.combatPosition;
        if (profile.overdrivePushesTarget) {
          nextFoePos = foe.combatPosition === 'MELEE' ? 'NEAR' : 'FAR';
        }
        const conds =
          profile.overdriveInflictsConditionId !== null
            ? [
                ...foe.conditions.filter(
                  (c) => c.conditionId !== profile.overdriveInflictsConditionId,
                ),
                createAppliedCondition({
                  conditionId: profile.overdriveInflictsConditionId,
                  severity: 1,
                  sourceKey: profile.overdriveId,
                }),
              ]
            : foe.conditions;
        foe = {
          ...foe,
          combatPosition: nextFoePos,
          conditions: conds,
          activeClassStates: {
            ...foe.activeClassStates,
            slowedPositionLock: profile.overdriveLocksBand
              ? true
              : foe.activeClassStates.slowedPositionLock,
          },
        };
      }

      const ownerTempGrant =
        profile.overdriveGrantsOwnerTempHpMultiplier > 0
          ? actor.level * profile.overdriveGrantsOwnerTempHpMultiplier +
            Math.max(0, sheet.abilityModifiers.INT)
          : 0;

      return {
        ...baseEmpty,
        actor: {
          ...actor,
          vitality:
            ownerTempGrant > 0
              ? { ...actor.vitality, tempHp: Math.max(actor.vitality.tempHp, ownerTempGrant) }
              : actor.vitality,
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - bondCost,
            ),
          },
        },
        targetActor: foe,
        damageDealt: dmg,
        damageType: profile.overdriveDamageType,
        triggeredOverdriveIds: [profile.overdriveId],
      };
    }

    case 'SUMMONER_SACRIFICIAL_TRANSPOSITION': {
      if ((actor.racialTraitUses.summoner_sacrificial_transposition_used ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.summoner.sacrificial_transposition_once_per_long_rest',
        );
      }
      const summons = actor.activeClassStates.activeSummons;
      if (summons.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.summoner.no_active_summons');
      }
      const chosen =
        input.summonInstanceId !== undefined
          ? summons.find((s) => s.instanceId === input.summonInstanceId)
          : summons[0];
      if (chosen === undefined) {
        throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.summoner.entity_not_found');
      }

      const lethalDmg = Math.max(1, input.incomingLethalDamage ?? chosen.hpCurrent);
      const swappedOwner: ActorState = {
        ...actor,
        combatPosition: chosen.position,
        racialTraitUses: {
          ...actor.racialTraitUses,
          summoner_sacrificial_transposition_used: 1,
        },
        vitality: {
          ...actor.vitality,
          tempHp: Math.max(
            actor.vitality.tempHp,
            actor.level + Math.max(0, sheet.abilityModifiers.INT),
          ),
        },
      };
      const damaged = applyDamageToSummonedEntity(swappedOwner, chosen.instanceId, lethalDmg);
      return { ...baseEmpty, actor: damaged.actor };
    }

    case 'SUMMONER_GRAND_CONVERGENCE': {
      const uses = actor.activeClassStates.combatTechniqueUses.SUMMONER_GRAND_CONVERGENCE ?? 0;
      if (uses >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.summoner.grand_convergence_once_per_combat',
        );
      }
      if (actor.activeClassStates.activeSummons.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.summoner.no_active_summons');
      }
      if (actor.classResources.secondary.current < 2) {
        throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
      }

      let totalDmg = 0;
      const ids: string[] = [];
      for (const s of actor.activeClassStates.activeSummons) {
        const prof = SUMMON_ENTITY_PROFILES[s.spellId];
        if (prof !== undefined) {
          ids.push(prof.overdriveId);
          for (let i = 0; i < prof.overdriveDiceCount; i += 1) {
            totalDmg += rng.nextInt(1, prof.overdriveDieSides);
          }
        }
      }

      return {
        ...baseEmpty,
        actor: {
          ...actor,
          activeClassStates: {
            ...actor.activeClassStates,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              SUMMONER_GRAND_CONVERGENCE: 1,
            },
          },
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 2,
            ),
          },
        },
        damageDealt: totalDmg,
        damageType: 'ARCANE',
        triggeredOverdriveIds: ids,
      };
    }
    default:
      return baseEmpty;
  }
}
