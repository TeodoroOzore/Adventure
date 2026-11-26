import { CORE_LAYER_ID } from '../core/index.js';

/**
 * RPG rules layer boundary.
 * Hosts open SRD-inspired d20 mechanics, attributes, saving throws, races, classes, and states.
 */
export const RULES_LAYER_ID = 'rules' as const;
export const RULES_DEPENDS_ON = [CORE_LAYER_ID] as const;
