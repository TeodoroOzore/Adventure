import type { AbilityId } from '../../../../core/contracts/abilities-and-skills.js';
import type { ShamanTotemId } from '../../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../../core/contracts/combat-and-items.js';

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
