import type { AbilityId, SkillId } from '../../core/contracts/abilities-and-skills.js';
import type {
  RaceCategoryId,
  RaceId,
  VisionMode,
} from '../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../core/contracts/combat-and-items.js';

export interface NaturalWeaponProfile {
  readonly damageSides: 6;
  readonly damageType: DamageType;
  readonly usesFinesseDexOrStr: boolean;
}

export interface RaceCategoryDefinition {
  readonly id: RaceCategoryId;
  readonly freeAttributeChoicesCount: number;
  readonly sharedVision: VisionMode;
  readonly supportsTranceRest: boolean;
  readonly mentalSaveBonus: number;
  readonly charmSaveBonus: number;
  readonly fearSaveBonus: number;
  readonly bleedingSaveBonus: number;
  readonly sleepMagicImmunity: boolean;
  readonly vigorMaxPercentBonus: number;
  readonly antiAmbushPerceptionBonus: number;
  readonly baseNaturalWeapon: NaturalWeaponProfile | null;
  readonly familyTraitKey: string;
}

export interface RaceDefinition {
  readonly id: RaceId;
  readonly category: RaceCategoryId;
  readonly abilityBonuses: Partial<Record<AbilityId, number>>;
  readonly extraFreeAttributeChoicesCount: number;
  readonly optionalAbilityChoicePool: readonly AbilityId[];
  readonly freeSkillProficiencyChoices: number;
  readonly bonusSkillProficiencies: readonly SkillId[];
  readonly skillCheckBonuses: Partial<Record<SkillId, number>>;
  readonly visionOverride: VisionMode | null;
  readonly resistances: readonly DamageType[];
  readonly carryCapacityBonus: number;
  readonly ignoresHeavyArmorLoadPenalty: boolean;
  readonly hpPerLevelBonus: number;
  readonly naturalBaseAc: number | null;
  readonly naturalWeaponOverride: NaturalWeaponProfile | null;
  readonly supportsTranceRestOverride: boolean;
  readonly xpBonusPercent: number;
  readonly manaMaxPercentBonus: number;
  readonly diseaseSaveBonus: number;
  readonly poisonSaveBonus: number;
  readonly fearSaveBonus: number;
  readonly climateAndExhaustionSaveBonus: number;
  readonly magicMentalSaveAdvantage: boolean;
  readonly initiativeBonus: number;
  readonly frozenInitiativePenalty: number;
  readonly directSunlightPerceptionPenalty: number;
  readonly tightSpaceStealthPenalty: number;
  readonly relentlessEnduranceUsesPerLongRest: number;
  readonly shortRestBonusHpPerLevel: number;
  readonly outOfCombatRegenHpPerMinute: number;
  readonly outOfCombatRegenMaxHpPercent: number;
  readonly freeDisengage: boolean;
  readonly acBonusVsOpportunityAndRanged: number;
  readonly halveFallDamageAndLandOnFeet: boolean;
  readonly isAmphibious: boolean;
  readonly waterBreathMinutes: number;
  readonly canHideInLightFoliage: boolean;
  readonly forestTravelTimePermille: number;
  readonly socialContextBonuses: Readonly<Record<string, number>>;
  readonly traitKeys: readonly string[];
}
