import { CORE_LAYER_ID } from '../core/core-boundary.js';
import { createCoreCommandRegistry } from '../core/engine/command-bus.js';
import { registerActorCommands } from './actor/actor-commands.js';
import { registerHybridTechniqueCommands } from './classes/hybrid/hybrid-technique-runner.js';
import { registerMartialTechniqueCommands } from './classes/martial/martial-technique-runner.js';
import { registerMysticTechniqueCommands } from './classes/mystic/mystic-technique-runner.js';
import { registerClassWorldActionCommands } from './classes/world-actions/class-world-action-registry.js';
import { registerDiceCommands } from './dice/d20-resolution.js';

/**
 * RPG rules layer boundary and command bus composition root.
 */
export const RULES_LAYER_ID = 'rules' as const;
export const RULES_DEPENDS_ON = [CORE_LAYER_ID] as const;

export function createRulesCommandRegistry() {
  const registry = createCoreCommandRegistry();
  registerDiceCommands(registry);
  registerActorCommands(registry);
  registerMartialTechniqueCommands(registry);
  registerMysticTechniqueCommands(registry);
  registerHybridTechniqueCommands(registry);
  registerClassWorldActionCommands(registry);
  return registry;
}
