import { CORE_LAYER_ID } from '../core/core-boundary.js';
import type { CommandRegistry } from '../core/engine/command-bus.js';
import { PROCGEN_LAYER_ID } from '../procgen/procgen-boundary.js';
import { RULES_LAYER_ID, createRulesCommandRegistry } from '../rules/rules-registry.js';
import { registerCombatCommands } from './combat/combat-commands.js';

/**
 * Gameplay systems layer boundary and command bus composition root.
 * Orchestrates guild contracts, preparation/analysis, travel, sub-quests, combat, and factions.
 */
export const SYSTEMS_LAYER_ID = 'systems' as const;
export const SYSTEMS_DEPENDS_ON = [CORE_LAYER_ID, RULES_LAYER_ID, PROCGEN_LAYER_ID] as const;

export function createSystemsCommandRegistry(): CommandRegistry {
  const registry = createRulesCommandRegistry();
  registerCombatCommands(registry);
  return registry;
}
