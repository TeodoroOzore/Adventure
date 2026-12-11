import type { ActorState } from '../../core/contracts/actor-state.js';
import { SORCERER_NATURAL_ELEMENTS } from '../../core/contracts/ancestries-and-classes.js';
import {
  DAMAGE_TYPES,
  type DamageType,
  EQUIPMENT_SLOTS,
  type InventoryItem,
  PHYSICAL_DAMAGE_TYPES,
} from '../../core/contracts/combat-and-items.js';
import type { RaceDefinition } from '../ancestries/ancestry-types.js';
import type { ClassDefinition, ClassProgressionSnapshot } from '../classes/class-registry.js';
import { SHAMAN_TOTEM_CATALOG } from '../classes/hybrid/shaman/shaman-totems.js';
import type { DruidWildShapeFormSpec } from '../classes/mystic/druid/druid-wild-shapes.js';
import { isItemEnchantmentActive } from '../inventory/equipment-slots.js';
import {
  MAX_EQUIPMENT_HYBRID_MANA_BONUS,
  MAX_EQUIPMENT_MANA_BONUS,
  MAX_EQUIPMENT_SPELL_DC_BONUS,
  MAX_EQUIPMENT_VIGOR_BONUS,
} from '../progression/level-and-feats.js';
import { SUMMON_ENTITY_PROFILES } from '../spells/summon-entity-profiles.js';

export function aggregateEquippedEnchantmentsAndTotems(
  actor: ActorState,
  classDef: ClassDefinition,
  activeWildShapeSpec: DruidWildShapeFormSpec | null,
) {
  const arcaneAegisBonus = actor.activeClassStates.arcaneAegisActive
    ? actor.classId === 'PRIEST' && !actor.knownSpellIds.includes('ARCANE_AEGIS')
      ? 2
      : 5
    : 0;
  const mageAbjurationAcBonus =
    actor.classId === 'MAGE' && actor.level >= 10 && actor.vitality.tempHp > 0 ? 1 : 0;
  const summonerRunicWardBonus =
    actor.classId === 'SUMMONER' &&
    actor.level >= 6 &&
    actor.activeClassStates.activeSummons.length > 0
      ? 1
      : 0;
  let maxSummonOwnerAcBonus = 0;
  for (const sum of actor.activeClassStates.activeSummons) {
    const prof = SUMMON_ENTITY_PROFILES[sum.spellId];
    if (prof !== undefined && prof.passiveOwnerAcBonus > maxSummonOwnerAcBonus) {
      maxSummonOwnerAcBonus = prof.passiveOwnerAcBonus;
    }
  }
  const minorAspectAcBonus = activeWildShapeSpec?.isMinorAspect
    ? activeWildShapeSpec.acBonusOnMinorAspect
    : 0;

  let shamanTotemAcBonus = 0;
  let shamanTotemInitBonus = 0;
  let shamanTotemWisBonus = 0;
  const shamanTotemResistances: DamageType[] = [];
  for (const tid of actor.activeClassStates.activeTotemIds) {
    const tSpec = SHAMAN_TOTEM_CATALOG[tid as keyof typeof SHAMAN_TOTEM_CATALOG];
    if (tSpec !== undefined) {
      shamanTotemAcBonus += tSpec.acBonus;
      shamanTotemInitBonus += tSpec.initiativeBonus;
      shamanTotemWisBonus += tSpec.wisdomCheckAndSaveBonus;
      if (tSpec.grantedResistance !== null) {
        shamanTotemResistances.push(tSpec.grantedResistance);
      }
    }
  }

  const inventoryById = new Map<string, InventoryItem>();
  for (const item of actor.inventory) {
    inventoryById.set(item.instanceId, item);
  }

  const equippedArmorForFootwork =
    actor.equipment.armor !== null ? inventoryById.get(actor.equipment.armor) : undefined;
  const equippedOffForFootwork =
    actor.equipment.offHand !== null ? inventoryById.get(actor.equipment.offHand) : undefined;
  const bardDuelistFootworkAcBonus =
    actor.classId === 'BARD' &&
    actor.level >= 3 &&
    equippedOffForFootwork?.category !== 'SHIELD' &&
    (equippedArmorForFootwork === undefined ||
      equippedArmorForFootwork.armorWeightClass === 'CLOTHING' ||
      equippedArmorForFootwork.armorWeightClass === 'LIGHT')
      ? 1
      : 0;

  const isBarbarianUnarmored =
    actor.classId === 'BARBARIAN' &&
    (equippedArmorForFootwork === undefined ||
      equippedArmorForFootwork.armorWeightClass === 'CLOTHING' ||
      equippedArmorForFootwork.armorWeightClass === null);
  const barbarianWarPaintAcBonus = isBarbarianUnarmored
    ? actor.activeClassStates.barbarianWarPaintAcBonus
    : 0;
  const warriorReinforcedArmorAcBonus =
    actor.classId === 'WARRIOR' &&
    (equippedArmorForFootwork !== undefined || equippedOffForFootwork?.category === 'SHIELD')
      ? actor.activeClassStates.warriorReinforcedArmorBonus
      : 0;

  const mysticAcModifiers =
    arcaneAegisBonus +
    mageAbjurationAcBonus +
    summonerRunicWardBonus +
    maxSummonOwnerAcBonus +
    minorAspectAcBonus +
    shamanTotemAcBonus +
    bardDuelistFootworkAcBonus +
    actor.activeClassStates.bardFlourishAcBonus +
    barbarianWarPaintAcBonus +
    warriorReinforcedArmorAcBonus;

  let equipmentAttackAndDamageBonus = 0;
  let unarmedBracerAttackAndDamageBonus = 0;
  let unarmedBracerElementalDamageType: DamageType | null = null;
  let unarmedBracerElementalDamageSides: 4 | 6 | 8 | null = null;
  let unarmedBracerOnHitConditionId: string | null = null;
  let nonHandSpellDcBonus = 0;
  let maxHandSpellDcBonus = 0;
  let rawEquipmentBonusVigorMax = 0;
  let rawEquipmentBonusManaMax = 0;
  const equipmentGrantedResistances: DamageType[] = [];
  const countedEquippedIds = new Set<string>();

  for (const slot of EQUIPMENT_SLOTS) {
    const equippedId = actor.equipment[slot];
    if (equippedId === null || countedEquippedIds.has(equippedId)) {
      continue;
    }
    countedEquippedIds.add(equippedId);
    const item = inventoryById.get(equippedId);
    if (
      item !== undefined &&
      item.enchantmentBonuses !== undefined &&
      item.enchantmentBonuses !== null &&
      isItemEnchantmentActive(item, actor.attunedItemIds)
    ) {
      const bonuses = item.enchantmentBonuses;
      if (item.templateId === 'COMBAT_BRACERS') {
        unarmedBracerAttackAndDamageBonus += bonuses.attackAndDamageBonus;
        if (bonuses.bonusElementalDamageType !== null) {
          unarmedBracerElementalDamageType = bonuses.bonusElementalDamageType;
          unarmedBracerElementalDamageSides = bonuses.bonusElementalDamageSides;
        }
        if (bonuses.onHitConditionId !== null) {
          unarmedBracerOnHitConditionId = bonuses.onHitConditionId;
        }
      } else {
        equipmentAttackAndDamageBonus += bonuses.attackAndDamageBonus;
      }
      if (slot === 'mainHand' || slot === 'offHand') {
        maxHandSpellDcBonus = Math.max(maxHandSpellDcBonus, bonuses.spellDcBonus);
      } else {
        nonHandSpellDcBonus += bonuses.spellDcBonus;
      }
      rawEquipmentBonusVigorMax += bonuses.bonusVigorMax;
      rawEquipmentBonusManaMax += bonuses.bonusManaMax;
      if (bonuses.grantedResistance !== null) {
        equipmentGrantedResistances.push(bonuses.grantedResistance);
      }
    }
  }

  const equipmentSpellDcBonus = Math.min(
    MAX_EQUIPMENT_SPELL_DC_BONUS,
    maxHandSpellDcBonus + nonHandSpellDcBonus,
  );
  const equipmentBonusVigorMax = Math.min(MAX_EQUIPMENT_VIGOR_BONUS, rawEquipmentBonusVigorMax);
  const maxEquipManaCap =
    classDef.archetype === 'HYBRID' ? MAX_EQUIPMENT_HYBRID_MANA_BONUS : MAX_EQUIPMENT_MANA_BONUS;
  const equipmentBonusManaMax = Math.min(maxEquipManaCap, rawEquipmentBonusManaMax);

  return {
    inventoryById,
    mysticAcModifiers,
    shamanTotemInitBonus,
    shamanTotemWisBonus,
    shamanTotemResistances,
    equipmentAttackAndDamageBonus,
    unarmedBracerAttackAndDamageBonus,
    unarmedBracerElementalDamageType,
    unarmedBracerElementalDamageSides,
    unarmedBracerOnHitConditionId,
    equipmentSpellDcBonus,
    equipmentBonusVigorMax,
    equipmentBonusManaMax,
    equipmentGrantedResistances,
  };
}

export function computeActorResistancesAndImmunities(params: {
  readonly actor: ActorState;
  readonly raceDef: RaceDefinition;
  readonly progression: ClassProgressionSnapshot;
  readonly activeWildShapeSpec: DruidWildShapeFormSpec | null;
  readonly equipmentGrantedResistances: readonly DamageType[];
  readonly shamanTotemResistances: readonly DamageType[];
}): { readonly immunities: readonly DamageType[]; readonly resistances: readonly DamageType[] } {
  const {
    actor,
    raceDef,
    progression,
    activeWildShapeSpec,
    equipmentGrantedResistances,
    shamanTotemResistances,
  } = params;

  const resistancesSet = new Set<DamageType>([
    ...raceDef.resistances,
    ...equipmentGrantedResistances,
    ...shamanTotemResistances,
  ]);
  if (actor.activeClassStates.barbarianWarPaintResistance !== null) {
    const equippedArmor =
      actor.equipment.armor !== null
        ? actor.inventory.find((i) => i.instanceId === actor.equipment.armor)
        : undefined;
    if (
      equippedArmor === undefined ||
      equippedArmor.armorWeightClass === 'CLOTHING' ||
      equippedArmor.armorWeightClass === null
    ) {
      resistancesSet.add(actor.activeClassStates.barbarianWarPaintResistance);
    }
  }
  if (actor.activeClassStates.prepElementalResistance !== null) {
    resistancesSet.add(actor.activeClassStates.prepElementalResistance);
  }
  const immunitiesSet = new Set<DamageType>();

  if (actor.activeClassStates.furyActive) {
    for (const phys of PHYSICAL_DAMAGE_TYPES) {
      resistancesSet.add(phys);
    }
    if (progression.barbarianHasTotemElementalResistances) {
      resistancesSet.add('FIRE');
      resistancesSet.add('COLD');
      resistancesSet.add('LIGHTNING');
      resistancesSet.add('THUNDER');
    }
  }
  if (actor.activeClassStates.superiorDefenseActive) {
    for (const dt of DAMAGE_TYPES) {
      if (dt !== 'ARCANE') {
        resistancesSet.add(dt);
      }
    }
  }
  if (actor.classId === 'MAGE' && actor.level >= 15) {
    resistancesSet.add('ARCANE');
    resistancesSet.add('PSYCHIC');
  }
  if (actor.classId === 'PRIEST' && actor.level >= 13) {
    resistancesSet.add('RADIANT');
    resistancesSet.add('NECROTIC');
  }
  if (actor.classId === 'SORCERER') {
    const attunedElem = actor.activeClassStates.activeElementalAttunement;
    if (actor.level >= 20) {
      immunitiesSet.add(attunedElem);
      for (const natElem of SORCERER_NATURAL_ELEMENTS) {
        if (natElem !== attunedElem) {
          resistancesSet.add(natElem);
        }
      }
    } else {
      resistancesSet.add(attunedElem);
    }
  }
  if (actor.classId === 'WARLOCK') {
    if (actor.level >= 7) {
      resistancesSet.add('NECROTIC');
    }
    if (actor.level >= 15) {
      resistancesSet.add('PSYCHIC');
    }
  }
  if (actor.classId === 'SUMMONER') {
    if (actor.level >= 15) {
      resistancesSet.add('ARCANE');
      resistancesSet.add('PSYCHIC');
    }
    const activeFamSet = new Set<string>();
    for (const sum of actor.activeClassStates.activeSummons) {
      activeFamSet.add(sum.family);
      const prof = SUMMON_ENTITY_PROFILES[sum.spellId];
      if (actor.level >= 10 && sum.family === 'ELEMENTAL' && prof !== undefined) {
        resistancesSet.add(prof.overdriveDamageType);
      }
    }
    if (
      actor.level >= 18 &&
      activeFamSet.has('CREATURE') &&
      activeFamSet.has('ELEMENTAL') &&
      activeFamSet.has('CONSTRUCT')
    ) {
      for (const phys of PHYSICAL_DAMAGE_TYPES) {
        resistancesSet.add(phys);
      }
    }
  }
  if (actor.classId === 'DRUID') {
    if (actor.level >= 17) {
      immunitiesSet.add('POISON');
    } else if (actor.level >= 10) {
      resistancesSet.add('POISON');
    }
    if (activeWildShapeSpec !== null && !activeWildShapeSpec.isMinorAspect) {
      if (actor.level >= 15) {
        resistancesSet.add('RADIANT');
        resistancesSet.add('NECROTIC');
      }
      if (activeWildShapeSpec.grantsElementalResistances) {
        resistancesSet.add('FIRE');
        resistancesSet.add('COLD');
        resistancesSet.add('LIGHTNING');
      }
    }
  }
  if (actor.classId === 'MONK' && actor.level >= 10) {
    immunitiesSet.add('POISON');
  }
  if (actor.classId === 'PALADIN') {
    if (actor.level >= 17) {
      resistancesSet.add('RADIANT');
      resistancesSet.add('NECROTIC');
    } else if (actor.level >= 13) {
      resistancesSet.add(
        actor.activeClassStates.paladinFlameStance === 'ASHEN_PYRE' ? 'NECROTIC' : 'RADIANT',
      );
    }
  }
  if (actor.classId === 'SHAMAN') {
    if (actor.level >= 10) {
      if (actor.activeClassStates.imbuedElement !== null) {
        resistancesSet.add(actor.activeClassStates.imbuedElement);
      }
      if (actor.activeClassStates.offHandImbuedElement !== null) {
        resistancesSet.add(actor.activeClassStates.offHandImbuedElement);
      }
    }
    if (actor.level >= 17) {
      resistancesSet.add('NECROTIC');
      resistancesSet.add('THUNDER');
    }
  }
  if (actor.classId === 'BARD' && actor.level >= 17) {
    resistancesSet.add('PSYCHIC');
    resistancesSet.add('THUNDER');
  }

  return {
    immunities: [...immunitiesSet],
    resistances: [...resistancesSet],
  };
}
