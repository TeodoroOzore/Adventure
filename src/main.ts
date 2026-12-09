import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCliApplication } from './cli/cli-bootstrap.js';

export async function main(): Promise<void> {
  await runCliApplication();
}

const entryArg = process.argv[1];
const isDirectExecution =
  entryArg !== undefined && import.meta.url === pathToFileURL(resolve(entryArg)).href;

if (isDirectExecution) {
  void main();
}
