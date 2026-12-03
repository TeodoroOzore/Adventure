import type { CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { DamageType, InventoryItem } from '../../../core/contracts/combat-and-items.js';
import type { D20CheckResult, DieSides } from '../../../core/contracts/dice-contracts.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import type { TacticalMasterOverride } from '../../damage-and-weapons/weapon-mastery-and-mitigation.js';
import { rollDicePool } from '../../dice/d20-resolution.js';
import { executeMartialTechnique } from './martial-technique-runner.js';
import type { RogueCunningStrikeId } from './martial-technique-types.js';
import { canMonkUseMartialArts } from './monk/monk-mechanics.js';

export interface ResolveMartialStrikeRoundInput {
  readonly targetActorId: string;
  readonly targetArmorClass: number;
  readonly targetPosition: CombatPosition;
  readonly targetConditions?: readonly string[];
  readonly targetIsSapped?: boolean;
  readonly targetCannotBeTargetedWithAdvantage?: boolean;
  readonly combatRound?: number;
  readonly attackerActsBeforeTarget?: boolean;
  readonly hasAllyInMeleeWithTarget?: boolean;
  readonly hasHostileInMeleeWithAttacker?: boolean;
  readonly useActionSurge?: boolean;
  readonly usePrecisionLunge?: boolean;
  readonly useMenacingOrSunderingManeuver?: 'WARRIOR_MENACING_BLOW' | 'WARRIOR_SUNDERING_STRIKE';
  readonly tacticalMasterOverride?: TacticalMasterOverride;
  readonly rogueCunningStrike?: RogueCunningStrikeId;
  readonly useRogueLethalMasterstroke?: boolean;
  readonly useMonkFlurryOfBlows?: boolean;
  readonly useMonkKiArcaneDamage?: boolean;
  readonly useBarbarianReckless?: boolean;
  readonly useBarbarianBrutalStrike?: boolean;
  readonly brutalStrikeMode?: 'HAMSTRING_SUNDER' | 'FORCEFUL_PUSH';
  readonly useBarbarianFrenziedStrike?: boolean;
}

export interface SingleStrikeResolution {
  readonly attackRoll: D20CheckResult;
  readonly hit: boolean;
  readonly isCriticalHit: boolean;
  readonly isCriticalFailure: boolean;
  readonly damageDealt: number;
  readonly grazeDamage: number;
  readonly damageType: DamageType;
  readonly weaponDamageRolls: readonly number[];
  readonly sneakAttackApplied: boolean;
  readonly brutalStrikeApplied: boolean;
  readonly masteryTriggered: string | null;
}

export interface MartialStrikeRoundResult {
  readonly attacker: ActorState;
  readonly strikes: readonly SingleStrikeResolution[];
  readonly totalDamageDealt: number;
  readonly nextTargetPosition: CombatPosition;
  readonly cunningStrikeApplied: RogueCunningStrikeId | null;
}

export function rollWeaponBaseDiceWithFloor(
  rng: RngCursor,
  sides: DieSides,
  count: number,
  isCritical: boolean,
  extraCritDice: number,
  dieMinimum: 1 | 3,
): { readonly subtotal: number; readonly rolls: readonly number[] } {
  const totalDice = (isCritical ? count * 2 : count) + (isCritical ? extraCritDice : 0);
  const rolls: number[] = [];
  let subtotal = 0;
  for (let i = 0; i < totalDice; i += 1) {
    const raw = rng.nextInt(1, sides);
    const effective = Math.max(dieMinimum, raw);
    rolls.push(effective);
    subtotal += effective;
  }
  return { subtotal, rolls };
}

export interface PlannedMartialAttack {
  readonly weapon: InventoryItem | null;
  readonly isUnarmedStrike: boolean;
  readonly isOffHandNick: boolean;
  readonly suppressRecklessAdvantageForBrutal: boolean;
}

export function prepareMartialAttackQueue(
  rng: RngCursor,
  initialAttacker: ActorState,
  input: ResolveMartialStrikeRoundInput,
): {
  readonly workingAttacker: ActorState;
  readonly attackQueue: readonly PlannedMartialAttack[];
  readonly precisionLungeBonus: number;
  readonly monkMartialActive: boolean;
} {
  let workingAttacker = initialAttacker;
  let extraMainAction = false;

  if (input.useActionSurge === true) {
    const surgeRes = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: 'WARRIOR_ACTION_SURGE',
    });
    workingAttacker = surgeRes.actor;
    extraMainAction = surgeRes.grantedExtraMainAction;
  }

  if (input.useBarbarianReckless === true && workingAttacker.classId === 'BARBARIAN') {
    workingAttacker = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: 'BARBARIAN_RECKLESS_ASSAULT',
    }).actor;
  }

  let flurryBonusCount = 0;
  if (workingAttacker.classId === 'MONK' && canMonkUseMartialArts(workingAttacker)) {
    if (input.useMonkFlurryOfBlows === true && workingAttacker.level >= 2) {
      workingAttacker = executeMartialTechnique(rng, workingAttacker, {
        techniqueId: 'MONK_FLURRY_OF_BLOWS',
      }).actor;
      flurryBonusCount = computeActorSheet(workingAttacker).progression.monkFlurryStrikesCount;
    } else {
      // Free Martial Arts 1 unarmed bonus strike (0 cost)
      flurryBonusCount = 1;
    }
  }

  let frenziedBonusStrike = false;
  if (
    input.useBarbarianFrenziedStrike === true &&
    workingAttacker.classId === 'BARBARIAN' &&
    workingAttacker.activeClassStates.furyActive
  ) {
    workingAttacker = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: 'BARBARIAN_FRENZIED_STRIKE',
    }).actor;
    frenziedBonusStrike = true;
  }

  let precisionLungeBonus = 0;
  if (input.usePrecisionLunge === true && workingAttacker.classId === 'WARRIOR') {
    const lungeSheet = computeActorSheet(workingAttacker);
    workingAttacker = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: 'WARRIOR_PRECISION_LUNGE',
    }).actor;
    const dieSides = (lungeSheet.progression.warriorManeuverDieSides ?? 8) as DieSides;
    precisionLungeBonus = rollDicePool(rng, { sides: dieSides, count: 1 }).total;
  }

  let brutalStrikeActiveForFirstHit = false;
  if (
    input.useBarbarianBrutalStrike === true &&
    workingAttacker.classId === 'BARBARIAN' &&
    workingAttacker.level >= 9 &&
    workingAttacker.activeClassStates.recklessAssaultActive
  ) {
    workingAttacker = executeMartialTechnique(rng, workingAttacker, {
      techniqueId: 'BARBARIAN_BRUTAL_STRIKE',
    }).actor;
    brutalStrikeActiveForFirstHit = true;
  }

  const sheet = computeActorSheet(workingAttacker);
  const byId = new Map<string, InventoryItem>();
  for (const item of workingAttacker.inventory) {
    byId.set(item.instanceId, item);
  }

  const mainWeapon =
    workingAttacker.equipment.mainHand !== null
      ? (byId.get(workingAttacker.equipment.mainHand) ?? null)
      : null;
  const offWeapon =
    workingAttacker.equipment.offHand !== null
      ? (byId.get(workingAttacker.equipment.offHand) ?? null)
      : null;

  const monkMartialActive = canMonkUseMartialArts(workingAttacker);
  const mainActionCount = extraMainAction ? 2 : 1;
  const mainAttacksTotal = sheet.progression.attacksPerAction * mainActionCount;

  const hasNickOffhand =
    mainWeapon !== null &&
    offWeapon !== null &&
    offWeapon.category === 'WEAPON' &&
    (mainWeapon.weaponProperties ?? []).includes('LIGHT') &&
    (offWeapon.weaponProperties ?? []).includes('LIGHT') &&
    (sheet.activeWeaponMasteries.includes(offWeapon.templateId) ||
      sheet.activeWeaponMasteries.includes(mainWeapon.templateId)) &&
    (offWeapon.weaponMastery === 'NICK' || mainWeapon.weaponMastery === 'NICK');

  const attackQueue: PlannedMartialAttack[] = [];
  for (let i = 0; i < mainAttacksTotal; i += 1) {
    attackQueue.push({
      weapon: mainWeapon,
      isUnarmedStrike: mainWeapon === null,
      isOffHandNick: false,
      suppressRecklessAdvantageForBrutal: i === 0 && brutalStrikeActiveForFirstHit,
    });
  }
  if (hasNickOffhand && offWeapon !== null) {
    attackQueue.push({
      weapon: offWeapon,
      isUnarmedStrike: false,
      isOffHandNick: true,
      suppressRecklessAdvantageForBrutal: false,
    });
  }
  for (let b = 0; b < flurryBonusCount; b += 1) {
    attackQueue.push({
      weapon: null,
      isUnarmedStrike: true,
      isOffHandNick: false,
      suppressRecklessAdvantageForBrutal: false,
    });
  }
  if (frenziedBonusStrike) {
    attackQueue.push({
      weapon: mainWeapon,
      isUnarmedStrike: mainWeapon === null,
      isOffHandNick: false,
      suppressRecklessAdvantageForBrutal: false,
    });
  }

  return {
    workingAttacker,
    attackQueue,
    precisionLungeBonus,
    monkMartialActive,
  };
}
