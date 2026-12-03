import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { ShamanTotemId } from '../../../../core/contracts/ancestries-and-classes.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { moveActorCombatPosition } from '../../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { evaluateWeaponAttackPositioning } from '../../../damage-and-weapons/combat-positioning.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import {
  type ExecuteHybridTechniqueInput,
  type ExecuteHybridTechniqueResult,
  type HybridTechniqueDefinition,
  spendHybridResources,
} from '../hybrid-technique-types.js';
import {
  SHAMAN_TOTEM_CATALOG,
  deployShamanSpiritTotem,
  getElementalConditionAndSave,
  imbueShamanWeapon,
} from './shaman-mechanics.js';

export const SHAMAN_TECHNIQUES = {
  SHAMAN_IMBUE_WEAPON: {
    id: 'SHAMAN_IMBUE_WEAPON',
    classId: 'SHAMAN',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.shaman_imbue_weapon',
  },
  SHAMAN_DEPLOY_TOTEM: {
    id: 'SHAMAN_DEPLOY_TOTEM',
    classId: 'SHAMAN',
    minLevel: 2,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.shaman_deploy_totem',
  },
  SHAMAN_ANCESTRAL_STRIKE: {
    id: 'SHAMAN_ANCESTRAL_STRIKE',
    classId: 'SHAMAN',
    minLevel: 3,
    actionType: 'ACTION',
    nameKey: 'technique.name.shaman_ancestral_strike',
  },
  SHAMAN_TOTEMIC_OVERPULSE: {
    id: 'SHAMAN_TOTEMIC_OVERPULSE',
    classId: 'SHAMAN',
    minLevel: 6,
    actionType: 'ACTION',
    nameKey: 'technique.name.shaman_totemic_overpulse',
  },
  SHAMAN_SPIRIT_SHIFT: {
    id: 'SHAMAN_SPIRIT_SHIFT',
    classId: 'SHAMAN',
    minLevel: 9,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.shaman_spirit_shift',
  },
  SHAMAN_CONVERGENT_STORM: {
    id: 'SHAMAN_CONVERGENT_STORM',
    classId: 'SHAMAN',
    minLevel: 15,
    actionType: 'ACTION',
    nameKey: 'technique.name.shaman_convergent_storm',
  },
} as const satisfies Record<string, HybridTechniqueDefinition>;

export function executeShamanTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteHybridTechniqueInput,
  baseEmpty: ExecuteHybridTechniqueResult,
): ExecuteHybridTechniqueResult {
  switch (input.techniqueId) {
    case 'SHAMAN_IMBUE_WEAPON': {
      const imbued = imbueShamanWeapon(actor, input.imbuedElement ?? 'LIGHTNING', {
        ...(input.offHandImbuedElement !== undefined
          ? { offHandElement: input.offHandImbuedElement }
          : {}),
        manaCost: 2,
      });
      return { ...baseEmpty, actor: imbued };
    }

    case 'SHAMAN_DEPLOY_TOTEM': {
      const chosenTotem: ShamanTotemId = input.totemId ?? 'TOTEM_EARTHEN_PULSE';
      const deployed = deployShamanSpiritTotem(actor, chosenTotem);
      const spec = SHAMAN_TOTEM_CATALOG[chosenTotem];
      const diceCount = actor.level >= 13 ? 3 : 2;
      const checks: D20CheckResult[] = [];
      let entryDamage = 0;
      let secondarySplash = 0;
      let primaryFoe = input.targetActor ?? null;

      if (primaryFoe !== null) {
        const foeSheet = computeActorSheet(primaryFoe);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 13,
          modifiers: [
            {
              sourceKey: `save.${spec.entrySaveAbility.toLowerCase()}`,
              value: foeSheet.savingThrowModifiers[spec.entrySaveAbility],
            },
          ],
        });
        checks.push(save);
        for (let d = 0; d < diceCount; d += 1) {
          entryDamage += rng.nextInt(1, spec.entryDieSides);
        }
        if (!save.succeeded) {
          primaryFoe = {
            ...primaryFoe,
            conditions: [
              ...primaryFoe.conditions.filter((c) => c.conditionId !== spec.entryConditionId),
              createAppliedCondition({
                conditionId: spec.entryConditionId,
                severity: 1,
                sourceKey: `shaman.totem_entry.${chosenTotem.toLowerCase()}`,
              }),
            ],
          };
        } else {
          entryDamage = Math.floor(entryDamage / 2);
        }
      }

      if (spec.entryAllBands && input.secondaryTargets !== undefined) {
        for (const secFoe of input.secondaryTargets) {
          const secSheet = computeActorSheet(secFoe);
          const secSave = rollD20Check(rng, {
            category: 'SAVING_THROW',
            targetDcOrAc: sheet.spellSaveDc ?? 13,
            modifiers: [{ sourceKey: 'save.con', value: secSheet.savingThrowModifiers.CON }],
          });
          checks.push(secSave);
          let secDmg = 0;
          for (let d = 0; d < diceCount; d += 1) {
            secDmg += rng.nextInt(1, spec.entryDieSides);
          }
          secondarySplash += secSave.succeeded ? Math.floor(secDmg / 2) : secDmg;
        }
      }

      return {
        ...baseEmpty,
        actor: deployed,
        targetActor: primaryFoe,
        checkResults: checks,
        damageDealt: entryDamage,
        secondarySplashDamage: secondarySplash,
        damageType: spec.entryDamageType,
      };
    }

    case 'SHAMAN_ANCESTRAL_STRIKE': {
      if (input.targetActor === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_required');
      }
      // Ancestral Strike spends strictly VIGOR (2 VIGOR, 0 MANA)!
      const nextRes = spendHybridResources(actor, 2, 0);
      const targetSheet = computeActorSheet(input.targetActor);
      const mainId = actor.equipment.mainHand;
      const offId = actor.equipment.offHand;
      const mainWeapon =
        mainId !== null ? actor.inventory.find((i) => i.instanceId === mainId) : undefined;
      const offWeapon =
        offId !== null ? actor.inventory.find((i) => i.instanceId === offId) : undefined;
      const hasSecondWeapon = offWeapon?.category === 'WEAPON';

      if (mainWeapon !== undefined) {
        const pos = evaluateWeaponAttackPositioning({
          weapon: mainWeapon,
          attackerPosition: actor.combatPosition,
          targetPosition: input.targetActor.combatPosition,
        });
        if (!pos.inRange) {
          throw new CommandRejectedError(
            'INVALID_COMMAND_PAYLOAD',
            'error.combat.target_out_of_range',
          );
        }
      }

      const physMod = Math.max(sheet.abilityModifiers.STR, sheet.abilityModifiers.DEX);
      const mainElement = actor.activeClassStates.imbuedElement;
      const atkMod = mainElement !== null ? Math.max(physMod, sheet.abilityModifiers.WIS) : physMod;
      const strikes = sheet.progression.attacksPerAction;
      const hasStormTotem =
        actor.activeClassStates.activeTotemIds.includes('TOTEM_STORM_CONDUCTOR');

      const checks: D20CheckResult[] = [];
      let totalDmg = 0;
      let anyMainHit = false;
      let bonusTechniqueAdded = false;

      for (let i = 0; i < strikes; i += 1) {
        const roll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: targetSheet.armorClass,
          modifiers: [
            { sourceKey: 'shaman.ancestral_attack', value: atkMod },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
          ],
        });
        checks.push(roll);
        if (!roll.succeeded) continue;

        anyMainHit = true;
        const wpnSides = mainWeapon?.weaponDamageSides ?? 8;
        const wpnCount = mainWeapon?.weaponDamageCount ?? 1;
        const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        let hit = atkMod + sheet.equipmentAttackAndDamageBonus;
        for (let d = 0; d < wpnCount * critMult; d += 1) {
          hit += rng.nextInt(1, wpnSides);
        }
        if (mainElement !== null) {
          const imbueSides = actor.level >= 11 ? 6 : 4;
          for (let d = 0; d < critMult; d += 1) {
            hit += rng.nextInt(1, imbueSides);
          }
        }
        if (!bonusTechniqueAdded) {
          for (let d = 0; d < critMult; d += 1) {
            hit += rng.nextInt(1, 8);
          }
          bonusTechniqueAdded = true;
        }
        if (hasStormTotem && i === 0) {
          hit += rng.nextInt(1, 4);
        }
        totalDmg += Math.max(1, hit);
      }

      // Dominant-hand elemental saving throw on primary target!
      let updatedPrimaryTarget = input.targetActor;
      if (anyMainHit && mainElement !== null) {
        const { saveAbility, conditionId } = getElementalConditionAndSave(mainElement);
        const elemSave = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 13,
          modifiers: [
            {
              sourceKey: `save.${saveAbility.toLowerCase()}`,
              value: targetSheet.savingThrowModifiers[saveAbility],
            },
          ],
        });
        checks.push(elemSave);
        if (!elemSave.succeeded) {
          updatedPrimaryTarget = {
            ...updatedPrimaryTarget,
            conditions: [
              ...updatedPrimaryTarget.conditions.filter((c) => c.conditionId !== conditionId),
              createAppliedCondition({
                conditionId,
                severity: 1,
                sourceKey: 'shaman.ancestral_strike_element',
              }),
            ],
          };
        }
      }

      // Dual-Weapon Off-Hand Rule: bounces to adjacent enemy at full damage OR strikes primary target again at 50% damage!
      let bounceSplashDmg = 0;
      if (hasSecondWeapon && offWeapon !== undefined) {
        const adjacentEnemy = input.secondaryTargets?.[0];
        const bounceTarget = adjacentEnemy ?? updatedPrimaryTarget;
        const bounceSheet = computeActorSheet(bounceTarget);
        const offRoll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: bounceSheet.armorClass,
          modifiers: [
            { sourceKey: 'shaman.offhand_bounce', value: atkMod },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
          ],
        });
        checks.push(offRoll);
        if (offRoll.succeeded) {
          const offSides = offWeapon.weaponDamageSides ?? 6;
          const critMult = offRoll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
          let rawOffDmg = atkMod + sheet.equipmentAttackAndDamageBonus;
          for (let d = 0; d < critMult; d += 1) {
            rawOffDmg += rng.nextInt(1, offSides);
          }
          if (actor.activeClassStates.offHandImbuedElement !== null || mainElement !== null) {
            const imbueSides = actor.level >= 11 ? 6 : 4;
            rawOffDmg += rng.nextInt(1, imbueSides);
          }
          if (adjacentEnemy !== undefined) {
            bounceSplashDmg = Math.max(1, rawOffDmg);
          } else {
            const reducedRepeatDmg = Math.max(1, Math.floor(rawOffDmg / 2));
            totalDmg += reducedRepeatDmg;
          }
        }
      }

      return {
        ...baseEmpty,
        actor: { ...actor, classResources: nextRes },
        targetActor: updatedPrimaryTarget,
        checkResults: checks,
        damageDealt: totalDmg,
        secondarySplashDamage: bounceSplashDmg,
        damageType: mainElement ?? mainWeapon?.weaponDamageType ?? 'BLUDGEONING',
      };
    }

    case 'SHAMAN_TOTEMIC_OVERPULSE': {
      const totems = actor.activeClassStates.activeTotemIds;
      if (totems.length === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.shaman.no_active_totems');
      }
      const nextRes = spendHybridResources(actor, 2, 2);
      const nextRounds: Record<string, number> = {};
      for (const tid of totems) {
        nextRounds[tid] = (actor.activeClassStates.activeTotemRounds[tid] ?? 3) + 1;
      }

      let pulseDmg = Math.max(1, sheet.abilityModifiers.WIS);
      for (let i = 0; i < totems.length; i += 1) {
        pulseDmg += rng.nextInt(1, 8);
      }

      const checks: D20CheckResult[] = [];
      if (input.targetActor !== undefined) {
        const foeSheet = computeActorSheet(input.targetActor);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 13,
          modifiers: [{ sourceKey: 'save.con', value: foeSheet.savingThrowModifiers.CON }],
        });
        checks.push(save);
        if (save.succeeded) {
          pulseDmg = Math.floor(pulseDmg / 2);
        }
      }

      const firstSpec = SHAMAN_TOTEM_CATALOG[totems[0] as ShamanTotemId];
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          activeClassStates: {
            ...actor.activeClassStates,
            activeTotemRounds: nextRounds,
          },
        },
        checkResults: checks,
        damageDealt: pulseDmg,
        damageType: firstSpec?.entryDamageType ?? 'THUNDER',
      };
    }

    case 'SHAMAN_SPIRIT_SHIFT': {
      const nextRes = spendHybridResources(actor, 1, 2);
      const tempGrant = Math.max(3, sheet.abilityModifiers.WIS + 2);
      let shifted: ActorState = {
        ...actor,
        classResources: nextRes,
        vitality: {
          ...actor.vitality,
          tempHp: Math.max(actor.vitality.tempHp, tempGrant),
        },
        activeClassStates: {
          ...actor.activeClassStates,
          slowedPositionLock: false,
        },
      };
      if (input.repositionToBand !== undefined) {
        shifted = moveActorCombatPosition(shifted, input.repositionToBand, {
          viaFreeSpellReposition: true,
          maxBandsAllowed: 1,
        });
      }
      return { ...baseEmpty, actor: shifted };
    }

    case 'SHAMAN_CONVERGENT_STORM': {
      if ((actor.activeClassStates.combatTechniqueUses.shaman_convergent_storm ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.shaman.convergent_storm_once_per_combat',
        );
      }
      const totemsCount = actor.activeClassStates.activeTotemIds.length;
      if (totemsCount === 0) {
        throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.shaman.no_active_totems');
      }
      const nextRes = spendHybridResources(actor, 3, 4);
      let dmg = Math.max(1, sheet.abilityModifiers.WIS);
      for (let i = 0; i < 1 + totemsCount; i += 1) {
        dmg += rng.nextInt(1, 10);
      }

      const checks: D20CheckResult[] = [];
      if (input.targetActor !== undefined) {
        const foeSheet = computeActorSheet(input.targetActor);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 15,
          modifiers: [{ sourceKey: 'save.dex', value: foeSheet.savingThrowModifiers.DEX }],
        });
        checks.push(save);
        if (save.succeeded) {
          dmg = Math.floor(dmg / 2);
        }
      }

      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          activeClassStates: {
            ...actor.activeClassStates,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              shaman_convergent_storm: 1,
            },
          },
        },
        checkResults: checks,
        damageDealt: dmg,
        damageType: 'THUNDER',
      };
    }
    default:
      return baseEmpty;
  }
}
