import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CliTransport } from '../src/cli/cli-io.js';
import { runInteractiveCli } from '../src/cli/cli-session-loop.js';
import { createRngState } from '../src/core/rng/seeded-rng.js';
import {
  roll4d6DropLowestPool,
  validateBaseAttributes,
} from '../src/rules/attributes/ability-scores.js';

function createScriptedTransport(inputs: readonly string[]): {
  readonly transport: CliTransport;
  readonly outputs: string[];
} {
  const outputs: string[] = [];
  let cursor = 0;

  const transport: CliTransport = {
    writeLine(text: string): void {
      outputs.push(text);
    },
    async prompt(_question: string): Promise<string> {
      const next = inputs[cursor];
      cursor += 1;
      if (next === undefined) {
        throw new Error(`Scripted CLI transport ran out of inputs after ${cursor - 1} prompts.`);
      }
      return next;
    },
    close(): void {
      // No-op for scripted transport.
    },
  };

  return { transport, outputs };
}

describe('Bloque 3.3 - Interactive CLI Flow, 4d6 Roll, Class Actions, and Ironman Persistence', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rolls deterministic 4d6-drop-lowest pools and validates ROLLED_4D6_DROP_LOWEST scores', () => {
    const rng1 = createRngState('seed-cli-4d6', 'character/4d6');
    const rng2 = createRngState('seed-cli-4d6', 'character/4d6');
    const r1 = roll4d6DropLowestPool(rng1);
    const r2 = roll4d6DropLowestPool(rng2);

    expect(r1.value).toEqual(r2.value);
    expect(r1.value.length).toBe(6);
    for (const entry of r1.value) {
      expect(entry.total).toBeGreaterThanOrEqual(3);
      expect(entry.total).toBeLessThanOrEqual(18);
    }

    const validation = validateBaseAttributes(
      { STR: 16, DEX: 14, CON: 13, INT: 11, WIS: 10, CHA: 9 },
      'ROLLED_4D6_DROP_LOWEST',
    );
    expect(validation.valid).toBe(true);
  });

  it('runs a full scripted session: create Rogue (4d6), view sheet & world, class action with visible d20, rest, save & reload Ironman', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-cli-'));
    tempDirs.push(tempRoot);

    const inputs: string[] = [
      // Main menu -> 1) Nueva partida
      '1',
      // Name & seed
      'Maren',
      'semilla-cli-prueba',
      // Situation mode -> 1) Automatico
      '1',
      // Race category -> 1) HUME -> 2) Enano (no free racial attribute choices beyond category? HUME has 2 free choices)
      '1',
      '2',
      // HUME 2 racial attribute choices -> 2 (DEX), 2 (CON from remaining)
      '2',
      '2',
      // Class archetype -> 1) Marcial -> 2) Picaro (ROGUE)
      '1',
      '2',
      // Attribute method -> 3) 4d6 drop lowest
      '3',
      // Assign 6 rolled values one by one (pick 1st remaining each time; last is automatic)
      '1',
      '1',
      '1',
      '1',
      '1',
      // Active session -> 1) Ver ficha
      '1',
      // Active session -> 2) Ver mundo de la semilla y rumores
      '2',
      // Active session -> 3) Acciones de clase -> 1) Preparar venenos (Picaro)
      '3',
      '1',
      // Active session -> 5) Descansar -> 1) Descanso corto
      '5',
      '1',
      // Active session -> 7) Guardar y volver al menu principal
      '7',
      // Main menu -> 2) Continuar partida (Ironman) -> 1) Maren
      '2',
      '1',
      // Active session -> 7) Guardar y volver al menu principal
      '7',
      // Main menu -> 3) Cementerio de Caidos
      '3',
      // Main menu -> 4) Salir
      '4',
    ];

    const { transport, outputs } = createScriptedTransport(inputs);
    await runInteractiveCli(transport, { rootDir: tempRoot, locale: 'es' });

    const fullTranscript = outputs.join('\n');
    expect(fullTranscript).toContain('Resultados de 4d6 descartando el menor:');
    expect(fullTranscript).toContain('Aventurero creado: Maren (Enano - Pícaro, Nivel 1).');
    expect(fullTranscript).toContain('Fecha y Hora:');
    expect(fullTranscript).toContain('FICHA DEL AVENTURERO');
    expect(fullTranscript).toContain('PANORAMA DEL MUNDO DE LA SEMILLA');
    expect(fullTranscript).toContain('[Tirada: d20(');
    expect(fullTranscript).toContain('vs CD/CA 13 ->');
    expect(fullTranscript).toContain('Partida Ironman guardada de forma segura.');
    expect(fullTranscript).toContain('El Cementerio de Caídos aún no registra ningún aventurero.');
  });

  it('supports Point Buy allocation cleanly during character creation', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-cli-pb-'));
    tempDirs.push(tempRoot);

    const inputs: string[] = [
      '1', // Nueva partida
      'Aldric',
      'semilla-point-buy',
      '1', // Situacion automatica
      '3', // ORCUS
      '1', // Orco (no free racial attribute choices)
      '1', // Marcial
      '1', // Guerrero
      '2', // Point Buy (27 pts: 15=9, 14=7, 13=5, 12=4, 10=2, 8=0 -> total 27)
      '15',
      '14',
      '13',
      '12',
      '10',
      '8',
      '7', // Guardar y salir al menu principal
      '4', // Salir
    ];

    const { transport, outputs } = createScriptedTransport(inputs);
    await runInteractiveCli(transport, { rootDir: tempRoot, locale: 'es' });

    const fullTranscript = outputs.join('\n');
    expect(fullTranscript).toContain('Aventurero creado: Aldric (Orco - Guerrero, Nivel 1).');
    expect(fullTranscript).toContain('Partida Ironman guardada de forma segura.');
  });
});
