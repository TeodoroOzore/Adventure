import { CORE_LAYER_ID } from '../core/core-boundary.js';
import { RULES_LAYER_ID } from '../rules/rules-registry.js';

/**
 * Procedural generation layer boundary.
 * Hosts combinatorial graphs, finite state machines, and conditional weighted tables.
 */
export const PROCGEN_LAYER_ID = 'procgen' as const;
export const PROCGEN_DEPENDS_ON = [CORE_LAYER_ID, RULES_LAYER_ID] as const;
