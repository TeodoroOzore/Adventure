import type { ActorState, TamedBeastCompanion } from '../../../../core/contracts/actor-state.js';
import {
  TAMED_BEAST_FAMILIES,
  type TamedBeastFamily,
  type TamedBeastStage,
} from '../../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { XP_THRESHOLD_BY_LEVEL, resolveLevelFromXp } from '../../../progression/level-and-feats.js';

export interface BeastFamilySpec {
  readonly family: TamedBeastFamily;
  readonly physicalDamageType: DamageType;
  readonly baseDieSides: 6 | 8;
  readonly primaryConditionId: string;
  readonly conditionSaveAbility: 'STR' | 'CON';
  readonly techniquesByStage: readonly [string, string, string, string];
}

export const BEAST_FAMILY_SPECS: Readonly<Record<TamedBeastFamily, BeastFamilySpec>> = {
  FEROCIOUS: {
    family: 'FEROCIOUS',
    physicalDamageType: 'SLASHING',
    baseDieSides: 6,
    primaryConditionId: 'BLEEDING',
    conditionSaveAbility: 'CON',
    techniquesByStage: [
      'FEROCIOUS_RENDING_FANG',
      'FEROCIOUS_PREDATOR_LEAP',
      'FEROCIOUS_HUNT_FRENZY',
      'FEROCIOUS_ARTERIAL_EXECUTION',
    ],
  },
  COLOSSAL: {
    family: 'COLOSSAL',
    physicalDamageType: 'BLUDGEONING',
    baseDieSides: 8,
    primaryConditionId: 'PRONE',
    conditionSaveAbility: 'STR',
    techniquesByStage: [
      'COLOSSAL_CRUSHING_MAUL',
      'COLOSSAL_THUNDEROUS_ROAR',
      'COLOSSAL_INTERPOSED_CARAPACE',
      'COLOSSAL_SEISMIC_STAMPEDE',
    ],
  },
  CUNNING: {
    family: 'CUNNING',
    physicalDamageType: 'PIERCING',
    baseDieSides: 6,
    primaryConditionId: 'POISONED',
    conditionSaveAbility: 'CON',
    techniquesByStage: [
      'CUNNING_VENOM_BARB',
      'CUNNING_WEAVE_LIVE_SNARE',
      'CUNNING_SYNCHRONIZED_AMBUSH',
      'CUNNING_MASTER_WEB_NEST',
    ],
  },
} as const;

export function resolveBeastStage(level: number): TamedBeastStage {
  if (level >= 17) return 'APEX';
  if (level >= 11) return 'ALPHA';
  if (level >= 5) return 'MATURE';
  return 'JUVENILE';
}

export function buildTamedBeastStats(input: {
  readonly id: string;
  readonly speciesId: string;
  readonly name: string;
  readonly family: TamedBeastFamily;
  readonly level: number;
  readonly experiencePoints: number;
  readonly affinity: number;
  readonly preserveDamageDelta?: number;
}): TamedBeastCompanion {
  const lvl = Math.max(1, Math.min(20, input.level));
  const stage = resolveBeastStage(lvl);
  const spec = BEAST_FAMILY_SPECS[input.family];
  const colossalHpBonus = input.family === 'COLOSSAL' ? lvl * 2 : 0;
  const stageHpBonus = stage === 'APEX' ? 20 : stage === 'ALPHA' ? 12 : stage === 'MATURE' ? 6 : 0;
  const maxHp = 10 + lvl * 5 + colossalHpBonus + stageHpBonus;
  const baseAc = input.family === 'COLOSSAL' ? 14 : 13;
  const stageAc = stage === 'APEX' ? 5 : stage === 'ALPHA' ? 3 : stage === 'MATURE' ? 2 : 0;
  const armorClass = baseAc + stageAc;

  const unlockedCount = stage === 'APEX' ? 4 : stage === 'ALPHA' ? 3 : stage === 'MATURE' ? 2 : 1;
  const unlockedTechniqueIds = spec.techniquesByStage.slice(0, unlockedCount);
  const dmgTaken = Math.max(0, input.preserveDamageDelta ?? 0);
  const hpCurrent = Math.max(1, maxHp - dmgTaken);

  return {
    id: input.id,
    speciesId: input.speciesId,
    name: input.name,
    family: input.family,
    level: lvl,
    experiencePoints: input.experiencePoints,
    affinity: Math.max(1, Math.min(10, input.affinity)),
    stage,
    hpCurrent,
    maxHp,
    armorClass,
    lifeState: 'ALIVE',
    unlockedTechniqueIds,
  };
}

export function tameRangerBeastCompanion(
  rng: RngCursor,
  actor: ActorState,
  input: {
    readonly speciesId: string;
    readonly name: string;
    readonly family: TamedBeastFamily;
    readonly beastLevel?: number;
    readonly hasBaitOrTrapAdvantage?: boolean;
  },
): {
  readonly actor: ActorState;
  readonly checkResult: D20CheckResult;
  readonly tamed: boolean;
  readonly companion: TamedBeastCompanion | null;
} {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  if (!(TAMED_BEAST_FAMILIES as readonly string[]).includes(input.family)) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.ranger.invalid_beast_family');
  }
  if (actor.activeClassStates.activeBeastCompanion !== null) {
    throw new CommandRejectedError(
      'COMBAT_STATE_CONFLICT',
      'error.ranger.companion_slot_occupied_release_or_stable_first',
    );
  }

  const sheet = computeActorSheet(actor);
  const beastLvl = Math.max(1, Math.min(actor.level, input.beastLevel ?? actor.level));
  const targetDc = 10 + Math.floor(beastLvl / 2);
  const tamingMod = Math.max(sheet.skillModifiers.ANIMAL_HANDLING, sheet.skillModifiers.SURVIVAL);

  const check = rollD20Check(rng, {
    category: 'SKILL_CHECK',
    targetDcOrAc: targetDc,
    modifiers: [
      { sourceKey: 'skill.taming', value: tamingMod },
      { sourceKey: 'ranger.beast_affinity', value: 2 },
    ],
    advantageSources: input.hasBaitOrTrapAdvantage === true ? 1 : 0,
  });

  if (!check.succeeded) {
    return { actor, checkResult: check, tamed: false, companion: null };
  }

  const startXp = XP_THRESHOLD_BY_LEVEL[beastLvl] ?? 0;
  const companion = buildTamedBeastStats({
    id: `beast_${input.speciesId.toLowerCase()}_${beastLvl}`,
    speciesId: input.speciesId,
    name: input.name,
    family: input.family,
    level: beastLvl,
    experiencePoints: startXp,
    affinity: check.outcome === 'CRITICAL_SUCCESS' ? 3 : 1,
  });

  return {
    actor: {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        activeBeastCompanion: companion,
      },
    },
    checkResult: check,
    tamed: true,
    companion,
  };
}

export function releaseRangerBeastCompanion(actor: ActorState): ActorState {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  if (actor.activeClassStates.activeBeastCompanion === null) {
    throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.ranger.no_active_companion');
  }
  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      activeBeastCompanion: null,
    },
  };
}

export function stableRangerBeastInGuildResidence(
  actor: ActorState,
  options: {
    readonly hasGuildResidence: boolean;
    readonly retrieveBeastId?: string;
  },
): ActorState {
  if (actor.classId !== 'RANGER') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_ranger');
  }
  if (!options.hasGuildResidence) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      'error.ranger.guild_residence_required_to_stable',
    );
  }

  const currentActive = actor.activeClassStates.activeBeastCompanion;
  let nextStabled = [...actor.activeClassStates.stabledBeastCompanions];
  let nextActive: TamedBeastCompanion | null = null;

  if (options.retrieveBeastId !== undefined) {
    const idx = nextStabled.findIndex((b) => b.id === options.retrieveBeastId);
    if (idx === -1) {
      throw new CommandRejectedError('ITEM_NOT_FOUND', 'error.ranger.stabled_beast_not_found');
    }
    nextActive = nextStabled[idx] ?? null;
    nextStabled = nextStabled.filter((_, i) => i !== idx);
  }

  if (currentActive !== null) {
    nextStabled.push(currentActive);
  }

  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      activeBeastCompanion: nextActive,
      stabledBeastCompanions: nextStabled,
    },
  };
}

export function awardBeastCompanionExperience(actor: ActorState, xpGained: number): ActorState {
  const comp = actor.activeClassStates.activeBeastCompanion;
  if (actor.classId !== 'RANGER' || comp === null || xpGained <= 0) {
    return actor;
  }
  const nextXp = comp.experiencePoints + xpGained;
  const nextLvl = Math.min(actor.level, Math.max(comp.level, resolveLevelFromXp(nextXp)));
  const damageDelta = Math.max(0, comp.maxHp - comp.hpCurrent);
  const evolved = buildTamedBeastStats({
    id: comp.id,
    speciesId: comp.speciesId,
    name: comp.name,
    family: comp.family,
    level: nextLvl,
    experiencePoints: nextXp,
    affinity: Math.min(10, comp.affinity + (nextLvl > comp.level ? 1 : 0)),
    preserveDamageDelta: damageDelta,
  });
  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      activeBeastCompanion: evolved,
    },
  };
}

export function executeBeastCompanionCommandAttack(
  rng: RngCursor,
  actor: ActorState,
  target: ActorState,
): {
  readonly actor: ActorState;
  readonly target: ActorState;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly damageType: DamageType;
} {
  const comp = actor.activeClassStates.activeBeastCompanion;
  if (comp === null || comp.lifeState !== 'ALIVE') {
    throw new CommandRejectedError('COMBAT_STATE_CONFLICT', 'error.ranger.no_active_companion');
  }
  const sheet = computeActorSheet(actor);
  const targetSheet = computeActorSheet(target);
  const spec = BEAST_FAMILY_SPECS[comp.family];
  const isMarkedOrTrapped =
    actor.activeClassStates.markedTargetIds.includes(target.id) ||
    target.activeClassStates.slowedPositionLock;

  const beastPhysMod =
    2 + Math.floor(comp.level / 4) + (comp.stage === 'APEX' ? 2 : comp.stage === 'ALPHA' ? 1 : 0);
  const strikes = comp.stage === 'ALPHA' || comp.stage === 'APEX' ? 2 : 1;
  const checks: D20CheckResult[] = [];
  let totalDmg = 0;
  let updatedTarget = target;

  for (let i = 0; i < strikes; i += 1) {
    const atk = rollD20Check(rng, {
      category: 'ATTACK_ROLL',
      targetDcOrAc: targetSheet.armorClass,
      modifiers: [
        { sourceKey: 'beast.attack', value: beastPhysMod + sheet.proficiencyBonus },
        ...(isMarkedOrTrapped ? [{ sourceKey: 'ranger.mark_pack_synergy', value: 2 }] : []),
      ],
    });
    checks.push(atk);
    if (!atk.succeeded) continue;

    const dieSides =
      comp.stage === 'APEX'
        ? comp.family === 'COLOSSAL'
          ? 12
          : 10
        : comp.stage === 'JUVENILE'
          ? spec.baseDieSides
          : comp.family === 'COLOSSAL'
            ? 10
            : 8;
    const critMult = atk.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
    let hitDmg = beastPhysMod;
    for (let d = 0; d < critMult; d += 1) {
      hitDmg += rng.nextInt(1, dieSides);
    }
    if (isMarkedOrTrapped && i === 0) {
      const synergySides = actor.level >= 17 ? 8 : actor.level >= 9 ? 6 : 4;
      hitDmg += rng.nextInt(1, synergySides);
    }
    if (actor.level >= 20 && isMarkedOrTrapped) {
      hitDmg += Math.max(1, sheet.abilityModifiers.WIS);
    }
    totalDmg += hitDmg;

    // Physical status infliction on primary hit
    if (i === 0) {
      const baseDc = 8 + sheet.proficiencyBonus + Math.max(1, sheet.abilityModifiers.WIS);
      const effectiveDc = baseDc + (isMarkedOrTrapped ? 2 : 0);
      const saveAbility = spec.conditionSaveAbility;
      const save = rollD20Check(rng, {
        category: 'SAVING_THROW',
        targetDcOrAc: effectiveDc,
        modifiers: [{ sourceKey: 'save', value: targetSheet.savingThrowModifiers[saveAbility] }],
      });
      checks.push(save);
      if (!save.succeeded) {
        updatedTarget = {
          ...updatedTarget,
          conditions: [
            ...updatedTarget.conditions.filter((c) => c.conditionId !== spec.primaryConditionId),
            createAppliedCondition({
              conditionId: spec.primaryConditionId,
              severity: 1,
              sourceKey: `ranger.beast.${comp.family.toLowerCase()}`,
            }),
          ],
          activeClassStates:
            comp.family === 'CUNNING'
              ? { ...updatedTarget.activeClassStates, slowedPositionLock: true }
              : updatedTarget.activeClassStates,
        };
      }
    }
  }

  // Cunning Stage II+ Weave Live Snare automatically prepares 1 enhanced trap if slot free!
  let updatedActor = actor;
  if (
    comp.family === 'CUNNING' &&
    comp.stage !== 'JUVENILE' &&
    actor.activeClassStates.activeSnareTraps.length < 2
  ) {
    const trapDc =
      8 +
      sheet.proficiencyBonus +
      Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.WIS) +
      2;
    updatedActor = {
      ...actor,
      activeClassStates: {
        ...actor.activeClassStates,
        activeSnareTraps: [
          ...actor.activeClassStates.activeSnareTraps,
          {
            trapId: `cunning_snare_${actor.activeClassStates.activeSnareTraps.length + 1}`,
            diceCount: actor.level >= 11 ? 3 : 2,
            dc: trapDc,
            cunningEnhanced: true,
          },
        ],
      },
    };
  }

  return {
    actor: updatedActor,
    target: updatedTarget,
    checkResults: checks,
    damageDealt: totalDmg,
    damageType: spec.physicalDamageType,
  };
}
