import { getBootstrapMessage } from '../i18n/index.js';
import { PERSISTENCE_LAYER_ID } from '../persistence/index.js';
import { SYSTEMS_LAYER_ID } from '../systems/index.js';

/**
 * Terminal adapter layer boundary.
 * Sole module allowed to write to stdout or read numbered contextual menu choices from stdin.
 */
export const CLI_DEPENDS_ON = [SYSTEMS_LAYER_ID, PERSISTENCE_LAYER_ID] as const;

export function runCliBootstrap(): void {
  process.stdout.write(`${getBootstrapMessage('es')}\n`);
}
