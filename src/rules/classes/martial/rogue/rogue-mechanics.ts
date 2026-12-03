import type { ActorState } from '../../../../core/contracts/actor-state.js';
import type { InventoryItem } from '../../../../core/contracts/combat-and-items.js';
import { clampPoolToAvailable } from '../../dual-resource-pools.js';
import { ROGUE_CUNNING_STRIKE_IDS, type RogueCunningStrikeId } from '../martial-technique-types.js';

export { ROGUE_CUNNING_STRIKE_IDS, type RogueCunningStrikeId };

export function triggerRogueSubterfugeGain(actor: ActorState): ActorState {
  if (actor.classId !== 'ROGUE') {
    return actor;
  }
  const usedThisCombat = actor.activeClassStates.combatTechniqueUses.rogue_subterfuge_gain ?? 0;
  if (usedThisCombat >= 1) {
    return actor;
  }
  return {
    ...actor,
    activeClassStates: {
      ...actor.activeClassStates,
      combatTechniqueUses: {
        ...actor.activeClassStates.combatTechniqueUses,
        rogue_subterfuge_gain: usedThisCombat + 1,
      },
    },
    classResources: {
      ...actor.classResources,
      secondary: clampPoolToAvailable(
        actor.classResources.secondary,
        actor.classResources.secondary.current + 1,
      ),
    },
  };
}

export interface SneakAttackEligibilityInput {
  readonly attacker: ActorState;
  readonly weapon: InventoryItem | null;
  readonly hasAdvantage: boolean;
  readonly hasDisadvantage: boolean;
  readonly targetConditions?: readonly string[];
  readonly targetIsSapped?: boolean;
  readonly combatRound?: number | null;
  readonly attackerActsBeforeTarget?: boolean;
  readonly hasAllyInMeleeWithTarget?: boolean;
}

export const DEBILITATING_SNEAK_CONDITIONS = new Set<string>([
  'BLEEDING',
  'POISONED',
  'SHAKEN',
  'FROZEN',
  'ELECTROCUTED',
  'PARANOID',
  'PRONE',
  'PARALYZED',
]);

/**
 * Evaluates the 4 autonomous Sneak Attack triggers approved for solo & party play:
 * 1. Advantage on the roll (including VEX, Hidden, Steady Aim, Dirty Feint, PRONE/PARALYZED).
 * 2. Compromised target (target suffers an altered/debilitating condition or SAP).
 * 3. Round 1 Initiative Ambush (acting before target in round 1).
 * 4. Ally engaged in MELEE with target.
 * Strict invariant: ANY net Disadvantage cancels Sneak Attack completely.
 */
export function canRogueTriggerSneakAttack(input: SneakAttackEligibilityInput): boolean {
  if (input.attacker.classId !== 'ROGUE' || input.weapon === null) {
    return false;
  }
  const props = input.weapon.weaponProperties ?? [];
  const isEligibleWeapon =
    input.weapon.isFinesseWeapon || props.includes('FINESSE') || props.includes('RANGED');
  if (!isEligibleWeapon) {
    return false;
  }

  // Net Disadvantage strictly blocks Sneak Attack
  if (input.hasDisadvantage && !input.hasAdvantage) {
    return false;
  }

  const netAdvantage = input.hasAdvantage && !input.hasDisadvantage;
  if (netAdvantage) {
    return true;
  }

  const targetHasDebuff =
    input.targetIsSapped === true ||
    (input.targetConditions ?? []).some((condId) => DEBILITATING_SNEAK_CONDITIONS.has(condId));
  if (targetHasDebuff) {
    return true;
  }

  if (input.combatRound === 1 && input.attackerActsBeforeTarget === true) {
    return true;
  }

  if (input.hasAllyInMeleeWithTarget === true) {
    return true;
  }

  return false;
}

export function getRogueCunningStrikeDiceCost(strikeId: RogueCunningStrikeId): 1 | 2 | 3 {
  switch (strikeId) {
    case 'ARTERIAL_BLEED':
    case 'SWEEP_PRONE':
    case 'ELUSIVE_WITHDRAW':
      return 1;
    case 'BLINDING_DUST':
      return 2;
    case 'CONCUSSIVE_DAZE':
      return 3;
  }
}
