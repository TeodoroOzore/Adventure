/**
 * Foundational core layer boundary.
 * Hosts deterministic PRNG hierarchy, world clock, resource pools, and command/event contracts.
 * Must remain 100% pure and independent from all outer layers.
 */
export const CORE_LAYER_ID = 'core' as const;

export type SupportedLocale = 'es';

export * from './contracts/actor.js';
export * from './contracts/dice.js';
export * from './engine/index.js';
export * from './resources/index.js';
export * from './rng/index.js';
export * from './time/index.js';
