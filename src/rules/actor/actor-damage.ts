import type { ActorState } from '../../core/contracts/actor-state.js';
import { type DamageType, PHYSICAL_DAMAGE_TYPES } from '../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import { getRaceDefinition } from '../ancestries/ancestry-registry.js';
import { SHAMAN_TOTEM_CATALOG } from '../classes/hybrid/shaman/shaman-mechanics.js';
import { getDruidWildShapeFormSpec } from '../classes/mystic/druid/druid-wild-shapes.js';
import { createAppliedCondition } from '../conditions/condition-catalog.js';
import { resolveDamageMitigation } from '../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { resolveSpellConcentrationSaveOnDamage } from '../spells/mage-external-study.js';
import { SUMMON_ENTITY_PROFILES } from '../spells/summon-entity-profiles.js';
import { computeActorSheet } from './actor-sheet.js';
import { removeConditionById, upsertConditionList } from './actor-types.js';

export interface DamageOutcome {
  readonly actor: ActorState;
  readonly effectiveDamage: number;
  readonly triggeredRelentlessEndurance: boolean;
  readonly enteredAgony: boolean;
  readonly diedPermanently: boolean;
  readonly concentrationCheckResult?: D20CheckResult | null;
  readonly lostConcentration?: boolean;
}

export function applyDamageToActor(
  actor: ActorState,
  rawDamage: number,
  options?: {
    readonly damageType?: DamageType;
    readonly isCriticalHit?: boolean;
    readonly causeKey?: string;
    readonly currentClockSeconds?: number;
    readonly rng?: RngCursor;
  },
): DamageOutcome {
  if (!Number.isSafeInteger(rawDamage) || rawDamage < 0) {
    throw new RangeError(`Damage must be a non-negative integer, got ${rawDamage}.`);
  }
  if (actor.vitality.lifeState === 'DEAD' || rawDamage === 0) {
    return {
      actor,
      effectiveDamage: 0,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
      concentrationCheckResult: null,
      lostConcentration: false,
    };
  }

  const sheet = computeActorSheet(actor);
  const damageType = options?.damageType ?? 'SLASHING';
  const mitigated = resolveDamageMitigation(rawDamage, damageType, sheet.mitigationProfile);

  const activeWildShape = getDruidWildShapeFormSpec(actor.activeClassStates.wildShapeFormId);
  const beastPhysRed =
    activeWildShape !== null &&
    !activeWildShape.isMinorAspect &&
    (PHYSICAL_DAMAGE_TYPES as readonly string[]).includes(damageType)
      ? activeWildShape.physicalDamageReduction
      : 0;
  let maxGolemFlatRed = 0;
  for (const sum of actor.activeClassStates.activeSummons) {
    const prof = SUMMON_ENTITY_PROFILES[sum.spellId];
    if (prof !== undefined && prof.passiveOwnerFlatDamageReduction > maxGolemFlatRed) {
      maxGolemFlatRed = prof.passiveOwnerFlatDamageReduction;
    }
  }
  const isPhysDmg = (PHYSICAL_DAMAGE_TYPES as readonly string[]).includes(damageType);
  let shamanTotemFlatRed = 0;
  if (isPhysDmg) {
    for (const tid of actor.activeClassStates.activeTotemIds) {
      const tSpec = SHAMAN_TOTEM_CATALOG[tid as keyof typeof SHAMAN_TOTEM_CATALOG];
      if (tSpec !== undefined) {
        shamanTotemFlatRed += tSpec.flatPhysicalReduction;
      }
    }
  }
  const equippedArmorForRed =
    actor.equipment.armor !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.armor)
      : undefined;
  const equippedOffForRed =
    actor.equipment.offHand !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
      : undefined;
  const paladinSanctifiedPlateRed =
    isPhysDmg &&
    actor.classId === 'PALADIN' &&
    actor.level >= 17 &&
    (equippedArmorForRed?.armorWeightClass === 'MEDIUM' ||
      equippedArmorForRed?.armorWeightClass === 'HEAVY' ||
      equippedOffForRed?.category === 'SHIELD')
      ? 2
      : 0;

  const prayerRed = actor.activeClassStates.prayerDamageReduction;
  const totalFlatReduction =
    beastPhysRed + maxGolemFlatRed + prayerRed + shamanTotemFlatRed + paladinSanctifiedPlateRed;
  const effectiveDamage = Math.max(0, mitigated.effectiveDamage - totalFlatReduction);

  let nextActiveClassStates = {
    ...actor.activeClassStates,
    ...(prayerRed > 0 ? { prayerDamageReduction: 0 } : {}),
    ...(damageType === 'FIRE' || damageType === 'ACID'
      ? { suppressedRegenUntilSecond: (options?.currentClockSeconds ?? 0) + TIME_SECONDS.MINUTE }
      : {}),
  };

  if (effectiveDamage === 0) {
    return {
      actor: { ...actor, activeClassStates: nextActiveClassStates },
      effectiveDamage: 0,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
      concentrationCheckResult: null,
      lostConcentration: false,
    };
  }

  const causeKey = options?.causeKey ?? 'damage.unknown';
  const isCriticalHit = options?.isCriticalHit ?? false;
  const raceDef = getRaceDefinition(actor.raceId);

  const finalizeAliveConcentration = (damagedActor: ActorState): DamageOutcome => {
    if (
      options?.rng === undefined ||
      damagedActor.activeClassStates.activeConcentrationSpellId === null
    ) {
      return {
        actor: damagedActor,
        effectiveDamage,
        triggeredRelentlessEndurance: false,
        enteredAgony: false,
        diedPermanently: false,
        concentrationCheckResult: null,
        lostConcentration: false,
      };
    }
    const mainHandItem =
      damagedActor.equipment.mainHand !== null
        ? damagedActor.inventory.find((i) => i.instanceId === damagedActor.equipment.mainHand)
        : undefined;
    const offHandItem =
      damagedActor.equipment.offHand !== null
        ? damagedActor.inventory.find((i) => i.instanceId === damagedActor.equipment.offHand)
        : undefined;
    const hasShieldOrFocus =
      mainHandItem?.category === 'FOCUS' ||
      mainHandItem?.weaponCategory === 'ARCANE_FOCUS_STAFF' ||
      offHandItem?.category === 'SHIELD' ||
      offHandItem?.category === 'FOCUS';

    const paladinShieldConcBonus =
      damagedActor.classId === 'PALADIN' &&
      damagedActor.level >= 2 &&
      offHandItem?.category === 'SHIELD'
        ? 1
        : 0;

    const concRes = resolveSpellConcentrationSaveOnDamage(
      options.rng,
      damagedActor,
      effectiveDamage,
      {
        conSaveModifier: sheet.savingThrowModifiers.CON + paladinShieldConcBonus,
        effectiveIntMod: sheet.abilityModifiers.INT,
        effectiveWisMod: sheet.abilityModifiers.WIS,
        hasShieldOrFocus,
      },
    );
    return {
      actor: concRes.actor,
      effectiveDamage,
      triggeredRelentlessEndurance: false,
      enteredAgony: false,
      diedPermanently: false,
      concentrationCheckResult: concRes.checkResult,
      lostConcentration: !concRes.maintainedConcentration,
    };
  };

  if (actor.vitality.hpCurrent > 0) {
    const absorbedByTemp = Math.min(actor.vitality.tempHp, effectiveDamage);
    const nextTempHp = actor.vitality.tempHp - absorbedByTemp;
    const remainingDamage = effectiveDamage - absorbedByTemp;
    const nextHp = Math.max(0, actor.vitality.hpCurrent - remainingDamage);

    // Druid Wild Shape reverts automatically when tempHp drops to 0 if a full beast form was active
    if (
      nextTempHp === 0 &&
      actor.vitality.tempHp > 0 &&
      activeWildShape !== null &&
      !activeWildShape.isMinorAspect
    ) {
      nextActiveClassStates = {
        ...nextActiveClassStates,
        wildShapeFormId: null,
      };
    }

    if (nextHp === 0) {
      const usedRelentless = actor.racialTraitUses.relentless_endurance ?? 0;
      if (usedRelentless < raceDef.relentlessEnduranceUsesPerLongRest) {
        const survivedActor: ActorState = {
          ...actor,
          activeClassStates: nextActiveClassStates,
          racialTraitUses: {
            ...actor.racialTraitUses,
            relentless_endurance: usedRelentless + 1,
          },
          vitality: {
            ...actor.vitality,
            hpCurrent: 1,
            tempHp: 0,
            lifeState: 'ALIVE',
          },
        };
        const concOutcome = finalizeAliveConcentration(survivedActor);
        return {
          ...concOutcome,
          triggeredRelentlessEndurance: true,
        };
      }

      // Priest Lv 13+ Death Ward of Faith (2 FAITH, 1/longRest)
      const usedPriestWard = actor.racialTraitUses.priest_death_ward_used ?? 0;
      if (
        actor.classId === 'PRIEST' &&
        actor.level >= 13 &&
        usedPriestWard < 1 &&
        actor.classResources.secondary.current >= 2
      ) {
        const survivedPriest: ActorState = {
          ...actor,
          activeClassStates: nextActiveClassStates,
          racialTraitUses: {
            ...actor.racialTraitUses,
            priest_death_ward_used: 1,
          },
          classResources: {
            ...actor.classResources,
            secondary: {
              ...actor.classResources.secondary,
              current: actor.classResources.secondary.current - 2,
            },
          },
          vitality: {
            ...actor.vitality,
            hpCurrent: Math.max(1, 1 + sheet.abilityModifiers.WIS),
            tempHp: 0,
            lifeState: 'ALIVE',
          },
        };
        return finalizeAliveConcentration(survivedPriest);
      }

      // Shaman Lv 13+ Ancestral Rebirth Ward (1/longRest -> stays at 1 HP + level + WIS tempHp instead of AGONY!)
      const usedShamanRebirth =
        actor.activeClassStates.longRestTechniqueUses.shaman_ancestral_rebirth ?? 0;
      if (actor.classId === 'SHAMAN' && actor.level >= 13 && usedShamanRebirth < 1) {
        const survivedShaman: ActorState = {
          ...actor,
          activeClassStates: {
            ...nextActiveClassStates,
            longRestTechniqueUses: {
              ...nextActiveClassStates.longRestTechniqueUses,
              shaman_ancestral_rebirth: 1,
            },
          },
          vitality: {
            ...actor.vitality,
            hpCurrent: 1,
            tempHp: actor.level + Math.max(1, sheet.abilityModifiers.WIS),
            lifeState: 'ALIVE',
          },
        };
        return finalizeAliveConcentration(survivedShaman);
      }

      // Shaman Lv 13+ Ancestral Rebirth Ward (consumes 1 active totem, 1/longRest)
      const usedShamanWard = actor.racialTraitUses.shaman_ancestral_rebirth_used ?? 0;
      if (
        actor.classId === 'SHAMAN' &&
        actor.level >= 13 &&
        usedShamanWard < 1 &&
        nextActiveClassStates.activeTotemIds.length >= 1
      ) {
        const survivedShaman: ActorState = {
          ...actor,
          activeClassStates: {
            ...nextActiveClassStates,
            activeTotemIds: nextActiveClassStates.activeTotemIds.slice(1),
          },
          racialTraitUses: {
            ...actor.racialTraitUses,
            shaman_ancestral_rebirth_used: 1,
          },
          vitality: {
            ...actor.vitality,
            hpCurrent: 2 * actor.level + Math.max(1, sheet.abilityModifiers.WIS),
            tempHp: 0,
            lifeState: 'ALIVE',
          },
        };
        return finalizeAliveConcentration(survivedShaman);
      }

      const hadConc = nextActiveClassStates.activeConcentrationSpellId !== null;
      const nextConditions = upsertConditionList(
        actor.conditions,
        createAppliedCondition({
          conditionId: 'AGONY',
          severity: 1,
          sourceKey: causeKey,
        }),
      );
      return {
        actor: {
          ...actor,
          activeClassStates: {
            ...nextActiveClassStates,
            activeConcentrationSpellId: null,
          },
          conditions: nextConditions,
          vitality: {
            ...actor.vitality,
            hpCurrent: 0,
            tempHp: 0,
            lifeState: 'AGONY',
            deathSaves: { successes: 0, failures: 0 },
          },
        },
        effectiveDamage,
        triggeredRelentlessEndurance: false,
        enteredAgony: true,
        diedPermanently: false,
        concentrationCheckResult: null,
        lostConcentration: hadConc,
      };
    }

    return finalizeAliveConcentration({
      ...actor,
      activeClassStates: nextActiveClassStates,
      vitality: {
        ...actor.vitality,
        hpCurrent: nextHp,
        tempHp: nextTempHp,
      },
    });
  }

  const addedFailures = isCriticalHit ? 2 : 1;
  const totalFailures = Math.min(3, actor.vitality.deathSaves.failures + addedFailures);
  const diedPermanently = totalFailures >= 3;
  const hadConc = nextActiveClassStates.activeConcentrationSpellId !== null;

  const nextConditions = diedPermanently
    ? removeConditionById(actor.conditions, 'AGONY')
    : upsertConditionList(
        actor.conditions,
        createAppliedCondition({ conditionId: 'AGONY', severity: 1, sourceKey: causeKey }),
      );

  return {
    actor: {
      ...actor,
      activeClassStates: {
        ...nextActiveClassStates,
        activeConcentrationSpellId: null,
      },
      conditions: nextConditions,
      vitality: {
        ...actor.vitality,
        lifeState: diedPermanently ? 'DEAD' : 'AGONY',
        deathSaves: {
          successes: actor.vitality.deathSaves.successes,
          failures: totalFailures,
        },
        causeOfDeathKey: diedPermanently ? causeKey : null,
      },
    },
    effectiveDamage,
    triggeredRelentlessEndurance: false,
    enteredAgony: actor.vitality.lifeState === 'STABILIZED' && !diedPermanently,
    diedPermanently,
    concentrationCheckResult: null,
    lostConcentration: hadConc,
  };
}
