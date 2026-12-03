import { getBootstrapMessage } from '../i18n/system-formatters.js';
import { PERSISTENCE_LAYER_ID } from '../persistence/ironman-types.js';
import { SYSTEMS_LAYER_ID } from '../systems/systems-boundary.js';

/**
 * Terminal adapter layer boundary.
 * Sole module allowed to write to stdout or read numbered contextual menu choices from stdin.
 */
export const CLI_DEPENDS_ON = [SYSTEMS_LAYER_ID, PERSISTENCE_LAYER_ID] as const;

export function runCliBootstrap(): void {
  process.stdout.write(`${getBootstrapMessage('es')}\n`);
}
