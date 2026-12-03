import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { moveActorCombatPosition } from '../../../actor/actor-masteries-and-positioning.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { pushCombatPositionBack } from '../../../damage-and-weapons/combat-positioning.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import {
  type ExecuteHybridTechniqueInput,
  type ExecuteHybridTechniqueResult,
  type HybridTechniqueDefinition,
  refundHybridResources,
  spendHybridResources,
} from '../hybrid-technique-types.js';

export const BARD_TECHNIQUES = {
  BARD_INSPIRATION: {
    id: 'BARD_INSPIRATION',
    classId: 'BARD',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.bard_inspiration',
  },
  BARD_BLADE_FLOURISH: {
    id: 'BARD_BLADE_FLOURISH',
    classId: 'BARD',
    minLevel: 3,
    actionType: 'ACTION',
    nameKey: 'technique.name.bard_blade_flourish',
  },
  BARD_COUNTERCHARM: {
    id: 'BARD_COUNTERCHARM',
    classId: 'BARD',
    minLevel: 6,
    actionType: 'REACTION',
    nameKey: 'technique.name.bard_countercharm',
  },
  BARD_CUTTING_WIT: {
    id: 'BARD_CUTTING_WIT',
    classId: 'BARD',
    minLevel: 11,
    actionType: 'REACTION',
    nameKey: 'technique.name.bard_cutting_wit',
  },
  BARD_SYNAPTIC_CRESCENDO: {
    id: 'BARD_SYNAPTIC_CRESCENDO',
    classId: 'BARD',
    minLevel: 17,
    actionType: 'ACTION',
    nameKey: 'technique.name.bard_synaptic_crescendo',
  },
} as const satisfies Record<string, HybridTechniqueDefinition>;

export function executeBardTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteHybridTechniqueInput,
  baseEmpty: ExecuteHybridTechniqueResult,
): ExecuteHybridTechniqueResult {
  switch (input.techniqueId) {
    case 'BARD_INSPIRATION': {
      // Spends 2 MANA (0 VIGOR) and persists pendingInspirationDieSides on the recipient!
      const nextRes = spendHybridResources(actor, 0, 2);
      const dieSides = sheet.progression.bardicInspirationDieSides ?? 6;
      const previewRoll = rng.nextInt(1, dieSides);
      const tempGrant = Math.max(1, sheet.abilityModifiers.CHA);
      const recipient = input.targetActor ?? actor;
      const inspired: ActorState = {
        ...recipient,
        vitality: {
          ...recipient.vitality,
          tempHp: Math.max(recipient.vitality.tempHp, tempGrant),
        },
        activeClassStates: {
          ...recipient.activeClassStates,
          pendingInspirationDieSides: dieSides,
        },
      };
      return {
        ...baseEmpty,
        actor: {
          ...(input.targetActor === undefined ? inspired : actor),
          classResources: nextRes,
        },
        targetActor: input.targetActor !== undefined ? inspired : null,
        inspirationDieGranted: previewRoll,
      };
    }

    case 'BARD_BLADE_FLOURISH': {
      if (input.targetActor === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.combat.target_required');
      }
      const useFreeMaster =
        input.useFreeMasterFlourish === true &&
        actor.level >= 14 &&
        (actor.activeClassStates.combatTechniqueUses.bard_free_master_flourish ?? 0) < 1;

      if (input.useFreeMasterFlourish === true && !useFreeMaster) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.bard.master_flourish_unavailable',
        );
      }

      const nextRes = useFreeMaster ? actor.classResources : spendHybridResources(actor, 2, 1);
      const kind = input.flourishKind ?? 'DEFENSIVE';
      const dieSides = useFreeMaster ? 6 : (sheet.progression.bardicInspirationDieSides ?? 6);
      const flourishRoll = rng.nextInt(1, dieSides);
      const targetSheet = computeActorSheet(input.targetActor);

      const mainId = actor.equipment.mainHand;
      const offId = actor.equipment.offHand;
      const weapon =
        mainId !== null ? actor.inventory.find((i) => i.instanceId === mainId) : undefined;
      const offWeapon =
        offId !== null ? actor.inventory.find((i) => i.instanceId === offId) : undefined;

      const atkMod = Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.STR);
      const hasNickOff =
        offWeapon?.category === 'WEAPON' &&
        (offWeapon.weaponProperties ?? []).includes('LIGHT') &&
        offWeapon.weaponMastery === 'NICK';
      const totalAttacks = sheet.progression.attacksPerAction + (hasNickOff ? 1 : 0);

      const checks: D20CheckResult[] = [];
      let totalDmg = 0;
      let anyHit = false;
      for (let i = 0; i < totalAttacks; i += 1) {
        const activeWpn =
          i >= sheet.progression.attacksPerAction && hasNickOff ? offWeapon : weapon;
        const roll = rollD20Check(rng, {
          category: 'ATTACK_ROLL',
          targetDcOrAc: targetSheet.armorClass,
          modifiers: [
            { sourceKey: 'ability.dex', value: atkMod },
            { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
            ...(sheet.equipmentAttackAndDamageBonus !== 0
              ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
              : []),
          ],
        });
        checks.push(roll);
        if (roll.succeeded) {
          anyHit = true;
          const wpnSides = activeWpn?.weaponDamageSides ?? 8;
          const wpnCount = activeWpn?.weaponDamageCount ?? 1;
          const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
          let hit = atkMod + sheet.equipmentAttackAndDamageBonus;
          for (let d = 0; d < wpnCount * critMult; d += 1) {
            hit += rng.nextInt(1, wpnSides);
          }
          totalDmg += Math.max(1, hit);
        }
      }

      let updatedBard: ActorState = {
        ...actor,
        classResources: nextRes,
        activeClassStates: {
          ...actor.activeClassStates,
          combatTechniqueUses: useFreeMaster
            ? {
                ...actor.activeClassStates.combatTechniqueUses,
                bard_free_master_flourish: 1,
              }
            : actor.activeClassStates.combatTechniqueUses,
        },
      };
      let updatedTarget = input.targetActor;
      let splashDmg = 0;

      if (anyHit) {
        totalDmg += flourishRoll;
        if (kind === 'DEFENSIVE') {
          updatedBard = {
            ...updatedBard,
            activeClassStates: {
              ...updatedBard.activeClassStates,
              bardFlourishAcBonus: Math.min(6, flourishRoll),
            },
          };
        } else if (kind === 'SLASHING') {
          splashDmg = flourishRoll + Math.max(1, sheet.abilityModifiers.CHA);
        } else {
          updatedTarget = {
            ...updatedTarget,
            combatPosition: pushCombatPositionBack(updatedTarget.combatPosition),
          };
          if (input.repositionToBand !== undefined) {
            updatedBard = moveActorCombatPosition(updatedBard, input.repositionToBand, {
              viaFreeSpellReposition: true,
              maxBandsAllowed: 1,
            });
          }
        }
      } else if (actor.level >= 13 && !useFreeMaster) {
        // Unfailing Inspiration refunds +1 VIGOR and +1 MANA when all paid Flourish strikes miss!
        updatedBard = {
          ...updatedBard,
          classResources: refundHybridResources(updatedBard.classResources, 1, 1),
        };
      }

      return {
        ...baseEmpty,
        actor: updatedBard,
        targetActor: updatedTarget,
        checkResults: checks,
        damageDealt: totalDmg,
        secondarySplashDamage: splashDmg,
        damageType: weapon?.weaponDamageType ?? 'PIERCING',
        inspirationDieGranted: flourishRoll,
      };
    }

    case 'BARD_COUNTERCHARM': {
      const freeCapstoneCounter =
        actor.level >= 20 &&
        (actor.activeClassStates.combatTechniqueUses.bard_free_countercharm ?? 0) < 1;
      const nextRes = freeCapstoneCounter
        ? actor.classResources
        : spendHybridResources(actor, 1, 2);
      const dieSides = sheet.progression.bardicInspirationDieSides ?? 6;
      const rollGrant = rng.nextInt(1, dieSides);
      const recipient = input.targetActor ?? actor;
      const mentalCleanse = ['SHAKEN', 'PARANOID'];
      const foundIdx = recipient.conditions.findIndex((c) => mentalCleanse.includes(c.conditionId));
      let nextRecipient = recipient;
      if (foundIdx !== -1) {
        const cond = recipient.conditions[foundIdx];
        if (cond !== undefined) {
          nextRecipient = {
            ...recipient,
            conditions:
              cond.severity <= 1
                ? recipient.conditions.filter((_, idx) => idx !== foundIdx)
                : recipient.conditions.map((c, idx) =>
                    idx === foundIdx ? { ...c, severity: c.severity - 1 } : c,
                  ),
          };
        }
      }
      nextRecipient = {
        ...nextRecipient,
        activeClassStates: {
          ...nextRecipient.activeClassStates,
          pendingInspirationDieSides: dieSides,
        },
      };

      const updatedSelf: ActorState = {
        ...(input.targetActor === undefined ? nextRecipient : actor),
        classResources: nextRes,
        activeClassStates: {
          ...(input.targetActor === undefined ? nextRecipient : actor).activeClassStates,
          combatTechniqueUses: freeCapstoneCounter
            ? {
                ...actor.activeClassStates.combatTechniqueUses,
                bard_free_countercharm: 1,
              }
            : actor.activeClassStates.combatTechniqueUses,
        },
      };

      return {
        ...baseEmpty,
        actor: updatedSelf,
        targetActor: input.targetActor !== undefined ? nextRecipient : null,
        inspirationDieGranted: rollGrant,
      };
    }

    case 'BARD_CUTTING_WIT': {
      const nextRes = spendHybridResources(actor, 1, 1);
      const dieSides = actor.level >= 15 ? 12 : 10;
      const penaltyRoll = rng.nextInt(1, dieSides);
      const psychicDmg = Math.max(1, sheet.abilityModifiers.CHA);
      return {
        ...baseEmpty,
        actor: { ...actor, classResources: nextRes },
        damageDealt: psychicDmg,
        damageType: 'PSYCHIC',
        damageReduced: penaltyRoll,
      };
    }

    case 'BARD_SYNAPTIC_CRESCENDO': {
      if ((actor.activeClassStates.combatTechniqueUses.bard_synaptic_crescendo ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.bard.synaptic_crescendo_once_per_combat',
        );
      }
      const nextRes = spendHybridResources(actor, 3, 5);
      let dmg = Math.max(1, sheet.abilityModifiers.CHA);
      for (let i = 0; i < 4; i += 1) {
        dmg += rng.nextInt(1, 10);
      }
      let foe = input.targetActor ?? null;
      const checks: D20CheckResult[] = [];
      if (foe !== null) {
        const foeSheet = computeActorSheet(foe);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 15,
          modifiers: [{ sourceKey: 'save.wis', value: foeSheet.savingThrowModifiers.WIS }],
        });
        checks.push(save);
        if (!save.succeeded) {
          foe = {
            ...foe,
            conditions: [
              ...foe.conditions.filter((c) => c.conditionId !== 'SHAKEN'),
              createAppliedCondition({
                conditionId: 'SHAKEN',
                severity: 2,
                sourceKey: 'bard.synaptic_crescendo',
              }),
            ],
          };
        } else {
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
              bard_synaptic_crescendo: 1,
            },
          },
        },
        targetActor: foe,
        checkResults: checks,
        damageDealt: dmg,
        damageType: 'PSYCHIC',
      };
    }
    default:
      return baseEmpty;
  }
}
