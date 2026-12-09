import { getBootstrapMessage } from '../i18n/system-formatters.js';
import { PERSISTENCE_LAYER_ID } from '../persistence/ironman-types.js';
import { SYSTEMS_LAYER_ID } from '../systems/systems-boundary.js';
import { createNodeReadlineTransport } from './cli-io.js';
import { type RunCliOptions, runInteractiveCli } from './cli-session-loop.js';

/**
 * Terminal adapter layer boundary.
 * Sole layer allowed to write to stdout or read numbered contextual menu choices from stdin.
 */
export const CLI_DEPENDS_ON = [SYSTEMS_LAYER_ID, PERSISTENCE_LAYER_ID] as const;

export function runCliBootstrap(): void {
  process.stdout.write(`${getBootstrapMessage('es')}\n`);
}

export async function runCliApplication(options?: RunCliOptions): Promise<void> {
  const transport = createNodeReadlineTransport();
  transport.writeLine(getBootstrapMessage(options?.locale ?? 'es'));
  try {
    await runInteractiveCli(transport, options);
  } finally {
    transport.close();
  }
}
