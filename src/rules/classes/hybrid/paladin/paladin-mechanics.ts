import type { ActorState } from '../../../../core/contracts/actor-state.js';
import {
  PALADIN_FLAME_STANCES,
  type PaladinFlameStance,
} from '../../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { resolveWeaponMasteryEffect } from '../../../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { getClassProgressionAtLevel } from '../../class-registry.js';
import { spendHybridResources } from '../hybrid-technique-types.js';

export function setPaladinFlameStance(actor: ActorState, stance: PaladinFlameStance): ActorState {
  if (actor.classId !== 'PALADIN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_paladin');
  }
  if (!(PALADIN_FLAME_STANCES as readonly string[]).includes(stance)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.paladin.invalid_flame_stance');
  }
  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      paladinFlameStance: stance,
    },
  };
}

export function executePaladinOathSmite(
  actor: ActorState,
  smiteRank = 1,
  options?: {
    readonly polarity?: 'RADIANT' | 'NECROTIC';
    readonly targetIsSwornOrProfane?: boolean;
  },
): {
  readonly actor: ActorState;
  readonly smiteRank: 0 | 1 | 2 | 3;
  readonly vigorSpent: number;
  readonly manaSpent: number;
  readonly bonusDamageDiceCount: number;
  readonly bonusDamageDieSides: 6 | 8;
  readonly resonanceTempHpGranted: number;
  readonly resonanceBonusDamage: number;
  readonly damageType: DamageType;
} {
  if (actor.classId !== 'PALADIN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_paladin');
  }

  const sheet = computeActorSheet(actor);
  const chaMod = sheet.abilityModifiers.CHA;
  const polarity: 'RADIANT' | 'NECROTIC' = options?.polarity ?? 'RADIANT';

  // Level 1 Minor Oath Flash (2 MANA -> 1d6 RADIANT or NECROTIC, making MANA active at Lv 1!)
  if (actor.level === 1 || smiteRank === 0) {
    if (smiteRank > 1) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.paladin.smite_rank_locked:${smiteRank}`,
      );
    }
    const nextRes = spendHybridResources(actor, 0, 2);
    return {
      actor: { ...actor, classResources: nextRes },
      smiteRank: 0,
      vigorSpent: 0,
      manaSpent: 2,
      bonusDamageDiceCount: 1,
      bonusDamageDieSides: 6,
      resonanceTempHpGranted: 0,
      resonanceBonusDamage: 0,
      damageType: polarity,
    };
  }

  if (smiteRank < 1 || smiteRank > 3) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.paladin.invalid_smite_rank');
  }

  const prog = getClassProgressionAtLevel('PALADIN', actor.level, actor.subclassOrPactId);
  if (smiteRank > prog.maxSpellRank) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.paladin.smite_rank_locked:${smiteRank}`,
    );
  }

  const vigorCost = 2;
  const manaCost = smiteRank === 3 ? 10 : smiteRank === 2 ? 6 : 3;
  const nextRes = spendHybridResources(actor, vigorCost, manaCost);

  const baseDice = smiteRank + 1; // Rk I -> 2d8, Rk II -> 3d8, Rk III -> 4d8
  const targetIsSworn = options?.targetIsSwornOrProfane === true;
  const bonusDamageDiceCount = Math.min(5, baseDice + (targetIsSworn ? 1 : 0));

  const stance = actor.activeClassStates.paladinFlameStance;
  const resonanceTempHpGranted =
    stance === 'SACRED_FLAME' && polarity === 'RADIANT' ? Math.max(2, chaMod) : 0;
  const resonanceBonusDamage =
    stance === 'ASHEN_PYRE' && polarity === 'NECROTIC' ? Math.max(1, chaMod) : 0;

  const nextTempHp =
    resonanceTempHpGranted > 0
      ? Math.max(actor.vitality.tempHp, resonanceTempHpGranted)
      : actor.vitality.tempHp;

  return {
    actor: {
      ...actor,
      classResources: nextRes,
      vitality: {
        ...actor.vitality,
        tempHp: nextTempHp,
      },
    },
    smiteRank: smiteRank as 1 | 2 | 3,
    vigorSpent: vigorCost,
    manaSpent: manaCost,
    bonusDamageDiceCount,
    bonusDamageDieSides: 8,
    resonanceTempHpGranted,
    resonanceBonusDamage,
    damageType: polarity,
  };
}

export function resolvePaladinWeaponStrike(
  rng: RngCursor,
  attacker: ActorState,
  target: ActorState,
  options?: {
    readonly smiteRank?: 1 | 2 | 3;
    readonly polarity?: 'RADIANT' | 'NECROTIC';
  },
): {
  readonly attacker: ActorState;
  readonly target: ActorState;
  readonly attackRolls: readonly D20CheckResult[];
  readonly totalDamage: number;
  readonly passiveStrikeDamageType: 'RADIANT' | 'NECROTIC';
  readonly smiteApplied: boolean;
} {
  if (attacker.classId !== 'PALADIN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_paladin');
  }
  const sheet = computeActorSheet(attacker);
  const targetSheet = computeActorSheet(target);
  const mainId = attacker.equipment.mainHand;
  const weapon =
    mainId !== null ? attacker.inventory.find((i) => i.instanceId === mainId) : undefined;
  const usesDex =
    weapon?.isFinesseWeapon === true && sheet.abilityModifiers.DEX > sheet.abilityModifiers.STR;
  const atkMod = usesDex ? sheet.abilityModifiers.DEX : sheet.abilityModifiers.STR;
  const isSwornTarget = attacker.activeClassStates.swornEnemyTargetId === target.id;
  const targetIsWounded = target.vitality.hpCurrent < targetSheet.maxHp;
  const strikes = sheet.progression.attacksPerAction;
  const stance = attacker.activeClassStates.paladinFlameStance;
  const passiveStrikeDamageType: 'RADIANT' | 'NECROTIC' =
    stance === 'ASHEN_PYRE' ? 'NECROTIC' : 'RADIANT';

  let workingAttacker = attacker;
  let totalDamage = 0;
  let smiteApplied = false;
  const rolls: D20CheckResult[] = [];

  for (let i = 0; i < strikes; i += 1) {
    const roll = rollD20Check(rng, {
      category: 'ATTACK_ROLL',
      targetDcOrAc: targetSheet.armorClass,
      modifiers: [
        { sourceKey: usesDex ? 'ability.dex' : 'ability.str', value: atkMod },
        { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
        ...(sheet.equipmentAttackAndDamageBonus !== 0
          ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
          : []),
      ],
      advantageSources: isSwornTarget ? 1 : 0,
      disadvantageSources: sheet.disadvantageOnAttacks ? 1 : 0,
    });
    rolls.push(roll);

    if (!roll.succeeded) {
      if (weapon !== undefined && roll.outcome !== 'CRITICAL_FAILURE') {
        const mastery = resolveWeaponMasteryEffect({
          weapon,
          attackOutcome: roll.outcome,
          attackAbilityModifier: atkMod,
          proficiencyBonus: sheet.proficiencyBonus,
          targetActorId: target.id,
          attackerHasMasteredWeapon: sheet.activeWeaponMasteries.includes(weapon.templateId),
          attackerPosition: attacker.combatPosition,
          targetPosition: target.combatPosition,
        });
        totalDamage += mastery.grazeDamageOnMiss;
      }
      continue;
    }

    const baseSides = weapon?.weaponDamageSides ?? 8;
    const baseCount = weapon?.weaponDamageCount ?? 1;
    const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
    let strikeDmg = atkMod + sheet.equipmentAttackAndDamageBonus;
    for (let d = 0; d < baseCount * critMult; d += 1) {
      strikeDmg += rng.nextInt(1, baseSides);
    }

    // Ashen Pyre passive punitive edge against wounded or sworn targets (+1 Lv 1-10 -> +2 Lv 11+)
    if (stance === 'ASHEN_PYRE' && (targetIsWounded || isSwornTarget)) {
      strikeDmg += workingAttacker.level >= 11 ? 2 : 1;
    }

    // Lv 11 Improved Oath Strikes (+1d8 passive Radiant in Sacred Flame / Necrotic in Ashen Pyre!)
    if (workingAttacker.level >= 11) {
      for (let d = 0; d < critMult; d += 1) {
        strikeDmg += rng.nextInt(1, 8);
      }
    }

    // Max 1/turn Oath Smite on hit!
    if (
      !smiteApplied &&
      options?.smiteRank !== undefined &&
      (workingAttacker.activeClassStates.combatTechniqueUses.paladin_smite_turn ?? 0) < 1
    ) {
      const smiteRes = executePaladinOathSmite(workingAttacker, options.smiteRank, {
        ...(options.polarity !== undefined ? { polarity: options.polarity } : {}),
        targetIsSwornOrProfane: isSwornTarget,
      });
      workingAttacker = {
        ...smiteRes.actor,
        activeClassStates: {
          ...smiteRes.actor.activeClassStates,
          combatTechniqueUses: {
            ...smiteRes.actor.activeClassStates.combatTechniqueUses,
            paladin_smite_turn: 1,
          },
        },
      };
      for (let d = 0; d < smiteRes.bonusDamageDiceCount * critMult; d += 1) {
        strikeDmg += rng.nextInt(1, smiteRes.bonusDamageDieSides);
      }
      strikeDmg += smiteRes.resonanceBonusDamage;
      smiteApplied = true;
    }

    totalDamage += Math.max(1, strikeDmg);
  }

  return {
    attacker: workingAttacker,
    target,
    attackRolls: rolls,
    totalDamage,
    passiveStrikeDamageType,
    smiteApplied,
  };
}
