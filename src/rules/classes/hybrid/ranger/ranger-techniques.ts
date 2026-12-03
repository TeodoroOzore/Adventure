import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { moveActorCombatPosition } from '../../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import {
  type ExecuteHybridTechniqueInput,
  type ExecuteHybridTechniqueResult,
  type HybridTechniqueDefinition,
  spendHybridResources,
} from '../hybrid-technique-types.js';
import {
  executeBeastCompanionCommandAttack,
  tameRangerBeastCompanion,
} from './ranger-beast-companion.js';
import {
  castRangerHuntersMark,
  executeRangerMarkedAttack,
  triggerRangerSnareTrap,
} from './ranger-mechanics.js';

export const RANGER_TECHNIQUES = {
  RANGER_TAME_BEAST: {
    id: 'RANGER_TAME_BEAST',
    classId: 'RANGER',
    minLevel: 1,
    actionType: 'ACTION',
    nameKey: 'technique.name.ranger_tame_beast',
  },
  RANGER_HUNTERS_MARK: {
    id: 'RANGER_HUNTERS_MARK',
    classId: 'RANGER',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.ranger_hunters_mark',
  },
  RANGER_SNARE_TRAP: {
    id: 'RANGER_SNARE_TRAP',
    classId: 'RANGER',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.ranger_snare_trap',
  },
  RANGER_COMPANION_COMMAND: {
    id: 'RANGER_COMPANION_COMMAND',
    classId: 'RANGER',
    minLevel: 2,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.ranger_companion_command',
  },
  RANGER_PREDATOR_STRIKE: {
    id: 'RANGER_PREDATOR_STRIKE',
    classId: 'RANGER',
    minLevel: 3,
    actionType: 'ACTION',
    nameKey: 'technique.name.ranger_predator_strike',
  },
  RANGER_SLAYER_COUNTER: {
    id: 'RANGER_SLAYER_COUNTER',
    classId: 'RANGER',
    minLevel: 7,
    actionType: 'REACTION',
    nameKey: 'technique.name.ranger_slayer_counter',
  },
  RANGER_NATURAL_VEIL: {
    id: 'RANGER_NATURAL_VEIL',
    classId: 'RANGER',
    minLevel: 10,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.ranger_natural_veil',
  },
  RANGER_VOLLEY_WHIRLWIND: {
    id: 'RANGER_VOLLEY_WHIRLWIND',
    classId: 'RANGER',
    minLevel: 11,
    actionType: 'ACTION',
    nameKey: 'technique.name.ranger_volley_whirlwind',
  },
  RANGER_UNCANNY_EVASION: {
    id: 'RANGER_UNCANNY_EVASION',
    classId: 'RANGER',
    minLevel: 15,
    actionType: 'REACTION',
    nameKey: 'technique.name.ranger_uncanny_evasion',
  },
} as const satisfies Record<string, HybridTechniqueDefinition>;

export function executeRangerTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteHybridTechniqueInput,
  baseEmpty: ExecuteHybridTechniqueResult,
): ExecuteHybridTechniqueResult {
  switch (input.techniqueId) {
    case 'RANGER_TAME_BEAST': {
      const nextRes = spendHybridResources(actor, 2, 2);
      const tamedRes = tameRangerBeastCompanion(
        rng,
        { ...actor, classResources: nextRes },
        {
          speciesId: input.beastSpeciesId ?? 'BLIZZARD_WOLF',
          name: input.beastName ?? 'Colmillo Gris',
          family: input.beastFamily ?? 'FEROCIOUS',
          ...(input.beastTargetLevel !== undefined ? { beastLevel: input.beastTargetLevel } : {}),
          ...(input.hasBaitOrTrapAdvantage !== undefined
            ? { hasBaitOrTrapAdvantage: input.hasBaitOrTrapAdvantage }
            : {}),
        },
      );
      return {
        ...baseEmpty,
        actor: tamedRes.actor,
        checkResults: [tamedRes.checkResult],
      };
    }

    case 'RANGER_HUNTERS_MARK': {
      const targetId = input.targetActor?.id ?? 'quarry_target';
      const marked = castRangerHuntersMark(actor, targetId, 2);
      return { ...baseEmpty, actor: marked };
    }

    case 'RANGER_SNARE_TRAP': {
      const usedTraps = actor.activeClassStates.combatTechniqueUses.ranger_snare_uses ?? 0;
      if (usedTraps >= 2) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.ranger.snare_trap_combat_limit_reached',
        );
      }
      const hasCunningBeast =
        actor.activeClassStates.activeBeastCompanion?.family === 'CUNNING' &&
        actor.activeClassStates.activeBeastCompanion.lifeState === 'ALIVE';
      const vigorCost = hasCunningBeast ? 1 : 2;
      const nextRes = spendHybridResources(actor, vigorCost, 0);
      const baseDc =
        8 +
        sheet.proficiencyBonus +
        Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.WIS);
      const effectiveDc = baseDc + (hasCunningBeast ? 2 : 0);
      const newTrap = {
        trapId: `snare_${usedTraps + 1}`,
        diceCount: (actor.level >= 11 ? 3 : 2) as 2 | 3,
        dc: effectiveDc,
        cunningEnhanced: hasCunningBeast,
      };

      const placedActor: ActorState = {
        ...actor,
        classResources: nextRes,
        activeClassStates: {
          ...actor.activeClassStates,
          activeSnareTraps: [...actor.activeClassStates.activeSnareTraps, newTrap],
          combatTechniqueUses: {
            ...actor.activeClassStates.combatTechniqueUses,
            ranger_snare_uses: usedTraps + 1,
          },
        },
      };

      if (input.targetActor !== undefined) {
        const triggered = triggerRangerSnareTrap(rng, placedActor, input.targetActor);
        return {
          ...baseEmpty,
          actor: triggered.ranger,
          targetActor: triggered.target,
          checkResults: [triggered.saveResult],
          damageDealt: triggered.damageDealt,
          damageType: 'PIERCING',
        };
      }

      return { ...baseEmpty, actor: placedActor };
    }

    case 'RANGER_COMPANION_COMMAND': {
      if (input.targetActor === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_required');
      }
      const nextRes = spendHybridResources(actor, 1, 0);
      const cmdRes = executeBeastCompanionCommandAttack(
        rng,
        { ...actor, classResources: nextRes },
        input.targetActor,
      );
      return {
        ...baseEmpty,
        actor: cmdRes.actor,
        targetActor: cmdRes.target,
        checkResults: cmdRes.checkResults,
        damageDealt: cmdRes.damageDealt,
        damageType: cmdRes.damageType,
      };
    }

    case 'RANGER_PREDATOR_STRIKE': {
      if (input.targetActor === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_required');
      }
      const markRes = executeRangerMarkedAttack(actor, input.targetActor.id, 2);
      const targetSheet = computeActorSheet(input.targetActor);
      const mainId = actor.equipment.mainHand;
      const offId = actor.equipment.offHand;
      const weapon =
        mainId !== null ? actor.inventory.find((i) => i.instanceId === mainId) : undefined;
      const offWeapon =
        offId !== null ? actor.inventory.find((i) => i.instanceId === offId) : undefined;

      const atkMod = Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.STR);
      const wisBonus = Math.max(1, sheet.abilityModifiers.WIS);
      const isMarkedOrBleeding =
        markRes.isQuarryMarked ||
        input.targetActor.conditions.some((c) => c.conditionId === 'BLEEDING');
      const capstoneWisBonus = actor.level >= 20 && isMarkedOrBleeding ? wisBonus : 0;

      const strikes = sheet.progression.attacksPerAction;
      const hasNickDualWield =
        offWeapon?.category === 'WEAPON' &&
        (offWeapon.weaponProperties ?? []).includes('LIGHT') &&
        offWeapon.weaponMastery === 'NICK';

      const checks: D20CheckResult[] = [];
      let totalDmg = 0;
      let markApplied = false;
      let colossusApplied = false;

      const totalAttacks = strikes + (hasNickDualWield ? 1 : 0);
      for (let i = 0; i < totalAttacks; i += 1) {
        const activeWpn = i >= strikes && hasNickDualWield ? offWeapon : weapon;
        const roll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: targetSheet.armorClass,
          modifiers: [
            { sourceKey: 'ability.attack', value: atkMod },
            { sourceKey: 'ranger.predator_wis', value: wisBonus },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
            ...(capstoneWisBonus > 0
              ? [{ sourceKey: 'ranger.capstone_wis', value: capstoneWisBonus }]
              : []),
          ],
          advantageSources: markRes.actor.activeClassStates.rangerNaturalVeilAdvantage ? 1 : 0,
        });
        checks.push(roll);
        if (!roll.succeeded) continue;

        const wpnSides = activeWpn?.weaponDamageSides ?? 8;
        const wpnCount = activeWpn?.weaponDamageCount ?? 1;
        const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        let hitDmg = atkMod + sheet.equipmentAttackAndDamageBonus + capstoneWisBonus;
        for (let d = 0; d < wpnCount * critMult; d += 1) {
          hitDmg += rng.nextInt(1, wpnSides);
        }
        if (!markApplied && markRes.bonusMarkDieSides !== null) {
          for (let d = 0; d < critMult; d += 1) {
            hitDmg += rng.nextInt(1, markRes.bonusMarkDieSides);
          }
          markApplied = true;
        }
        if (!colossusApplied && input.targetActor.vitality.hpCurrent < targetSheet.maxHp) {
          for (let d = 0; d < critMult; d += 1) {
            hitDmg += rng.nextInt(1, 8);
          }
          colossusApplied = true;
        }
        totalDmg += Math.max(1, hitDmg);
      }

      // Coordinated Bite/Strike when an active Tamed Beast Companion fights alongside the Ranger!
      let secondaryCompanionDmg = 0;
      const comp = markRes.actor.activeClassStates.activeBeastCompanion;
      if (comp !== null && comp.lifeState === 'ALIVE' && totalDmg > 0) {
        const compDie = comp.stage === 'APEX' ? 10 : comp.stage === 'ALPHA' ? 8 : 6;
        secondaryCompanionDmg = rng.nextInt(1, compDie) + 2 + Math.floor(comp.level / 4);
      }

      const clearedVeilActor: ActorState = {
        ...markRes.actor,
        activeClassStates: {
          ...markRes.actor.activeClassStates,
          rangerNaturalVeilAdvantage: false,
        },
      };

      return {
        ...baseEmpty,
        actor: clearedVeilActor,
        checkResults: checks,
        damageDealt: totalDmg + secondaryCompanionDmg,
        secondarySplashDamage: secondaryCompanionDmg,
        damageType: weapon?.weaponDamageType ?? 'PIERCING',
      };
    }

    case 'RANGER_SLAYER_COUNTER': {
      const nextRes = spendHybridResources(actor, 2, 0);
      let dmg = 0;
      const checks: D20CheckResult[] = [];
      const mainId = actor.equipment.mainHand;
      const weapon =
        mainId !== null ? actor.inventory.find((i) => i.instanceId === mainId) : undefined;

      if (input.targetActor !== undefined) {
        const targetSheet = computeActorSheet(input.targetActor);
        const atkMod = Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.STR);
        const check = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: targetSheet.armorClass,
          modifiers: [
            { sourceKey: 'ability.attack', value: atkMod },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
          ],
        });
        checks.push(check);
        if (check.succeeded) {
          const wpnSides = weapon?.weaponDamageSides ?? 8;
          const wpnCount = weapon?.weaponDamageCount ?? 1;
          const critMult = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
          dmg = atkMod + sheet.equipmentAttackAndDamageBonus;
          for (let d = 0; d < wpnCount * critMult; d += 1) {
            dmg += rng.nextInt(1, wpnSides);
          }
        }
      }
      return {
        ...baseEmpty,
        actor: { ...actor, classResources: nextRes },
        checkResults: checks,
        damageDealt: dmg,
        damageType: weapon?.weaponDamageType ?? 'PIERCING',
        damageReduced: 2,
      };
    }

    case 'RANGER_NATURAL_VEIL': {
      const maxVeils = actor.level >= 17 ? 2 : 1;
      const used = actor.activeClassStates.combatTechniqueUses.ranger_veil_uses ?? 0;
      if (used >= maxVeils) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.ranger.veil_combat_limit_reached',
        );
      }
      const isFreeCapstoneVeil = actor.level >= 20 && used === 0;
      const nextRes = isFreeCapstoneVeil ? actor.classResources : spendHybridResources(actor, 2, 2);
      const tempGrant = actor.level + Math.max(1, sheet.abilityModifiers.WIS);
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          vitality: {
            ...actor.vitality,
            tempHp: Math.max(actor.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...actor.activeClassStates,
            slowedPositionLock: false,
            rangerNaturalVeilAdvantage: true,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              ranger_veil_uses: used + 1,
            },
          },
        },
      };
    }

    case 'RANGER_VOLLEY_WHIRLWIND': {
      const nextRes = spendHybridResources(actor, 3, 2);
      const targets = [
        ...(input.targetActor !== undefined ? [input.targetActor] : []),
        ...(input.secondaryTargets ?? []),
      ].slice(0, 3);
      if (targets.length === 0) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_required');
      }
      const mainId = actor.equipment.mainHand;
      const weapon =
        mainId !== null ? actor.inventory.find((i) => i.instanceId === mainId) : undefined;
      const wpnSides = weapon?.weaponDamageSides ?? 8;
      const wpnCount = weapon?.weaponDamageCount ?? 1;
      const atkMod = Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.STR);

      const checks: D20CheckResult[] = [];
      let totalDmg = 0;
      for (const foe of targets) {
        const foeSheet = computeActorSheet(foe);
        const roll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: foeSheet.armorClass,
          modifiers: [
            { sourceKey: 'ability.attack', value: atkMod },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
          ],
        });
        checks.push(roll);
        if (roll.succeeded) {
          const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
          let hit = atkMod + sheet.equipmentAttackAndDamageBonus;
          for (let d = 0; d < wpnCount * critMult; d += 1) {
            hit += rng.nextInt(1, wpnSides);
          }
          for (let d = 0; d < critMult; d += 1) {
            hit += rng.nextInt(1, 8);
          }
          totalDmg += Math.max(1, hit);
        }
      }

      return {
        ...baseEmpty,
        actor: { ...actor, classResources: nextRes },
        checkResults: checks,
        damageDealt: totalDmg,
        damageType: weapon?.weaponDamageType ?? 'PIERCING',
      };
    }

    case 'RANGER_UNCANNY_EVASION': {
      const nextRes = spendHybridResources(actor, 2, 0);
      let movedActor: ActorState = { ...actor, classResources: nextRes };
      if (input.repositionToBand !== undefined) {
        movedActor = moveActorCombatPosition(movedActor, input.repositionToBand, {
          viaFreeSpellReposition: true,
          maxBandsAllowed: 1,
        });
      }
      return {
        ...baseEmpty,
        actor: movedActor,
        damageReduced: Math.max(5, actor.level + Math.max(0, sheet.abilityModifiers.WIS)),
      };
    }
    default:
      return baseEmpty;
  }
}
