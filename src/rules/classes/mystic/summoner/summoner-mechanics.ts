import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { ClassResourceState } from '../../../../core/contracts/ancestries-and-classes.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { SUMMON_ENTITY_PROFILES } from '../../../spells/summon-entity-profiles.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';

export function reserveSummonerBondForCreature(
  actor: ActorState,
  manaCost: number,
  bondReserveCost: number,
): ActorState {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  if (bondReserveCost <= 0 || !Number.isSafeInteger(bondReserveCost)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.summoner.invalid_bond_cost');
  }
  if (actor.classResources.primary.current < manaCost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }
  if (actor.classResources.secondary.current < bondReserveCost) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
  }

  const nextBond: ClassResourceState = {
    ...actor.classResources.secondary,
    reserved: actor.classResources.secondary.reserved + bondReserveCost,
    current: actor.classResources.secondary.current - bondReserveCost,
  };

  return {
    ...actor,
    classResources: {
      primary: clampPoolToAvailable(
        actor.classResources.primary,
        actor.classResources.primary.current - manaCost,
      ),
      secondary: nextBond,
    },
  };
}

export function releaseSummonerBond(
  actor: ActorState,
  releasedReserve: number,
  options?: {
    readonly spendExtraBondForUltimate?: number;
    readonly destroyedInCombat?: boolean;
    readonly restoreFreedToCurrent?: boolean;
  },
): ActorState {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  const extraCost = options?.spendExtraBondForUltimate ?? 0;
  if (extraCost > actor.classResources.secondary.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:BOND');
  }

  const actualRelease = Math.min(
    actor.classResources.secondary.reserved,
    Math.max(0, releasedReserve),
  );
  const nextReserved = actor.classResources.secondary.reserved - actualRelease;
  // If destroyed violently in combat, reserved Bond unlocks as SPENT (0 refunded until rest)!
  const shouldRefund =
    options?.destroyedInCombat === true ? false : options?.restoreFreedToCurrent !== false;
  const refund = shouldRefund ? actualRelease : 0;
  const maxAvail = Math.max(0, actor.classResources.secondary.max - nextReserved);

  return {
    ...actor,
    classResources: {
      ...actor.classResources,
      secondary: {
        ...actor.classResources.secondary,
        reserved: nextReserved,
        current: Math.min(maxAvail, actor.classResources.secondary.current - extraCost + refund),
      },
    },
  };
}

export function applyDamageToSummonedEntity(
  actor: ActorState,
  summonInstanceId: string,
  rawDamage: number,
): { readonly actor: ActorState; readonly entityDestroyed: boolean } {
  const entity = actor.activeClassStates.activeSummons.find(
    (s) => s.instanceId === summonInstanceId,
  );
  if (entity === undefined) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.summoner.entity_not_found');
  }
  const absorbedByTemp = Math.min(entity.tempHp, Math.max(0, rawDamage));
  const remaining = Math.max(0, rawDamage - absorbedByTemp);
  const nextHp = Math.max(0, entity.hpCurrent - remaining);

  if (nextHp === 0) {
    const remainingSummons = actor.activeClassStates.activeSummons.filter(
      (s) => s.instanceId !== summonInstanceId,
    );
    const bondUpdated = releaseSummonerBond(actor, entity.bondReserved, {
      destroyedInCombat: true,
    });
    return {
      actor: {
        ...bondUpdated,
        activeClassStates: {
          ...bondUpdated.activeClassStates,
          activeSummons: remainingSummons,
        },
      },
      entityDestroyed: true,
    };
  }

  return {
    actor: {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        activeSummons: actor.activeClassStates.activeSummons.map((s) =>
          s.instanceId === summonInstanceId
            ? { ...s, tempHp: entity.tempHp - absorbedByTemp, hpCurrent: nextHp }
            : s,
        ),
      },
    },
    entityDestroyed: false,
  };
}

export type SummonerSymbiosisSenseId =
  | 'SYMBIOSIS_HOUND_SCENT'
  | 'SYMBIOSIS_SHADOW_EYES'
  | 'SYMBIOSIS_RUNIC_TREMORSENSE'
  | 'SYMBIOSIS_ETHER_RESONANCE'
  | 'SYMBIOSIS_VEIL_TRUESIGHT';

export function executeSummonerSymbiosisSense(
  rng: RngCursor,
  actor: ActorState,
  senseId: SummonerSymbiosisSenseId,
  targetDc = 14,
): { readonly checkResult: D20CheckResult; readonly autoRevealedIllusions: boolean } {
  if (actor.classId !== 'SUMMONER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_summoner');
  }
  const hasMatchingBoundOrActive =
    actor.activeClassStates.activeSummons.some(
      (s) => SUMMON_ENTITY_PROFILES[s.spellId]?.symbiosisSenseId === senseId,
    ) ||
    actor.activeClassStates.boundSummonSpellIds.some(
      (id) => SUMMON_ENTITY_PROFILES[id]?.symbiosisSenseId === senseId,
    );

  if (!hasMatchingBoundOrActive) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.summoner.symbiosis_entity_not_bound:${senseId}`,
    );
  }

  const sheet = computeActorSheet(actor);
  const intMod = Math.max(0, sheet.abilityModifiers.INT);
  const baseSkillMod =
    senseId === 'SYMBIOSIS_HOUND_SCENT'
      ? sheet.skillModifiers.PERCEPTION
      : senseId === 'SYMBIOSIS_RUNIC_TREMORSENSE'
        ? sheet.skillModifiers.INVESTIGATION
        : senseId === 'SYMBIOSIS_ETHER_RESONANCE'
          ? sheet.skillModifiers.ARCANA
          : sheet.skillModifiers.INSIGHT;

  const checkResult = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    targetDcOrAc: targetDc + sheet.checkDcPenalty,
    modifiers: [
      { sourceKey: `symbiosis.${senseId.toLowerCase()}`, value: baseSkillMod + intMod + 2 },
    ],
    advantageSources: 1,
    disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
  });

  return {
    checkResult,
    autoRevealedIllusions: senseId === 'SYMBIOSIS_VEIL_TRUESIGHT' && actor.level >= 13,
  };
}
