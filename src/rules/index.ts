import { CORE_LAYER_ID, createCoreCommandRegistry } from '../core/index.js';
import { registerActorCommands } from './actor/index.js';
import { registerDiceCommands } from './dice/index.js';

/**
 * RPG rules layer boundary.
 * Hosts open SRD-inspired d20 mechanics, attributes, saving throws, 14 races, 14 classes,
 * dual-resource mechanics, damage mitigation, feats, progression (1..20), and states.
 */
export const RULES_LAYER_ID = 'rules' as const;
export const RULES_DEPENDS_ON = [CORE_LAYER_ID] as const;

export * from './actor/index.js';
export * from './ancestries/index.js';
export * from './attributes/index.js';
export * from './classes/index.js';
export * from './classes/resources-and-mechanics.js';
export * from './conditions/index.js';
export * from './damage-and-weapons/index.js';
export * from './dice/index.js';
export * from './equipment-evolution/index.js';
export * from './inventory/index.js';
export * from './progression/index.js';
export * from './spells/index.js';

export function createRulesCommandRegistry() {
  const registry = createCoreCommandRegistry();
  registerDiceCommands(registry);
  registerActorCommands(registry);
  return registry;
}
