import type { CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type {
  ClassId,
  PaladinFlameStance,
  ShamanTotemId,
  TamedBeastFamily,
} from '../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../core/contracts/dice-contracts.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import { clampPoolToAvailable as clampPool } from '../dual-resource-pools.js';

export type HybridTechniqueId =
  | 'PALADIN_SHIFT_FLAME_STANCE'
  | 'PALADIN_LAY_ON_HANDS'
  | 'PALADIN_OATH_SMITE'
  | 'PALADIN_VOW_OF_ENMITY'
  | 'PALADIN_IRON_DECREE'
  | 'PALADIN_BULWARK_INTERCEPTION'
  | 'PALADIN_CLEANSING_TOUCH'
  | 'PALADIN_SOVEREIGN_CHAMPION'
  | 'RANGER_TAME_BEAST'
  | 'RANGER_HUNTERS_MARK'
  | 'RANGER_SNARE_TRAP'
  | 'RANGER_COMPANION_COMMAND'
  | 'RANGER_PREDATOR_STRIKE'
  | 'RANGER_SLAYER_COUNTER'
  | 'RANGER_NATURAL_VEIL'
  | 'RANGER_VOLLEY_WHIRLWIND'
  | 'RANGER_UNCANNY_EVASION'
  | 'SHAMAN_IMBUE_WEAPON'
  | 'SHAMAN_DEPLOY_TOTEM'
  | 'SHAMAN_ANCESTRAL_STRIKE'
  | 'SHAMAN_TOTEMIC_OVERPULSE'
  | 'SHAMAN_SPIRIT_SHIFT'
  | 'SHAMAN_CONVERGENT_STORM'
  | 'BARD_INSPIRATION'
  | 'BARD_BLADE_FLOURISH'
  | 'BARD_COUNTERCHARM'
  | 'BARD_CUTTING_WIT'
  | 'BARD_SYNAPTIC_CRESCENDO';

export type BardBladeFlourishKind = 'DEFENSIVE' | 'SLASHING' | 'MOBILE';
export type ShamanImbuableElement = 'FIRE' | 'COLD' | 'LIGHTNING' | 'THUNDER' | 'POISON';

export interface HybridTechniqueDefinition {
  readonly id: HybridTechniqueId;
  readonly classId: ClassId;
  readonly minLevel: number;
  readonly actionType: 'ACTION' | 'BONUS_ACTION' | 'REACTION' | 'FREE';
  readonly nameKey: string;
}

export interface ExecuteHybridTechniqueInput {
  readonly techniqueId: HybridTechniqueId;
  readonly targetActor?: ActorState;
  readonly secondaryTargets?: readonly ActorState[];
  readonly smiteRank?: 1 | 2 | 3;
  readonly polarity?: 'RADIANT' | 'NECROTIC';
  readonly flameStance?: PaladinFlameStance;
  readonly isCriticalHit?: boolean;
  readonly injectManaForPurge?: boolean;
  readonly imbuedElement?: ShamanImbuableElement;
  readonly offHandImbuedElement?: ShamanImbuableElement;
  readonly totemId?: ShamanTotemId;
  readonly beastSpeciesId?: string;
  readonly beastName?: string;
  readonly beastFamily?: TamedBeastFamily;
  readonly beastTargetLevel?: number;
  readonly hasBaitOrTrapAdvantage?: boolean;
  readonly flourishKind?: BardBladeFlourishKind;
  readonly useFreeMasterFlourish?: boolean;
  readonly repositionToBand?: CombatPosition;
  readonly inCombat?: boolean;
}

export interface ExecuteHybridTechniqueResult {
  readonly actor: ActorState;
  readonly targetActor: ActorState | null;
  readonly checkResults: readonly D20CheckResult[];
  readonly damageDealt: number;
  readonly secondarySplashDamage: number;
  readonly damageType: DamageType | null;
  readonly healingDone: number;
  readonly damageReduced: number;
  readonly inspirationDieGranted: number;
}

export function spendHybridResources(
  actor: ActorState,
  vigorCost: number,
  manaCost: number,
): ActorState['classResources'] {
  const primaryIsVigor = actor.classResources.primary.id === 'VIGOR';
  const vigorPool = primaryIsVigor ? actor.classResources.primary : actor.classResources.secondary;
  const manaPool = primaryIsVigor ? actor.classResources.secondary : actor.classResources.primary;

  if (vigorCost > vigorPool.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:VIGOR');
  }
  if (manaCost > manaPool.current) {
    throw new CommandRejectedError('INSUFFICIENT_RESOURCE', 'error.resource.insufficient:MANA');
  }

  const nextVigor = clampPool(vigorPool, vigorPool.current - vigorCost);
  const nextMana = clampPool(manaPool, manaPool.current - manaCost);

  return primaryIsVigor
    ? { primary: nextVigor, secondary: nextMana }
    : { primary: nextMana, secondary: nextVigor };
}

export function refundHybridResources(
  resources: ActorState['classResources'],
  vigorRefund: number,
  manaRefund: number,
): ActorState['classResources'] {
  const primaryIsVigor = resources.primary.id === 'VIGOR';
  const vigorPool = primaryIsVigor ? resources.primary : resources.secondary;
  const manaPool = primaryIsVigor ? resources.secondary : resources.primary;

  const nextVigor = clampPool(vigorPool, vigorPool.current + vigorRefund);
  const nextMana = clampPool(manaPool, manaPool.current + manaRefund);

  return primaryIsVigor
    ? { primary: nextVigor, secondary: nextMana }
    : { primary: nextMana, secondary: nextVigor };
}
