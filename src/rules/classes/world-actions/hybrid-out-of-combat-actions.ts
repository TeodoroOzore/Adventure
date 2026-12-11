import type { ActorState, PaladinActiveAuraId } from '../../../core/contracts/actor-state.js';
import type { PaladinFlameStance } from '../../../core/contracts/ancestries-and-classes.js';
import type { DamageType } from '../../../core/contracts/combat-and-items.js';
import { CommandRejectedError } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { TIME_SECONDS } from '../../../core/time/world-clock.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { healActor } from '../../actor/actor-vitality-and-saves.js';
import { SPELL_CATALOG, getSpellDefinition } from '../../spells/spell-catalog.js';
import { rehearseBardSpell } from '../../spells/spell-learning.js';
import { clampPoolToAvailable } from '../dual-resource-pools.js';
import type { ShamanImbuableElement } from '../hybrid/hybrid-technique-types.js';
import { tameRangerBeastCompanion } from '../hybrid/ranger/ranger-beast-companion.js';
import {
  type ClassWorldActionDefinition,
  type ClassWorldActionExecutionOptions,
  type ClassWorldActionOutcome,
  addTemplateToInventory,
  inflictActionCondition,
  reduceConditionSeverity,
  rollWorldActionCheck,
  spendActionResourcesAndMaterials,
} from './class-world-action-types.js';

const M = TIME_SECONDS.MINUTE;
const H = TIME_SECONDS.HOUR;

export const HYBRID_OUT_OF_COMBAT_ACTIONS: readonly ClassWorldActionDefinition[] = [
  // === PALADIN ===
  {
    id: 'PALADIN_OATH_VIGIL',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_oath_vigil.name',
    descriptionKey: 'class_action.paladin_oath_vigil.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['RELIQUARY_SYMBOL'] },
  },
  {
    id: 'PALADIN_LAY_ON_HANDS_FIELD',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_lay_on_hands.name',
    descriptionKey: 'class_action.paladin_lay_on_hands.desc',
    durationSeconds: 10 * M,
    checkSkillId: 'MEDICINE',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 2,
      requiresLayOnHandsUse: true,
    },
  },
  {
    id: 'PALADIN_DISCERN_DECEIT',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_discern_deceit.name',
    descriptionKey: 'class_action.paladin_discern_deceit.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
    },
  },
  {
    id: 'PALADIN_CONSECRATE_ARMS',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_consecrate_arms.name',
    descriptionKey: 'class_action.paladin_consecrate_arms.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      secondaryResourceCost: 2,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
      requiresEquippedWeapon: true,
    },
  },
  {
    id: 'PALADIN_OATH_RITUAL',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_oath_ritual.name',
    descriptionKey: 'class_action.paladin_oath_ritual.desc',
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
    id: 'PALADIN_SUMMON_OATH_STEED',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_oath_steed.name',
    descriptionKey: 'class_action.paladin_oath_steed.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'ANIMAL_HANDLING',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 5,
      secondaryResourceCost: 3,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
    },
  },
  {
    id: 'PALADIN_CHANNEL_AURA',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_channel_aura.name',
    descriptionKey: 'class_action.paladin_channel_aura.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'RELIGION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 6,
      secondaryResourceCost: 2,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
    },
  },
  {
    id: 'PALADIN_CLEANSING_TOUCH_WORLD',
    classId: 'PALADIN',
    nameKey: 'class_action.paladin_cleansing_touch.name',
    descriptionKey: 'class_action.paladin_cleansing_touch.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'RELIGION',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 14,
      primaryResourceCost: 2,
      secondaryResourceCost: 4,
      requiredTemplateIds: ['RELIQUARY_SYMBOL'],
    },
  },

  // === RANGER ===
  {
    id: 'RANGER_TRACK_QUARRY',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_track_quarry.name',
    descriptionKey: 'class_action.ranger_track_quarry.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SURVIVAL',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, primaryResourceCost: 1 },
  },
  {
    id: 'RANGER_SET_SNARE_TRAP',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_set_snare_trap.name',
    descriptionKey: 'class_action.ranger_set_snare_trap.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'SURVIVAL',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      requiredTemplateIds: ['HUNTING_SKINNING_KNIFE'],
      consumedItems: [{ templateId: 'SCRAP_METAL', quantity: 1 }],
    },
  },
  {
    id: 'RANGER_FLETCH_ARROWS',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_fletch_arrows.name',
    descriptionKey: 'class_action.ranger_fletch_arrows.desc',
    durationSeconds: H,
    checkSkillId: 'SURVIVAL',
    baseDc: 12,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      requiredTemplateIds: ['HUNTING_SKINNING_KNIFE'],
    },
  },
  {
    id: 'RANGER_TAME_OR_TRAIN_BEAST',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_tame_beast.name',
    descriptionKey: 'class_action.ranger_tame_beast.desc',
    durationSeconds: H,
    checkSkillId: 'ANIMAL_HANDLING',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 2,
      secondaryResourceCost: 2,
      consumedItems: [{ templateId: 'BEAST_BAIT', quantity: 1 }],
    },
  },
  {
    id: 'RANGER_FRONTIER_RITUAL',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_frontier_ritual.name',
    descriptionKey: 'class_action.ranger_frontier_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 2,
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'RANGER_AMBUSHER_CAMOUFLAGE',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_camouflage.name',
    descriptionKey: 'class_action.ranger_camouflage.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'STEALTH',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      forbiddenArmorWeightClasses: ['HEAVY'],
    },
  },
  {
    id: 'RANGER_STUDY_QUARRY_ANATOMY',
    classId: 'RANGER',
    nameKey: 'class_action.ranger_study_anatomy.name',
    descriptionKey: 'class_action.ranger_study_anatomy.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'INVESTIGATION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 5,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['HUNTING_SKINNING_KNIFE'],
    },
  },

  // === SHAMAN ===
  {
    id: 'SHAMAN_IMBUE_WEAPON_PREP',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_imbue_weapon.name',
    descriptionKey: 'class_action.shaman_imbue_weapon.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'NATURE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 2,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      requiresEquippedWeapon: true,
    },
  },
  {
    id: 'SHAMAN_CARVE_CAMP_TOTEM',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_camp_totem.name',
    descriptionKey: 'class_action.shaman_camp_totem.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'SURVIVAL',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      requiredTemplateIds: ['HUNTING_SKINNING_KNIFE', 'TOTEMIC_FETISH'],
    },
  },
  {
    id: 'SHAMAN_ANCESTRAL_ECHOES',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_ancestral_echoes.name',
    descriptionKey: 'class_action.shaman_ancestral_echoes.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: { minLevel: 1, requiredTemplateIds: ['TOTEMIC_FETISH'] },
  },
  {
    id: 'SHAMAN_TOTEMIC_RITUAL',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_totemic_ritual.name',
    descriptionKey: 'class_action.shaman_totemic_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'NATURE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
      requiresRitualSpell: true,
    },
  },
  {
    id: 'SHAMAN_WHISPER_OF_ASHES',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_whisper_ashes.name',
    descriptionKey: 'class_action.shaman_whisper_ashes.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      primaryResourceCost: 1,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      consumedItems: [{ templateId: 'LITURGICAL_INCENSE', quantity: 1 }],
    },
  },
  {
    id: 'SHAMAN_OMEN_VISION',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_omen_vision.name',
    descriptionKey: 'class_action.shaman_omen_vision.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'INSIGHT',
    baseDc: 14,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 7,
      primaryResourceCost: 2,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
      consumedItems: [{ templateId: 'WILD_HERBS', quantity: 1 }],
    },
  },
  {
    id: 'SHAMAN_ELEMENTAL_HARMONY',
    classId: 'SHAMAN',
    nameKey: 'class_action.shaman_elemental_harmony.name',
    descriptionKey: 'class_action.shaman_elemental_harmony.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'NATURE',
    baseDc: 14,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 10,
      primaryResourceCost: 3,
      requiredTemplateIds: ['TOTEMIC_FETISH'],
    },
  },

  // === BARD ===
  {
    id: 'BARD_TAVERN_PERFORMANCE',
    classId: 'BARD',
    nameKey: 'class_action.bard_tavern_performance.name',
    descriptionKey: 'class_action.bard_tavern_performance.desc',
    durationSeconds: H,
    checkSkillId: 'PERFORMANCE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, requiredFocusSubtype: 'BARDIC_INSTRUMENT' },
  },
  {
    id: 'BARD_WEAVE_RUMOR_NETWORK',
    classId: 'BARD',
    nameKey: 'class_action.bard_rumor_network.name',
    descriptionKey: 'class_action.bard_rumor_network.desc',
    durationSeconds: H,
    checkSkillId: 'PERSUASION',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, secondaryResourceCost: 1 },
  },
  {
    id: 'BARD_REHEARSE_INSPIRATION',
    classId: 'BARD',
    nameKey: 'class_action.bard_rehearse_inspiration.name',
    descriptionKey: 'class_action.bard_rehearse_inspiration.desc',
    durationSeconds: 20 * M,
    checkSkillId: 'PERFORMANCE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 1,
      primaryResourceCost: 1,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
    },
  },
  {
    id: 'BARD_DIPLOMATIC_PARLEY',
    classId: 'BARD',
    nameKey: 'class_action.bard_diplomatic_parley.name',
    descriptionKey: 'class_action.bard_diplomatic_parley.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'PERSUASION',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: { minLevel: 1, secondaryResourceCost: 1 },
  },
  {
    id: 'BARD_REHEARSE_NEW_SPELL',
    classId: 'BARD',
    nameKey: 'class_action.bard_rehearse_spell.name',
    descriptionKey: 'class_action.bard_rehearse_spell.desc',
    durationSeconds: H,
    checkSkillId: 'PERFORMANCE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
      requiresUnmasteredBardSpell: true,
    },
  },
  {
    id: 'BARD_SONG_OF_REST',
    classId: 'BARD',
    nameKey: 'class_action.bard_song_of_rest.name',
    descriptionKey: 'class_action.bard_song_of_rest.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'PERFORMANCE',
    baseDc: 12,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      primaryResourceCost: 1,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
      maxUsesPerRestCycle: 1,
    },
  },
  {
    id: 'BARD_MELODIC_RITUAL',
    classId: 'BARD',
    nameKey: 'class_action.bard_melodic_ritual.name',
    descriptionKey: 'class_action.bard_melodic_ritual.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'PERFORMANCE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 2,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
      requiresRitualSpell: true,
    },
  },
  {
    id: 'BARD_THEATRICAL_INFILTRATION',
    classId: 'BARD',
    nameKey: 'class_action.bard_theatrical_infiltration.name',
    descriptionKey: 'class_action.bard_theatrical_infiltration.desc',
    durationSeconds: 30 * M,
    checkSkillId: 'DECEPTION',
    baseDc: 13,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 3,
      secondaryResourceCost: 1,
      requiredTemplateIds: ['DISGUISE_KIT'],
    },
  },
  {
    id: 'BARD_PREVENTIVE_COUNTERCHARM',
    classId: 'BARD',
    nameKey: 'class_action.bard_countercharm.name',
    descriptionKey: 'class_action.bard_countercharm.desc',
    durationSeconds: 15 * M,
    checkSkillId: 'PERFORMANCE',
    baseDc: 13,
    noiseLevel: 'NORMAL',
    requirements: {
      minLevel: 6,
      primaryResourceCost: 2,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
    },
  },
  {
    id: 'BARD_MAGICAL_CHRONICLES',
    classId: 'BARD',
    nameKey: 'class_action.bard_magical_chronicles.name',
    descriptionKey: 'class_action.bard_magical_chronicles.desc',
    durationSeconds: H,
    checkSkillId: 'HISTORY',
    baseDc: 15,
    noiseLevel: 'SILENT',
    requirements: {
      minLevel: 10,
      requiredFocusSubtype: 'BARDIC_INSTRUMENT',
      consumedItems: [
        { templateId: 'ARCANE_INK_VIAL', quantity: 1 },
        { templateId: 'BLANK_SCROLL', quantity: 1 },
      ],
    },
  },
];

export function executeHybridOutOfCombatAction(
  rng: RngCursor,
  actor: ActorState,
  def: ClassWorldActionDefinition,
  options?: ClassWorldActionExecutionOptions,
): ClassWorldActionOutcome {
  let working = spendActionResourcesAndMaterials(actor, def);
  const sheet = computeActorSheet(working);

  switch (def.id) {
    // === PALADIN ===
    case 'PALADIN_OATH_VIGIL': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const nextStance: PaladinFlameStance =
          options?.paladinStance ?? working.activeClassStates.paladinFlameStance;
        const tempGrant = Math.max(2, working.level + Math.max(0, sheet.abilityModifiers.CHA));
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            paladinFlameStance: nextStance,
            prepFirstSaveAdvantage:
              working.activeClassStates.prepFirstSaveAdvantage ||
              check.outcome === 'CRITICAL_SUCCESS',
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.paladin_vigil');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.paladin_vigil.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PALADIN_LAY_ON_HANDS_FIELD': {
      const used = working.activeClassStates.longRestTechniqueUses.paladin_lay_on_hands ?? 0;
      const injectMana =
        options?.injectManaForPurge === true && working.classResources.secondary.current >= 2;
      if (injectMana) {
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
      working = {
        ...working,
        activeClassStates: {
          ...working.activeClassStates,
          longRestTechniqueUses: {
            ...working.activeClassStates.longRestTechniqueUses,
            paladin_lay_on_hands: used + 1,
          },
        },
      };
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 4 : 0;
        const healAmt =
          working.level * 3 +
          Math.max(1, sheet.abilityModifiers.CHA) +
          bonus +
          (injectMana ? rng.nextInt(1, 8) : 0);
        working = healActor(working, healAmt);
        if (injectMana) {
          working = reduceConditionSeverity(working, ['BLEEDING', 'POISONED', 'FEVER'], 1);
        }
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        // Strictly 0 healing on failure or critical failure
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.paladin_lay_on_hands');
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

    case 'PALADIN_DISCERN_DECEIT': {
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

    case 'PALADIN_CONSECRATE_ARMS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const dmgType: DamageType =
          working.activeClassStates.paladinFlameStance === 'ASHEN_PYRE' ? 'NECROTIC' : 'RADIANT';
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            imbuedElement: dmgType,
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
          ? 'class_action.outcome.weapon_imbue.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PALADIN_OATH_RITUAL':
    case 'RANGER_FRONTIER_RITUAL':
    case 'SHAMAN_TOTEMIC_RITUAL':
    case 'BARD_MELODIC_RITUAL': {
      const ritualIds = working.knownSpellIds.filter((id) => SPELL_CATALOG[id]?.isRitual === true);
      const chosenSpellId = options?.spellId ?? ritualIds[0];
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

    case 'PALADIN_SUMMON_OATH_STEED': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            oathSteedActive: true,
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
          ? 'class_action.outcome.paladin_steed.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PALADIN_CHANNEL_AURA': {
      const check = rollWorldActionCheck(rng, working, def);
      const chosenAura: PaladinActiveAuraId =
        options?.paladinAura ??
        (working.level >= 10
          ? 'COURAGE'
          : working.activeClassStates.paladinFlameStance === 'ASHEN_PYRE'
            ? 'ASHEN'
            : 'PRESENCE');
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            paladinActiveAura: chosenAura,
            prepFirstSaveAdvantage: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.paladin_channel_aura');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.paladin_aura.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'PALADIN_CLEANSING_TOUCH_WORLD': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = reduceConditionSeverity(
          working,
          ['PARALYZED', 'SHAKEN', 'PARANOID', 'STRESSED', 'POISONED', 'ROT'],
          99,
          check.outcome === 'CRITICAL_SUCCESS',
        );
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.paladin_cleansing');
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

    // === RANGER ===
    case 'RANGER_TRACK_QUARRY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const bonus = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepInitiativeBonus: Math.max(working.activeClassStates.prepInitiativeBonus, bonus),
            prepFirstAttackAdvantage:
              working.activeClassStates.prepFirstAttackAdvantage ||
              check.outcome === 'CRITICAL_SUCCESS',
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
          ? 'class_action.outcome.prep_initiative.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { bonus: check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2 },
      };
    }

    case 'RANGER_SET_SNARE_TRAP': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const trapDc =
          8 +
          sheet.proficiencyBonus +
          Math.max(sheet.abilityModifiers.DEX, sheet.abilityModifiers.WIS);
        const count = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        const addedTraps = Array.from({ length: count }, (_, idx) => ({
          trapId: `prep_snare_${working.activeClassStates.activeSnareTraps.length + idx + 1}`,
          diceCount: (working.level >= 11 ? 3 : 2) as 2 | 3,
          dc: trapDc,
          cunningEnhanced: working.activeClassStates.activeBeastCompanion?.family === 'CUNNING',
        }));
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            activeSnareTraps: [...working.activeClassStates.activeSnareTraps, ...addedTraps],
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLEEDING', 'class_action.ranger_snare');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.ranger_trap.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'RANGER_FLETCH_ARROWS': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const qty = check.outcome === 'CRITICAL_SUCCESS' ? 20 : 10;
        working = {
          ...working,
          inventory: addTemplateToInventory(
            working.inventory,
            'AMMUNITION_PACK',
            qty,
            `arrows_${rng.nextInt(100, 999)}`,
          ),
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.ranger_fletch');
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

    case 'RANGER_TAME_OR_TRAIN_BEAST': {
      const existing = working.activeClassStates.activeBeastCompanion;
      if (existing === null) {
        const tamed = tameRangerBeastCompanion(rng, working, {
          speciesId: options?.beastSpeciesId ?? 'BLIZZARD_WOLF',
          name: options?.beastName ?? 'Colmillo Gris',
          family: 'FEROCIOUS',
          hasBaitOrTrapAdvantage: true,
        });
        working = tamed.actor;
        if (tamed.checkResult.outcome === 'CRITICAL_FAILURE') {
          working = inflictActionCondition(working, 'BLEEDING', 'class_action.ranger_tame');
        }
        return {
          actor: working,
          actionId: def.id,
          durationSeconds: def.durationSeconds,
          noiseLevel: def.noiseLevel,
          checkResult: tamed.checkResult,
          effectSummaryKey: tamed.checkResult.succeeded
            ? 'class_action.outcome.ranger_tame.success'
            : 'class_action.outcome.generic.failure',
        };
      }
      const check = rollWorldActionCheck(rng, working, def, { advantageSources: 1 });
      if (check.succeeded) {
        const affinityGain = check.outcome === 'CRITICAL_SUCCESS' ? 2 : 1;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            activeBeastCompanion: {
              ...existing,
              hpCurrent: existing.maxHp,
              lifeState: 'ALIVE',
              affinity: Math.min(10, existing.affinity + affinityGain),
            },
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'BLEEDING', 'class_action.ranger_tame');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.ranger_tame.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'RANGER_AMBUSHER_CAMOUFLAGE': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            rangerNaturalVeilAdvantage: true,
            prepFirstAttackAdvantage: true,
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

    case 'RANGER_STUDY_QUARRY_ANATOMY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstHitBonusDice: Math.max(working.activeClassStates.prepFirstHitBonusDice, 1),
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
          ? 'class_action.outcome.rogue_espionage.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    // === SHAMAN ===
    case 'SHAMAN_IMBUE_WEAPON_PREP': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const elem = (options?.element as ShamanImbuableElement | undefined) ?? 'LIGHTNING';
        const hasOffWpn =
          working.equipment.offHand !== null &&
          working.inventory.find((i) => i.instanceId === working.equipment.offHand)?.category ===
            'WEAPON';
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            imbuedElement: elem,
            offHandImbuedElement: hasOffWpn ? elem : null,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'ELECTROCUTED', 'class_action.shaman_imbue');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.weapon_imbue.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'SHAMAN_CARVE_CAMP_TOTEM': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const tempGrant = Math.max(2, working.level + Math.max(0, sheet.abilityModifiers.WIS));
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            prepCampWardActive: true,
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

    case 'SHAMAN_ANCESTRAL_ECHOES':
    case 'SHAMAN_WHISPER_OF_ASHES': {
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
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(
          working,
          def.id === 'SHAMAN_ANCESTRAL_ECHOES' ? 'PARANOID' : 'SHAKEN',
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
          ? 'class_action.outcome.prep_initiative.success'
          : 'class_action.outcome.generic.failure',
        effectParams: { bonus: check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2 },
      };
    }

    case 'SHAMAN_OMEN_VISION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstSaveAdvantage: true,
            prepFirstAttackAdvantage:
              working.activeClassStates.prepFirstAttackAdvantage ||
              check.outcome === 'CRITICAL_SUCCESS',
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.shaman_omen');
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

    case 'SHAMAN_ELEMENTAL_HARMONY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const resElem: DamageType = options?.element ?? 'LIGHTNING';
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepElementalResistance: resElem,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'EXHAUSTED', 'class_action.shaman_harmony');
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

    // === BARD ===
    case 'BARD_TAVERN_PERFORMANCE':
    case 'BARD_WEAVE_RUMOR_NETWORK':
    case 'BARD_DIPLOMATIC_PARLEY': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const social = check.outcome === 'CRITICAL_SUCCESS' ? 3 : 2;
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, social),
          },
        };
        if (def.id === 'BARD_TAVERN_PERFORMANCE' && check.outcome === 'CRITICAL_SUCCESS') {
          working = {
            ...working,
            inventory: addTemplateToInventory(
              working.inventory,
              'RATIONS',
              2,
              `tip_${rng.nextInt(100, 999)}`,
            ),
          };
        }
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

    case 'BARD_REHEARSE_INSPIRATION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const dieSides = sheet.progression.bardicInspirationDieSides ?? 6;
        const tempGrant = Math.max(
          1,
          sheet.abilityModifiers.CHA + (check.outcome === 'CRITICAL_SUCCESS' ? 3 : 0),
        );
        working = {
          ...working,
          vitality: {
            ...working.vitality,
            tempHp: Math.max(working.vitality.tempHp, tempGrant),
          },
          activeClassStates: {
            ...working.activeClassStates,
            pendingInspirationDieSides: dieSides,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'SHAKEN', 'class_action.bard_inspiration');
      }
      return {
        actor: working,
        actionId: def.id,
        durationSeconds: def.durationSeconds,
        noiseLevel: def.noiseLevel,
        checkResult: check,
        effectSummaryKey: check.succeeded
          ? 'class_action.outcome.bard_inspiration.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'BARD_REHEARSE_NEW_SPELL': {
      const targetSpellId = options?.spellId ?? working.activeClassStates.unmasteredBardSpellIds[0];
      if (targetSpellId === undefined) {
        throw new CommandRejectedError('INVALID_COMMAND_PAYLOAD', 'error.bard.no_unmastered_spell');
      }
      const spell = getSpellDefinition(targetSpellId);
      const check = rollWorldActionCheck(rng, working, def, { dcOffset: spell.rank * 2 });
      if (check.succeeded) {
        working = rehearseBardSpell(working, targetSpellId).actor;
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.bard_rehearse_spell');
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

    case 'BARD_SONG_OF_REST': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        const dieSides = working.level >= 15 ? 10 : working.level >= 9 ? 8 : 6;
        const healAmt = rng.nextInt(1, dieSides) + Math.max(1, sheet.abilityModifiers.CHA);
        working = healActor(working, healAmt);
        working = reduceConditionSeverity(
          working,
          ['STRESSED', 'SHAKEN'],
          1,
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
          ? 'class_action.outcome.heal_field.success'
          : 'class_action.outcome.generic.failure',
      };
    }

    case 'BARD_THEATRICAL_INFILTRATION': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            rogueDisguiseActive: true,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 3),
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

    case 'BARD_PREVENTIVE_COUNTERCHARM': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepFirstSaveAdvantage: true,
          },
        };
      } else if (check.outcome === 'CRITICAL_FAILURE') {
        working = inflictActionCondition(working, 'STRESSED', 'class_action.bard_countercharm');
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

    case 'BARD_MAGICAL_CHRONICLES': {
      const check = rollWorldActionCheck(rng, working, def);
      if (check.succeeded) {
        working = {
          ...working,
          activeClassStates: {
            ...working.activeClassStates,
            prepSocialBonus: Math.max(working.activeClassStates.prepSocialBonus, 2),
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
          ? 'class_action.outcome.arcane_analysis.success'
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
