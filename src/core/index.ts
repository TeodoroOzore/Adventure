/**
 * Foundational core layer boundary.
 * Hosts deterministic PRNG hierarchy, world clock, and command/event contracts.
 * Must remain 100% pure and independent from all outer layers.
 */
export const CORE_LAYER_ID = 'core' as const;

export type SupportedLocale = 'es';
