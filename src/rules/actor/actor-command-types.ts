import type {
  AbilityId,
  AbilityScores,
  AttributeGenerationMethod,
  CombatPosition,
  SkillId,
} from '../../core/contracts/abilities-and-skills.js';
import type {
  ClassId,
  RaceId,
  SorcererNaturalElement,
} from '../../core/contracts/ancestries-and-classes.js';
import type {
  DamageType,
  EquipmentSlot,
  InventoryItem,
} from '../../core/contracts/combat-and-items.js';
import type { CheckCategory, RollModifier } from '../../core/contracts/dice-contracts.js';
import type { GameCommand } from '../../core/engine/engine-types.js';
import type { SorcererMetamagicMod } from '../classes/mystic/sorcerer/sorcerer-mechanics.js';

export type CreateProtagonistCommand = GameCommand<
  'CREATE_PROTAGONIST',
  {
    readonly id: string;
    readonly name: string;
    readonly raceId: RaceId;
    readonly classId: ClassId;
    readonly subclassOrPactId?: string | null;
    readonly baseAttributes: AbilityScores;
    readonly chosenRacialAttributes?: readonly AbilityId[];
    readonly attributeMethod: AttributeGenerationMethod;
    readonly chosenClassSkills?: readonly SkillId[];
    readonly extraSkillProficiencies?: readonly SkillId[];
    readonly skillExpertise?: readonly SkillId[];
    readonly weaponMasteries?: readonly string[];
    readonly initialInventory?: readonly InventoryItem[];
  }
>;

export type PerformActorCheckCommand = GameCommand<
  'PERFORM_ACTOR_CHECK',
  {
    readonly actorId: string;
    readonly checkKey: string;
    readonly category: CheckCategory;
    readonly baseDcOrAc: number;
    readonly skillId?: SkillId;
    readonly abilityId?: AbilityId;
    readonly isMagicalMentalEffect?: boolean;
    readonly extraModifiers?: readonly RollModifier[];
    readonly advantageSources?: number;
    readonly disadvantageSources?: number;
    readonly durationSeconds?: number;
  }
>;

export type ApplyActorDamageCommand = GameCommand<
  'APPLY_ACTOR_DAMAGE',
  {
    readonly actorId: string;
    readonly amount: number;
    readonly damageType?: DamageType;
    readonly isCriticalHit?: boolean;
    readonly causeKey: string;
  }
>;

export type HealActorCommand = GameCommand<
  'HEAL_ACTOR',
  {
    readonly actorId: string;
    readonly amount: number;
    readonly reasonKey: string;
  }
>;

export type RollActorDeathSaveCommand = GameCommand<
  'ROLL_ACTOR_DEATH_SAVE',
  {
    readonly actorId: string;
    readonly causeKey?: string;
  }
>;

export type EquipActorItemCommand = GameCommand<
  'EQUIP_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
    readonly slot: EquipmentSlot;
  }
>;

export type AttuneActorItemCommand = GameCommand<
  'ATTUNE_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
  }
>;

export type UnattuneActorItemCommand = GameCommand<
  'UNATTUNE_ACTOR_ITEM',
  {
    readonly actorId: string;
    readonly instanceId: string;
    readonly durationSeconds?: number;
  }
>;

export type UnlockActorRewardSpellCommand = GameCommand<
  'UNLOCK_ACTOR_REWARD_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type LearnActorSpellCommand = GameCommand<
  'LEARN_ACTOR_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
  }
>;

export type CastActorSpellCommand = GameCommand<
  'CAST_ACTOR_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
    readonly asRitual?: boolean;
    readonly variantId?: string;
    readonly repositionToBand?: CombatPosition;
    readonly summonPosition?: CombatPosition;
    readonly spendMageEruditionForManaDiscount?: number;
    readonly spendMageEruditionForDcBoost?: number;
    readonly useArchmageSovereignSurge?: boolean;
    readonly sorcererMetamagicMods?: readonly SorcererMetamagicMod[];
    readonly sorcererTransmutedElement?: SorcererNaturalElement;
    readonly spendWarlockFavorMode?: 'SPELL_IMPOSITION' | 'APEX_OVERRIDE';
    readonly targetIsHexed?: boolean;
  }
>;

export type MoveActorPositionCommand = GameCommand<
  'MOVE_ACTOR_POSITION',
  {
    readonly actorId: string;
    readonly targetPosition: CombatPosition;
    readonly spendFullMainActionWhenSlowed?: boolean;
  }
>;

export type PerformActorRestCommand = GameCommand<
  'PERFORM_ACTOR_REST',
  {
    readonly actorId: string;
    readonly restKind: 'SHORT_REST' | 'TRANCE' | 'LONG_REST';
    readonly hitDiceToSpend?: number;
    readonly retrainWeaponMastery?: {
      readonly replaceTemplateId: string;
      readonly withTemplateId: string;
    };
  }
>;

export type StudyMageExternalSpellCommand = GameCommand<
  'STUDY_MAGE_EXTERNAL_SPELL',
  {
    readonly actorId: string;
    readonly spellId: string;
    readonly hasScrollOrTomeSource?: boolean;
  }
>;

export type ApplyActorConditionCommand = GameCommand<
  'APPLY_ACTOR_CONDITION',
  {
    readonly actorId: string;
    readonly conditionId: string;
    readonly severity?: number;
    readonly durationSeconds?: number | null;
    readonly sourceKey: string;
  }
>;
