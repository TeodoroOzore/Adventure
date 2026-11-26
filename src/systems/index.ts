import { CORE_LAYER_ID } from '../core/index.js';
import { PROCGEN_LAYER_ID } from '../procgen/index.js';
import { RULES_LAYER_ID } from '../rules/index.js';

/**
 * Gameplay systems layer boundary.
 * Orchestrates guild contracts, preparation/analysis, travel, sub-quests, combat, and factions.
 */
export const SYSTEMS_LAYER_ID = 'systems' as const;
export const SYSTEMS_DEPENDS_ON = [CORE_LAYER_ID, RULES_LAYER_ID, PROCGEN_LAYER_ID] as const;
