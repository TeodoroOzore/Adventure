import type { AbilityId, SkillId } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState, PaladinActiveAuraId } from '../../../core/contracts/actor-state.js';
import type {
  ClassId,
  PaladinFlameStance,
  SorcererNaturalElement,
} from '../../../core/contracts/ancestries-and-classes.js';
import type {
  ArmorWeightClass,
  DamageType,
  FocusSubtype,
  InventoryItem,
} from '../../../core/contracts/combat-and-items.js';
import type { D20CheckResult } from '../../../core/contracts/dice-contracts.js';
import type { GameCommand } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { upsertConditionList } from '../../actor/actor-types.js';
import { createAppliedCondition } from '../../conditions/condition-catalog.js';
import { rollD20Check } from '../../dice/d20-resolution.js';
import { instantiateItemTemplate } from '../../inventory/item-catalog.js';
import { SPELL_CATALOG, listSpellsForClass } from '../../spells/spell-catalog.js';
import { clampPoolToAvailable } from '../dual-resource-pools.js';
import type { ShamanImbuableElement } from '../hybrid/hybrid-technique-types.js';
import { canMonkUseMartialArts } from '../martial/monk/monk-mechanics.js';
import {
  type WarlockInvocationId,
  getWarlockMaxActiveInvocationSlots,
} from '../mystic/warlock/warlock-mechanics.js';

export const WAR_PAINT_PIGMENT_TO_ELEMENT: Readonly<Record<string, DamageType>> = {
  WAR_PAINT_CRIMSON: 'FIRE',
  WAR_PAINT_COBALT: 'COLD',
  WAR_PAINT_OCHRE: 'POISON',
  WAR_PAINT_ASH: 'NECROTIC',
  WAR_PAINT_AMBER: 'LIGHTNING',
};

export const WAR_PAINT_PIGMENT_TEMPLATE_IDS = [
  'WAR_PAINT_CRIMSON',
  'WAR_PAINT_COBALT',
  'WAR_PAINT_OCHRE',
  'WAR_PAINT_ASH',
  'WAR_PAINT_AMBER',
] as const;

export const DRUID_FORBIDDEN_METAL_MATERIALS = new Set<string>([
  'IRON',
  'COMMON_STEEL',
  'BRONZE',
  'DEEPFORGE_STEEL',
  'ALCHEMICAL_SILVER',
  'COLD_IRON',
  'LUNAR_STEEL',
]);

export type ClassWorldActionRequirementFailureCode =
  | 'LEVEL_TOO_LOW'
  | 'MISSING_ITEM'
  | 'MISSING_CONSUMABLE'
  | 'MISSING_FOCUS_SUBTYPE'
  | 'REQUIRES_EQUIPPED_WEAPON'
  | 'REQUIRES_EQUIPPED_ARMOR_OR_SHIELD'
  | 'FORBIDDEN_ARMOR_WEIGHT'
  | 'FORBIDS_SHIELD'
  | 'REQUIRES_ORGANIC_ARMOR'
  | 'INSUFFICIENT_PRIMARY_RESOURCE'
  | 'INSUFFICIENT_SECONDARY_RESOURCE'
  | 'REST_LIMIT_REACHED'
  | 'REQUIRES_WAR_PAINT_PIGMENT'
  | 'REQUIRES_PENDING_MAGE_THESIS'
  | 'REQUIRES_UNLOCKED_EXTERNAL_SPELL'
  | 'REQUIRES_RITUAL_SPELL'
  | 'REQUIRES_BINDABLE_SUMMON_SPELL'
  | 'REQUIRES_BOUND_SUMMON_SPELL'
  | 'REQUIRES_ACTIVE_SUMMON'
  | 'REQUIRES_UNMASTERED_BARD_SPELL'
  | 'REQUIRES_WARLOCK_INVOCATION_SLOT'
  | 'REQUIRES_LAY_ON_HANDS_USE';

export interface ClassWorldActionRequirementFailure {
  readonly code: ClassWorldActionRequirementFailureCode;
  readonly param?: string | number;
  readonly requiredQty?: number;
}

export interface ClassWorldActionRequirements {
  readonly minLevel: number;
  readonly requiredTemplateIds?: readonly string[];
  readonly consumedItems?: readonly { readonly templateId: string; readonly quantity: number }[];
  readonly requiredFocusSubtype?: FocusSubtype;
  readonly requiresEquippedWeapon?: boolean;
  readonly requiresEquippedArmorOrShield?: boolean;
  readonly forbiddenArmorWeightClasses?: readonly ArmorWeightClass[];
  readonly forbidsShield?: boolean;
  readonly requiresMonkDiscipline?: boolean;
  readonly requiresOrganicArmor?: boolean;
  readonly primaryResourceCost?: number;
  readonly secondaryResourceCost?: number;
  readonly maxUsesPerRestCycle?: number;
  readonly maxUsesPerLongRest?: number;
  readonly requiresWarPaintPigment?: boolean;
  readonly requiresPendingMageThesis?: boolean;
  readonly requiresUnlockedExternalSpell?: boolean;
  readonly requiresRitualSpell?: boolean;
  readonly requiresBindableSummonSpell?: boolean;
  readonly requiresBoundSummonSpell?: boolean;
  readonly requiresActiveSummon?: boolean;
  readonly requiresUnmasteredBardSpell?: boolean;
  readonly requiresWarlockInvocationSlot?: boolean;
  readonly requiresLayOnHandsUse?: boolean;
}

export interface ClassWorldActionDefinition {
  readonly id: string;
  readonly classId: ClassId;
  readonly nameKey: string;
  readonly descriptionKey: string;
  readonly durationSeconds: number;
  readonly checkSkillId?: SkillId;
  readonly checkAbilityId?: AbilityId;
  readonly baseDc: number;
  readonly noiseLevel: 'SILENT' | 'NORMAL' | 'LOUD_ALERT';
  readonly requirements: ClassWorldActionRequirements;
}

export interface ClassWorldActionExecutionOptions {
  readonly spellId?: string;
  readonly warPaintTemplateId?: string;
  readonly element?: SorcererNaturalElement | ShamanImbuableElement;
  readonly fontDirection?: 'MANA_TO_METAMAGIC' | 'METAMAGIC_TO_MANA';
  readonly warlockInvocations?: readonly WarlockInvocationId[];
  readonly paladinStance?: PaladinFlameStance;
  readonly paladinAura?: PaladinActiveAuraId;
  readonly injectManaForPurge?: boolean;
  readonly beastName?: string;
  readonly beastSpeciesId?: string;
  readonly craftItemTemplateId?: 'ANTITOXIN_VIAL' | 'DISEASE_SALVE';
}

export interface ClassWorldActionOutcome {
  readonly actor: ActorState;
  readonly actionId: string;
  readonly durationSeconds: number;
  readonly noiseLevel: 'SILENT' | 'NORMAL' | 'LOUD_ALERT';
  readonly checkResult: D20CheckResult;
  readonly effectSummaryKey: string;
  readonly effectParams?: Readonly<Record<string, string | number>>;
}

export type ExecuteClassWorldActionCommand = GameCommand<
  'EXECUTE_CLASS_WORLD_ACTION',
  {
    readonly actorId: string;
    readonly actionId: string;
    readonly options?: ClassWorldActionExecutionOptions;
  }
>;

export function countTemplateInInventory(
  inventory: readonly InventoryItem[],
  templateId: string,
): number {
  let total = 0;
  for (const item of inventory) {
    if (item.templateId === templateId) {
      total += item.quantity;
    }
  }
  return total;
}

export function consumeTemplateFromInventory(
  inventory: readonly InventoryItem[],
  templateId: string,
  amount: number,
): readonly InventoryItem[] {
  let remaining = amount;
  const next: InventoryItem[] = [];
  for (const item of inventory) {
    if (item.templateId !== templateId || remaining <= 0) {
      next.push(item);
      continue;
    }
    if (item.quantity > remaining) {
      next.push({ ...item, quantity: item.quantity - remaining });
      remaining = 0;
    } else {
      remaining -= item.quantity;
    }
  }
  return next;
}

export function addTemplateToInventory(
  inventory: readonly InventoryItem[],
  templateId: string,
  amount: number,
  instanceSeedTag: string,
): readonly InventoryItem[] {
  if (amount <= 0) {
    return inventory;
  }
  const existingIdx = inventory.findIndex(
    (item) => item.templateId === templateId && item.equipSlot === null,
  );
  if (existingIdx !== -1) {
    return inventory.map((item, idx) =>
      idx === existingIdx ? { ...item, quantity: item.quantity + amount } : item,
    );
  }
  const created = instantiateItemTemplate(
    templateId,
    `craft_${templateId.toLowerCase()}_${instanceSeedTag}`,
    amount,
  );
  return [...inventory, created];
}

export function hasEquippedWeapon(actor: ActorState): boolean {
  const main =
    actor.equipment.mainHand !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.mainHand)
      : undefined;
  const off =
    actor.equipment.offHand !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
      : undefined;
  return main?.category === 'WEAPON' || off?.category === 'WEAPON';
}

export function hasEquippedArmorOrShield(actor: ActorState): boolean {
  const armor =
    actor.equipment.armor !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.armor)
      : undefined;
  const off =
    actor.equipment.offHand !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
      : undefined;
  const hasRealArmor =
    armor !== undefined && armor.armorWeightClass !== null && armor.armorWeightClass !== 'CLOTHING';
  return hasRealArmor || off?.category === 'SHIELD';
}

export function isDruidOrganicArmorCompliant(actor: ActorState): boolean {
  const armor =
    actor.equipment.armor !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.armor)
      : undefined;
  if (
    armor !== undefined &&
    armor.materialId !== undefined &&
    armor.materialId !== null &&
    DRUID_FORBIDDEN_METAL_MATERIALS.has(armor.materialId)
  ) {
    return false;
  }
  const off =
    actor.equipment.offHand !== null
      ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
      : undefined;
  if (
    off?.category === 'SHIELD' &&
    off.materialId !== undefined &&
    off.materialId !== null &&
    DRUID_FORBIDDEN_METAL_MATERIALS.has(off.materialId)
  ) {
    return false;
  }
  return true;
}

export function hasKnownRitualSpell(actor: ActorState): boolean {
  return actor.knownSpellIds.some((id) => SPELL_CATALOG[id]?.isRitual === true);
}

export function listBindableSummonSpellIds(actor: ActorState): readonly string[] {
  if (actor.classId !== 'SUMMONER') {
    return [];
  }
  const sheet = computeActorSheet(actor);
  return listSpellsForClass('SUMMONER', {
    maxRank: sheet.progression.maxSpellRank,
    includeQuestRewards: false,
  })
    .filter(
      (s) =>
        s.resolutionMode === 'SUMMON_ENTITY' &&
        !actor.activeClassStates.boundSummonSpellIds.includes(s.id),
    )
    .map((s) => s.id);
}

/**
 * Evaluates ALL requirements of a class world action under strict AND semantics.
 * Every unmet condition is returned so UI can display exact missing prerequisites.
 */
export function evaluateClassWorldActionRequirements(
  actor: ActorState,
  def: ClassWorldActionDefinition,
): readonly ClassWorldActionRequirementFailure[] {
  const failures: ClassWorldActionRequirementFailure[] = [];
  const req = def.requirements;

  if (actor.level < req.minLevel) {
    failures.push({ code: 'LEVEL_TOO_LOW', param: req.minLevel });
  }

  for (const tplId of req.requiredTemplateIds ?? []) {
    if (countTemplateInInventory(actor.inventory, tplId) < 1) {
      failures.push({ code: 'MISSING_ITEM', param: tplId });
    }
  }

  for (const cons of req.consumedItems ?? []) {
    if (countTemplateInInventory(actor.inventory, cons.templateId) < cons.quantity) {
      failures.push({
        code: 'MISSING_CONSUMABLE',
        param: cons.templateId,
        requiredQty: cons.quantity,
      });
    }
  }

  if (req.requiredFocusSubtype !== undefined) {
    const hasSubtype = actor.inventory.some((i) => i.focusSubtype === req.requiredFocusSubtype);
    if (!hasSubtype) {
      failures.push({ code: 'MISSING_FOCUS_SUBTYPE', param: req.requiredFocusSubtype });
    }
  }

  if (req.requiresEquippedWeapon === true && !hasEquippedWeapon(actor)) {
    failures.push({ code: 'REQUIRES_EQUIPPED_WEAPON' });
  }

  if (req.requiresEquippedArmorOrShield === true && !hasEquippedArmorOrShield(actor)) {
    failures.push({ code: 'REQUIRES_EQUIPPED_ARMOR_OR_SHIELD' });
  }

  if (req.forbiddenArmorWeightClasses !== undefined && req.forbiddenArmorWeightClasses.length > 0) {
    const armor =
      actor.equipment.armor !== null
        ? actor.inventory.find((i) => i.instanceId === actor.equipment.armor)
        : undefined;
    if (
      armor !== undefined &&
      armor.armorWeightClass !== null &&
      req.forbiddenArmorWeightClasses.includes(armor.armorWeightClass)
    ) {
      failures.push({ code: 'FORBIDDEN_ARMOR_WEIGHT', param: armor.armorWeightClass });
    }
  }

  if (req.forbidsShield === true) {
    const off =
      actor.equipment.offHand !== null
        ? actor.inventory.find((i) => i.instanceId === actor.equipment.offHand)
        : undefined;
    if (off?.category === 'SHIELD') {
      failures.push({ code: 'FORBIDS_SHIELD' });
    }
  }

  if (req.requiresMonkDiscipline === true && !canMonkUseMartialArts(actor)) {
    failures.push({ code: 'FORBIDDEN_ARMOR_WEIGHT', param: 'NON_CLOTHING' });
  }

  if (req.requiresOrganicArmor === true && !isDruidOrganicArmorCompliant(actor)) {
    failures.push({ code: 'REQUIRES_ORGANIC_ARMOR' });
  }

  if (
    req.primaryResourceCost !== undefined &&
    actor.classResources.primary.current < req.primaryResourceCost
  ) {
    failures.push({
      code: 'INSUFFICIENT_PRIMARY_RESOURCE',
      param: actor.classResources.primary.id,
      requiredQty: req.primaryResourceCost,
    });
  }

  if (
    req.secondaryResourceCost !== undefined &&
    actor.classResources.secondary.current < req.secondaryResourceCost
  ) {
    failures.push({
      code: 'INSUFFICIENT_SECONDARY_RESOURCE',
      param: actor.classResources.secondary.id,
      requiredQty: req.secondaryResourceCost,
    });
  }

  if (req.maxUsesPerRestCycle !== undefined) {
    const used = actor.activeClassStates.restCycleTechniqueUses[def.id] ?? 0;
    if (used >= req.maxUsesPerRestCycle) {
      failures.push({ code: 'REST_LIMIT_REACHED', param: 'SHORT_REST' });
    }
  }

  if (req.maxUsesPerLongRest !== undefined) {
    const used = actor.activeClassStates.longRestTechniqueUses[def.id] ?? 0;
    if (used >= req.maxUsesPerLongRest) {
      failures.push({ code: 'REST_LIMIT_REACHED', param: 'LONG_REST' });
    }
  }

  if (req.requiresWarPaintPigment === true) {
    const hasAnyPigment = WAR_PAINT_PIGMENT_TEMPLATE_IDS.some(
      (id) => countTemplateInInventory(actor.inventory, id) >= 1,
    );
    if (!hasAnyPigment) {
      failures.push({ code: 'REQUIRES_WAR_PAINT_PIGMENT' });
    }
  }

  if (
    req.requiresPendingMageThesis === true &&
    actor.activeClassStates.pendingStudySpellIds.length === 0
  ) {
    failures.push({ code: 'REQUIRES_PENDING_MAGE_THESIS' });
  }

  if (req.requiresUnlockedExternalSpell === true) {
    const hasStudyable = actor.unlockedRewardSpellIds.some(
      (id) => !actor.knownSpellIds.includes(id),
    );
    if (!hasStudyable) {
      failures.push({ code: 'REQUIRES_UNLOCKED_EXTERNAL_SPELL' });
    }
  }

  if (req.requiresRitualSpell === true && !hasKnownRitualSpell(actor)) {
    failures.push({ code: 'REQUIRES_RITUAL_SPELL' });
  }

  if (req.requiresBindableSummonSpell === true && listBindableSummonSpellIds(actor).length === 0) {
    failures.push({ code: 'REQUIRES_BINDABLE_SUMMON_SPELL' });
  }

  if (
    req.requiresBoundSummonSpell === true &&
    actor.activeClassStates.boundSummonSpellIds.length === 0
  ) {
    failures.push({ code: 'REQUIRES_BOUND_SUMMON_SPELL' });
  }

  if (req.requiresActiveSummon === true && actor.activeClassStates.activeSummons.length === 0) {
    failures.push({ code: 'REQUIRES_ACTIVE_SUMMON' });
  }

  if (
    req.requiresUnmasteredBardSpell === true &&
    actor.activeClassStates.unmasteredBardSpellIds.length === 0
  ) {
    failures.push({ code: 'REQUIRES_UNMASTERED_BARD_SPELL' });
  }

  if (req.requiresWarlockInvocationSlot === true) {
    const slots = getWarlockMaxActiveInvocationSlots(actor.classResources.secondary.max);
    if (slots <= 0) {
      failures.push({ code: 'REQUIRES_WARLOCK_INVOCATION_SLOT' });
    }
  }

  if (req.requiresLayOnHandsUse === true) {
    const maxUses = 2 + Math.floor(actor.level / 5);
    const used = actor.activeClassStates.longRestTechniqueUses.paladin_lay_on_hands ?? 0;
    if (used >= maxUses) {
      failures.push({ code: 'REQUIRES_LAY_ON_HANDS_USE', param: maxUses });
    }
  }

  return failures;
}

export function spendActionResourcesAndMaterials(
  actor: ActorState,
  def: ClassWorldActionDefinition,
): ActorState {
  const req = def.requirements;
  let nextInventory = actor.inventory;
  for (const cons of req.consumedItems ?? []) {
    nextInventory = consumeTemplateFromInventory(nextInventory, cons.templateId, cons.quantity);
  }

  const nextPrimary =
    req.primaryResourceCost !== undefined && req.primaryResourceCost > 0
      ? clampPoolToAvailable(
          actor.classResources.primary,
          actor.classResources.primary.current - req.primaryResourceCost,
        )
      : actor.classResources.primary;

  const nextSecondary =
    req.secondaryResourceCost !== undefined && req.secondaryResourceCost > 0
      ? clampPoolToAvailable(
          actor.classResources.secondary,
          actor.classResources.secondary.current - req.secondaryResourceCost,
        )
      : actor.classResources.secondary;

  const nextRestUses =
    req.maxUsesPerRestCycle !== undefined
      ? {
          ...actor.activeClassStates.restCycleTechniqueUses,
          [def.id]: (actor.activeClassStates.restCycleTechniqueUses[def.id] ?? 0) + 1,
        }
      : actor.activeClassStates.restCycleTechniqueUses;

  const nextLongRestUses =
    req.maxUsesPerLongRest !== undefined
      ? {
          ...actor.activeClassStates.longRestTechniqueUses,
          [def.id]: (actor.activeClassStates.longRestTechniqueUses[def.id] ?? 0) + 1,
        }
      : actor.activeClassStates.longRestTechniqueUses;

  return {
    ...actor,
    inventory: nextInventory,
    classResources: { primary: nextPrimary, secondary: nextSecondary },
    activeClassStates: {
      ...actor.activeClassStates,
      restCycleTechniqueUses: nextRestUses,
      longRestTechniqueUses: nextLongRestUses,
    },
  };
}

export function rollWorldActionCheck(
  rng: RngCursor,
  actor: ActorState,
  def: ClassWorldActionDefinition,
  extra?: {
    readonly dcOffset?: number;
    readonly bonusModifier?: number;
    readonly bonusSourceKey?: string;
    readonly advantageSources?: number;
    readonly disadvantageSources?: number;
    readonly overrideModifierValue?: number;
  },
): D20CheckResult {
  const sheet = computeActorSheet(actor);
  const baseValue =
    extra?.overrideModifierValue !== undefined
      ? extra.overrideModifierValue
      : def.checkSkillId !== undefined
        ? sheet.skillModifiers[def.checkSkillId]
        : def.checkAbilityId !== undefined
          ? sheet.abilityModifiers[def.checkAbilityId]
          : 0;
  const sourceKey =
    def.checkSkillId !== undefined
      ? `skill.${def.checkSkillId.toLowerCase()}`
      : def.checkAbilityId !== undefined
        ? `ability.${def.checkAbilityId.toLowerCase()}`
        : 'check.base';

  const modifiers = [
    { sourceKey, value: baseValue },
    ...(extra?.bonusModifier !== undefined && extra.bonusModifier !== 0
      ? [{ sourceKey: extra.bonusSourceKey ?? 'class_action.bonus', value: extra.bonusModifier }]
      : []),
  ];

  return rollD20Check(rng, {
    category: def.checkSkillId !== undefined ? 'SKILL_CHECK' : 'ABILITY_CHECK',
    targetDcOrAc: def.baseDc + (extra?.dcOffset ?? 0) + sheet.checkDcPenalty,
    modifiers,
    advantageSources: extra?.advantageSources ?? 0,
    disadvantageSources: (extra?.disadvantageSources ?? 0) + (sheet.disadvantageOnChecks ? 1 : 0),
  });
}

export function inflictActionCondition(
  actor: ActorState,
  conditionId: string,
  sourceKey: string,
  severity = 1,
): ActorState {
  return {
    ...actor,
    conditions: upsertConditionList(
      actor.conditions,
      createAppliedCondition({ conditionId, severity, sourceKey }),
    ),
  };
}

export function reduceConditionSeverity(
  actor: ActorState,
  conditionIds: readonly string[],
  reduction = 1,
  removeAllMatching = false,
): ActorState {
  let changed = false;
  const nextConds = actor.conditions
    .map((c) => {
      if (!conditionIds.includes(c.conditionId)) {
        return c;
      }
      if (!removeAllMatching && changed) {
        return c;
      }
      changed = true;
      return { ...c, severity: c.severity - reduction };
    })
    .filter((c) => c.severity >= 1);
  return { ...actor, conditions: nextConds };
}
