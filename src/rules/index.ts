import { CORE_LAYER_ID, createCoreCommandRegistry } from '../core/index.js';
import { registerDiceCommands } from './dice/index.js';

/**
 * RPG rules layer boundary.
 * Hosts open SRD-inspired d20 mechanics, attributes, saving throws, races, classes, and states.
 */
export const RULES_LAYER_ID = 'rules' as const;
export const RULES_DEPENDS_ON = [CORE_LAYER_ID] as const;

export * from './dice/index.js';

export function createRulesCommandRegistry() {
  return registerDiceCommands(createCoreCommandRegistry());
}
