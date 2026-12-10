import { createInterface } from 'node:readline/promises';
import type { SupportedLocale } from '../core/core-boundary.js';
import { getCliDictionary } from '../i18n/cli-labels.js';

export interface CliTransport {
  writeLine(text: string): void;
  writeNarrative(text: string): Promise<void>;
  prompt(question: string): Promise<string>;
  close(): void;
}

export interface NumberedMenuOption<TValue> {
  readonly value: TValue;
  readonly label: string;
}

export const BACK_SENTINEL = '__CLI_BACK__' as const;

const SEPARATOR_LINE = '------------------------------------------------------------------------';
const DEFAULT_TYPEWRITER_DELAY_MS = 12;
const DEFAULT_WRAP_WIDTH = 74;

function delayMs(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Word-wraps long lines cleanly so Windows terminals never garble wrapped descriptions.
 */
export function wordWrapText(
  text: string,
  maxWidth = DEFAULT_WRAP_WIDTH,
  continuationIndent = '',
): readonly string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (trimmed.length === 0) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';
    let isFirstLine = true;

    for (const word of words) {
      const limit = isFirstLine ? maxWidth : Math.max(20, maxWidth - continuationIndent.length);
      if (current.length === 0) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current = `${current} ${word}`;
      } else {
        lines.push(isFirstLine ? current : `${continuationIndent}${current}`);
        current = word;
        isFirstLine = false;
      }
    }

    if (current.length > 0) {
      lines.push(isFirstLine ? current : `${continuationIndent}${current}`);
    }
  }

  return lines;
}

export function createNodeReadlineTransport(
  typewriterDelayMs = DEFAULT_TYPEWRITER_DELAY_MS,
): CliTransport {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return {
    writeLine(text: string): void {
      process.stdout.write(`${text}\n`);
    },
    async writeNarrative(text: string): Promise<void> {
      const wrappedLines = wordWrapText(text, DEFAULT_WRAP_WIDTH, '  ');
      for (const line of wrappedLines) {
        if (typewriterDelayMs <= 0) {
          process.stdout.write(`${line}\n`);
          continue;
        }
        for (const ch of line) {
          process.stdout.write(ch);
          await delayMs(typewriterDelayMs);
        }
        process.stdout.write('\n');
      }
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
      const prefix = `  ${i + 1}) `;
      const wrapped = wordWrapText(option.label, DEFAULT_WRAP_WIDTH - prefix.length, '');
      for (let lineIdx = 0; lineIdx < wrapped.length; lineIdx += 1) {
        const segment = wrapped[lineIdx] ?? '';
        io.writeLine(lineIdx === 0 ? `${prefix}${segment}` : `     ${segment}`);
      }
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

export async function promptNumberedChoiceWithBack<TValue>(
  io: CliTransport,
  title: string,
  options: readonly NumberedMenuOption<TValue>[],
  locale: SupportedLocale = 'es',
): Promise<TValue | typeof BACK_SENTINEL> {
  const dict = getCliDictionary(locale);
  writeSectionDivider(io, title);
  for (let i = 0; i < options.length; i += 1) {
    const option = options[i];
    if (option !== undefined) {
      const prefix = `  ${i + 1}) `;
      const wrapped = wordWrapText(option.label, DEFAULT_WRAP_WIDTH - prefix.length, '');
      for (let lineIdx = 0; lineIdx < wrapped.length; lineIdx += 1) {
        const segment = wrapped[lineIdx] ?? '';
        io.writeLine(lineIdx === 0 ? `${prefix}${segment}` : `     ${segment}`);
      }
    }
  }
  io.writeLine(`  0) ${dict.mainMenu.back}`);

  while (true) {
    const raw = await io.prompt(`${dict.prompts.selectOption} [0-${options.length}]`);
    const parsed = Number.parseInt(raw, 10);
    if (parsed === 0) {
      return BACK_SENTINEL;
    }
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
