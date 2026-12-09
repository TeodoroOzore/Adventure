import { createInterface } from 'node:readline/promises';
import type { SupportedLocale } from '../core/core-boundary.js';
import { getCliDictionary } from '../i18n/cli-labels.js';

export interface CliTransport {
  writeLine(text: string): void;
  prompt(question: string): Promise<string>;
  close(): void;
}

export interface NumberedMenuOption<TValue> {
  readonly value: TValue;
  readonly label: string;
}

const SEPARATOR_LINE = '------------------------------------------------------------------------';

export function createNodeReadlineTransport(): CliTransport {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return {
    writeLine(text: string): void {
      process.stdout.write(`${text}\n`);
    },
    async prompt(question: string): Promise<string> {
      const answer = await rl.question(`${question}: `);
      return answer.trim();
    },
    close(): void {
      rl.close();
    },
  };
}

export function writeSectionDivider(io: CliTransport, title?: string): void {
  io.writeLine('');
  io.writeLine(SEPARATOR_LINE);
  if (title !== undefined) {
    io.writeLine(title);
    io.writeLine(SEPARATOR_LINE);
  }
}

export async function promptNumberedChoice<TValue>(
  io: CliTransport,
  title: string,
  options: readonly NumberedMenuOption<TValue>[],
  locale: SupportedLocale = 'es',
): Promise<TValue> {
  const dict = getCliDictionary(locale);
  if (options.length === 0) {
    throw new RangeError(`Cannot prompt numbered choice "${title}" with zero options.`);
  }

  writeSectionDivider(io, title);
  for (let i = 0; i < options.length; i += 1) {
    const option = options[i];
    if (option !== undefined) {
      io.writeLine(`  ${i + 1}) ${option.label}`);
    }
  }

  while (true) {
    const raw = await io.prompt(`${dict.prompts.selectOption} [1-${options.length}]`);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= options.length) {
      const selected = options[parsed - 1];
      if (selected !== undefined) {
        return selected.value;
      }
    }
    io.writeLine(dict.prompts.invalidOption);
  }
}

export async function promptRequiredText(
  io: CliTransport,
  label: string,
  emptyErrorMessage: string,
): Promise<string> {
  while (true) {
    const answer = await io.prompt(label);
    if (answer.trim().length > 0) {
      return answer.trim();
    }
    io.writeLine(emptyErrorMessage);
  }
}
