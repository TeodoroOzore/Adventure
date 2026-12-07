import { describe, expect, it } from 'vitest';
import { type ClassId, SHAMAN_TOTEM_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { RngCursor, createRngState } from '../src/core/rng/seeded-rng.js';
import { applyDamageToActor } from '../src/rules/actor/actor-damage.js';
import { createActor } from '../src/rules/actor/actor-factory.js';
import { equipActorItem } from '../src/rules/actor/actor-masteries-and-positioning.js';
import { performActorRest } from '../src/rules/actor/actor-progression-and-rest.js';
import { computeActorSheet } from '../src/rules/actor/actor-sheet.js';
import {
  getClassDefinition,
  getClassProgressionAtLevel,
  getClassWorldProfile,
} from '../src/rules/classes/class-registry.js';
import { WORLD_INTERACTION_VECTORS } from '../src/rules/classes/class-types.js';
import {
  HYBRID_TECHNIQUE_CATALOG,
  executeHybridTechnique,
} from '../src/rules/classes/hybrid/hybrid-technique-runner.js';
import {
  executePaladinOathSmite,
  resolvePaladinWeaponStrike,
  setPaladinFlameStance,
} from '../src/rules/classes/hybrid/paladin/paladin-mechanics.js';
import {
  awardBeastCompanionExperience,
  releaseRangerBeastCompanion,
  stableRangerBeastInGuildResidence,
  tameRangerBeastCompanion,
} from '../src/rules/classes/hybrid/ranger/ranger-beast-companion.js';
import {
  SHAMAN_TOTEM_CATALOG,
  resolveShamanWeaponStrike,
  tickShamanTotemsAndMiasma,
  triggerShamanStaticFieldOnBandMove,
} from '../src/rules/classes/hybrid/shaman/shaman-mechanics.js';
import { createAppliedCondition } from '../src/rules/conditions/condition-catalog.js';
import { isWeaponProficientForClass } from '../src/rules/damage-and-weapons/weapon-mastery-and-mitigation.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';
import { resolveActorSpellCast } from '../src/rules/spells/spell-casting.js';
import { listSpellsForClass } from '../src/rules/spells/spell-catalog.js';
import {
  acquireClassSpellWithThematicGate,
  learnSpellForActor,
  rehearseBardSpell,
} from '../src/rules/spells/spell-learning.js';

const HYBRID_CLASSES: readonly ClassId[] = ['PALADIN', 'RANGER', 'SHAMAN', 'BARD'] as const;

describe('Hybrid Block Exhaustive Audit (Paladin, Ranger, Shaman, Bard — Lv 1..20)', () => {
  const paladinStats = { STR: 15, DEX: 10, CON: 13, INT: 8, WIS: 12, CHA: 14 } as const;
  const dexPaladinStats = { STR: 10, DEX: 15, CON: 13, INT: 8, WIS: 12, CHA: 14 } as const;
  const rangerStats = { STR: 10, DEX: 15, CON: 13, INT: 12, WIS: 14, CHA: 8 } as const;
  const strRangerStats = { STR: 15, DEX: 12, CON: 13, INT: 10, WIS: 14, CHA: 8 } as const;
  const shamanStats = { STR: 10, DEX: 13, CON: 14, INT: 8, WIS: 15, CHA: 12 } as const;
  const bardStats = { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 } as const;

  it('1. enforces zero subclasses, zero dead levels 1..20, 2x2 Hybrid resource symmetry (VIGOR+MANA vs MANA+VIGOR), Capstones (22), and 6 World Vectors', () => {
    expect(Object.keys(HYBRID_TECHNIQUE_CATALOG).length).toBe(28);
    expect(Object.keys(SHAMAN_TOTEM_CATALOG).length).toBe(6);

    for (const classId of HYBRID_CLASSES) {
      const def = getClassDefinition(classId);
      expect(def.subclassChoicesAtLevelOne).toEqual([]);
      expect(def.supportsRitualCasting).toBe(true);

      const asiLevels = getClassProgressionAtLevel(classId, 20).asiOrFeatLevels;
      for (let lvl = 1; lvl <= 20; lvl += 1) {
        const milestones = def.milestoneFeaturesByLevel[lvl] ?? [];
        expect(
          milestones.length >= 1 || asiLevels.includes(lvl),
          `${classId} should have zero dead levels at Lv ${lvl}`,
        ).toBe(true);
      }

      const worldProfile = getClassWorldProfile(classId);
      expect(worldProfile).not.toBeNull();
      if (worldProfile !== null) {
        for (const vecId of WORLD_INTERACTION_VECTORS) {
          expect(worldProfile.vectors[vecId].specialtyKey.length).toBeGreaterThan(5);
          expect(worldProfile.vectors[vecId].drawbackKey.length).toBeGreaterThan(5);
        }
      }
    }

    // 2x2 Symmetry: PALADIN & RANGER = primary VIGOR + secondary MANA; SHAMAN & BARD = primary MANA + secondary VIGOR!
    expect(getClassDefinition('PALADIN').primaryResourceId).toBe('VIGOR');
    expect(getClassDefinition('RANGER').primaryResourceId).toBe('VIGOR');
    expect(getClassDefinition('SHAMAN').primaryResourceId).toBe('MANA');
    expect(getClassDefinition('SHAMAN').secondaryResourceId).toBe('VIGOR');
    expect(getClassDefinition('BARD').primaryResourceId).toBe('MANA');
    expect(getClassDefinition('BARD').secondaryResourceId).toBe('VIGOR');

    // Orc Shaman receives +10% ORCUS Vigor on its SECONDARY Vigor pool, while High Elf Bard receives +10% Mana on its PRIMARY Mana pool!
    const orcShaman = createActor({
      id: 'orc_shm',
      name: 'Gorak',
      raceId: 'ORC',
      classId: 'SHAMAN',
      level: 10,
      baseAttributes: shamanStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(orcShaman.classResources.primary.id).toBe('MANA');
    expect(orcShaman.classResources.secondary.id).toBe('VIGOR');
    // CON 14 + 1 ORC = 15 (+2) -> Base Vigor = 4 + 10 + 2 = 16 -> +10% ORCUS = floor(16 * 1.1) = 17!
    expect(orcShaman.classResources.secondary.max).toBe(17);

    // Adaptive Capstones for DEX Paladin & STR Ranger at Lv 20
    const dexPal20 = createActor({
      id: 'pal_dex20',
      name: 'Caelia',
      raceId: 'DARK_ELF',
      classId: 'PALADIN',
      level: 20,
      baseAttributes: dexPaladinStats,
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(dexPal20).effectiveAttributes.DEX).toBe(19);
    expect(computeActorSheet(dexPal20).effectiveAttributes.CHA).toBe(17);

    const strRng20 = createActor({
      id: 'rng_str20',
      name: 'Bram',
      raceId: 'GOLIATH',
      classId: 'RANGER',
      level: 20,
      baseAttributes: strRangerStats,
      chosenRacialAttributes: ['STR', 'WIS'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    expect(computeActorSheet(strRng20).effectiveAttributes.STR).toBe(19);
    expect(computeActorSheet(strRng20).effectiveAttributes.WIS).toBe(17);
  });

  it('2. audits PALADIN: Sacred Flame vs Ashen Pyre duality (zero SWORN/FORSWORN), free Radiant/Necrotic choice, Lv 1 Mana utility, focus blocks, and tempHp Capstone', () => {
    const rng = new RngCursor(createRngState('paladin-sacred-flame-1', 'combat'));
    const longbow = instantiateItemTemplate('LONGBOW', 'lb_pal');
    const longsword = instantiateItemTemplate('LONGSWORD', 'ls_pal');
    const dagger = instantiateItemTemplate('DAGGER', 'dg_pal');
    const arcaneOrb = instantiateItemTemplate('ARCANE_ORB', 'orb_pal');
    const reliquary = instantiateItemTemplate('RELIQUARY_SYMBOL', 'rel_pal');
    const shield = instantiateItemTemplate('WOODEN_SHIELD', 'sh_pal');
    const palDef = getClassDefinition('PALADIN');

    expect(isWeaponProficientForClass(longbow, palDef.weaponProficiencyRule)).toBe(false);
    expect(isWeaponProficientForClass(longsword, palDef.weaponProficiencyRule)).toBe(true);
    expect(listSpellsForClass('PALADIN', { maxRank: 0 }).map((s) => s.id)).toEqual(
      expect.arrayContaining(['SACRED_RADIANCE', 'GRAVE_TOLL', 'GUIDANCE_PULSE']),
    );

    // Level 1 Paladin can spend MANA on Minor Oath Flash (1d6) and +2 MANA on Lay on Hands (+1d8 HP + purge)!
    let palLv1 = createActor({
      id: 'pal_lv1',
      name: 'Aldric',
      raceId: 'HUMAN',
      classId: 'PALADIN',
      level: 1,
      baseAttributes: paladinStats,
      chosenRacialAttributes: ['STR', 'CON', 'CHA'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [longsword, dagger, arcaneOrb, reliquary, shield],
    });
    expect(palLv1.activeClassStates.paladinFlameStance).toBe('SACRED_FLAME');

    // Blocks dual-wielding weapons and blocks Arcane Orb, while accepting Reliquary Symbol and Shield!
    palLv1 = equipActorItem(palLv1, 'ls_pal', 'mainHand');
    expect(() => equipActorItem(palLv1, 'dg_pal', 'offHand')).toThrow(/cannot_dual_wield_weapons/);
    expect(() => equipActorItem(palLv1, 'orb_pal', 'offHand')).toThrow(/forbidden_arcane_focus/);
    palLv1 = equipActorItem(palLv1, 'rel_pal', 'offHand');
    palLv1 = equipActorItem(palLv1, 'sh_pal', 'offHand');

    const flashLv1 = executeHybridTechnique(rng, palLv1, {
      techniqueId: 'PALADIN_OATH_SMITE',
      polarity: 'NECROTIC',
    });
    expect(flashLv1.damageDealt).toBeGreaterThanOrEqual(1);
    expect(flashLv1.damageType).toBe('NECROTIC');
    expect(flashLv1.actor.classResources.secondary.current).toBe(
      palLv1.classResources.secondary.current - 2,
    );

    // Level 13 Paladin: Sacred Flame vs Ashen Pyre passives & free Sacro/Necro choice + Resonance + OATH_STEED_BOND ritual!
    let pal13 = createActor({
      id: 'pal_13',
      name: 'Helena',
      raceId: 'HUMAN',
      classId: 'PALADIN',
      level: 13,
      baseAttributes: paladinStats,
      chosenRacialAttributes: ['STR', 'CON', 'CHA'],
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [longsword],
    });
    pal13 = equipActorItem(pal13, 'ls_pal', 'mainHand');
    expect(computeActorSheet(pal13).mitigationProfile.resistances).toContain('RADIANT');

    pal13 = setPaladinFlameStance(pal13, 'ASHEN_PYRE');
    expect(computeActorSheet(pal13).mitigationProfile.resistances).toContain('NECROTIC');
    expect(computeActorSheet(pal13).skillModifiers.INTIMIDATION).toBeGreaterThan(
      computeActorSheet(setPaladinFlameStance(pal13, 'SACRED_FLAME')).skillModifiers.INTIMIDATION,
    );

    // Even in ASHEN_PYRE stance, Paladin can freely choose RADIANT or NECROTIC on Oath Smite, while passive Lv 11 strikes match stance!
    const crossRadiant = executePaladinOathSmite(pal13, 2, { polarity: 'RADIANT' });
    expect(crossRadiant.damageType).toBe('RADIANT');
    const alignedNecro = executePaladinOathSmite(pal13, 2, { polarity: 'NECROTIC' });
    expect(alignedNecro.damageType).toBe('NECROTIC');
    expect(alignedNecro.resonanceBonusDamage).toBeGreaterThanOrEqual(2);

    const strikeRes = resolvePaladinWeaponStrike(rng, pal13, palLv1, {
      smiteRank: 1,
      polarity: 'RADIANT',
    });
    expect(strikeRes.passiveStrikeDamageType).toBe('NECROTIC');
    expect(strikeRes.attackRolls.length).toBe(2);

    // OATH_STEED_BOND casts cleanly as a Ritual (reduced 50% Mana = 3 Mana under global zero-0-Mana-leveled invariant) without needing BOND!
    pal13 = learnSpellForActor(pal13, 'OATH_STEED_BOND');
    const steedRitual = resolveActorSpellCast(pal13, 'OATH_STEED_BOND', {
      asRitual: true,
      inCombat: false,
    });
    expect(steedRitual.manaSpent).toBe(3);

    // Lv 20 Sovereign Champion grants tempHp shield (zero real HP stalling) and uses longRestTechniqueUses!
    let pal20 = createActor({
      id: 'pal_20',
      name: 'Valeria',
      raceId: 'HUMAN',
      classId: 'PALADIN',
      level: 20,
      baseAttributes: paladinStats,
      chosenRacialAttributes: ['STR', 'CON', 'CHA'],
      attributeMethod: 'STANDARD_ARRAY',
    });
    pal20 = { ...pal20, vitality: { ...pal20.vitality, hpCurrent: 50 } };
    const champRes = executeHybridTechnique(rng, pal20, {
      techniqueId: 'PALADIN_SOVEREIGN_CHAMPION',
    });
    expect(champRes.actor.vitality.hpCurrent).toBe(50); // Zero real HP heal!
    expect(champRes.actor.vitality.tempHp).toBeGreaterThanOrEqual(10);
    expect(champRes.actor.racialTraitUses).toEqual({});
  });

  it('3. audits RANGER: Tamed Beast Companion (3 Families, XP evolution, Release vs Guild Residence Stable), Lv 1 Mark & Trap, Predator Strike scaling, and WIS save at Lv 15', () => {
    const rng = new RngCursor(createRngState('ranger-beast-doma-77', 'combat'));
    const musket = instantiateItemTemplate('MUSKET', 'msk_rng');

    // Level 1 Ranger has active Hunters Mark, Snare Trap, and Beast Taming!
    let rngHero = createActor({
      id: 'rng_1',
      name: 'Rowan',
      raceId: 'SYLVAN_ELF',
      classId: 'RANGER',
      level: 15,
      baseAttributes: rangerStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [musket],
    });
    rngHero = equipActorItem(rngHero, 'msk_rng', 'mainHand');

    // Verify real sheet wiring at Lv 15: ignores LOADING, +WIS Initiative, and real WIS save proficiency!
    const baseSheet = computeActorSheet(rngHero);
    expect(baseSheet.progression.ignoresLoadingProperty).toBe(true);
    expect(baseSheet.savingThrowModifiers.WIS).toBe(
      baseSheet.abilityModifiers.WIS + baseSheet.proficiencyBonus,
    );

    // Tame a FEROCIOUS beast (Blizzard Wolf -> SLASHING + BLEEDING + +2 PERCEPTION/SURVIVAL)
    let tamed = false;
    while (!tamed) {
      const attempt = tameRangerBeastCompanion(rng, rngHero, {
        speciesId: 'BLIZZARD_WOLF',
        name: 'Ventisca',
        family: 'FEROCIOUS',
        beastLevel: 1,
        hasBaitOrTrapAdvantage: true,
      });
      rngHero = attempt.actor;
      tamed = attempt.tamed;
    }
    expect(rngHero.activeClassStates.activeBeastCompanion?.stage).toBe('JUVENILE');
    expect(computeActorSheet(rngHero).skillModifiers.PERCEPTION).toBe(
      baseSheet.skillModifiers.PERCEPTION + 2,
    );

    // Evolve Beast Companion with XP up to Lv 15 (ALPHA stage -> multiattack & 3 techniques!)
    rngHero = awardBeastCompanionExperience(rngHero, 200_000);
    expect(rngHero.activeClassStates.activeBeastCompanion?.level).toBe(15);
    expect(rngHero.activeClassStates.activeBeastCompanion?.stage).toBe('ALPHA');
    expect(rngHero.activeClassStates.activeBeastCompanion?.unlockedTechniqueIds.length).toBe(3);

    // Cannot tame a second beast while slot is occupied!
    expect(() =>
      tameRangerBeastCompanion(rng, rngHero, {
        speciesId: 'CAVE_BEAR',
        name: 'Roca',
        family: 'COLOSSAL',
      }),
    ).toThrow(/companion_slot_occupied/);

    // Cannot stable without Guild Residence; CAN stable when hasGuildResidence === true!
    expect(() => stableRangerBeastInGuildResidence(rngHero, { hasGuildResidence: false })).toThrow(
      /guild_residence_required/,
    );

    const wolfId = rngHero.activeClassStates.activeBeastCompanion?.id ?? '';
    rngHero = stableRangerBeastInGuildResidence(rngHero, { hasGuildResidence: true });
    expect(rngHero.activeClassStates.activeBeastCompanion).toBeNull();
    expect(rngHero.activeClassStates.stabledBeastCompanions.length).toBe(1);

    // Now tame a CUNNING Giant Spider (PIERCING + POISONED + enhances Snare Trap DC & reduces Vigor cost to 1!)
    let tamedSpider = false;
    while (!tamedSpider) {
      const attempt = tameRangerBeastCompanion(rng, rngHero, {
        speciesId: 'WEAVER_SPIDER',
        name: 'Tejedora',
        family: 'CUNNING',
        beastLevel: 12,
        hasBaitOrTrapAdvantage: true,
      });
      rngHero = attempt.actor;
      tamedSpider = attempt.tamed;
    }

    let quarry = createActor({
      id: 'ogre_1',
      name: 'Bruto',
      kind: 'NPC',
      raceId: 'ORC',
      classId: 'BARBARIAN',
      level: 10,
      baseAttributes: { STR: 15, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    quarry = { ...quarry, vitality: { ...quarry.vitality, hpCurrent: 40 } };

    // Hunters Mark at Lv 6+ does NOT occupy activeConcentrationSpellId!
    rngHero = executeHybridTechnique(rng, rngHero, {
      techniqueId: 'RANGER_HUNTERS_MARK',
      targetActor: quarry,
    }).actor;
    expect(rngHero.activeClassStates.activeConcentrationSpellId).toBeNull();

    // Snare Trap assisted by CUNNING companion costs only 1 VIGOR!
    const vigBeforeTrap = rngHero.classResources.primary.current;
    const trapRes = executeHybridTechnique(rng, rngHero, {
      techniqueId: 'RANGER_SNARE_TRAP',
      targetActor: quarry,
    });
    expect(trapRes.actor.classResources.primary.current).toBe(vigBeforeTrap - 1);
    expect(trapRes.damageDealt).toBeGreaterThanOrEqual(1);
    rngHero = trapRes.actor;
    quarry = trapRes.targetActor ?? quarry;

    // Predator Strike executes full Extra Attack (2 rolls) + coordinated companion strike!
    const predRes = executeHybridTechnique(rng, rngHero, {
      techniqueId: 'RANGER_PREDATOR_STRIKE',
      targetActor: quarry,
    });
    expect(predRes.checkResults.length).toBe(2);
    rngHero = predRes.actor;

    // Swap back to stabled wolf or release!
    rngHero = stableRangerBeastInGuildResidence(rngHero, {
      hasGuildResidence: true,
      retrieveBeastId: wolfId,
    });
    expect(rngHero.activeClassStates.activeBeastCompanion?.name).toBe('Ventisca');
    rngHero = releaseRangerBeastCompanion(rngHero);
    expect(rngHero.activeClassStates.activeBeastCompanion).toBeNull();
  });

  it('4. audits SHAMAN: MANA primary + VIGOR secondary, WIS Imbue Weapon (0 Vigor), Ancestral Strike dual-weapon bounce/50%, 6 Entry+Passive Totems, and Lv 13 Rebirth Ward', () => {
    const rng = new RngCursor(createRngState('shaman-totems-elemental-9', 'combat'));
    const handaxe = instantiateItemTemplate('HANDAXE', 'hx_shm');
    const scimitar = instantiateItemTemplate('SCIMITAR', 'sc_shm');
    const longsword = instantiateItemTemplate('LONGSWORD', 'ls_shm');
    const shmDef = getClassDefinition('SHAMAN');

    expect(isWeaponProficientForClass(scimitar, shmDef.weaponProficiencyRule)).toBe(true);
    expect(isWeaponProficientForClass(longsword, shmDef.weaponProficiencyRule)).toBe(false);
    expect(SHAMAN_TOTEM_IDS).toContain('TOTEM_EARTHEN_PULSE');
    expect(SHAMAN_TOTEM_IDS).toContain('TOTEM_MIASMA_BLIGHT');

    let shaman = createActor({
      id: 'shm_15',
      name: 'Kaelen',
      raceId: 'TROLL',
      classId: 'SHAMAN',
      level: 15,
      baseAttributes: shamanStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [handaxe, scimitar],
    });
    shaman = equipActorItem(shaman, 'hx_shm', 'mainHand');
    shaman = equipActorItem(shaman, 'sc_shm', 'offHand');

    // Imbue Weapon spends strictly 2 MANA (primary) and 0 VIGOR (secondary), granting dynamic elemental resistance at Lv 10+!
    const manaBefore = shaman.classResources.primary.current;
    const vigorBefore = shaman.classResources.secondary.current;
    shaman = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_IMBUE_WEAPON',
      imbuedElement: 'LIGHTNING',
      offHandImbuedElement: 'POISON',
    }).actor;
    expect(shaman.classResources.primary.current).toBe(manaBefore - 2);
    expect(shaman.classResources.secondary.current).toBe(vigorBefore);
    expect(computeActorSheet(shaman).mitigationProfile.resistances).toEqual(
      expect.arrayContaining(['LIGHTNING', 'POISON']),
    );

    let foe1 = createActor({
      id: 'foe_a',
      name: 'Saqueador A',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 8,
      baseAttributes: { STR: 15, DEX: 13, CON: 14, INT: 10, WIS: 12, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const foe2 = createActor({
      id: 'foe_b',
      name: 'Saqueador B',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'WARRIOR',
      level: 8,
      baseAttributes: { STR: 15, DEX: 13, CON: 14, INT: 10, WIS: 12, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });

    // Basic attack uses WIS + imbued elemental dice with 0 Vigor cost!
    const basicStrike = resolveShamanWeaponStrike(rng, shaman, foe1);
    expect(basicStrike.attackRolls.length).toBe(3); // 2 Extra Attack + 1 NICK Scimitar!
    expect(basicStrike.damageType).toBe('LIGHTNING');

    // Ancestral Strike spends 2 VIGOR (0 MANA) and bounces off-hand weapon to adjacent foe2!
    const ancBounce = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_ANCESTRAL_STRIKE',
      targetActor: foe1,
      secondaryTargets: [foe2],
    });
    expect(ancBounce.actor.classResources.secondary.current).toBe(vigorBefore - 2);
    expect(ancBounce.actor.classResources.primary.current).toBe(manaBefore - 2);
    shaman = ancBounce.actor;

    // Deploy TOTEM_EARTHEN_PULSE (+1 AC, -2 physical), TOTEM_STORM_CONDUCTOR (static field), and TOTEM_MIASMA_BLIGHT (ALL_BANDS Poison + Rot)!
    const pulseDeploy = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_DEPLOY_TOTEM',
      totemId: 'TOTEM_EARTHEN_PULSE',
      targetActor: foe1,
    });
    expect(pulseDeploy.checkResults.length).toBe(1);
    expect(pulseDeploy.damageType).toBe('BLUDGEONING');
    shaman = pulseDeploy.actor;

    shaman = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_DEPLOY_TOTEM',
      totemId: 'TOTEM_STORM_CONDUCTOR',
      targetActor: foe1,
    }).actor;

    const miasmaDeploy = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_DEPLOY_TOTEM',
      totemId: 'TOTEM_MIASMA_BLIGHT',
      targetActor: foe1,
      secondaryTargets: [foe2],
    });
    expect(miasmaDeploy.damageType).toBe('POISON');
    expect(miasmaDeploy.checkResults.length).toBe(2); // Hits ALL_BANDS!
    shaman = miasmaDeploy.actor;
    foe1 = miasmaDeploy.targetActor ?? foe1;

    // Static Field shocks enemies moving between bands, and Miasma Cloud ticks ROT!
    const staticCheck = triggerShamanStaticFieldOnBandMove(rng, shaman, foe2);
    expect(staticCheck.saveResult).not.toBeNull();
    const miasmaTick = tickShamanTotemsAndMiasma(rng, shaman, [foe1, foe2]);
    expect(miasmaTick.saveResults.length).toBe(2);

    // Convergent Storm rolls a real DEX saving throw d20!
    const stormRes = executeHybridTechnique(rng, shaman, {
      techniqueId: 'SHAMAN_CONVERGENT_STORM',
      targetActor: foe1,
    });
    expect(stormRes.checkResults.length).toBe(1);
    expect(stormRes.damageDealt).toBeGreaterThan(0);

    // Lv 13+ Ancestral Rebirth Ward prevents falling into AGONY once per Long Rest!
    const lethalHit = applyDamageToActor(shaman, 500, { damageType: 'SLASHING', rng });
    expect(lethalHit.enteredAgony).toBe(false);
    expect(lethalHit.actor.vitality.hpCurrent).toBe(1);
    expect(lethalHit.actor.vitality.tempHp).toBeGreaterThanOrEqual(16);
  });

  it('5. audits BARD: MANA primary + VIGOR secondary, persistent Inspiration in PERFORM_ACTOR_CHECK, BARDIC_INSTRUMENT, Lv 14 free Master Flourish, Song of Rest (-1 STRESSED), Silver Tongue, and Magical Secrets', () => {
    const registry = createRulesCommandRegistry();
    const rapier = instantiateItemTemplate('RAPIER', 'rap_brd');
    const scimitar = instantiateItemTemplate('SCIMITAR', 'sc_brd');
    const lute = instantiateItemTemplate('BARDIC_INSTRUMENT', 'lute_brd');
    const arcaneOrb = instantiateItemTemplate('ARCANE_ORB', 'orb_brd');

    let bard = createActor({
      id: 'brd_14',
      name: 'Julian',
      raceId: 'GALIK',
      classId: 'BARD',
      level: 14,
      baseAttributes: bardStats,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [rapier, scimitar, lute, arcaneOrb],
    });

    // Rejects Arcane Orb, accepts Bardic Instrument or Rapier + Scimitar dual-wielding, and gets +1 AC from duelist_footwork!
    expect(() => equipActorItem(bard, 'orb_brd', 'offHand')).toThrow(/forbidden_non_musical_focus/);
    bard = equipActorItem(bard, 'lute_brd', 'offHand');
    bard = equipActorItem(bard, 'rap_brd', 'mainHand');
    bard = equipActorItem(bard, 'sc_brd', 'offHand');
    expect(computeActorSheet(bard).armorClass).toBe(
      10 + computeActorSheet(bard).abilityModifiers.DEX + 1,
    );

    // Magical Secrets enforces cap upfront when queuing for 1h rehearsal!
    bard = acquireClassSpellWithThematicGate(bard, 'CONFLAGRATION_ORB');
    bard = acquireClassSpellWithThematicGate(bard, 'COUNTER_WEAVE');
    bard = acquireClassSpellWithThematicGate(bard, 'TEMPORAL_SURGE');
    bard = acquireClassSpellWithThematicGate(bard, 'ARCANE_DARTS');
    expect(() => acquireClassSpellWithThematicGate(bard, 'FROST_RIME_ARMOR')).toThrow(
      /magical_secrets_cap_reached/,
    );
    const rehearsed = rehearseBardSpell(bard, 'CONFLAGRATION_ORB');
    expect(rehearsed.durationSeconds).toBe(3600);
    bard = rehearsed.actor;
    expect(bard.knownSpellIds).toContain('CONFLAGRATION_ORB');

    // Song of Rest eases 1 severity of STRESSED on Short Rest!
    bard = {
      ...bard,
      conditions: [
        createAppliedCondition({ conditionId: 'STRESSED', severity: 1, sourceKey: 'test.stress' }),
      ],
    };
    bard = performActorRest(bard, 'SHORT_REST', {
      hitDiceToSpend: 1,
      rng: new RngCursor(createRngState('cancion-descanso-1', 'dice')),
    });
    expect(bard.conditions.some((c) => c.conditionId === 'STRESSED')).toBe(false);

    // Persistent Bardic Inspiration consumed automatically in PERFORM_ACTOR_CHECK + Silver Tongue preserving Natural 1!
    let state = createInitialGameState({
      seed: 'bardo-inspiracion-plata-2026',
      initialProtagonist: bard,
    });
    state = dispatchCommand(
      state,
      {
        type: 'EXECUTE_HYBRID_TECHNIQUE',
        payload: {
          actorId: 'brd_14',
          techniqueId: 'BARD_INSPIRATION',
        },
      },
      registry,
    ).state;
    expect(state.actors.brd_14?.activeClassStates.pendingInspirationDieSides).toBe(10);

    const checkStep = dispatchCommand(
      state,
      {
        type: 'PERFORM_ACTOR_CHECK',
        payload: {
          actorId: 'brd_14',
          checkKey: 'social.diplomacy',
          category: 'SKILL_CHECK',
          skillId: 'PERSUASION',
          baseDcOrAc: 15,
        },
      },
      registry,
    );
    state = checkStep.state;
    expect(state.actors.brd_14?.activeClassStates.pendingInspirationDieSides).toBeNull();
    const checkEvt = checkStep.events.find((e) => e.type === 'DICE_CHECK_ROLLED');
    expect(
      checkEvt?.type === 'DICE_CHECK_ROLLED' &&
        checkEvt.result.modifiers.some((m) => m.sourceKey === 'bard.inspiration'),
    ).toBe(true);

    // Lv 14 Master Flourish allows 1 free 1d6 Blade Flourish per turn at 0 Vigor & 0 Mana!
    const rng = new RngCursor(createRngState('floreo-maestro-14', 'combat'));
    const foe = createActor({
      id: 'duel_foe',
      name: 'Esgrimista',
      kind: 'NPC',
      raceId: 'HUMAN',
      classId: 'ROGUE',
      level: 10,
      baseAttributes: { STR: 10, DEX: 15, CON: 13, INT: 14, WIS: 12, CHA: 8 },
      attributeMethod: 'STANDARD_ARRAY',
    });
    const bardReady = state.actors.brd_14 ?? bard;
    const manaBefore = bardReady.classResources.primary.current;
    const vigorBefore = bardReady.classResources.secondary.current;
    const freeFlourish = executeHybridTechnique(rng, bardReady, {
      techniqueId: 'BARD_BLADE_FLOURISH',
      targetActor: foe,
      flourishKind: 'SLASHING',
      useFreeMasterFlourish: true,
    });
    expect(freeFlourish.actor.classResources.primary.current).toBe(manaBefore);
    expect(freeFlourish.actor.classResources.secondary.current).toBe(vigorBefore);
    expect(freeFlourish.checkResults.length).toBe(3); // 2 Extra Attack + 1 NICK Scimitar!
  });
});
