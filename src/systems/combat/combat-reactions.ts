import type { ActorState } from '../../core/contracts/actor-state.js';
import type { DamageType } from '../../core/contracts/combat-and-items.js';
import type {
  CombatEncounterState,
  CombatReactionOption,
  CombatReactionOptionId,
  CombatReactionTrigger,
  PendingReactionWindow,
} from '../../core/contracts/combat-encounter.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { applyDamageToActor } from '../../rules/actor/actor-damage.js';
import { computeActorSheet } from '../../rules/actor/actor-sheet.js';
import { executeHybridTechnique } from '../../rules/classes/hybrid/hybrid-technique-runner.js';
import { executeMartialTechnique } from '../../rules/classes/martial/martial-technique-runner.js';
import { rollD20Check } from '../../rules/dice/d20-resolution.js';
import { resolveActorSpellCast } from '../../rules/spells/spell-casting.js';
import { isActorIncapacitated } from './combat-state.js';
import { resolveSingleWeaponStrike } from './combat-weapon-resolver.js';

export function buildVoluntaryReactionOptions(
  reactor: ActorState,
  triggerKind: CombatReactionTrigger,
): readonly CombatReactionOption[] {
  if (isActorIncapacitated(reactor)) {
    return [];
  }
  // Conditions such as ELECTROCUTED block reactions via blockedActionTags
  const reactorSheet = computeActorSheet(reactor);
  if (reactorSheet.blockedActionTags.includes('REACTIONS')) {
    return [];
  }

  const options: CombatReactionOption[] = [];

  if (triggerKind === 'INCOMING_HIT' || triggerKind === 'INCOMING_ATTACK') {
    if (reactor.classId === 'WARRIOR' && reactor.classResources.secondary.current >= 1) {
      options.push({
        optionId: 'WARRIOR_DEFENSIVE_PARRY',
        labelKey: 'combat.reaction.warrior_defensive_parry',
        resourceCostSummary: '1 ADRENALINE',
      });
    }
    if (
      reactor.classId === 'WARRIOR' &&
      reactor.level >= 15 &&
      reactor.classResources.secondary.current >= 1 &&
      triggerKind === 'INCOMING_HIT'
    ) {
      options.push({
        optionId: 'WARRIOR_RELENTLESS_RIPOSTE',
        labelKey: 'combat.reaction.warrior_relentless_riposte',
        resourceCostSummary: '1 ADRENALINE',
      });
    }
    const uncannyDodgeCost = reactor.level >= 11 ? 3 : 2;
    if (
      reactor.classId === 'ROGUE' &&
      reactor.level >= 5 &&
      reactor.classResources.primary.current >= uncannyDodgeCost &&
      triggerKind === 'INCOMING_HIT'
    ) {
      options.push({
        optionId: 'ROGUE_UNCANNY_DODGE',
        labelKey: 'combat.reaction.rogue_uncanny_dodge',
        resourceCostSummary: `${uncannyDodgeCost} VIGOR`,
      });
    }
    if (
      reactor.classId === 'RANGER' &&
      reactor.level >= 7 &&
      reactor.classResources.primary.current >= 2 &&
      triggerKind === 'INCOMING_HIT'
    ) {
      options.push({
        optionId: 'RANGER_SLAYER_COUNTER',
        labelKey: 'combat.reaction.ranger_slayer_counter',
        resourceCostSummary: '2 VIGOR',
      });
    }
    if (
      reactor.classId === 'MAGE' &&
      reactor.knownSpellIds.includes('ARCANE_AEGIS') &&
      !reactor.activeClassStates.arcaneAegisActive &&
      reactor.classResources.primary.current >= 2
    ) {
      options.push({
        optionId: 'MAGE_ARCANE_AEGIS',
        labelKey: 'combat.reaction.mage_arcane_aegis',
        resourceCostSummary: '2 MANA',
      });
    }
    if (
      reactor.classId === 'SUMMONER' &&
      reactor.activeClassStates.activeSummons.some((s) => s.hpCurrent > 0)
    ) {
      options.push({
        optionId: 'SUMMONER_LIVING_SHIELD',
        labelKey: 'combat.reaction.summoner_living_shield',
        resourceCostSummary: 'd20 INTERPOSE',
      });
    }
  } else if (triggerKind === 'INCOMING_SPELL') {
    if (
      reactor.classId === 'SUMMONER' &&
      reactor.activeClassStates.activeSummons.some((s) => s.hpCurrent > 0)
    ) {
      options.push({
        optionId: 'SUMMONER_LIVING_SHIELD',
        labelKey: 'combat.reaction.summoner_living_shield',
        resourceCostSummary: 'd20 INTERPOSE',
      });
    }
  } else if (triggerKind === 'ENEMY_LEAVING_MELEE') {
    options.push({
      optionId: 'OPPORTUNITY_ATTACK',
      labelKey: 'combat.reaction.opportunity_attack',
      resourceCostSummary: '1 REACTION',
    });
  }

  if (options.length === 0) {
    return [];
  }

  options.push({
    optionId: 'DECLINE',
    labelKey: 'combat.reaction.decline',
    resourceCostSummary: '0',
  });

  return options;
}

export function createPendingReactionWindow(
  encounter: CombatEncounterState,
  reactor: ActorState,
  triggerSourceActorId: string,
  triggerKind: CombatReactionTrigger,
  incomingDamage: number,
  incomingDamageType: DamageType | null,
  incomingAttackTotal: number | null,
  incomingIsCritical: boolean,
): PendingReactionWindow | null {
  const participant = encounter.participants[reactor.id];
  if (participant === undefined || participant.controlMode !== 'PLAYER_MANUAL') {
    return null;
  }
  if (participant.turnEconomy.reactionUsed) {
    return null;
  }
  const availableOptions = buildVoluntaryReactionOptions(reactor, triggerKind);
  if (availableOptions.length === 0) {
    return null;
  }

  return {
    windowId: `rx_${encounter.roundNumber}_${reactor.id}_${triggerSourceActorId}`,
    reactorActorId: reactor.id,
    triggerSourceActorId,
    triggerKind,
    incomingDamage,
    incomingDamageType,
    incomingAttackTotal,
    incomingIsCritical,
    availableOptions,
  };
}

export interface ReactionResolutionOutcome {
  readonly reactor: ActorState;
  readonly attacker: ActorState;
  readonly reactionConsumed: boolean;
  readonly finalDamageTaken: number;
  readonly counterDamageDealt: number;
  readonly checkResults: readonly D20CheckResult[];
  readonly detailKey: string;
}

export function resolveVoluntaryReactionChoice(
  rng: RngCursor,
  window: PendingReactionWindow,
  chosenOptionId: CombatReactionOptionId,
  reactor: ActorState,
  attacker: ActorState,
  currentClockSeconds: number,
): ReactionResolutionOutcome {
  let workingReactor = reactor;
  let workingAttacker = attacker;
  let adjustedIncomingDamage = window.incomingDamage;
  let reactionConsumed = false;
  let counterDamageDealt = 0;
  const checkResults: D20CheckResult[] = [];
  let detailKey = 'combat.reaction.declined';

  if (chosenOptionId === 'WARRIOR_DEFENSIVE_PARRY') {
    const res = executeMartialTechnique(rng, workingReactor, {
      techniqueId: 'WARRIOR_DEFENSIVE_PARRY',
      inCombat: true,
      incomingDamage: adjustedIncomingDamage,
    });
    workingReactor = res.actor;
    adjustedIncomingDamage = Math.max(0, adjustedIncomingDamage - res.damageMitigated);
    reactionConsumed = true;
    detailKey = 'combat.reaction.warrior_defensive_parry';
  } else if (chosenOptionId === 'WARRIOR_RELENTLESS_RIPOSTE') {
    const res = executeMartialTechnique(rng, workingReactor, {
      techniqueId: 'WARRIOR_RELENTLESS_RIPOSTE',
      inCombat: true,
      targetActor: workingAttacker,
    });
    workingReactor = res.actor;
    reactionConsumed = true;
    if (res.checkOrSaveResult !== null) {
      checkResults.push(res.checkOrSaveResult);
    }
    if (res.counterDamageDealt > 0) {
      const dmg = applyDamageToActor(workingAttacker, res.counterDamageDealt, {
        damageType: 'SLASHING',
        causeKey: 'combat.riposte',
        currentClockSeconds,
        rng,
      });
      workingAttacker = dmg.actor;
      counterDamageDealt = dmg.effectiveDamage;
    }
    detailKey = 'combat.reaction.warrior_relentless_riposte';
  } else if (chosenOptionId === 'ROGUE_UNCANNY_DODGE') {
    const res = executeMartialTechnique(rng, workingReactor, {
      techniqueId: 'ROGUE_UNCANNY_DODGE',
      inCombat: true,
      incomingDamage: adjustedIncomingDamage,
    });
    workingReactor = res.actor;
    adjustedIncomingDamage = Math.max(0, adjustedIncomingDamage - res.damageMitigated);
    reactionConsumed = true;
    detailKey = 'combat.reaction.rogue_uncanny_dodge';
  } else if (chosenOptionId === 'RANGER_SLAYER_COUNTER') {
    const res = executeHybridTechnique(rng, workingReactor, {
      techniqueId: 'RANGER_SLAYER_COUNTER',
      inCombat: true,
      targetActor: workingAttacker,
    });
    workingReactor = res.actor;
    reactionConsumed = true;
    checkResults.push(...res.checkResults);
    if (res.damageDealt > 0) {
      const dmg = applyDamageToActor(workingAttacker, res.damageDealt, {
        damageType: res.damageType ?? 'PIERCING',
        causeKey: 'combat.ranger_counter',
        currentClockSeconds,
        rng,
      });
      workingAttacker = dmg.actor;
      counterDamageDealt = dmg.effectiveDamage;
    }
    detailKey = 'combat.reaction.ranger_slayer_counter';
  } else if (chosenOptionId === 'MAGE_ARCANE_AEGIS') {
    const castRes = resolveActorSpellCast(workingReactor, 'ARCANE_AEGIS', { inCombat: true });
    workingReactor = castRes.actor;
    reactionConsumed = true;
    const boostedAc = computeActorSheet(workingReactor).armorClass;
    if (
      !window.incomingIsCritical &&
      window.incomingAttackTotal !== null &&
      window.incomingAttackTotal < boostedAc
    ) {
      adjustedIncomingDamage = 0;
    }
    detailKey = 'combat.reaction.mage_arcane_aegis';
  } else if (chosenOptionId === 'SUMMONER_LIVING_SHIELD') {
    reactionConsumed = true;
    const sheet = computeActorSheet(workingReactor);
    const interposeDc = Math.max(12, Math.floor((window.incomingAttackTotal ?? 15) * 0.8));
    const check = rollD20Check(rng, {
      category: 'ABILITY_CHECK',
      modifiers: [
        { sourceKey: 'sheet.int', value: sheet.abilityModifiers.INT },
        { sourceKey: 'sheet.proficiency', value: sheet.proficiencyBonus },
      ],
      targetDcOrAc: interposeDc,
    });
    checkResults.push(check);

    const succeeded = check.outcome === 'SUCCESS' || check.outcome === 'CRITICAL_SUCCESS';
    const livingIdx = workingReactor.activeClassStates.activeSummons.findIndex(
      (s) => s.hpCurrent > 0,
    );
    if (succeeded && livingIdx !== -1) {
      const targetSummon = workingReactor.activeClassStates.activeSummons[livingIdx];
      if (targetSummon !== undefined) {
        const remainingSummonHp = Math.max(0, targetSummon.hpCurrent - adjustedIncomingDamage);
        const nextSummons =
          remainingSummonHp > 0
            ? workingReactor.activeClassStates.activeSummons.map((s, idx) =>
                idx === livingIdx ? { ...s, hpCurrent: remainingSummonHp } : s,
              )
            : workingReactor.activeClassStates.activeSummons.filter((_, idx) => idx !== livingIdx);
        workingReactor = {
          ...workingReactor,
          activeClassStates: {
            ...workingReactor.activeClassStates,
            activeSummons: nextSummons,
          },
        };
        adjustedIncomingDamage = 0;
        detailKey = 'combat.reaction.summoner_living_shield_success';
      }
    } else {
      detailKey = 'combat.reaction.summoner_living_shield_failed';
    }
  } else if (chosenOptionId === 'OPPORTUNITY_ATTACK') {
    reactionConsumed = true;
    const mainWeapon =
      workingReactor.equipment.mainHand !== null
        ? workingReactor.inventory.find((i) => i.instanceId === workingReactor.equipment.mainHand)
        : undefined;
    const strikeRes = resolveSingleWeaponStrike(rng, workingReactor, workingAttacker, mainWeapon, {
      causeKey: `combat.opportunity:${workingReactor.id}`,
      sourceKey: 'combat.opportunity_attack',
      currentClockSeconds,
      addAbilityModToDamage: true,
    });
    workingAttacker = strikeRes.target;
    counterDamageDealt = strikeRes.damageDealt;
    checkResults.push(...strikeRes.checkResults);
    detailKey = strikeRes.hit
      ? 'combat.reaction.opportunity_attack_hit'
      : 'combat.reaction.opportunity_attack_miss';
  }

  let finalDamageTaken = 0;
  if (adjustedIncomingDamage > 0 && workingReactor.vitality.lifeState !== 'DEAD') {
    const dmgRes = applyDamageToActor(workingReactor, adjustedIncomingDamage, {
      ...(window.incomingDamageType !== null ? { damageType: window.incomingDamageType } : {}),
      isCriticalHit: window.incomingIsCritical,
      causeKey: `combat.attack:${workingAttacker.id}`,
      currentClockSeconds,
      rng,
    });
    workingReactor = dmgRes.actor;
    finalDamageTaken = dmgRes.effectiveDamage;
    if (dmgRes.concentrationCheckResult !== null && dmgRes.concentrationCheckResult !== undefined) {
      checkResults.push(dmgRes.concentrationCheckResult);
    }
  }

  return {
    reactor: workingReactor,
    attacker: workingAttacker,
    reactionConsumed,
    finalDamageTaken,
    counterDamageDealt,
    checkResults,
    detailKey,
  };
}
