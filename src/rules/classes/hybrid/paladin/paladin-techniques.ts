import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { healActor } from '../../../actor/actor-vitality-and-saves.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import {
  type ExecuteHybridTechniqueInput,
  type ExecuteHybridTechniqueResult,
  type HybridTechniqueDefinition,
  spendHybridResources,
} from '../hybrid-technique-types.js';
import { executePaladinOathSmite, setPaladinFlameStance } from './paladin-mechanics.js';

export const PALADIN_TECHNIQUES = {
  PALADIN_SHIFT_FLAME_STANCE: {
    id: 'PALADIN_SHIFT_FLAME_STANCE',
    classId: 'PALADIN',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.paladin_shift_flame_stance',
  },
  PALADIN_LAY_ON_HANDS: {
    id: 'PALADIN_LAY_ON_HANDS',
    classId: 'PALADIN',
    minLevel: 1,
    actionType: 'ACTION',
    nameKey: 'technique.name.paladin_lay_on_hands',
  },
  PALADIN_OATH_SMITE: {
    id: 'PALADIN_OATH_SMITE',
    classId: 'PALADIN',
    minLevel: 1,
    actionType: 'FREE',
    nameKey: 'technique.name.paladin_oath_smite',
  },
  PALADIN_VOW_OF_ENMITY: {
    id: 'PALADIN_VOW_OF_ENMITY',
    classId: 'PALADIN',
    minLevel: 3,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.paladin_vow_of_enmity',
  },
  PALADIN_IRON_DECREE: {
    id: 'PALADIN_IRON_DECREE',
    classId: 'PALADIN',
    minLevel: 3,
    actionType: 'ACTION',
    nameKey: 'technique.name.paladin_iron_decree',
  },
  PALADIN_BULWARK_INTERCEPTION: {
    id: 'PALADIN_BULWARK_INTERCEPTION',
    classId: 'PALADIN',
    minLevel: 9,
    actionType: 'REACTION',
    nameKey: 'technique.name.paladin_bulwark_interception',
  },
  PALADIN_CLEANSING_TOUCH: {
    id: 'PALADIN_CLEANSING_TOUCH',
    classId: 'PALADIN',
    minLevel: 14,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.paladin_cleansing_touch',
  },
  PALADIN_SOVEREIGN_CHAMPION: {
    id: 'PALADIN_SOVEREIGN_CHAMPION',
    classId: 'PALADIN',
    minLevel: 20,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.paladin_sovereign_champion',
  },
} as const satisfies Record<string, HybridTechniqueDefinition>;

export function executePaladinTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteHybridTechniqueInput,
  baseEmpty: ExecuteHybridTechniqueResult,
): ExecuteHybridTechniqueResult {
  switch (input.techniqueId) {
    case 'PALADIN_SHIFT_FLAME_STANCE': {
      const inCombat = input.inCombat !== false;
      const usedShift = actor.activeClassStates.combatTechniqueUses.paladin_stance_shift ?? 0;
      if (inCombat && usedShift >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.paladin.stance_shift_once_per_combat',
        );
      }
      const nextStance =
        input.flameStance ??
        (actor.activeClassStates.paladinFlameStance === 'SACRED_FLAME'
          ? 'ASHEN_PYRE'
          : 'SACRED_FLAME');
      const shifted = setPaladinFlameStance(actor, nextStance);
      return {
        ...baseEmpty,
        actor: inCombat
          ? {
              ...shifted,
              activeClassStates: {
                ...shifted.activeClassStates,
                combatTechniqueUses: {
                  ...shifted.activeClassStates.combatTechniqueUses,
                  paladin_stance_shift: usedShift + 1,
                },
              },
            }
          : shifted,
      };
    }

    case 'PALADIN_LAY_ON_HANDS': {
      const maxUses = 2 + Math.floor(actor.level / 5);
      const used = actor.activeClassStates.longRestTechniqueUses.paladin_lay_on_hands ?? 0;
      if (used >= maxUses) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          `error.paladin.lay_on_hands_limit_reached:${maxUses}`,
        );
      }
      const manaCost = input.injectManaForPurge === true ? 2 : 0;
      const nextRes = spendHybridResources(actor, 2, manaCost);
      const sacredFlameHealBonus =
        actor.activeClassStates.paladinFlameStance === 'SACRED_FLAME'
          ? actor.level >= 11
            ? 4
            : 2
          : 0;
      const manaHealDiceBonus = input.injectManaForPurge === true ? rng.nextInt(1, 8) : 0;
      const healAmt =
        actor.level * 3 +
        Math.max(1, sheet.abilityModifiers.CHA) +
        sacredFlameHealBonus +
        manaHealDiceBonus;
      const recipient = input.targetActor ?? actor;
      let healedRecipient = healActor(recipient, healAmt);

      if (input.injectManaForPurge === true) {
        const purgeable = ['BLEEDING', 'POISONED', 'FEVER'];
        const foundIdx = healedRecipient.conditions.findIndex((c) =>
          purgeable.includes(c.conditionId),
        );
        if (foundIdx !== -1) {
          const cond = healedRecipient.conditions[foundIdx];
          if (cond !== undefined) {
            healedRecipient = {
              ...healedRecipient,
              conditions:
                cond.severity <= 1
                  ? healedRecipient.conditions.filter((_, idx) => idx !== foundIdx)
                  : healedRecipient.conditions.map((c, idx) =>
                      idx === foundIdx ? { ...c, severity: c.severity - 1 } : c,
                    ),
            };
          }
        }
      }

      const selfTarget = input.targetActor === undefined ? healedRecipient : actor;
      const updatedSelf: ActorState = {
        ...selfTarget,
        classResources: nextRes,
        activeClassStates: {
          ...selfTarget.activeClassStates,
          longRestTechniqueUses: {
            ...actor.activeClassStates.longRestTechniqueUses,
            paladin_lay_on_hands: used + 1,
          },
        },
      };

      return {
        ...baseEmpty,
        actor: updatedSelf,
        targetActor: input.targetActor !== undefined ? healedRecipient : null,
        healingDone: healAmt,
      };
    }

    case 'PALADIN_OATH_SMITE': {
      const usedThisTurn = actor.activeClassStates.combatTechniqueUses.paladin_smite_turn ?? 0;
      if (usedThisTurn >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.paladin.smite_once_per_turn',
        );
      }
      const isSworn =
        input.targetActor !== undefined &&
        actor.activeClassStates.swornEnemyTargetId === input.targetActor.id;
      const smiteRes = executePaladinOathSmite(actor, input.smiteRank ?? 1, {
        ...(input.polarity !== undefined ? { polarity: input.polarity } : {}),
        targetIsSwornOrProfane: isSworn,
      });
      const mult = input.isCriticalHit === true ? 2 : 1;
      let dmg = smiteRes.resonanceBonusDamage;
      for (let i = 0; i < smiteRes.bonusDamageDiceCount * mult; i += 1) {
        dmg += rng.nextInt(1, smiteRes.bonusDamageDieSides);
      }
      return {
        ...baseEmpty,
        actor: {
          ...smiteRes.actor,
          activeClassStates: {
            ...smiteRes.actor.activeClassStates,
            combatTechniqueUses: {
              ...smiteRes.actor.activeClassStates.combatTechniqueUses,
              paladin_smite_turn: 1,
            },
          },
        },
        damageDealt: dmg,
        damageType: smiteRes.damageType,
      };
    }

    case 'PALADIN_VOW_OF_ENMITY': {
      const maxVows = actor.level >= 15 ? 2 : 1;
      const used = actor.activeClassStates.combatTechniqueUses.paladin_vow_uses ?? 0;
      if (used >= maxVows) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.paladin.vow_combat_limit_reached',
        );
      }
      const nextRes = spendHybridResources(actor, 2, 2);
      const targetId = input.targetActor?.id ?? 'sworn_target';
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          activeClassStates: {
            ...actor.activeClassStates,
            swornEnemyTargetId: targetId,
            combatTechniqueUses: {
              ...actor.activeClassStates.combatTechniqueUses,
              paladin_vow_uses: used + 1,
            },
          },
        },
      };
    }

    case 'PALADIN_IRON_DECREE': {
      if ((actor.activeClassStates.restCycleTechniqueUses.paladin_iron_decree ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.paladin.iron_decree_once_per_short_rest',
        );
      }
      const nextRes = spendHybridResources(actor, 3, 3);
      const decreeType: 'RADIANT' | 'NECROTIC' =
        input.polarity ??
        (actor.activeClassStates.paladinFlameStance === 'ASHEN_PYRE' ? 'NECROTIC' : 'RADIANT');
      const ashenAuraPenalty =
        actor.level >= 6 && actor.activeClassStates.paladinFlameStance === 'ASHEN_PYRE'
          ? actor.level >= 18
            ? -2
            : -1
          : 0;

      let foe = input.targetActor ?? null;
      const checks: D20CheckResult[] = [];
      let decreeDmg = 0;
      if (foe !== null) {
        const foeSheet = computeActorSheet(foe);
        const save = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 13,
          modifiers: [
            { sourceKey: 'save.wis', value: foeSheet.savingThrowModifiers.WIS },
            ...(ashenAuraPenalty !== 0
              ? [{ sourceKey: 'paladin.ashen_aura', value: ashenAuraPenalty }]
              : []),
          ],
        });
        checks.push(save);
        decreeDmg = rng.nextInt(1, 8) + Math.max(1, sheet.abilityModifiers.CHA);
        if (!save.succeeded) {
          foe = {
            ...foe,
            conditions: [
              ...foe.conditions.filter((c) => c.conditionId !== 'SHAKEN'),
              createAppliedCondition({
                conditionId: 'SHAKEN',
                severity: 1,
                sourceKey: 'paladin.iron_decree',
              }),
            ],
            activeClassStates: {
              ...foe.activeClassStates,
              slowedPositionLock: true,
            },
          };
        } else {
          decreeDmg = Math.floor(decreeDmg / 2);
        }
      }
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          activeClassStates: {
            ...actor.activeClassStates,
            restCycleTechniqueUses: {
              ...actor.activeClassStates.restCycleTechniqueUses,
              paladin_iron_decree: 1,
            },
          },
        },
        targetActor: foe,
        checkResults: checks,
        damageDealt: decreeDmg,
        damageType: decreeType,
      };
    }

    case 'PALADIN_BULWARK_INTERCEPTION': {
      const nextRes = spendHybridResources(actor, 2, 0);
      const reduced =
        rng.nextInt(1, 10) + Math.max(1, sheet.abilityModifiers.CHA) + Math.floor(actor.level / 2);
      return {
        ...baseEmpty,
        actor: { ...actor, classResources: nextRes },
        damageReduced: reduced,
      };
    }

    case 'PALADIN_CLEANSING_TOUCH': {
      const nextRes = spendHybridResources(actor, 2, 4);
      const removable = ['PARALYZED', 'SHAKEN', 'PARANOID', 'STRESSED', 'POISONED', 'ROT'];
      const recipient = input.targetActor ?? actor;
      const idx = recipient.conditions.findIndex((c) => removable.includes(c.conditionId));
      const nextConds =
        idx === -1 ? recipient.conditions : recipient.conditions.filter((_, i) => i !== idx);
      const tempGrant = Math.max(1, sheet.abilityModifiers.CHA);
      const cleansed: ActorState = {
        ...recipient,
        conditions: nextConds,
        vitality: {
          ...recipient.vitality,
          tempHp: Math.max(recipient.vitality.tempHp, tempGrant),
        },
      };
      return {
        ...baseEmpty,
        actor: {
          ...(input.targetActor === undefined ? cleansed : actor),
          classResources: nextRes,
        },
        targetActor: input.targetActor !== undefined ? cleansed : null,
      };
    }

    case 'PALADIN_SOVEREIGN_CHAMPION': {
      const used = actor.activeClassStates.longRestTechniqueUses.paladin_sovereign_champion ?? 0;
      if (used >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.paladin.sovereign_champion_once_per_long_rest',
        );
      }
      const nextRes = spendHybridResources(actor, 4, 6);
      const shieldPulse = 8 + Math.max(1, sheet.abilityModifiers.CHA);
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: nextRes,
          vitality: {
            ...actor.vitality,
            tempHp: Math.max(actor.vitality.tempHp, shieldPulse),
          },
          activeClassStates: {
            ...actor.activeClassStates,
            sovereignChampionActive: true,
            sovereignChampionRoundsRemaining: 5,
            longRestTechniqueUses: {
              ...actor.activeClassStates.longRestTechniqueUses,
              paladin_sovereign_champion: 1,
            },
          },
        },
      };
    }
    default:
      return baseEmpty;
  }
}
