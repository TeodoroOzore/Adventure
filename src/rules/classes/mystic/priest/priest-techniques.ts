import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import type { ComputedActorSheet } from '../../../actor/actor-types.js';
import { healActor } from '../../../actor/actor-vitality-and-saves.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { clampPoolToAvailable as clampPool } from '../../dual-resource-pools.js';
import type {
  EternalFlameBlessingId,
  ExecuteMysticTechniqueInput,
  ExecuteMysticTechniqueResult,
  MysticTechniqueDefinition,
} from '../mystic-technique-types.js';
import { channelPriestDogma } from './priest-mechanics.js';

export type { EternalFlameBlessingId };

export const PRIEST_TECHNIQUES = {
  PRIEST_PRAYER: {
    id: 'PRIEST_PRAYER',
    classId: 'PRIEST',
    minLevel: 1,
    actionType: 'ACTION',
    nameKey: 'technique.name.priest_prayer',
  },
  PRIEST_SANCTUARY_AEGIS: {
    id: 'PRIEST_SANCTUARY_AEGIS',
    classId: 'PRIEST',
    minLevel: 1,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.priest_sanctuary_aegis',
  },
  PRIEST_TURN_PROFANE: {
    id: 'PRIEST_TURN_PROFANE',
    classId: 'PRIEST',
    minLevel: 2,
    actionType: 'ACTION',
    nameKey: 'technique.name.priest_turn_profane',
  },
  PRIEST_PURIFY_AFFLICTION: {
    id: 'PRIEST_PURIFY_AFFLICTION',
    classId: 'PRIEST',
    minLevel: 3,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.priest_purify_affliction',
  },
  PRIEST_DOGMATIC_REBUKE: {
    id: 'PRIEST_DOGMATIC_REBUKE',
    classId: 'PRIEST',
    minLevel: 5,
    actionType: 'REACTION',
    nameKey: 'technique.name.priest_dogmatic_rebuke',
  },
  PRIEST_LIFT_FROM_AGONY: {
    id: 'PRIEST_LIFT_FROM_AGONY',
    classId: 'PRIEST',
    minLevel: 9,
    actionType: 'REACTION',
    nameKey: 'technique.name.priest_lift_from_agony',
  },
  PRIEST_DIVINE_INTERCESSION: {
    id: 'PRIEST_DIVINE_INTERCESSION',
    classId: 'PRIEST',
    minLevel: 10,
    actionType: 'ACTION',
    nameKey: 'technique.name.priest_divine_intercession',
  },
  PRIEST_SANCTIFIED_HALO: {
    id: 'PRIEST_SANCTIFIED_HALO',
    classId: 'PRIEST',
    minLevel: 18,
    actionType: 'BONUS_ACTION',
    nameKey: 'technique.name.priest_sanctified_halo',
  },
} as const satisfies Record<string, MysticTechniqueDefinition>;

export function executePriestTechnique(
  rng: RngCursor,
  actor: ActorState,
  sheet: ComputedActorSheet,
  input: ExecuteMysticTechniqueInput,
  baseEmpty: ExecuteMysticTechniqueResult,
): ExecuteMysticTechniqueResult {
  switch (input.techniqueId) {
    case 'PRIEST_PRAYER': {
      const prayerUses = actor.activeClassStates.combatTechniqueUses.PRIEST_PRAYER ?? 0;
      if (prayerUses >= 3) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.priest.prayer_combat_limit_reached',
        );
      }
      if (actor.classResources.primary.current < 3) {
        throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
      }

      const check = rollD20Check(rng, {
        category: 'SKILL_CHECK',
        targetDcOrAc: 12 + sheet.checkDcPenalty,
        modifiers: [{ sourceKey: 'skill.religion', value: sheet.skillModifiers.RELIGION }],
        advantageSources: actor.level >= 20 ? 1 : 0,
        disadvantageSources: sheet.disadvantageOnChecks ? 1 : 0,
      });

      let working: ActorState = {
        ...actor,
        activeClassStates: {
          ...actor.activeClassStates,
          combatTechniqueUses: {
            ...actor.activeClassStates.combatTechniqueUses,
            PRIEST_PRAYER: prayerUses + 1,
          },
        },
        classResources: {
          primary: clampPool(
            actor.classResources.primary,
            actor.classResources.primary.current - 3,
          ),
          secondary: clampPool(
            actor.classResources.secondary,
            actor.classResources.secondary.current + 1,
          ),
        },
      };

      if (!check.succeeded) {
        return {
          ...baseEmpty,
          actor: working,
          checkResult: check,
          prayerBlessing: null,
        };
      }

      const blessingRoll = rng.nextInt(1, 3);
      const blessing: EternalFlameBlessingId =
        blessingRoll === 1
          ? 'EMBER_VITALITY'
          : blessingRoll === 2
            ? 'ASHEN_MANTLE'
            : 'FLAME_CLARITY';

      const wisMod = Math.max(0, sheet.abilityModifiers.WIS);
      let healingDone = 0;
      let updatedTarget = input.targetActor ?? null;

      if (blessing === 'EMBER_VITALITY') {
        const diceCount = actor.level >= 11 ? 2 : 1;
        let rolledHeal = 0;
        for (let i = 0; i < diceCount; i += 1) {
          rolledHeal += rng.nextInt(1, 6);
        }
        const rawHeal = rolledHeal + wisMod;
        healingDone = check.outcome === 'CRITICAL_SUCCESS' ? rawHeal * 2 : rawHeal;
        if (updatedTarget !== null && updatedTarget.vitality.lifeState !== 'DEAD') {
          updatedTarget = healActor(updatedTarget, healingDone);
        } else {
          working = healActor(working, healingDone);
        }
      } else if (blessing === 'ASHEN_MANTLE') {
        const baseDr = 2 + Math.floor(actor.level / 2) + wisMod;
        const dr = check.outcome === 'CRITICAL_SUCCESS' ? baseDr * 2 : baseDr;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prayerDamageReduction: Math.max(working.activeClassStates.prayerDamageReduction, dr),
          },
        };
      } else {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prayerAdvantageActive: true,
          },
        };
      }

      return {
        ...baseEmpty,
        actor: working,
        targetActor: updatedTarget,
        checkResult: check,
        healingDone,
        prayerBlessing: blessing,
      };
    }

    case 'PRIEST_SANCTUARY_AEGIS': {
      const res = channelPriestDogma(actor, 'SANCTUARY_AEGIS', {
        polarity: input.polarity ?? 'RADIANT',
      });
      const cleaned = res.actor.conditions.filter(
        (c) => c.conditionId !== 'BLEEDING' && c.conditionId !== 'SHAKEN',
      );
      return {
        ...baseEmpty,
        actor: {
          ...res.actor,
          conditions: cleaned,
          vitality: {
            ...res.actor.vitality,
            tempHp: Math.max(res.actor.vitality.tempHp, res.damageOrHealBonus),
          },
        },
        damageType: res.damageType,
      };
    }

    case 'PRIEST_TURN_PROFANE': {
      if (actor.classResources.secondary.current < 2) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:FAITH',
        );
      }
      const dmgType: DamageType = input.polarity ?? 'RADIANT';
      const diceCount = actor.level >= 11 ? 4 : 2;
      const dieSides = actor.level >= 11 ? 8 : 6;
      let sum = 0;
      for (let i = 0; i < diceCount; i += 1) {
        sum += rng.nextInt(1, dieSides);
      }
      const rawDmg = sum + actor.level;
      let foe = input.targetActor ?? null;
      let saveCheck: D20CheckResult | null = null;
      let dealt = rawDmg;

      if (foe !== null) {
        const foeSheet = computeActorSheet(foe);
        saveCheck = rollD20Check(rng, {
          category: 'SAVING_THROW',
          targetDcOrAc: sheet.spellSaveDc ?? 13,
          modifiers: [{ sourceKey: 'save.wis', value: foeSheet.savingThrowModifiers.WIS }],
        });
        dealt = saveCheck.succeeded ? Math.floor(rawDmg / 2) : rawDmg;
        if (!saveCheck.succeeded) {
          const shaken = createAppliedCondition({
            conditionId: 'SHAKEN',
            severity: 1,
            sourceKey: 'priest.turn_profane',
          });
          foe = {
            ...foe,
            conditions: [...foe.conditions.filter((c) => c.conditionId !== 'SHAKEN'), shaken],
            activeClassStates: { ...foe.activeClassStates, slowedPositionLock: true },
          };
        }
      }

      return {
        ...baseEmpty,
        actor: {
          ...actor,
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 2,
            ),
          },
        },
        targetActor: foe,
        checkResult: saveCheck,
        damageDealt: dealt,
        damageType: dmgType,
      };
    }

    case 'PRIEST_PURIFY_AFFLICTION': {
      if (actor.classResources.secondary.current < 1) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:FAITH',
        );
      }
      const purifiable = new Set(['POISONED', 'BLEEDING', 'FEVER', 'STRESSED', 'BURNED']);
      const target = input.targetActor ?? actor;
      let purified = false;
      const nextConds = target.conditions
        .map((c) => {
          if (!purified && purifiable.has(c.conditionId)) {
            purified = true;
            return { ...c, severity: c.severity - 1 };
          }
          return c;
        })
        .filter((c) => c.severity >= 1);

      const nextPriest: ActorState = {
        ...(input.targetActor === undefined ? { ...actor, conditions: nextConds } : actor),
        classResources: {
          ...actor.classResources,
          secondary: clampPool(
            actor.classResources.secondary,
            actor.classResources.secondary.current - 1,
          ),
        },
      };

      return {
        ...baseEmpty,
        actor: nextPriest,
        targetActor:
          input.targetActor !== undefined ? { ...input.targetActor, conditions: nextConds } : null,
      };
    }

    case 'PRIEST_DOGMATIC_REBUKE': {
      const res = channelPriestDogma(actor, 'DOGMA_REBUKE', {
        faithCost: 1,
        polarity: input.polarity ?? 'RADIANT',
      });
      const raw = rng.nextInt(1, 8) + rng.nextInt(1, 8) + Math.max(0, sheet.abilityModifiers.WIS);
      return {
        ...baseEmpty,
        actor: res.actor,
        damageDealt: raw,
        damageType: res.damageType,
      };
    }

    case 'PRIEST_LIFT_FROM_AGONY': {
      const res = channelPriestDogma(actor, 'LIFT_FROM_AGONY', {
        polarity: input.polarity ?? 'RADIANT',
      });
      const target = input.targetActor ?? res.actor;
      const healedTarget = healActor(target, res.damageOrHealBonus);
      const reducedWounded = healedTarget.conditions
        .map((c) => (c.conditionId === 'WOUNDED' ? { ...c, severity: c.severity - 1 } : c))
        .filter((c) => c.severity >= 1);
      const finalTarget: ActorState = { ...healedTarget, conditions: reducedWounded };

      return {
        ...baseEmpty,
        actor: input.targetActor === undefined ? finalTarget : res.actor,
        targetActor: input.targetActor !== undefined ? finalTarget : null,
        healingDone: res.damageOrHealBonus,
      };
    }

    case 'PRIEST_DIVINE_INTERCESSION': {
      if ((actor.racialTraitUses.priest_divine_intercession_used ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.priest.intercession_once_per_long_rest',
        );
      }
      if (actor.classResources.secondary.current < 3) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:FAITH',
        );
      }
      const manaGain = Math.max(2, Math.floor(actor.classResources.primary.max * 0.25));
      const cleaned = actor.conditions.filter((c) => c.category !== 'DISEASE');
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          conditions: cleaned,
          racialTraitUses: { ...actor.racialTraitUses, priest_divine_intercession_used: 1 },
          vitality: {
            ...actor.vitality,
            tempHp: Math.max(actor.vitality.tempHp, actor.level * 2),
          },
          classResources: {
            primary: clampPool(
              actor.classResources.primary,
              actor.classResources.primary.current + manaGain,
            ),
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 3,
            ),
          },
        },
      };
    }

    case 'PRIEST_SANCTIFIED_HALO': {
      if ((actor.racialTraitUses.priest_sanctified_halo_used ?? 0) >= 1) {
        throw new CommandRejectedError(
          'COMBAT_STATE_CONFLICT',
          'error.priest.halo_once_per_long_rest',
        );
      }
      if (actor.classResources.secondary.current < 4) {
        throw new CommandRejectedError(
          'INSUFFICIENT_RESOURCE',
          'error.resource.insufficient:FAITH',
        );
      }
      const dmg = rng.nextInt(1, 8) + rng.nextInt(1, 8);
      return {
        ...baseEmpty,
        actor: {
          ...actor,
          racialTraitUses: { ...actor.racialTraitUses, priest_sanctified_halo_used: 1 },
          activeClassStates: { ...actor.activeClassStates, arcaneAegisActive: true },
          classResources: {
            ...actor.classResources,
            secondary: clampPool(
              actor.classResources.secondary,
              actor.classResources.secondary.current - 4,
            ),
          },
        },
        damageDealt: dmg,
        damageType: input.polarity ?? 'RADIANT',
      };
    }
    default:
      return baseEmpty;
  }
}
