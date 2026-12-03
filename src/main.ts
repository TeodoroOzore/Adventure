import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCliBootstrap } from './cli/cli-bootstrap.js';

export function main(): void {
  runCliBootstrap();
}

const entryArg = process.argv[1];
const isDirectExecution =
  entryArg !== undefined && import.meta.url === pathToFileURL(resolve(entryArg)).href;

if (isDirectExecution) {
  main();
}
