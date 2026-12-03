import type { ActorState } from '../../core/contracts/actor-state.js';
import {
  SORCERER_NATURAL_ELEMENTS,
  type SorcererNaturalElement,
  type SpellCastingTime,
} from '../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../core/contracts/combat-and-items.js';
import { TIME_SECONDS } from '../../core/time/world-clock.js';
import { calculateAbilityModifier } from '../dice/d20-resolution.js';
import { getCantripDiceMultiplier } from '../progression/level-and-feats.js';
import {
  type CastSpellOptions,
  type CastSpellOutcome,
  prepareSpellCastResources,
} from './spell-casting-resources.js';
import { isNativeClassSpell } from './spell-catalog.js';
import { SUMMON_ENTITY_PROFILES } from './summon-entity-profiles.js';

export type { CastSpellOptions, CastSpellOutcome };

export function resolveActorSpellCast(
  actor: ActorState,
  spellId: string,
  options?: CastSpellOptions,
): CastSpellOutcome {
  const prep = prepareSpellCastResources(actor, spellId, options);
  const {
    spell,
    variant,
    prog,
    asRitual,
    isSubtle,
    metamagicMods,
    isCrossClassMageCast,
    erudDcPts,
    useMageSovereignSurge,
    faithSpent,
    metamagicSpent,
    favorSpent,
    warlockFavorDcBonus,
    warlockFavorBonusDice,
    totalManaCost,
    manaReservedForSummon,
    bondReserved,
    nextPrimary,
    nextSecondary,
    nextCombatUses,
    nextRacialUses,
  } = prep;
  let nextActiveSummons = prep.nextActiveSummons;

  // Warlock Exclusive Spell Evolution (STRICTLY Tier 1 if cast by non-Warlock such as Mage!)
  const warlockEvolutionTier: 1 | 2 | 3 =
    actor.classId === 'WARLOCK' ? prog.warlockSpellEvolutionTier : 1;

  let effectiveDieSides = spell.baseDieSides;
  const cantripMult = spell.rank === 0 ? getCantripDiceMultiplier(actor.level) : 1;
  let effectiveDiceCount =
    spell.baseDiceCount > 0
      ? spell.baseDiceCount * cantripMult + (variant?.bonusDiceCount ?? 0) + warlockFavorBonusDice
      : 0;

  if (warlockEvolutionTier >= 2) {
    switch (spell.id) {
      case 'ARCANE_DISCHARGE':
        if (warlockEvolutionTier === 3 && options?.targetIsHexed === true) {
          effectiveDiceCount += 1;
        }
        break;
      case 'BLOOD_HEX':
        if (warlockEvolutionTier === 2) {
          effectiveDieSides = 8;
        } else {
          effectiveDiceCount = 2;
          effectiveDieSides = 6;
        }
        break;
      case 'HELLFIRE_REBUKE':
        effectiveDiceCount = warlockEvolutionTier === 3 ? 4 : 3;
        break;
      case 'VOID_MIRE_HUNGER':
        effectiveDiceCount = warlockEvolutionTier === 3 ? 6 : 5;
        effectiveDieSides = 8;
        break;
      case 'SHADOW_OF_TORMENT':
        effectiveDiceCount = warlockEvolutionTier === 3 ? 6 : 5;
        break;
      case 'CRUSHING_MIRE_HEX':
        effectiveDiceCount = warlockEvolutionTier === 3 ? 4 : 3;
        effectiveDieSides = warlockEvolutionTier === 3 ? 8 : 6;
        break;
      case 'ENFEEBLING_CURSE':
        effectiveDiceCount = warlockEvolutionTier === 3 ? 4 : 3;
        effectiveDieSides = 8;
        break;
      case 'ABYSSAL_RIFT_DECREE':
        if (warlockEvolutionTier === 3) {
          effectiveDiceCount = 12;
        }
        break;
      default:
        break;
    }
  }

  if (
    actor.classId === 'SORCERER' &&
    metamagicMods.includes('EMPOWERED_SPELL') &&
    effectiveDiceCount > 0
  ) {
    effectiveDiceCount += 1;
  }

  // Summoner Tether-Linked Offensive Spells scale with active summons!
  let grantsSpellAttackAdvantage = false;
  if (actor.classId === 'SUMMONER') {
    const activeCount = nextActiveSummons.length;
    if (spell.id === 'CONVERGENT_TETHER_ARC') {
      effectiveDiceCount += activeCount;
    } else if (spell.id === 'TRIANGULATED_CROSSFIRE_LANCE' && activeCount >= 2) {
      effectiveDiceCount += 2;
      grantsSpellAttackAdvantage = true;
    }
  }
  if (actor.classId === 'SORCERER' && actor.activeClassStates.innateSorceryRoundsRemaining > 0) {
    if (spell.resolutionMode === 'SPELL_ATTACK' && isNativeClassSpell(spell, 'SORCERER')) {
      grantsSpellAttackAdvantage = true;
    }
  }
  if (actor.activeClassStates.prayerAdvantageActive) {
    grantsSpellAttackAdvantage = true;
  }

  // Resolve Effective Damage Type & Sorcerer Adaptive Elemental Attunement
  let effectiveDamageType: DamageType | null = variant?.overrideDamageType ?? spell.damageType;
  let nextElementalAttunement = actor.activeClassStates.activeElementalAttunement;
  if (actor.classId === 'SORCERER') {
    if (
      metamagicMods.includes('TRANSMUTED_SPELL') &&
      options?.sorcererTransmutedElement !== undefined
    ) {
      effectiveDamageType = options.sorcererTransmutedElement;
      nextElementalAttunement = options.sorcererTransmutedElement;
    } else if (
      spell.id === 'CHAOS_ELEMENTAL_BOLT' ||
      spell.id === 'REACTIVE_ESSENCE_SHIELD' ||
      spell.id === 'PRIMORDIAL_OVERLOAD_BURST' ||
      spell.id === 'BLOODLINE_CATACLYSM_NOVA' ||
      spell.id === 'PRIMORDIAL_SUPERCELL_CONVERGENCE'
    ) {
      effectiveDamageType = nextElementalAttunement;
    } else if (
      spell.rank >= 1 &&
      effectiveDamageType !== null &&
      (SORCERER_NATURAL_ELEMENTS as readonly string[]).includes(effectiveDamageType)
    ) {
      nextElementalAttunement = effectiveDamageType as SorcererNaturalElement;
    }
  }

  let effectiveInflictsConditionId =
    variant?.overrideInflictsConditionId ?? spell.inflictsConditionId;
  if (actor.classId === 'SORCERER' && metamagicMods.includes('CATALYTIC_STATUS_SPELL')) {
    const elemToCond: Record<SorcererNaturalElement, string> = {
      FIRE: 'BURNED',
      LIGHTNING: 'ELECTROCUTED',
      POISON: 'POISONED',
      COLD: 'FROZEN',
    };
    const statusTargetElem =
      effectiveDamageType !== null &&
      (SORCERER_NATURAL_ELEMENTS as readonly string[]).includes(effectiveDamageType)
        ? (effectiveDamageType as SorcererNaturalElement)
        : nextElementalAttunement;
    effectiveInflictsConditionId = elemToCond[statusTargetElem];
  }

  // Class flat damage / healing modifiers
  const intMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.INT));
  const wisMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.WIS));
  const chaMod = Math.max(0, calculateAbilityModifier(actor.baseAttributes.CHA));

  let effectiveFlatBonus = 0;
  if (
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    prog.mageHasPotentEvocation &&
    spell.rank >= 1 &&
    effectiveDamageType !== null
  ) {
    effectiveFlatBonus += intMod;
  } else if (actor.classId === 'PRIEST') {
    if (spell.healsHp && actor.level >= 6) {
      effectiveFlatBonus += wisMod;
    } else if (spell.rank === 0 && effectiveDamageType !== null && actor.level >= 7) {
      effectiveFlatBonus += wisMod;
    }
  } else if (actor.classId === 'SORCERER') {
    if (
      actor.level >= 5 &&
      effectiveDamageType === nextElementalAttunement &&
      effectiveDiceCount > 0
    ) {
      effectiveFlatBonus += chaMod;
    }
  } else if (actor.classId === 'WARLOCK') {
    if (
      spell.id === 'ARCANE_DISCHARGE' &&
      (warlockEvolutionTier >= 2 ||
        actor.activeClassStates.unlockedWarlockInvocations.includes(
          'INVOCATION_AGONIZING_REPULSION',
        ))
    ) {
      effectiveFlatBonus += chaMod;
    } else if (favorSpent > 0 && effectiveDiceCount > 0) {
      effectiveFlatBonus += chaMod;
    }
  } else if (actor.classId === 'SUMMONER') {
    if (spell.id === 'TETHER_PULSE' && nextActiveSummons.length >= 2) {
      effectiveFlatBonus += intMod;
    } else if (actor.level >= 14 && effectiveDamageType !== null) {
      const families = new Set(nextActiveSummons.map((s) => s.family));
      if (families.size >= 2) {
        effectiveFlatBonus += 4;
      }
    }
  }

  // Summoner Elemental Spell Replication (50% dice when an ELEMENTAL or SOVEREIGN_AVATAR is active)
  let replicatedElementalDiceCount = 0;
  if (
    actor.classId === 'SUMMONER' &&
    spell.resolutionMode !== 'SUMMON_ENTITY' &&
    effectiveDamageType !== null &&
    effectiveDiceCount > 0
  ) {
    const hasReplicatingEntity = nextActiveSummons.some(
      (s) => SUMMON_ENTITY_PROFILES[s.spellId]?.replicatesOwnerOffensiveSpells === true,
    );
    if (hasReplicatingEntity) {
      replicatedElementalDiceCount = Math.max(1, Math.floor(effectiveDiceCount / 2));
    }
  }

  // Summoner TETHER_PULSE / SYNAPTIC_CHAIN_CATACLYSM heal active summons
  if (actor.classId === 'SUMMONER' && nextActiveSummons.length > 0) {
    if (spell.id === 'TETHER_PULSE') {
      const healAmt = Math.max(1, actor.level >= 11 ? intMod * 2 : intMod);
      nextActiveSummons = nextActiveSummons.map((s, idx) =>
        idx === 0 ? { ...s, hpCurrent: Math.min(s.hpMax, s.hpCurrent + healAmt) } : s,
      );
    } else if (spell.id === 'SYNAPTIC_CHAIN_CATACLYSM') {
      nextActiveSummons = nextActiveSummons.map((s) => ({
        ...s,
        hpCurrent: Math.min(s.hpMax, s.hpCurrent + 9),
      }));
    } else if (spell.id === 'CONVERGENT_TETHER_ARC') {
      nextActiveSummons = nextActiveSummons.map((s) =>
        s.family === 'CONSTRUCT' ? { ...s, tempHp: Math.max(s.tempHp, 5) } : s,
      );
    }
  }

  // Overchannel & Supreme Healing checks
  const overchannelMaximized =
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    actor.activeClassStates.overchannelPrimed &&
    spell.rank >= 1 &&
    spell.rank <= 4 &&
    effectiveDamageType !== null &&
    effectiveDiceCount > 0;

  const healingMaximized =
    actor.classId === 'PRIEST' &&
    actor.level >= 17 &&
    spell.healsHp &&
    spell.rank >= 1 &&
    spell.rank <= 4;

  // Defensive Wards & Self-Heal / TempHP updates
  let nextTempHp = actor.vitality.tempHp;
  let nextHpCurrent = actor.vitality.hpCurrent;
  if (spell.id === 'GRIMOIRE_SIGIL_WARD' && actor.classId === 'MAGE') {
    const wardGrant = actor.level * 2 + intMod + (actor.level >= 3 ? intMod : 0);
    nextTempHp = Math.max(nextTempHp, wardGrant);
  } else if (spell.id === 'ARCANE_MATRIX_RECALL' && actor.classId === 'MAGE') {
    nextTempHp = Math.max(nextTempHp, actor.level + intMod);
  } else if (spell.id === 'REACTIVE_ESSENCE_SHIELD' && actor.classId === 'SORCERER') {
    nextTempHp = Math.max(nextTempHp, actor.level + chaMod);
  } else if (spell.id === 'HELLFIRE_REBUKE' && warlockEvolutionTier === 3) {
    nextTempHp = Math.max(nextTempHp, actor.level + chaMod);
  } else if (favorSpent > 0) {
    nextTempHp = Math.max(nextTempHp, actor.level + chaMod);
  }
  if (
    actor.classId === 'MAGE' &&
    !isCrossClassMageCast &&
    actor.level >= 10 &&
    spell.isDefensiveWard
  ) {
    nextTempHp = Math.max(nextTempHp, actor.level + intMod);
  }
  if (spell.id === 'SAVAGE_FANG_SURGE' && actor.classId === 'DRUID') {
    nextHpCurrent = Math.min(actor.vitality.hpBaseMax, nextHpCurrent + 4 + wisMod);
  }
  if (actor.classId === 'PRIEST' && actor.level >= 6 && spell.healsHp && spell.rank >= 1) {
    const blessedSelfHeal = 2 + spell.rank + Math.floor(wisMod / 2);
    nextHpCurrent = Math.min(actor.vitality.hpBaseMax, nextHpCurrent + blessedSelfHeal);
  }

  // Active Concentration tracking:
  // - Summoner entities use BOND reservation without overwriting activeConcentrationSpellId!
  // - Warlock Tier 3 BLOOD_HEX no longer requires concentration!
  const requiresActiveConc =
    spell.requiresConcentration &&
    !(actor.classId === 'SUMMONER' && spell.resolutionMode === 'SUMMON_ENTITY') &&
    !(actor.classId === 'WARLOCK' && warlockEvolutionTier === 3 && spell.id === 'BLOOD_HEX');

  const nextActiveConcId = requiresActiveConc
    ? spell.id
    : actor.activeClassStates.activeConcentrationSpellId;

  const ritualDuration =
    (actor.classId === 'MAGE' && actor.level >= 2) ||
    (actor.classId === 'PRIEST' && actor.level >= 2) ||
    (actor.classId === 'DRUID' && actor.level >= 2)
      ? 30 * TIME_SECONDS.MINUTE
      : actor.classId === 'WARLOCK' && actor.activeClassStates.activePactBoon === 'PACT_TOME'
        ? 20 * TIME_SECONDS.MINUTE
        : TIME_SECONDS.RITUAL;

  const effectiveCastingTime: SpellCastingTime =
    actor.classId === 'SORCERER' && metamagicMods.includes('QUICKENED_SPELL')
      ? 'BONUS_ACTION'
      : spell.castingTime;

  const innateSorceryDcBonus =
    actor.classId === 'SORCERER' &&
    actor.activeClassStates.innateSorceryRoundsRemaining > 0 &&
    isNativeClassSpell(spell, 'SORCERER')
      ? 1
      : 0;
  const summonerDualFamilyDcBonus =
    actor.classId === 'SUMMONER' &&
    actor.level >= 14 &&
    new Set(nextActiveSummons.map((s) => s.family)).size >= 2
      ? 1
      : 0;
  const summonerTitanDcBonus =
    actor.classId === 'SUMMONER' &&
    nextActiveSummons.some((s) => s.spellId === 'SUMMON_ELEMENTAL_TITAN')
      ? 1
      : 0;

  const bardVirtuosoDcBonus =
    actor.classId === 'BARD' && actor.level >= 18 && spell.tradition === 'ENCHANTMENT' ? 1 : 0;

  const spellDcBonusFromErudition = erudDcPts + (useMageSovereignSurge ? 1 : 0);
  const totalBonusSpellDc =
    spellDcBonusFromErudition +
    warlockFavorDcBonus +
    innateSorceryDcBonus +
    summonerDualFamilyDcBonus +
    summonerTitanDcBonus +
    bardVirtuosoDcBonus;

  const cleanedConditions =
    spell.id === 'ARCANE_MATRIX_RECALL'
      ? actor.conditions.filter((c) => c.conditionId !== 'SHAKEN')
      : actor.conditions;

  return {
    actor: {
      ...actor,
      conditions: cleanedConditions,
      combatPosition: options?.repositionToBand ?? actor.combatPosition,
      racialTraitUses: nextRacialUses,
      vitality: {
        ...actor.vitality,
        hpCurrent: nextHpCurrent,
        tempHp: nextTempHp,
      },
      activeClassStates: {
        ...actor.activeClassStates,
        activeConcentrationSpellId: nextActiveConcId,
        mageArmorActive:
          spell.id === 'MAGE_WARDING_ARMOR' ? true : actor.activeClassStates.mageArmorActive,
        arcaneAegisActive:
          spell.id === 'ARCANE_AEGIS' ? true : actor.activeClassStates.arcaneAegisActive,
        oathSteedActive:
          spell.id === 'OATH_STEED_BOND' ? true : actor.activeClassStates.oathSteedActive,
        overchannelPrimed: overchannelMaximized ? false : actor.activeClassStates.overchannelPrimed,
        prayerAdvantageActive: false,
        activeElementalAttunement: nextElementalAttunement,
        activeSummons: nextActiveSummons,
        combatTechniqueUses: nextCombatUses,
        slowedPositionLock:
          options?.repositionToBand !== undefined
            ? false
            : actor.activeClassStates.slowedPositionLock,
      },
      classResources: {
        primary: nextPrimary,
        secondary: nextSecondary,
      },
    },
    spell,
    isCrossClassMageCast,
    manaSpent: totalManaCost,
    faithSpent,
    metamagicSpent,
    favorSpent,
    manaReservedForSummon,
    bondReserved,
    spellDcBonusFromErudition,
    totalBonusSpellDc,
    warlockEvolutionTier,
    durationSeconds: asRitual ? ritualDuration : TIME_SECONDS.COMBAT_ROUND,
    effectiveCastingTime,
    effectiveDamageType,
    effectiveDiceCount,
    effectiveDieSides,
    effectiveFlatBonus,
    overchannelMaximized,
    healingMaximized,
    replicatedElementalDiceCount,
    isSubtleUncounterable: isSubtle,
    isTwinnedTarget: actor.classId === 'SORCERER' && metamagicMods.includes('TWINNED_SPELL'),
    imposesHeightenedSaveDisadvantage:
      actor.classId === 'SORCERER' && metamagicMods.includes('HEIGHTENED_SPELL'),
    grantsSpellAttackAdvantage,
    effectiveInflictsConditionId,
  };
}
