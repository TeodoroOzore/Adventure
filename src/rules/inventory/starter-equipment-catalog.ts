import type { ClassId } from '../../core/contracts/ancestries-and-classes.js';
import type { EquipmentSlot, InventoryItem } from '../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../core/engine/engine-types.js';
import { BASE_ITEM_TEMPLATES, instantiateItemTemplate } from './item-catalog.js';

export interface StarterItemEntry {
  readonly templateId: string;
  readonly quantity?: number;
  readonly equipSlot?: EquipmentSlot | null;
}

export interface StarterWeaponPackage {
  readonly id: string;
  readonly labelKey: string;
  readonly items: readonly StarterItemEntry[];
}

export interface ClassStarterEquipmentSpec {
  readonly classId: ClassId;
  readonly weaponPackages: readonly StarterWeaponPackage[];
  readonly armorOptions: readonly string[];
  readonly instrumentOptions?: readonly string[];
  readonly fixedItems: readonly StarterItemEntry[];
}

export interface StarterEquipmentSelection {
  readonly weaponPackageId?: string;
  readonly armorTemplateId?: string;
  readonly instrumentTemplateId?: string;
}

export interface BuiltStarterLoadout {
  readonly items: readonly InventoryItem[];
  readonly equipPlan: readonly { readonly instanceId: string; readonly slot: EquipmentSlot }[];
}

const STANDARD_MARTIAL_SUPPLIES: readonly StarterItemEntry[] = [
  { templateId: 'HEALING_TONIC', quantity: 2 },
  { templateId: 'RATIONS', quantity: 5 },
  { templateId: 'WATERSKIN', quantity: 1 },
  { templateId: 'BANDAGES', quantity: 3 },
];

const STANDARD_CASTER_SUPPLIES: readonly StarterItemEntry[] = [
  { templateId: 'HEALING_TONIC', quantity: 2 },
  { templateId: 'MANA_ETHER', quantity: 1 },
  { templateId: 'RATIONS', quantity: 5 },
  { templateId: 'WATERSKIN', quantity: 1 },
  { templateId: 'BANDAGES', quantity: 3 },
];

export const BARDIC_INSTRUMENT_TEMPLATES = [
  'BARD_LUTE',
  'BARD_FLUTE',
  'BARD_LYRE',
  'BARD_VIOLIN',
  'BARD_WAR_DRUM',
] as const;

export const CLASS_STARTER_EQUIPMENT_SPECS: Readonly<Record<ClassId, ClassStarterEquipmentSpec>> = {
  WARRIOR: {
    classId: 'WARRIOR',
    weaponPackages: [
      {
        id: 'WARRIOR_SWORD_SHIELD',
        labelKey: 'starter.warrior.sword_shield',
        items: [
          { templateId: 'LONGSWORD', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'WARRIOR_DUAL_BLADES',
        labelKey: 'starter.warrior.dual_blades',
        items: [
          { templateId: 'SHORTSWORD', equipSlot: 'mainHand' },
          { templateId: 'SHORTSWORD', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'WARRIOR_GREATSWORD',
        labelKey: 'starter.warrior.greatsword',
        items: [{ templateId: 'GREATSWORD', equipSlot: 'mainHand' }],
      },
      {
        id: 'WARRIOR_LONGBOW',
        labelKey: 'starter.warrior.longbow',
        items: [
          { templateId: 'LONGBOW', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: null },
          { templateId: 'AMMUNITION_PACK', quantity: 20, equipSlot: null },
        ],
      },
    ],
    armorOptions: ['CHAINMAIL', 'SCALE_MAIL', 'LEATHER_ARMOR'],
    fixedItems: [{ templateId: 'ARMORER_TOOLS', quantity: 1 }, ...STANDARD_MARTIAL_SUPPLIES],
  },

  ROGUE: {
    classId: 'ROGUE',
    weaponPackages: [
      {
        id: 'ROGUE_RAPIER_DAGGER',
        labelKey: 'starter.rogue.rapier_dagger',
        items: [
          { templateId: 'RAPIER', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'ROGUE_CROSSBOW_DAGGER',
        labelKey: 'starter.rogue.crossbow_dagger',
        items: [
          { templateId: 'HAND_CROSSBOW', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: 'offHand' },
          { templateId: 'AMMUNITION_PACK', quantity: 20, equipSlot: null },
        ],
      },
    ],
    armorOptions: ['LEATHER_ARMOR'],
    fixedItems: [
      { templateId: 'THIEVES_TOOLS', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'ANTITOXIN_VIAL', quantity: 1 },
      ...STANDARD_MARTIAL_SUPPLIES,
    ],
  },

  MONK: {
    classId: 'MONK',
    weaponPackages: [
      {
        id: 'MONK_UNARMED',
        labelKey: 'starter.monk.unarmed',
        items: [],
      },
      {
        id: 'MONK_QUARTERSTAFF',
        labelKey: 'starter.monk.quarterstaff',
        items: [{ templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' }],
      },
    ],
    armorOptions: ['DISCIPLINE_GARB'],
    fixedItems: [...STANDARD_MARTIAL_SUPPLIES],
  },

  BARBARIAN: {
    classId: 'BARBARIAN',
    weaponPackages: [
      {
        id: 'BARBARIAN_GREATAXE',
        labelKey: 'starter.barbarian.greataxe',
        items: [{ templateId: 'GREATAXE', equipSlot: 'mainHand' }],
      },
      {
        id: 'BARBARIAN_AXE_THROWN',
        labelKey: 'starter.barbarian.axe_thrown',
        items: [
          { templateId: 'BATTLEAXE', equipSlot: 'mainHand' },
          { templateId: 'HANDAXE', quantity: 2, equipSlot: null },
        ],
      },
      {
        id: 'BARBARIAN_DUAL_AXES',
        labelKey: 'starter.barbarian.dual_axes',
        items: [
          { templateId: 'HANDAXE', equipSlot: 'mainHand' },
          { templateId: 'HANDAXE', equipSlot: 'offHand' },
        ],
      },
    ],
    armorOptions: ['HIDE_TUNIC'],
    fixedItems: [
      { templateId: 'HUNTING_SKINNING_KNIFE', quantity: 1 },
      { templateId: 'WAR_PAINT_CRIMSON', quantity: 1 },
      { templateId: 'WAR_PAINT_COBALT', quantity: 1 },
      ...STANDARD_MARTIAL_SUPPLIES,
    ],
  },

  MAGE: {
    classId: 'MAGE',
    weaponPackages: [
      {
        id: 'MAGE_STAFF_GRIMOIRE',
        labelKey: 'starter.mage.staff_grimoire',
        items: [
          { templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' },
          { templateId: 'GRIMOIRE_FOCUS', equipSlot: null },
        ],
      },
      {
        id: 'MAGE_DAGGER_ORB',
        labelKey: 'starter.mage.dagger_orb',
        items: [
          { templateId: 'DAGGER', equipSlot: 'mainHand' },
          { templateId: 'ARCANE_ORB', equipSlot: 'offHand' },
          { templateId: 'GRIMOIRE_FOCUS', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['CLOTH_ROBES'],
    fixedItems: [
      { templateId: 'COMPONENT_POUCH', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'ARCANE_INK_VIAL', quantity: 2 },
      { templateId: 'RITUAL_CHALK', quantity: 2 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  PRIEST: {
    classId: 'PRIEST',
    weaponPackages: [
      {
        id: 'PRIEST_MACE_SHIELD',
        labelKey: 'starter.priest.mace_shield',
        items: [
          { templateId: 'MACE', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
          { templateId: 'RELIQUARY_SYMBOL', equipSlot: null },
        ],
      },
      {
        id: 'PRIEST_STAFF_RELIQUARY',
        labelKey: 'starter.priest.staff_reliquary',
        items: [
          { templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' },
          { templateId: 'RELIQUARY_SYMBOL', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['SCALE_MAIL', 'LEATHER_ARMOR', 'RITUAL_VESTMENTS'],
    fixedItems: [
      { templateId: 'HEALER_HERBAL_KIT', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'LITURGICAL_INCENSE', quantity: 2 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  SORCERER: {
    classId: 'SORCERER',
    weaponPackages: [
      {
        id: 'SORCERER_DAGGER_ORB',
        labelKey: 'starter.sorcerer.dagger_orb',
        items: [
          { templateId: 'DAGGER', equipSlot: 'mainHand' },
          { templateId: 'ARCANE_ORB', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'SORCERER_STAFF',
        labelKey: 'starter.sorcerer.staff',
        items: [{ templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' }],
      },
      {
        id: 'SORCERER_DUAL_DAGGERS',
        labelKey: 'starter.sorcerer.dual_daggers',
        items: [
          { templateId: 'DAGGER', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['CLOTH_ROBES'],
    fixedItems: [...STANDARD_CASTER_SUPPLIES],
  },

  WARLOCK: {
    classId: 'WARLOCK',
    weaponPackages: [
      {
        id: 'WARLOCK_DAGGER',
        labelKey: 'starter.warlock.dagger',
        items: [{ templateId: 'DAGGER', equipSlot: 'mainHand' }],
      },
      {
        id: 'WARLOCK_SICKLE',
        labelKey: 'starter.warlock.sickle',
        items: [{ templateId: 'SICKLE', equipSlot: 'mainHand' }],
      },
      {
        id: 'WARLOCK_STAFF',
        labelKey: 'starter.warlock.staff',
        items: [{ templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' }],
      },
    ],
    armorOptions: ['LEATHER_ARMOR', 'RITUAL_VESTMENTS'],
    fixedItems: [
      { templateId: 'RITUAL_TALISMAN', quantity: 1, equipSlot: 'amulet' },
      { templateId: 'COMPONENT_POUCH', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'LITURGICAL_INCENSE', quantity: 2 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  SUMMONER: {
    classId: 'SUMMONER',
    weaponPackages: [
      {
        id: 'SUMMONER_STAFF_GRIMOIRE',
        labelKey: 'starter.summoner.staff_grimoire',
        items: [
          { templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' },
          { templateId: 'GRIMOIRE_FOCUS', equipSlot: null },
        ],
      },
      {
        id: 'SUMMONER_DAGGER_ORB',
        labelKey: 'starter.summoner.dagger_orb',
        items: [
          { templateId: 'DAGGER', equipSlot: 'mainHand' },
          { templateId: 'ARCANE_ORB', equipSlot: 'offHand' },
          { templateId: 'GRIMOIRE_FOCUS', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['CLOTH_ROBES'],
    fixedItems: [
      { templateId: 'COMPONENT_POUCH', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'RUNIC_CHISEL', quantity: 1 },
      { templateId: 'RITUAL_CHALK', quantity: 2 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  DRUID: {
    classId: 'DRUID',
    weaponPackages: [
      {
        id: 'DRUID_SICKLE_SHIELD',
        labelKey: 'starter.druid.sickle_shield',
        items: [
          { templateId: 'SICKLE', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: null },
        ],
      },
      {
        id: 'DRUID_STAFF',
        labelKey: 'starter.druid.staff',
        items: [
          { templateId: 'QUARTERSTAFF', equipSlot: 'mainHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: null },
        ],
      },
      {
        id: 'DRUID_SCIMITAR',
        labelKey: 'starter.druid.scimitar',
        items: [
          { templateId: 'SCIMITAR', equipSlot: 'mainHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: 'offHand' },
        ],
      },
    ],
    armorOptions: ['LEATHER_ARMOR', 'HIDE_ARMOR'],
    fixedItems: [
      { templateId: 'HEALER_HERBAL_KIT', quantity: 1, equipSlot: 'accessory' },
      { templateId: 'WILD_HERBS', quantity: 2 },
      { templateId: 'ANTITOXIN_VIAL', quantity: 1 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  PALADIN: {
    classId: 'PALADIN',
    weaponPackages: [
      {
        id: 'PALADIN_LONGSWORD_SHIELD',
        labelKey: 'starter.paladin.longsword_shield',
        items: [
          { templateId: 'LONGSWORD', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'PALADIN_WARHAMMER_SHIELD',
        labelKey: 'starter.paladin.warhammer_shield',
        items: [
          { templateId: 'WARHAMMER', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'PALADIN_GREATSWORD',
        labelKey: 'starter.paladin.greatsword',
        items: [{ templateId: 'GREATSWORD', equipSlot: 'mainHand' }],
      },
    ],
    armorOptions: ['CHAINMAIL', 'SCALE_MAIL'],
    fixedItems: [
      { templateId: 'RELIQUARY_SYMBOL', quantity: 1 },
      { templateId: 'LITURGICAL_INCENSE', quantity: 1 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  RANGER: {
    classId: 'RANGER',
    weaponPackages: [
      {
        id: 'RANGER_LONGBOW_SWORD',
        labelKey: 'starter.ranger.longbow_sword',
        items: [
          { templateId: 'LONGBOW', equipSlot: 'mainHand' },
          { templateId: 'SHORTSWORD', equipSlot: null },
          { templateId: 'AMMUNITION_PACK', quantity: 20, equipSlot: null },
        ],
      },
      {
        id: 'RANGER_SHORTBOW_SCIMITAR',
        labelKey: 'starter.ranger.shortbow_scimitar',
        items: [
          { templateId: 'SHORTBOW', equipSlot: 'mainHand' },
          { templateId: 'SCIMITAR', equipSlot: null },
          { templateId: 'AMMUNITION_PACK', quantity: 20, equipSlot: null },
        ],
      },
      {
        id: 'RANGER_DUAL_HUNTER',
        labelKey: 'starter.ranger.dual_hunter',
        items: [
          { templateId: 'SCIMITAR', equipSlot: 'mainHand' },
          { templateId: 'SHORTSWORD', equipSlot: 'offHand' },
          { templateId: 'DAGGER', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['LEATHER_ARMOR', 'HIDE_ARMOR'],
    fixedItems: [
      { templateId: 'HUNTING_SKINNING_KNIFE', quantity: 1 },
      { templateId: 'SCRAP_METAL', quantity: 1 },
      { templateId: 'BEAST_BAIT', quantity: 1 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  SHAMAN: {
    classId: 'SHAMAN',
    weaponPackages: [
      {
        id: 'SHAMAN_AXE_SHIELD',
        labelKey: 'starter.shaman.axe_shield',
        items: [
          { templateId: 'BATTLEAXE', equipSlot: 'mainHand' },
          { templateId: 'WOODEN_SHIELD', equipSlot: 'offHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: null },
        ],
      },
      {
        id: 'SHAMAN_SPEAR',
        labelKey: 'starter.shaman.spear',
        items: [
          { templateId: 'SPEAR', equipSlot: 'mainHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: 'offHand' },
        ],
      },
      {
        id: 'SHAMAN_DUAL_ELEMENTAL',
        labelKey: 'starter.shaman.dual_elemental',
        items: [
          { templateId: 'SCIMITAR', equipSlot: 'mainHand' },
          { templateId: 'HANDAXE', equipSlot: 'offHand' },
          { templateId: 'TOTEMIC_FETISH', equipSlot: null },
        ],
      },
    ],
    armorOptions: ['HIDE_ARMOR', 'LEATHER_ARMOR'],
    fixedItems: [
      { templateId: 'HUNTING_SKINNING_KNIFE', quantity: 1 },
      { templateId: 'WILD_HERBS', quantity: 2 },
      ...STANDARD_CASTER_SUPPLIES,
    ],
  },

  BARD: {
    classId: 'BARD',
    weaponPackages: [
      {
        id: 'BARD_RAPIER',
        labelKey: 'starter.bard.rapier',
        items: [{ templateId: 'RAPIER', equipSlot: 'mainHand' }],
      },
      {
        id: 'BARD_SCIMITAR_DAGGER',
        labelKey: 'starter.bard.scimitar_dagger',
        items: [
          { templateId: 'SCIMITAR', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: null },
        ],
      },
      {
        id: 'BARD_SHORTBOW',
        labelKey: 'starter.bard.shortbow',
        items: [
          { templateId: 'SHORTBOW', equipSlot: 'mainHand' },
          { templateId: 'DAGGER', equipSlot: null },
          { templateId: 'AMMUNITION_PACK', quantity: 20, equipSlot: null },
        ],
      },
    ],
    armorOptions: ['LEATHER_ARMOR', 'CLOTH_ROBES'],
    instrumentOptions: BARDIC_INSTRUMENT_TEMPLATES,
    fixedItems: [...STANDARD_CASTER_SUPPLIES],
  },
};

export function getClassStarterEquipmentSpec(classId: ClassId): ClassStarterEquipmentSpec {
  return CLASS_STARTER_EQUIPMENT_SPECS[classId];
}

export function buildClassStarterLoadout(
  classId: ClassId,
  actorId: string,
  selection?: StarterEquipmentSelection,
): BuiltStarterLoadout {
  const spec = CLASS_STARTER_EQUIPMENT_SPECS[classId];
  const weaponPackage =
    selection?.weaponPackageId !== undefined
      ? spec.weaponPackages.find((p) => p.id === selection.weaponPackageId)
      : spec.weaponPackages[0];
  if (weaponPackage === undefined) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.starter_equipment.invalid_weapon_package:${selection?.weaponPackageId ?? ''}`,
    );
  }

  const armorTemplateId = selection?.armorTemplateId ?? spec.armorOptions[0];
  if (armorTemplateId === undefined || !spec.armorOptions.includes(armorTemplateId)) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.starter_equipment.invalid_armor:${armorTemplateId ?? ''}`,
    );
  }

  let instrumentTemplateId: string | null = null;
  if (spec.instrumentOptions !== undefined && spec.instrumentOptions.length > 0) {
    instrumentTemplateId = selection?.instrumentTemplateId ?? spec.instrumentOptions[0] ?? null;
    if (instrumentTemplateId === null || !spec.instrumentOptions.includes(instrumentTemplateId)) {
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.starter_equipment.invalid_instrument:${instrumentTemplateId ?? ''}`,
      );
    }
  }

  const items: InventoryItem[] = [];
  const equipPlan: Array<{ readonly instanceId: string; readonly slot: EquipmentSlot }> = [];
  let seq = 1;

  const pushEntry = (entry: StarterItemEntry): void => {
    const inst = instantiateItemTemplate(
      entry.templateId,
      `${actorId}_start_${seq}_${entry.templateId.toLowerCase()}`,
      entry.quantity,
    );
    seq += 1;
    items.push(inst);
    if (entry.equipSlot !== undefined && entry.equipSlot !== null) {
      equipPlan.push({ instanceId: inst.instanceId, slot: entry.equipSlot });
    }
  };

  for (const entry of weaponPackage.items) {
    pushEntry(entry);
  }

  pushEntry({ templateId: armorTemplateId, equipSlot: 'armor' });

  if (instrumentTemplateId !== null) {
    const mainHandEntry = weaponPackage.items.find((e) => e.equipSlot === 'mainHand');
    const mainTemplate =
      mainHandEntry !== undefined ? BASE_ITEM_TEMPLATES[mainHandEntry.templateId] : undefined;
    const mainIsTwoHanded = mainTemplate?.weaponProperties?.includes('TWO_HANDED') === true;
    const offHandTaken = equipPlan.some((p) => p.slot === 'offHand');
    pushEntry({
      templateId: instrumentTemplateId,
      equipSlot: !mainIsTwoHanded && !offHandTaken ? 'offHand' : null,
    });
  }

  for (const entry of spec.fixedItems) {
    pushEntry(entry);
  }

  return { items, equipPlan };
}
