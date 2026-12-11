import type { AbilityScores, CombatPosition } from '../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../core/contracts/actor-state.js';
import { createActor } from '../../rules/actor/actor-factory.js';
import { equipActorItem } from '../../rules/actor/actor-masteries-and-positioning.js';
import { instantiateItemTemplate } from '../../rules/inventory/item-catalog.js';

export const ENEMY_ARCHETYPE_IDS = ['VANGUARD', 'SKIRMISHER', 'CASTER', 'BOSS'] as const;
export type EnemyArchetypeId = (typeof ENEMY_ARCHETYPE_IDS)[number];

export interface CreateEnemyArchetypeInput {
  readonly id: string;
  readonly name: string;
  readonly archetype: EnemyArchetypeId;
  readonly level: number;
  readonly combatPosition?: CombatPosition;
}

export function createScaledEnemyActor(input: CreateEnemyArchetypeInput): ActorState {
  const level = Math.max(1, Math.min(20, Math.floor(input.level)));

  if (input.archetype === 'VANGUARD') {
    const attrs: AbilityScores = {
      STR: 15,
      DEX: 12,
      CON: 14,
      INT: 8,
      WIS: 13,
      CHA: 10,
    };
    const sword = instantiateItemTemplate('LONGSWORD', `${input.id}_wpn`);
    const shield = instantiateItemTemplate('WOODEN_SHIELD', `${input.id}_shd`);
    const armor = instantiateItemTemplate('CHAINMAIL', `${input.id}_arm`);

    let enemy = createActor({
      id: input.id,
      name: input.name,
      kind: 'NPC',
      raceId: 'ORC',
      classId: 'WARRIOR',
      level,
      combatPosition: input.combatPosition ?? 'MELEE',
      baseAttributes: attrs,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [sword, shield, armor],
    });
    enemy = equipActorItem(enemy, sword.instanceId, 'mainHand');
    enemy = equipActorItem(enemy, shield.instanceId, 'offHand');
    enemy = equipActorItem(enemy, armor.instanceId, 'armor');
    return enemy;
  }

  if (input.archetype === 'SKIRMISHER') {
    const attrs: AbilityScores = {
      STR: 10,
      DEX: 15,
      CON: 14,
      INT: 13,
      WIS: 12,
      CHA: 8,
    };
    const bow = instantiateItemTemplate('SHORTBOW', `${input.id}_wpn`);
    const ammo = instantiateItemTemplate('AMMUNITION_PACK', `${input.id}_ammo`, 20);
    const armor = instantiateItemTemplate('LEATHER_ARMOR', `${input.id}_arm`);

    let enemy = createActor({
      id: input.id,
      name: input.name,
      kind: 'NPC',
      raceId: 'GOBLIN',
      classId: 'ROGUE',
      level,
      combatPosition: input.combatPosition ?? 'NEAR',
      baseAttributes: attrs,
      attributeMethod: 'STANDARD_ARRAY',
      initialInventory: [bow, ammo, armor],
    });
    enemy = equipActorItem(enemy, bow.instanceId, 'mainHand');
    enemy = equipActorItem(enemy, armor.instanceId, 'armor');
    return enemy;
  }

  if (input.archetype === 'BOSS') {
    const attrs: AbilityScores = {
      STR: 12,
      DEX: 13,
      CON: 14,
      INT: 15,
      WIS: 10,
      CHA: 8,
    };
    const staff = instantiateItemTemplate('QUARTERSTAFF', `${input.id}_wpn`);
    const robe = instantiateItemTemplate('WARDED_ROBES', `${input.id}_arm`);
    const bossSpells = ['FIRE_BOLT', 'ARCANE_DARTS', 'ARCANE_AEGIS'];
    if (level >= 5) {
      bossSpells.push('SCORCHING_SALVO');
    }
    if (level >= 10) {
      bossSpells.push('CONFLAGRATION_ORB');
    }
    let boss = createActor({
      id: input.id,
      name: input.name,
      kind: 'NPC',
      raceId: 'HIGH_ELF',
      classId: 'MAGE',
      level,
      combatPosition: input.combatPosition ?? 'MELEE',
      baseAttributes: attrs,
      attributeMethod: 'STANDARD_ARRAY',
      knownSpellIds: bossSpells,
      initialInventory: [staff, robe],
    });
    boss = equipActorItem(boss, staff.instanceId, 'mainHand');
    boss = equipActorItem(boss, robe.instanceId, 'armor');
    // Boss vitality boost (+50% base HP)
    const boostedMaxHp = Math.floor(boss.vitality.hpBaseMax * 1.5);
    return {
      ...boss,
      vitality: {
        ...boss.vitality,
        hpBaseMax: boostedMaxHp,
        hpCurrent: boostedMaxHp,
      },
    };
  }

  // CASTER archetype
  const attrs: AbilityScores = {
    STR: 8,
    DEX: 14,
    CON: 13,
    INT: 15,
    WIS: 12,
    CHA: 10,
  };
  const staff = instantiateItemTemplate('QUARTERSTAFF', `${input.id}_wpn`);
  const robe = instantiateItemTemplate('CLOTH_ROBES', `${input.id}_arm`);

  const casterSpells = ['FIRE_BOLT'];
  if (level >= 1) {
    casterSpells.push('ARCANE_DARTS');
  }
  if (level >= 5) {
    casterSpells.push('SCORCHING_SALVO');
  }
  if (level >= 10) {
    casterSpells.push('CONFLAGRATION_ORB');
  }

  let enemy = createActor({
    id: input.id,
    name: input.name,
    kind: 'NPC',
    raceId: 'HIGH_ELF',
    classId: 'MAGE',
    level,
    combatPosition: input.combatPosition ?? 'FAR',
    baseAttributes: attrs,
    attributeMethod: 'STANDARD_ARRAY',
    knownSpellIds: casterSpells,
    initialInventory: [staff, robe],
  });
  enemy = equipActorItem(enemy, staff.instanceId, 'mainHand');
  enemy = equipActorItem(enemy, robe.instanceId, 'armor');
  return enemy;
}
