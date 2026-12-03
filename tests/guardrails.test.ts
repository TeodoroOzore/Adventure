import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getBootstrapMessage } from '../src/i18n/system-formatters.js';

const ROOT_DIR = process.cwd();
const SRC_DIR = join(ROOT_DIR, 'src');
const I18N_ES_DIR = join(SRC_DIR, 'i18n', 'es');

const PURE_ENGINE_DIRS = ['core', 'rules', 'procgen', 'systems', 'persistence'] as const;

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

const FORBIDDEN_REGIONALISMS = [
  /\bvosotros\b/i,
  /\bvuestro\b/i,
  /\bvuestra\b/i,
  /\bvuestros\b/i,
  /\bvuestras\b/i,
  /\bchaval\b/i,
  /\bostia\b/i,
  /\bboludo\b/i,
  /\bpelotudo\b/i,
  /\bweon\b/i,
  /\bwey\b/i,
  /\bahorita\b/i,
];

const FORBIDDEN_REAL_WORLD_TERMS = [
  /\bespaña\b/i,
  /\bespana\b/i,
  /\bcastilla\b/i,
  /\baragon\b/i,
  /\baragón\b/i,
  /\btoledo\b/i,
  /\bnavarra\b/i,
  /\breconquista\b/i,
  /\beuropa\b/i,
  /\bmaravedi\b/i,
  /\bmaravedí\b/i,
];

function collectFiles(dirPath: string, extensions: readonly string[]): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = join(dirPath, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      results.push(...collectFiles(fullPath, extensions));
    } else if (extensions.includes(extname(fullPath))) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Project Architectural and Worldbuilding Guardrails', () => {
  it('forbids Math.random() across all source files to preserve seed determinism', () => {
    const tsFiles = collectFiles(SRC_DIR, ['.ts']);
    expect(tsFiles.length).toBeGreaterThan(0);

    for (const file of tsFiles) {
      const content = readFileSync(file, 'utf-8');
      expect(content, `Forbidden Math.random found in ${relative(ROOT_DIR, file)}`).not.toContain(
        'Math.random',
      );
    }
  });

  it('forbids network, HTTP, and external AI/LLM usage in runtime source files', () => {
    const tsFiles = collectFiles(SRC_DIR, ['.ts']);
    const forbiddenPatterns = [
      /\bfetch\s*\(/,
      /from\s+['"]node:http['"]/,
      /from\s+['"]node:https['"]/,
      /from\s+['"]node:net['"]/,
      /from\s+['"]openai['"]/,
      /from\s+['"]@anthropic-ai/,
      /from\s+['"]@google\/genai['"]/,
    ];

    for (const file of tsFiles) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of forbiddenPatterns) {
        expect(
          pattern.test(content),
          `Forbidden network/AI dependency (${pattern}) in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
    }
  });

  it('enforces hexagonal boundaries so engine layers never touch CLI or terminal I/O', () => {
    const forbiddenEnginePatterns = [
      /from\s+['"][^'"]*\/cli\//,
      /from\s+['"]node:readline['"]/,
      /\bprocess\.stdin\b/,
      /\bprocess\.stdout\b/,
      /\bconsole\.log\b/,
    ];

    for (const dirName of PURE_ENGINE_DIRS) {
      const layerFiles = collectFiles(join(SRC_DIR, dirName), ['.ts']);
      for (const file of layerFiles) {
        const content = readFileSync(file, 'utf-8');
        for (const pattern of forbiddenEnginePatterns) {
          expect(
            pattern.test(content),
            `Hexagonal boundary violation (${pattern}) in ${relative(ROOT_DIR, file)}`,
          ).toBe(false);
        }
      }
    }
  });

  it('forbids emojis across source, i18n, rules, and documentation files', () => {
    const filesToScan = [
      join(ROOT_DIR, 'AGENTS.md'),
      join(ROOT_DIR, 'README.md'),
      ...collectFiles(join(ROOT_DIR, '.agents'), ['.md']),
      ...collectFiles(join(ROOT_DIR, 'docs'), ['.md']),
      ...collectFiles(SRC_DIR, ['.ts', '.json']),
    ];

    for (const file of filesToScan) {
      const content = readFileSync(file, 'utf-8');
      expect(
        EMOJI_REGEX.test(content),
        `Forbidden emoji character found in ${relative(ROOT_DIR, file)}`,
      ).toBe(false);
    }
  });

  it('enforces neutral Spanish and forbids real-world references in i18n dictionaries', () => {
    const dictionaryFiles = collectFiles(I18N_ES_DIR, ['.json', '.ts']);
    expect(dictionaryFiles.length).toBeGreaterThan(0);

    for (const file of dictionaryFiles) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of FORBIDDEN_REGIONALISMS) {
        expect(
          pattern.test(content),
          `Regionalism (${pattern}) found in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
      for (const pattern of FORBIDDEN_REAL_WORLD_TERMS) {
        expect(
          pattern.test(content),
          `Real-world reference (${pattern}) found in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
    }
  });

  it('enforces strict downward dependency hierarchy inside engine layers', () => {
    const coreFiles = collectFiles(join(SRC_DIR, 'core'), ['.ts']);
    const forbiddenFromCore = [/from\s+['"][^'"]*\/(rules|procgen|systems|persistence|i18n|cli)\//];
    for (const file of coreFiles) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of forbiddenFromCore) {
        expect(
          pattern.test(content),
          `Illegal upward import (${pattern}) in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
    }

    const rulesFiles = collectFiles(join(SRC_DIR, 'rules'), ['.ts']);
    const forbiddenFromRules = [/from\s+['"][^'"]*\/(procgen|systems|persistence|i18n|cli)\//];
    for (const file of rulesFiles) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of forbiddenFromRules) {
        expect(
          pattern.test(content),
          `Illegal upward import (${pattern}) in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
    }
    const persistenceFiles = collectFiles(join(SRC_DIR, 'persistence'), ['.ts']);
    const forbiddenFromPersistence = [/from\s+['"][^'"]*\/(rules|procgen|systems|i18n|cli)\//];
    for (const file of persistenceFiles) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of forbiddenFromPersistence) {
        expect(
          pattern.test(content),
          `Illegal upward import (${pattern}) in ${relative(ROOT_DIR, file)}`,
        ).toBe(false);
      }
    }
  });

  it('forbids index.ts filenames anywhere inside src/ to enforce descriptive module names', () => {
    const tsFiles = collectFiles(SRC_DIR, ['.ts']);
    expect(tsFiles.length).toBeGreaterThan(0);

    for (const file of tsFiles) {
      expect(
        basename(file).toLowerCase(),
        `Forbidden index.ts filename found at ${relative(ROOT_DIR, file)}`,
      ).not.toBe('index.ts');
    }
  });

  it('enforces a strict maximum of 500 lines per TypeScript source file in src/', () => {
    const MAX_LINES_PER_SRC_FILE = 500;
    const tsFiles = collectFiles(SRC_DIR, ['.ts']);
    expect(tsFiles.length).toBeGreaterThan(0);

    for (const file of tsFiles) {
      const lineCount = readFileSync(file, 'utf-8').split(/\r?\n/).length;
      expect(
        lineCount,
        `Source file ${relative(ROOT_DIR, file)} has ${lineCount} lines (exceeds ${MAX_LINES_PER_SRC_FILE}-line limit)`,
      ).toBeLessThanOrEqual(MAX_LINES_PER_SRC_FILE);
    }
  });

  it('resolves base i18n bootstrap message cleanly', () => {
    expect(getBootstrapMessage('es')).toContain('text-adventure');
  });
});
