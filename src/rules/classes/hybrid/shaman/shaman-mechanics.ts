import type { AbilityId } from '../../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../../core/contracts/actor-state.js';
import {
  SHAMAN_TOTEM_IDS,
  type ShamanTotemId,
} from '../../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../../actor/actor-sheet.js';
import { createAppliedCondition } from '../../../conditions/condition-catalog.js';
import { rollD20Check } from '../../../dice/d20-resolution.js';
import { getClassProgressionAtLevel } from '../../class-registry.js';
import { type ShamanImbuableElement, spendHybridResources } from '../hybrid-technique-types.js';

export interface ShamanTotemSpec {
  readonly id: ShamanTotemId;
  readonly acBonus: number;
  readonly flatPhysicalReduction: number;
  readonly initiativeBonus: number;
  readonly wisdomCheckAndSaveBonus: number;
  readonly grantedResistance: DamageType | null;
  readonly bonusElementalStrikeDieSides: 4 | null;
  readonly createsStaticBandField: boolean;
  readonly appliesPassiveMiasmaRot: boolean;
  readonly entryAllBands: boolean;
  readonly entryDieSides: 6 | 8;
  readonly entryDamageType: DamageType;
  readonly entrySaveAbility: AbilityId;
  readonly entryConditionId: string;
}

export const SHAMAN_TOTEM_CATALOG: Readonly<Record<ShamanTotemId, ShamanTotemSpec>> = {
  TOTEM_EARTHEN_PULSE: {
    id: 'TOTEM_EARTHEN_PULSE',
    acBonus: 1,
    flatPhysicalReduction: 2,
    initiativeBonus: 0,
    wisdomCheckAndSaveBonus: 0,
    grantedResistance: null,
    bonusElementalStrikeDieSides: null,
    createsStaticBandField: false,
    appliesPassiveMiasmaRot: false,
    entryAllBands: false,
    entryDieSides: 8,
    entryDamageType: 'BLUDGEONING',
    entrySaveAbility: 'STR',
    entryConditionId: 'PRONE',
  },
  TOTEM_STORM_CONDUCTOR: {
    id: 'TOTEM_STORM_CONDUCTOR',
    acBonus: 0,
    flatPhysicalReduction: 0,
    initiativeBonus: 0,
    wisdomCheckAndSaveBonus: 0,
    grantedResistance: null,
    bonusElementalStrikeDieSides: 4,
    createsStaticBandField: true,
    appliesPassiveMiasmaRot: false,
    entryAllBands: false,
    entryDieSides: 8,
    entryDamageType: 'LIGHTNING',
    entrySaveAbility: 'DEX',
    entryConditionId: 'ELECTROCUTED',
  },
  TOTEM_CINDER_HEARTH: {
    id: 'TOTEM_CINDER_HEARTH',
    acBonus: 0,
    flatPhysicalReduction: 0,
    initiativeBonus: 0,
    wisdomCheckAndSaveBonus: 0,
    grantedResistance: 'COLD',
    bonusElementalStrikeDieSides: null,
    createsStaticBandField: false,
    appliesPassiveMiasmaRot: false,
    entryAllBands: false,
    entryDieSides: 8,
    entryDamageType: 'FIRE',
    entrySaveAbility: 'DEX',
    entryConditionId: 'BURNED',
  },
  TOTEM_ANCESTRAL_WATCH: {
    id: 'TOTEM_ANCESTRAL_WATCH',
    acBonus: 0,
    flatPhysicalReduction: 0,
    initiativeBonus: 1,
    wisdomCheckAndSaveBonus: 2,
    grantedResistance: null,
    bonusElementalStrikeDieSides: null,
    createsStaticBandField: false,
    appliesPassiveMiasmaRot: false,
    entryAllBands: false,
    entryDieSides: 8,
    entryDamageType: 'THUNDER',
    entrySaveAbility: 'WIS',
    entryConditionId: 'SHAKEN',
  },
  TOTEM_TIDAL_MIST: {
    id: 'TOTEM_TIDAL_MIST',
    acBonus: 0,
    flatPhysicalReduction: 0,
    initiativeBonus: 0,
    wisdomCheckAndSaveBonus: 0,
    grantedResistance: 'FIRE',
    bonusElementalStrikeDieSides: null,
    createsStaticBandField: false,
    appliesPassiveMiasmaRot: false,
    entryAllBands: false,
    entryDieSides: 8,
    entryDamageType: 'COLD',
    entrySaveAbility: 'CON',
    entryConditionId: 'FROZEN',
  },
  TOTEM_MIASMA_BLIGHT: {
    id: 'TOTEM_MIASMA_BLIGHT',
    acBonus: 0,
    flatPhysicalReduction: 0,
    initiativeBonus: 0,
    wisdomCheckAndSaveBonus: 0,
    grantedResistance: null,
    bonusElementalStrikeDieSides: null,
    createsStaticBandField: false,
    appliesPassiveMiasmaRot: true,
    entryAllBands: true,
    entryDieSides: 6,
    entryDamageType: 'POISON',
    entrySaveAbility: 'CON',
    entryConditionId: 'POISONED',
  },
} as const;

export function getElementalConditionAndSave(element: DamageType): {
  readonly saveAbility: AbilityId;
  readonly conditionId: string;
} {
  switch (element) {
    case 'FIRE':
      return { saveAbility: 'DEX', conditionId: 'BURNED' };
    case 'COLD':
      return { saveAbility: 'CON', conditionId: 'FROZEN' };
    case 'LIGHTNING':
      return { saveAbility: 'CON', conditionId: 'ELECTROCUTED' };
    case 'POISON':
      return { saveAbility: 'CON', conditionId: 'POISONED' };
    default:
      return { saveAbility: 'STR', conditionId: 'PRONE' };
  }
}

export function imbueShamanWeapon(
  actor: ActorState,
  element: ShamanImbuableElement,
  options?: {
    readonly offHandElement?: ShamanImbuableElement;
    readonly manaCost?: number;
  },
): ActorState {
  if (actor.classId !== 'SHAMAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_shaman');
  }
  const manaCost = options?.manaCost ?? 2;
  const nextRes = spendHybridResources(actor, 0, manaCost);
  const hasOffHandWeapon =
    actor.equipment.offHand !== null &&
    actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)?.category === 'WEAPON';

  return {
    ...actor,
    classResources: nextRes,
    activeClassStates: {
      ...actor.activeClassStates,
      imbuedElement: element,
      offHandImbuedElement: hasOffHandWeapon ? (options?.offHandElement ?? element) : null,
    },
  };
}

export function deployShamanSpiritTotem(
  actor: ActorState,
  totemId: ShamanTotemId,
  vigorCost = 1,
  manaCost = 2,
): ActorState {
  if (actor.classId !== 'SHAMAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_shaman');
  }
  if (!(SHAMAN_TOTEM_IDS as readonly string[]).includes(totemId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.shaman.unknown_totem:${totemId}`,
    );
  }
  const prog = getClassProgressionAtLevel('SHAMAN', actor.level, actor.subclassOrPactId);
  if (prog.maxActiveTotems <= 0) {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.shaman.totems_locked');
  }
  const actualVigor = actor.level >= 20 ? 0 : vigorCost;
  const actualMana = actor.level >= 20 ? 1 : manaCost;
  const nextRes = spendHybridResources(actor, actualVigor, actualMana);

  const currentTotems = [...actor.activeClassStates.activeTotemIds];
  const nextRounds: Record<string, number> = { ...actor.activeClassStates.activeTotemRounds };
  if (!currentTotems.includes(totemId)) {
    while (currentTotems.length >= prog.maxActiveTotems) {
      const removed = currentTotems.shift();
      if (removed !== undefined) {
        delete nextRounds[removed];
      }
    }
    currentTotems.push(totemId);
  }
  const baseDuration = actor.level >= 11 ? 4 : 3;
  nextRounds[totemId] = baseDuration;

  const sheet = computeActorSheet(actor);
  const wisMod = Math.max(1, sheet.abilityModifiers.WIS);
  const nextTempHp =
    totemId === 'TOTEM_CINDER_HEARTH'
      ? Math.max(actor.vitality.tempHp, actor.level + wisMod)
      : actor.vitality.tempHp;
  const nextConditions =
    totemId === 'TOTEM_TIDAL_MIST'
      ? actor.conditions.filter((c) => c.conditionId !== 'BURNED')
      : actor.conditions;

  return {
    ...actor,
    conditions: nextConditions,
    vitality: {
      ...actor.vitality,
      tempHp: nextTempHp,
    },
    classResources: nextRes,
    activeClassStates: {
      ...actor.activeClassStates,
      activeTotemIds: currentTotems,
      activeTotemRounds: nextRounds,
    },
  };
}

export function resolveShamanWeaponStrike(
  rng: RngCursor,
  attacker: ActorState,
  target: ActorState,
): {
  readonly attacker: ActorState;
  readonly attackRolls: readonly D20CheckResult[];
  readonly totalDamage: number;
  readonly chainSplashDamage: number;
  readonly damageType: DamageType;
} {
  if (attacker.classId !== 'SHAMAN') {
    throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.class.not_shaman');
  }
  const sheet = computeActorSheet(attacker);
  const targetSheet = computeActorSheet(target);
  const mainWpn =
    attacker.equipment.mainHand !== null
      ? attacker.inventory.find((i) => i.instanceId === attacker.equipment.mainHand)
      : undefined;
  const offWpn =
    attacker.equipment.offHand !== null
      ? attacker.inventory.find((i) => i.instanceId === attacker.equipment.offHand)
      : undefined;

  const physMod = Math.max(sheet.abilityModifiers.STR, sheet.abilityModifiers.DEX);
  const isImbued = attacker.activeClassStates.imbuedElement !== null;
  const atkMod = isImbued ? Math.max(physMod, sheet.abilityModifiers.WIS) : physMod;
  const hasNickOff =
    offWpn?.category === 'WEAPON' &&
    (offWpn.weaponProperties ?? []).includes('LIGHT') &&
    offWpn.weaponMastery === 'NICK';
  const totalAttacks = sheet.progression.attacksPerAction + (hasNickOff ? 1 : 0);
  const hasStormTotem = attacker.activeClassStates.activeTotemIds.includes('TOTEM_STORM_CONDUCTOR');

  const rolls: D20CheckResult[] = [];
  let totalDamage = 0;
  let chainSplashDamage = 0;

  for (let i = 0; i < totalAttacks; i += 1) {
    const activeWpn = i >= sheet.progression.attacksPerAction && hasNickOff ? offWpn : mainWpn;
    const roll = rollD20Check(rng, {
      category: 'ATTACK_ROLL',
      targetDcOrAc: targetSheet.armorClass,
      modifiers: [
        { sourceKey: 'shaman.attack', value: atkMod },
        { sourceKey: 'proficiency', value: sheet.proficiencyBonus },
        ...(sheet.equipmentAttackAndDamageBonus !== 0
          ? [{ sourceKey: 'equipment', value: sheet.equipmentAttackAndDamageBonus }]
          : []),
      ],
    });
    rolls.push(roll);
    if (!roll.succeeded) continue;

    const wpnSides = activeWpn?.weaponDamageSides ?? 8;
    const wpnCount = activeWpn?.weaponDamageCount ?? 1;
    const critMult = roll.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
    let hit = atkMod + sheet.equipmentAttackAndDamageBonus;
    for (let d = 0; d < wpnCount * critMult; d += 1) {
      hit += rng.nextInt(1, wpnSides);
    }
    if (isImbued) {
      const imbueSides = attacker.level >= 11 ? 6 : 4;
      for (let d = 0; d < critMult; d += 1) {
        hit += rng.nextInt(1, imbueSides);
      }
      if (attacker.level >= 11 && chainSplashDamage === 0) {
        chainSplashDamage = rng.nextInt(1, 6);
      }
    }
    if (hasStormTotem && i === 0) {
      hit += rng.nextInt(1, 4);
    }
    totalDamage += Math.max(1, hit);
  }

  return {
    attacker,
    attackRolls: rolls,
    totalDamage,
    chainSplashDamage,
    damageType:
      attacker.activeClassStates.imbuedElement ?? mainWpn?.weaponDamageType ?? 'BLUDGEONING',
  };
}

export function triggerShamanStaticFieldOnBandMove(
  rng: RngCursor,
  shaman: ActorState,
  movingEnemy: ActorState,
): {
  readonly enemy: ActorState;
  readonly saveResult: D20CheckResult | null;
  readonly lightningDamage: number;
} {
  if (!shaman.activeClassStates.activeTotemIds.includes('TOTEM_STORM_CONDUCTOR')) {
    return { enemy: movingEnemy, saveResult: null, lightningDamage: 0 };
  }
  const shamanSheet = computeActorSheet(shaman);
  const foeSheet = computeActorSheet(movingEnemy);
  const save = rollD20Check(rng, {
    category: 'SAVING_THROW',
    targetDcOrAc: shamanSheet.spellSaveDc ?? 13,
    modifiers: [{ sourceKey: 'save.con', value: foeSheet.savingThrowModifiers.CON }],
  });
  if (save.succeeded) {
    return { enemy: movingEnemy, saveResult: save, lightningDamage: 0 };
  }
  const dmg = rng.nextInt(1, 8);
  const shocked: ActorState = {
    ...movingEnemy,
    conditions: [
      ...movingEnemy.conditions.filter((c) => c.conditionId !== 'ELECTROCUTED'),
      createAppliedCondition({
        conditionId: 'ELECTROCUTED',
        severity: 1,
        sourceKey: 'shaman.totem_storm_static_field',
      }),
    ],
  };
  return { enemy: shocked, saveResult: save, lightningDamage: dmg };
}

export function tickShamanTotemsAndMiasma(
  rng: RngCursor,
  shaman: ActorState,
  enemies: readonly ActorState[],
): {
  readonly shaman: ActorState;
  readonly enemies: readonly ActorState[];
  readonly saveResults: readonly D20CheckResult[];
  readonly miasmaDamageByEnemyId: Readonly<Record<string, number>>;
} {
  const hasMiasma = shaman.activeClassStates.activeTotemIds.includes('TOTEM_MIASMA_BLIGHT');
  const shamanSheet = computeActorSheet(shaman);
  const saves: D20CheckResult[] = [];
  const dmgMap: Record<string, number> = {};

  const updatedEnemies = enemies.map((foe) => {
    if (!hasMiasma) return foe;
    const foeSheet = computeActorSheet(foe);
    const save = rollD20Check(rng, {
      category: 'SAVING_THROW',
      targetDcOrAc: shamanSheet.spellSaveDc ?? 13,
      modifiers: [{ sourceKey: 'save.con', value: foeSheet.savingThrowModifiers.CON }],
    });
    saves.push(save);
    if (save.succeeded) return foe;
    dmgMap[foe.id] = rng.nextInt(1, 6);
    return {
      ...foe,
      conditions: [
        ...foe.conditions.filter((c) => c.conditionId !== 'ROT'),
        createAppliedCondition({
          conditionId: 'ROT',
          severity: 1,
          sourceKey: 'shaman.totem_miasma_blight',
        }),
      ],
    };
  });

  const nextRounds: Record<string, number> = {};
  const nextTotemIds: string[] = [];
  for (const tid of shaman.activeClassStates.activeTotemIds) {
    const rem = (shaman.activeClassStates.activeTotemRounds[tid] ?? 3) - 1;
    if (rem > 0) {
      nextTotemIds.push(tid);
      nextRounds[tid] = rem;
    }
  }

  return {
    shaman: {
      ...shaman,
      activeClassStates: {
        ...shaman.activeClassStates,
        activeTotemIds: nextTotemIds,
        activeTotemRounds: nextRounds,
      },
    },
    enemies: updatedEnemies,
    saveResults: saves,
    miasmaDamageByEnemyId: dmgMap,
  };
}
