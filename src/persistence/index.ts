import { CORE_LAYER_ID } from '../core/index.js';

/**
 * Persistence layer boundary.
 * Manages transactional Ironman active saves and the read-only fallen characters cemetery.
 */
export const PERSISTENCE_LAYER_ID = 'persistence' as const;
export const PERSISTENCE_DEPENDS_ON = [CORE_LAYER_ID] as const;
