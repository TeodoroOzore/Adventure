import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { ClassId } from '../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../core/contracts/dice-contracts.js';

export type MysticTechniqueId =
  | 'MAGE_ANALYZE_WEAKNESS'
  | 'MAGE_PORTENT_CALCULUS'
  | 'MAGE_OVERCHANNEL'
  | 'PRIEST_PRAYER'
  | 'PRIEST_SANCTUARY_AEGIS'
  | 'PRIEST_TURN_PROFANE'
  | 'PRIEST_PURIFY_AFFLICTION'
  | 'PRIEST_DOGMATIC_REBUKE'
  | 'PRIEST_LIFT_FROM_AGONY'
  | 'PRIEST_DIVINE_INTERCESSION'
  | 'PRIEST_SANCTIFIED_HALO'
  | 'SORCERER_FONT_OF_MAGIC'
  | 'SORCERER_INNATE_SORCERY'
  | 'WARLOCK_PACT_EXACTION'
  | 'WARLOCK_OMEN_SHIELD'
  | 'WARLOCK_PACT_HERALD_COMMUNION'
  | 'SUMMONER_COMMAND_COHORT'
  | 'SUMMONER_MEND_ENTITY'
  | 'SUMMONER_ENTITY_OVERDRIVE'
  | 'SUMMONER_SACRIFICIAL_TRANSPOSITION'
  | 'SUMMONER_GRAND_CONVERGENCE'
  | 'DRUID_MEND_IN_SHAPE';

export type EternalFlameBlessingId = 'EMBER_VITALITY' | 'ASHEN_MANTLE' | 'FLAME_CLARITY';

export interface MysticTechniqueDefinition {
  readonly id: MysticTechniqueId;
  readonly classId: ClassId;
  readonly minLevel: number;
  readonly actionType: 'ACTION' | 'BONUS_ACTION' | 'REACTION' | 'FREE';
  readonly nameKey: string;
}

export interface ExecuteMysticTechniqueInput {
  readonly techniqueId: MysticTechniqueId;
  readonly targetActor?: ActorState;
  readonly polarity?: 'RADIANT' | 'NECROTIC';
  readonly fontDirection?: 'MANA_TO_METAMAGIC' | 'METAMAGIC_TO_MANA';
  readonly summonInstanceId?: string;
  readonly incomingLethalDamage?: number;
}

export interface ExecuteMysticTechniqueResult {
  readonly actor: ActorState;
  readonly targetActor: ActorState | null;
  readonly checkResult: D20CheckResult | null;
  readonly damageDealt: number;
  readonly damageType: DamageType | null;
  readonly healingDone: number;
  readonly prayerBlessing: EternalFlameBlessingId | null;
  readonly triggeredOverdriveIds: readonly string[];
  readonly rollBonusGranted: number;
  readonly enemySavePenalty: number;
}
