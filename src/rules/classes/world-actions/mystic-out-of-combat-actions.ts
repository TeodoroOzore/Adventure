import type { ActorState } from '../../../core/contracts/actor-state.js';
import type { SorcererNaturalElement } from '../../../core/contracts/ancestries-and-classes.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../core/time/world-clock.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { healActor } from '../../actor/actor-vitality-and-saves.js';
import { SPELL_CATALOG, getSpellDefinition } from '../../spells/spell-catalog.js';
import {
  bindSummonerEntityBlueprint,
  learnSpellForActor,
  studyMageGrimoireThesis,
} from '../../spells/spell-learning.js';
import { SUMMON_ENTITY_PROFILES } from '../../spells/summon-entity-profiles.js';
import { clampPoolToAvailable } from '../dual-resource-pools.js';
import {
  WARLOCK_INVOCATION_IDS,
  type WarlockInvocationId,
  getWarlockMaxActiveInvocationSlots,
} from '../mystic/warlock/warlock-mechanics.js';
import {
  type ClassWorldActionDefinition,
  type ClassWorldActionExecutionOptions,
  type ClassWorldActionOutcome,
  addTemplateToInventory,
  inflictActionCondition,
  listBindableSummonSpellIds,
  reduceConditionSeverity,
  rollWorldActionCheck,
  spendActionResourcesAndMaterials,
} from './class-world-action-types.js';

const M = TIME_SECONDS.MINUTE;
const H = TIME_SECONDS.HOUR;

export const MYSTIC_OUT_OF_COMBAT_ACTIONS: readonly ClassWorldActionDefinition[] = [
  // === MAGE ===
  {
    id: 'MAGE_STUDY_GRIMOIRE',
    classId: 'MAGE',
    nameKey: 'class_action.mage_study_grimoire.name',
    descriptionKey: 'class_action.mage_study_grimoire.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['GRIMOIRE_FOCUS'] },
  },
  {
    id: 'MAGE_ANALYZE_ARCANA',
    classId: 'MAGE',
    nameKey: 'class_action.mage_analyze_arcana.name',
    descriptionKey: 'class_action.mage_analyze_arcana.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['GRIMOIRE_FOCUS'] },
  },
  {
    id: 'MAGE_STUDY_PENDING_THESIS',
    classId: 'MAGE',
    nameKey: 'class_action.mage_study_pending_thesis.name',
    descriptionKey: 'class_action.mage_study_pending_thesis.desc',
    durationSeconds: H,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      consumedItems: [{ templateId: 'ARCANE_INK_VIAL', quantity: 1 }],
      requiresPendingMageThesis: true,
    },
  },
  {
    id: 'MAGE_STUDY_EXTERNAL_SPELL',
    classId: 'MAGE',
    nameKey: 'class_action.mage_study_external_spell.name',
    descriptionKey: 'class_action.mage_study_external_spell.desc',
    durationSeconds: 2 * H,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      consumedItems: [{ templateId: 'ARCANE_INK_VIAL', quantity: 1 }],
      requiresUnlockedExternalSpell: true,
    },
  },
  {
    id: 'MAGE_ARCANE_RECOVERY',
    classId: 'MAGE',
    nameKey: 'class_action.mage_arcane_recovery.name',
    descriptionKey: 'class_action.mage_arcane_recovery.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      maxUsesPerLongRest: 1,
    },
  },
  {
    id: 'MAGE_CAST_RITUAL',
    classId: 'MAGE',
    nameKey: 'class_action.mage_cast_ritual.name',
    descriptionKey: 'class_action.mage_cast_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['GRIMOIRE_FOCUS', 'COMPONENT_POUCH'],
      consumedItems: [{ templateId: 'RITUAL_CHALK', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'MAGE_ALARM_SIGIL',
    classId: 'MAGE',
    nameKey: 'class_action.mage_alarm_sigil.name',
    descriptionKey: 'class_action.mage_alarm_sigil.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      requiredTemplateIds: ['COMPONENT_POUCH'],
      consumedItems: [{ templateId: 'RITUAL_CHALK', quantity: 1 }],
    },
  },
  {
    id: 'MAGE_INSCRIBE_SCROLL',
    classId: 'MAGE',
    nameKey: 'class_action.mage_inscribe_scroll.name',
    descriptionKey: 'class_action.mage_inscribe_scroll.desc',
    durationSeconds: 2 * H,
    checkSkillId: 'ARCANA',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 3,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      consumedItems: [
        { templateId: 'BLANK_SCROLL', quantity: 1 },
        { templateId: 'ARCANE_INK_VIAL', quantity: 1 },
      ],
    },
  },
  {
    id: 'MAGE_FORESEEN_PORTENT',
    classId: 'MAGE',
    nameKey: 'class_action.mage_foreseen_portent.name',
    descriptionKey: 'class_action.mage_foreseen_portent.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 7,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      maxUsesPerLongRest: 1,
    },
  },
  {
    id: 'MAGE_UNSEAL_ARCANE_LOCK',
    classId: 'MAGE',
    nameKey: 'class_action.mage_unseal_arcane_lock.name',
    descriptionKey: 'class_action.mage_unseal_arcane_lock.desc',
    durationSeconds: 10 * M,
    checkSkillId: 'ARCANA',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 9,
      primaryResourceCost: 3,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
    },
  },

  // === PRIEST ===
  {
    id: 'PRIEST_ETERNAL_FLAME_PRAYER',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_prayer.name',
    descriptionKey: 'class_action.priest_prayer.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, requiredTemplateIds: ['RELIQUARY_SYMBOL'] },
  },
  {
    id: 'PRIEST_CELEBRATE_PUBLIC_RITE',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_celebrate_rite.name',
    descriptionKey: 'class_action.priest_celebrate_rite.desc',
    durationSeconds: H,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
    },
  },
  {
    id: 'PRIEST_FIELD_TRIAGE',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_field_triage.name',
    descriptionKey: 'class_action.priest_field_triage.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'MEDICINE',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['HEALER_HERBAL_KIT'],
      consumedItems: [{ templateId: 'BANDAGES', quantity: 1 }],
    },
  },
  {
    id: 'PRIEST_FUNERARY_ASH_RITE',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_funerary_rite.name',
    descriptionKey: 'class_action.priest_funerary_rite.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
    },
  },
  {
    id: 'PRIEST_LITURGICAL_RITUAL',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_liturgical_ritual.name',
    descriptionKey: 'class_action.priest_liturgical_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'PRIEST_CONSECRATE_HOLY_WATER',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_consecrate_water.name',
    descriptionKey: 'class_action.priest_consecrate_water.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 3,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL', 'WATERSKIN'],
    },
  },
  {
    id: 'PRIEST_PURIFY_AFFLICTION_WORLD',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_purify_affliction.name',
    descriptionKey: 'class_action.priest_purify_affliction.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'MEDICINE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 3,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
    },
  },
  {
    id: 'PRIEST_FLAME_AUGURY',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_flame_augury.name',
    descriptionKey: 'class_action.priest_flame_augury.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 5,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
    },
  },
  {
    id: 'PRIEST_CONSECRATE_CAMP',
    classId: 'PRIEST',
    nameKey: 'class_action.priest_consecrate_camp.name',
    descriptionKey: 'class_action.priest_consecrate_camp.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 7,
      primaryResourceCost: 2,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
    },
  },

  // === SORCERER ===
  {
    id: 'SORCERER_ATTUNE_CRUCIBLE',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_attune_crucible.name',
    descriptionKey: 'class_action.sorcerer_attune_crucible.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'SORCERER_PRIMORDIAL_PRESENCE',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_primordial_presence.name',
    descriptionKey: 'class_action.sorcerer_primordial_presence.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'PERSUASION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'SORCERER_FONT_EXCHANGE',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_font_exchange.name',
    descriptionKey: 'class_action.sorcerer_font_exchange.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 2, maxUsesPerRestCycle: 2 },
  },
  {
    id: 'SORCERER_SUBTLE_MANIPULATION',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_subtle_manipulation.name',
    descriptionKey: 'class_action.sorcerer_subtle_manipulation.desc',
    durationSeconds: 5 * M,
    checkSkillId: 'DECEPTION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 3, secondaryResourceCost: 1 },
  },
  {
    id: 'SORCERER_SENSE_LEY_VEINS',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_sense_ley_veins.name',
    descriptionKey: 'class_action.sorcerer_sense_ley_veins.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 5, primaryResourceCost: 1 },
  },
  {
    id: 'SORCERER_AWAKEN_BLOODLINE',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_awaken_bloodline.name',
    descriptionKey: 'class_action.sorcerer_awaken_bloodline.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'ARCANA',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 7, secondaryResourceCost: 2 },
  },
  {
    id: 'SORCERER_DOUBLE_MAGIC_RITUAL',
    classId: 'SORCERER',
    nameKey: 'class_action.sorcerer_double_magic.name',
    descriptionKey: 'class_action.sorcerer_double_magic.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 16,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 13,
      secondaryResourceCost: 3,
      maxUsesPerLongRest: 1,
    },
  },

  // === WARLOCK ===
  {
    id: 'WARLOCK_PATRON_COMMUNION',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_communion.name',
    descriptionKey: 'class_action.warlock_communion.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['RITUAL_TALISMAN'] },
  },
  {
    id: 'WARLOCK_OCCULT_COERCION',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_coercion.name',
    descriptionKey: 'class_action.warlock_coercion.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'INTIMIDATION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'WARLOCK_INVOCATION_RITUAL',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_invocation_ritual.name',
    descriptionKey: 'class_action.warlock_invocation_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['RITUAL_TALISMAN'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
      requiresWarlockInvocationSlot: true,
    },
  },
  {
    id: 'WARLOCK_PACT_EXACTION_WORLD',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_pact_exaction.name',
    descriptionKey: 'class_action.warlock_pact_exaction.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      secondaryResourceCost: 2,
      requiredTemplateIds: ['RITUAL_TALISMAN'],
      maxUsesPerRestCycle: 1,
    },
  },
  {
    id: 'WARLOCK_OCCULT_RITUAL',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_occult_ritual.name',
    descriptionKey: 'class_action.warlock_occult_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['RITUAL_TALISMAN', 'COMPONENT_POUCH'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'WARLOCK_SEAL_BLOOD_CLAUSE',
    classId: 'WARLOCK',
    nameKey: 'class_action.warlock_blood_clause.name',
    descriptionKey: 'class_action.warlock_blood_clause.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 15,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 7,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['RITUAL_TALISMAN'],
      consumedItems: [{ templateId: 'ARCANE_INK_VIAL', quantity: 1 }],
    },
  },

  // === SUMMONER ===
  {
    id: 'SUMMONER_BIND_ENTITY_CONTRACT',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_bind_contract.name',
    descriptionKey: 'class_action.summoner_bind_contract.desc',
    durationSeconds: 2 * H,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['GRIMOIRE_FOCUS'],
      consumedItems: [{ templateId: 'RITUAL_CHALK', quantity: 1 }],
      requiresBindableSummonSpell: true,
    },
  },
  {
    id: 'SUMMONER_CONJURE_BOUND_ENTITY',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_conjure_bound.name',
    descriptionKey: 'class_action.summoner_conjure_bound.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 2,
      requiredTemplateIds: ['GRIMOIRE_FOCUS', 'COMPONENT_POUCH'],
      requiresBoundSummonSpell: true,
    },
  },
  {
    id: 'SUMMONER_EFFIGY_SENTRY',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_effigy_sentry.name',
    descriptionKey: 'class_action.summoner_effigy_sentry.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'PERCEPTION',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiresActiveSummon: true },
  },
  {
    id: 'SUMMONER_INSPECT_PLANAR_CORE',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_inspect_core.name',
    descriptionKey: 'class_action.summoner_inspect_core.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'INVESTIGATION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['GRIMOIRE_FOCUS'] },
  },
  {
    id: 'SUMMONER_MEND_ANCHOR_ENTITY',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_mend_anchor.name',
    descriptionKey: 'class_action.summoner_mend_anchor.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'ARCANA',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      primaryResourceCost: 2,
      requiredTemplateIds: ['RUNIC_CHISEL'],
      requiresActiveSummon: true,
    },
  },
  {
    id: 'SUMMONER_CONJURATION_RITUAL',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_ritual.name',
    descriptionKey: 'class_action.summoner_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'ARCANA',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['GRIMOIRE_FOCUS', 'COMPONENT_POUCH'],
      consumedItems: [{ templateId: 'RITUAL_CHALK', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'SUMMONER_SYMBIOSIS_SCOUT',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_symbiosis_scout.name',
    descriptionKey: 'class_action.summoner_symbiosis_scout.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'PERCEPTION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiresActiveSummon: true,
    },
  },
  {
    id: 'SUMMONER_RUNIC_CARVING',
    classId: 'SUMMONER',
    nameKey: 'class_action.summoner_runic_carving.name',
    descriptionKey: 'class_action.summoner_runic_carving.desc',
    durationSeconds: H,
    checkSkillId: 'ARCANA',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 6,
      requiredTemplateIds: ['RUNIC_CHISEL'],
      consumedItems: [{ templateId: 'RUNIC_CORE_DUST', quantity: 1 }],
      requiresActiveSummon: true,
    },
  },

  // === DRUID ===
  {
    id: 'DRUID_COMMUNE_NATURE',
    classId: 'DRUID',
    nameKey: 'class_action.druid_commune_nature.name',
    descriptionKey: 'class_action.druid_commune_nature.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'NATURE',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      requiresOrganicArmor: true,
    },
  },
  {
    id: 'DRUID_FORAGE_FLORA',
    classId: 'DRUID',
    nameKey: 'class_action.druid_forage_flora.name',
    descriptionKey: 'class_action.druid_forage_flora.desc',
    durationSeconds: H,
    checkSkillId: 'NATURE',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['HEALER_HERBAL_KIT'] },
  },
  {
    id: 'DRUID_CRAFT_HERBAL_POULTICE',
    classId: 'DRUID',
    nameKey: 'class_action.druid_craft_poultice.name',
    descriptionKey: 'class_action.druid_craft_poultice.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'MEDICINE',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['HEALER_HERBAL_KIT'],
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
    },
  },
  {
    id: 'DRUID_CIRCLE_RITUAL',
    classId: 'DRUID',
    nameKey: 'class_action.druid_circle_ritual.name',
    descriptionKey: 'class_action.druid_circle_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
      requiresOrganicArmor: true,
      requiresRitualSpell: true,
    },
  },
  {
    id: 'DRUID_WILD_RESURGENCE',
    classId: 'DRUID',
    nameKey: 'class_action.druid_wild_resurgence.name',
    descriptionKey: 'class_action.druid_wild_resurgence.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      primaryResourceCost: 3,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      requiresOrganicArmor: true,
      maxUsesPerRestCycle: 1,
    },
  },
  {
    id: 'DRUID_SPEAK_WITH_ANIMALS',
    classId: 'DRUID',
    nameKey: 'class_action.druid_speak_animals.name',
    descriptionKey: 'class_action.druid_speak_animals.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'ANIMAL_HANDLING',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      requiresOrganicArmor: true,
    },
  },
  {
    id: 'DRUID_WILD_SCOUT_SHAPE',
    classId: 'DRUID',
    nameKey: 'class_action.druid_wild_scout.name',
    descriptionKey: 'class_action.druid_wild_scout.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'STEALTH',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      secondaryResourceCost: 1,
      requiresOrganicArmor: true,
    },
  },
  {
    id: 'DRUID_PURIFY_BLIGHT',
    classId: 'DRUID',
    nameKey: 'class_action.druid_purify_blight.name',
    descriptionKey: 'class_action.druid_purify_blight.desc',
    durationSeconds: H,
    checkSkillId: 'NATURE',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 6,
      primaryResourceCost: 2,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
      requiresOrganicArmor: true,
    },
  },
];

export function executeMysticOutOfCombatAction(
  rng: RngCursor,
  actor: ActorState,
  def: ClassWorldActionDefinition,
  options?: ClassWorldActionExecutionOptions,
): ClassWorldActionOutcome {
  let working = spendActionResourcesAndMaterials(actor, def);
  const sheet = computeActorSheet(working);

  switch (def.id) {
    // === MAGE ===
    case 'MAGE_STUDY_GRIMOIRE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.mage_study_grimoire');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.mage_study_grimoire.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_ANALYZE_ARCANA': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 1),
            prepFirstSaveAdvantage:
              working.activeClassStates.prepFirstSaveAdvantage ||
              check.outcome === 'CRITICAL_SUCCESS',
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.arcane_analysis.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_STUDY_PENDING_THESIS': {
      const targetSpellId = options?.spellId ?? working.activeClassStates.pendingStudySpellIds[0];
      if (targetSpellId === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.mage.no_pending_thesis');
      }
      const spell = getSpellDefinition(targetSpellId);
      const check = rollWorldActionCheck(rng, working, def, { dcOffset: spell.rank * 2 });
      const duration = Math.max(1, spell.rank) * H;
      if (check.succeeded) {
        working = studyMageGrimoireThesis(working, targetSpellId).actor;
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.mage_study_thesis');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: duration,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.spell_mastered.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { spellId: targetSpellId },
      };
    }

    case 'MAGE_STUDY_EXTERNAL_SPELL': {
      const studyable = working.unlockedRewardSpellIds.filter(
        (id) => !working.knownSpellIds.includes(id),
      );
      const targetSpellId = options?.spellId ?? studyable[0];
      if (targetSpellId === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.mage.no_external_spell');
      }
      const spell = getSpellDefinition(targetSpellId);
      const check = rollWorldActionCheck(rng, working, def, { dcOffset: spell.rank * 2 });
      if (check.succeeded) {
        working = learnSpellForActor(working, targetSpellId, { enforceQuota: false });
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.mage_study_external');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.spell_mastered.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { spellId: targetSpellId },
      };
    }

    case 'MAGE_ARCANE_RECOVERY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = Math.max(
          2,
          Math.floor(
            working.classResources.primary.max *
              (check.outcome === 'CRITICAL_SUCCESS' ? 0.45 : 0.3),
          ),
        );
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current + gain,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.mage_recovery');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.mana_recovery.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_CAST_RITUAL':
    case 'PRIEST_LITURGICAL_RITUAL':
    case 'WARLOCK_OCCULT_RITUAL':
    case 'SUMMONER_CONJURATION_RITUAL':
    case 'DRUID_CIRCLE_RITUAL': {
      const ritualSpellIds = working.knownSpellIds.filter(
        (id) => SPELL_CATALOG[id]?.isRitual === true,
      );
      const chosenSpellId = options?.spellId ?? ritualSpellIds[0];
      const rank = chosenSpellId !== undefined ? (SPELL_CATALOG[chosenSpellId]?.rank ?? 1) : 1;
      const check = rollWorldActionCheck(rng, working, def, { dcOffset: rank });
      if (check.succeeded) {
        const tempGrant = Math.max(2, working.level + rank * 2);
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstSaveAdvantage: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(
          working,
          'STRESSED',
          `class_action.${def.id.toLowerCase()}`,
        );
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.ritual_cast.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_ALARM_SIGIL':
    case 'PRIEST_CONSECRATE_CAMP': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepCampWardActive: true,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
          },
        };
        if (def.id === 'PRIEST_CONSECRATE_CAMP') {
          const healAmt = Math.max(3, working.level + Math.max(0, sheet.abilityModifiers.WIS));
          working = healActor(working, healAmt);
        }
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.camp_ward.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_INSCRIBE_SCROLL': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.mage_scroll.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_FORESEEN_PORTENT': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstAttackAdvantage: true,
            prepFirstSaveAdvantage: true,
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.portent.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'MAGE_UNSEAL_ARCANE_LOCK': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.mage_unseal');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.unseal.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === PRIEST ===
    case 'PRIEST_ETERNAL_FLAME_PRAYER': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
          activeClassStates: {
            ...working.activeClassStates,
            prayerAdvantageActive: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.priest_prayer');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.priest_prayer.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_CELEBRATE_PUBLIC_RITE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const social = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, social),
          },
          classResources:
            check.outcome === 'CRITICAL_SUCCESS'
              ? {
                  ...working.classResources,
                  secondary: clampPoolToAvailable(
                    working.classResources.secondary,
                    working.classResources.secondary.current + 1,
                  ),
                }
              : working.classResources,
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.social_prep.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_FIELD_TRIAGE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const healAmt = Math.max(
          2,
          rng.nextInt(1, 6) +
            Math.max(0, sheet.abilityModifiers.WIS) +
            (check.outcome === 'CRITICAL_SUCCESS' ? 4 : 0),
        );
        working = healActor(working, healAmt);
        working = reduceConditionSeverity(working, ['BLEEDING', 'WOUNDED', 'FEVER'], 1);
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.heal_field.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_FUNERARY_ASH_RITE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = reduceConditionSeverity(working, ['STRESSED', 'SHAKEN'], 1);
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.priest_funerary.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_CONSECRATE_HOLY_WATER': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const qty = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'HOLY_WATER_VIAL',
            qty,
            `holywater_${rng.nextInt(100, 999)}`,
          ),
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_PURIFY_AFFLICTION_WORLD': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = reduceConditionSeverity(
          working,
          ['POISONED', 'FEVER', 'ROT', 'BLEEDING'],
          check.outcome === 'CRITICAL_SUCCESS' ? 99 : 1,
          check.outcome === 'CRITICAL_SUCCESS',
        );
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.purify.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PRIEST_FLAME_AUGURY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
            prepFirstSaveAdvantage: true,
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.portent.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === SORCERER ===
    case 'SORCERER_ATTUNE_CRUCIBLE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const chosenElement = (options?.element as SorcererNaturalElement | undefined) ?? 'FIRE';
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            activeElementalAttunement: chosenElement,
            prepElementalResistance: chosenElement,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BURNED', 'class_action.sorcerer_crucible');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.elemental_attune.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_PRIMORDIAL_PRESENCE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(
              working.activeClassStates.prepSocialBonus,
              check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.social_prep.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_FONT_EXCHANGE': {
      const direction = options?.fontDirection ?? 'MANA_TO_METAMAGIC';
      if (direction === 'MANA_TO_METAMAGIC') {
        if (working.classResources.primary.current < 4) {
          throw new CommandRejectedError(
            'INSUFFICIENT_RESOURCE',
            'error.resource.insufficient:MANA',
          );
        }
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current - 4,
            ),
          },
        };
      } else {
        if (working.classResources.secondary.current < 2) {
          throw new CommandRejectedError(
            'INSUFFICIENT_RESOURCE',
            'error.resource.insufficient:METAMAGIC',
          );
        }
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current - 2,
            ),
          },
        };
      }
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        if (direction === 'MANA_TO_METAMAGIC') {
          const gain = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
          working = {
            ...working,
            classResources: {
              ...working.classResources,
              secondary: clampPoolToAvailable(
                working.classResources.secondary,
                working.classResources.secondary.current + gain,
              ),
            },
          };
        } else {
          const gain = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 3;
          working = {
            ...working,
            classResources: {
              ...working.classResources,
              primary: clampPoolToAvailable(
                working.classResources.primary,
                working.classResources.primary.current + gain,
              ),
            },
          };
        }
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.sorcerer_font');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.sorcerer_font.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_SUBTLE_MANIPULATION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.sorcerer_subtle.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_SENSE_LEY_VEINS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
          },
          classResources:
            check.outcome === 'CRITICAL_SUCCESS'
              ? {
                  ...working.classResources,
                  secondary: clampPoolToAvailable(
                    working.classResources.secondary,
                    working.classResources.secondary.current + 1,
                  ),
                }
              : working.classResources,
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.arcane_analysis.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_AWAKEN_BLOODLINE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tempGrant = Math.max(4, working.level + Math.max(0, sheet.abilityModifiers.CHA));
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            prepElementalResistance: working.activeClassStates.activeElementalAttunement,
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.elemental_attune.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SORCERER_DOUBLE_MAGIC_RITUAL': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            sorcererDoubleMagicCharges: 3,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(
          working,
          'EXHAUSTED',
          'class_action.sorcerer_double_magic',
        );
        working = inflictActionCondition(working, 'STRESSED', 'class_action.sorcerer_double_magic');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.sorcerer_double_magic.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === WARLOCK ===
    case 'WARLOCK_PATRON_COMMUNION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.warlock_communion');
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current - 1,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.warlock_communion.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARLOCK_OCCULT_COERCION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.social_prep.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARLOCK_INVOCATION_RITUAL': {
      const maxSlots = getWarlockMaxActiveInvocationSlots(working.classResources.secondary.max);
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const eligiblePool: readonly WarlockInvocationId[] = WARLOCK_INVOCATION_IDS.filter(
          (inv) => {
            if (inv === 'INVOCATION_CHAINS_OF_THE_VOID' && working.level < 7) return false;
            if (inv === 'INVOCATION_LIFEDRINKER_PACT' && working.level < 11) return false;
            return true;
          },
        );
        const requested =
          options?.warlockInvocations !== undefined && options.warlockInvocations.length > 0
            ? options.warlockInvocations.filter((inv) => eligiblePool.includes(inv))
            : eligiblePool.slice(0, maxSlots);
        const activated = [...new Set(requested)].slice(0, maxSlots);
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            unlockedWarlockInvocations: activated,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.warlock_invocation');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.warlock_invocation.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { slots: maxSlots },
      };
    }

    case 'WARLOCK_PACT_EXACTION_WORLD': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const manaGain = working.level * 2 + Math.max(0, sheet.abilityModifiers.CHA);
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            primary: clampPoolToAvailable(
              working.classResources.primary,
              working.classResources.primary.current + manaGain,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.warlock_exaction');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.mana_recovery.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'WARLOCK_SEAL_BLOOD_CLAUSE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tempGrant = working.level * 2 + Math.max(1, sheet.abilityModifiers.CHA);
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstSaveAdvantage: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'PARANOID', 'class_action.warlock_blood_clause');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.warlock_blood_clause.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === SUMMONER ===
    case 'SUMMONER_BIND_ENTITY_CONTRACT': {
      const bindable = listBindableSummonSpellIds(working);
      const chosenSpellId = options?.spellId ?? bindable[0];
      if (chosenSpellId === undefined) {
        throw new CommandRejectedError(
          'INVALID_COMMAND_PAYLOAD',
          'error.summoner.no_bindable_entity',
        );
      }
      const spell = getSpellDefinition(chosenSpellId);
      const check = rollWorldActionCheck(rng, working, def, { dcOffset: spell.rank });
      const duration = Math.max(1, spell.rank) * 2 * H;
      if (check.succeeded) {
        working = bindSummonerEntityBlueprint(working, chosenSpellId).actor;
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.summoner_bind');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: duration,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.spell_mastered.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { spellId: chosenSpellId },
      };
    }

    case 'SUMMONER_CONJURE_BOUND_ENTITY': {
      const chosenSpellId = options?.spellId ?? working.activeClassStates.boundSummonSpellIds[0];
      if (chosenSpellId === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.summoner.no_bound_entity');
      }
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const prof = SUMMON_ENTITY_PROFILES[chosenSpellId];
        const spell = SPELL_CATALOG[chosenSpellId];
        const maxSummons = sheet.maxActiveSummons;
        const bondReserveCost = prof !== undefined && prof.rank >= 4 ? 2 : 1;
        if (
          prof !== undefined &&
          spell !== undefined &&
          working.activeClassStates.activeSummons.length < maxSummons &&
          working.classResources.secondary.current >= bondReserveCost
        ) {
          const hpMax = Math.max(
            8,
            10 + prof.rank * 6 + working.level * 3 + Math.max(0, sheet.abilityModifiers.INT),
          );
          working = {
            ...working,
            classResources: {
              ...working.classResources,
              secondary: {
                ...working.classResources.secondary,
                reserved: working.classResources.secondary.reserved + bondReserveCost,
                current: working.classResources.secondary.current - bondReserveCost,
              },
            },
            activeClassStates: {
              ...working.activeClassStates,
              activeSummons: [
                ...working.activeClassStates.activeSummons,
                {
                  instanceId: `summon_${chosenSpellId.toLowerCase()}_${rng.nextInt(100, 999)}`,
                  spellId: chosenSpellId,
                  family: prof.family,
                  rank: prof.rank,
                  hpCurrent: hpMax,
                  hpMax,
                  tempHp: check.outcome === 'CRITICAL_SUCCESS' ? working.level + 2 : 0,
                  armorClass: 11 + prof.rank + Math.floor(working.level / 4),
                  position: 'MELEE',
                  bondReserved: bondReserveCost,
                },
              ],
            },
          };
        } else {
          working = {
            ...working,
            activeClassStates: {
              ...working.activeClassStates,
              activeSummons: working.activeClassStates.activeSummons.map((s) => ({
                ...s,
                tempHp: Math.max(s.tempHp, working.level + 2),
              })),
            },
          };
        }
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.summoner_conjure');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.summoner_conjure.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SUMMONER_EFFIGY_SENTRY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepCampWardActive: true,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.camp_ward.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SUMMONER_INSPECT_PLANAR_CORE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 1),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.arcane_analysis.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SUMMONER_MEND_ANCHOR_ENTITY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const healAmt = rng.nextInt(1, 8) + working.level + Math.max(0, sheet.abilityModifiers.INT);
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            activeSummons: working.activeClassStates.activeSummons.map((s) => ({
              ...s,
              hpCurrent: Math.min(s.hpMax, s.hpCurrent + healAmt),
              tempHp: check.outcome === 'CRITICAL_SUCCESS' ? Math.max(s.tempHp, 4) : s.tempHp,
            })),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.summoner_mend.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SUMMONER_SYMBIOSIS_SCOUT': {
      const check = rollWorldActionCheck(rng, working, def, { advantageSources: 1 });
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
            prepFirstAttackAdvantage:
              working.activeClassStates.prepFirstAttackAdvantage ||
              check.outcome === 'CRITICAL_SUCCESS',
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.summoner_symbiosis');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.prep_initiative.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { bonus: 2 },
      };
    }

    case 'SUMMONER_RUNIC_CARVING': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tempGrant = working.level + 4;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            activeSummons: working.activeClassStates.activeSummons.map((s) => ({
              ...s,
              armorClass: s.armorClass + 1,
              tempHp: Math.max(s.tempHp, tempGrant),
            })),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.summoner_runic_carving.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === DRUID ===
    case 'DRUID_COMMUNE_NATURE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.druid_commune');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.druid_commune.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_FORAGE_FLORA': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const qty = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 2;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'WILD_HERBS',
            qty,
            `herbs_${rng.nextInt(100, 999)}`,
          ),
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'POISONED', 'class_action.druid_forage');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_CRAFT_HERBAL_POULTICE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const crafted =
          check.outcome === 'CRITICAL_SUCCESS'
            ? 'HEALING_TONIC'
            : (options?.craftItemTemplateId ?? 'ANTITOXIN_VIAL');
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            crafted,
            1,
            `poultice_${rng.nextInt(100, 999)}`,
          ),
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.craft_item.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_WILD_RESURGENCE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const gain = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          classResources: {
            ...working.classResources,
            secondary: clampPoolToAvailable(
              working.classResources.secondary,
              working.classResources.secondary.current + gain,
            ),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.druid_commune.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_SPEAK_WITH_ANIMALS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, bonus),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.druid_speak_animals.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_WILD_SCOUT_SHAPE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstAttackAdvantage: true,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, 2),
          },
        };
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: check.outcome === 'CRITICAL_FAILURE' ? 'LOUD_ALERT' : 'SILENT',
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.rogue_stealth.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'DRUID_PURIFY_BLIGHT': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = reduceConditionSeverity(working, ['FEVER', 'ROT', 'POISONED'], 1, true);
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.purify.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    default:
      throw new CommandRejectedError(
        'INVALID_COMMAND_PAYLOAD',
        `error.class_action.unknown:${def.id}`,
      );
  }
}
