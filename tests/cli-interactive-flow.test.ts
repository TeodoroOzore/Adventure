import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { type CliTransport, wordWrapText } from '../src/cli/cli-io.js';
import { createFullCommandRegistry, runInteractiveCli } from '../src/cli/cli-session-loop.js';
import { CLASS_IDS } from '../src/core/contracts/ancestries-and-classes.js';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { createRngState } from '../src/core/rng/seeded-rng.js';
import type { CreateProtagonistCommand } from '../src/rules/actor/actor-command-types.js';
import {
  roll4d6DropLowestPool,
  validateBaseAttributes,
} from '../src/rules/attributes/ability-scores.js';
import { getClassDefinition } from '../src/rules/classes/class-registry.js';
import { instantiateItemTemplate } from '../src/rules/inventory/item-catalog.js';
import type {
  CombatAttackWeaponCommand,
  CombatEndTurnCommand,
  CombatStartCommand,
} from '../src/systems/combat/combat-commands.js';
import { createScaledEnemyActor } from '../src/systems/combat/combat-enemy-archetypes.js';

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
    async writeNarrative(text: string): Promise<void> {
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

describe('Bloque 3.3 - Interactive CLI Flow, UX Polish, and 14-Class Combat Smoke Test', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('word-wraps long descriptions cleanly without overflowing terminal width', () => {
    const longText =
      'Si hay una palabra que define a los Hume es versatilidad. Compensan su vida breve con un talento nato para la mayoría de las artes y oficios; desde el Goliat más colosal hasta el Gnomo más intrépido.';
    const wrapped = wordWrapText(longText, 70, '     ');
    expect(wrapped.length).toBeGreaterThan(2);
    for (const line of wrapped) {
      expect(line.length).toBeLessThanOrEqual(70);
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

  it('runs Create World with back navigation, 18 free skills, opening scene, sheet tabs, gated class action, journal, inventory, and short rest', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-cli-'));
    tempDirs.push(tempRoot);

    const inputs: string[] = [
      // Main menu -> 2) Crear mundo
      '2',
      'Maren',
      'semilla-cli-prueba',
      '1', // Situation mode -> Auto
      '2', // Start time -> Manual
      '4', // Atardecer (19:00)
      '2', // Opening scene -> Manual
      '1', // Taberna
      // Race category -> 2) ELF, then 0) Back -> 1) HUME -> 2) Enano
      '2',
      '0',
      '1',
      '2',
      // HUME 2 racial attribute choices -> 2 (DEX), 2 (CON)
      '2',
      '2',
      // Class archetype -> 1) Marcial -> 2) Picaro (ROGUE)
      '1',
      '2',
      // Attribute method -> 3) 4d6 drop lowest
      '3',
      '1',
      '1',
      '1',
      '1',
      '1',
      // Rogue 4 free skills from all 18 (pick 5 = Conocimiento Arcano + 3 more)
      '5',
      '1',
      '1',
      '1',
      // Rogue level 1 expertise (2 choices)
      '1',
      '1',
      // Rogue weapon masteries -> 1) Recomendadas
      '1',
      // Rogue starter weapon package -> 1) Estoque + Daga
      '1',
      // Active session -> 1) Ver ficha -> 1) Resumen, 2) 18 Habilidades, 3) Capacidades, 4) Volver
      '1',
      '1',
      '2',
      '3',
      '4',
      // Active session -> 2) Diario del aventurero
      '2',
      // Active session -> 3) Acciones de clase -> 7) Preparar veneno (bloqueada en Lv1!)
      '3',
      '7',
      // Active session -> 3) Acciones de clase -> 1) Estudiar vias de escape (disponible Lv1)
      '3',
      '1',
      // Active session -> 4) Inventario -> 2) Sintonizar (ninguno requiere)
      '4',
      '2',
      // Active session -> 5) Descansar -> 1) Descanso corto -> gastar 1 Dado de Golpe
      '5',
      '1',
      '1',
      // Active session -> 7) Guardar partida y volver al menu principal
      '7',
      // Main menu -> 5) Salir
      '5',
    ];

    const { transport, outputs } = createScriptedTransport(inputs);
    await runInteractiveCli(transport, { rootDir: tempRoot, locale: 'es' });

    const fullTranscript = outputs.join('\n');
    expect(fullTranscript).not.toMatch(/ironman/i);
    expect(fullTranscript).toContain('Turno: 1');
    expect(fullTranscript).toContain('19:00');
    expect(fullTranscript).toContain('Apoyas tu vaso sobre la madera gastada de la taberna');
    expect(fullTranscript).toContain('Kazgarath');
    expect(fullTranscript).toContain('Conocimiento Arcano (Inteligencia)');
    expect(fullTranscript).toContain('Estoque');
    expect(fullTranscript).toContain('No cumples todavía el requisito para esta acción');
    expect(fullTranscript).toContain('Acción de clase:');
    expect(fullTranscript).toContain('EQUIPO EQUIPADO:');
    expect(fullTranscript).toContain('Resultado del descanso:');
    expect(fullTranscript).toContain('Dados de Golpe: 1 -> 0/1');
    expect(fullTranscript).toContain('Partida guardada.');
  });

  it('allows a Warrior to choose Arcana freely and supports Quick New Game + Point Buy', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-cli-pb-'));
    tempDirs.push(tempRoot);

    const inputs: string[] = [
      '1', // Nueva partida rapida
      'Aldric',
      '3', // ORCUS
      '1', // Orco
      '1', // Marcial
      '1', // Guerrero
      '2', // Point Buy (27 pts)
      '15',
      '14',
      '13',
      '12',
      '10',
      '8',
      // Warrior 3 free skills from all 18 (pick 5 = Conocimiento Arcano!)
      '5',
      '1',
      '1',
      // Warrior weapon masteries -> 1) Recomendadas
      '1',
      // Warrior starter weapons -> 1) Espada Larga + Escudo, starter armor -> 1) Cota de Malla
      '1',
      '1',
      '7', // Guardar y volver al menu principal
      '5', // Salir
    ];

    const { transport, outputs } = createScriptedTransport(inputs);
    await runInteractiveCli(transport, { rootDir: tempRoot, locale: 'es' });

    const fullTranscript = outputs.join('\n');
    expect(fullTranscript).toContain('Aventurero creado: Aldric (Orco - Guerrero, Nivel 1).');
    expect(fullTranscript).toContain('Turno: 1');
    expect(fullTranscript).toContain('Partida guardada.');
  });

  it('prompts a High Elf Mage to select initial cantrips and rank-1 spells within quota and shows them in Spanish', async () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-cli-mage-'));
    tempDirs.push(tempRoot);

    const inputs: string[] = [
      '1', // Nueva partida rapida
      'Vaelen',
      '2', // ELF
      '1', // Alto Elfo
      '2', // Mistico
      '1', // Mago
      '1', // Standard Array
      '1',
      '1',
      '1',
      '1',
      '1',
      // Mage class skills (2) + High Elf racial choice (1) + Mage expertise (1)
      '1',
      '1',
      '1',
      '1',
      // Mage initial cantrips (3)
      '1',
      '1',
      '1',
      // Mage initial rank-1 spells (4)
      '1',
      '1',
      '1',
      '1',
      // Mage starter weapon package -> 1) Baston + Grimorio
      '1',
      // Active session -> 1) Ver ficha -> 3) Capacidades y conjuros -> 4) Volver
      '1',
      '3',
      '4',
      // Guardar y volver al menu principal
      '7',
      // Salir
      '5',
    ];

    const { transport, outputs } = createScriptedTransport(inputs);
    await runInteractiveCli(transport, { rootDir: tempRoot, locale: 'es' });

    const fullTranscript = outputs.join('\n');
    expect(fullTranscript).toContain('Anum Iril y Borealus');
    expect(fullTranscript).toContain('Elige un truco inicial (Rango 0) [1 de');
    expect(fullTranscript).toContain('Elige un conjuro inicial de Rango 1 [1 de');
    expect(fullTranscript).toContain('Aventurero creado: Vaelen (Alto Elfo - Mago, Nivel 1).');
    expect(fullTranscript).toContain('Conjuros conocidos:');
    expect(fullTranscript).not.toContain('Conjuros conocidos: Ninguno');
  });

  it('verifies all 14 classes can start combat, attack, and end turn cleanly without runtime errors', () => {
    const registry = createFullCommandRegistry();

    for (const classId of CLASS_IDS) {
      const classDef = getClassDefinition(classId);
      const subclassOrPactId = classDef.subclassChoicesAtLevelOne[0] ?? null;
      const actorId = `smoke_${classId.toLowerCase()}`;
      const dagger = instantiateItemTemplate('DAGGER', `${actorId}_wpn`);
      const baseState = createInitialGameState({ seed: `smoke-${classId}` });

      const createCmd: CreateProtagonistCommand = {
        type: 'CREATE_PROTAGONIST',
        payload: {
          id: actorId,
          name: `Test ${classId}`,
          raceId: 'ORC',
          classId,
          subclassOrPactId,
          baseAttributes: { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 },
          attributeMethod: 'STANDARD_ARRAY',
          initialInventory: [dagger],
        },
      };

      let state = dispatchCommand(baseState, createCmd, registry).state;
      const enemy = createScaledEnemyActor({
        id: `foe_${classId.toLowerCase()}`,
        name: 'Guardia de Prueba',
        archetype: 'VANGUARD',
        level: 1,
        combatPosition: 'MELEE',
      });
      state = {
        ...state,
        actors: { ...state.actors, [enemy.id]: enemy },
      };

      const startCmd: CombatStartCommand = {
        type: 'COMBAT_START',
        payload: {
          encounterId: `enc_${classId}`,
          participants: [
            { actorId, side: 'PLAYER_PARTY', controlMode: 'PLAYER_MANUAL' },
            { actorId: enemy.id, side: 'HOSTILE', controlMode: 'HOSTILE_AI' },
          ],
        },
      };

      let step = dispatchCommand(state, startCmd, registry);
      expect(step.committed, `COMBAT_START failed for ${classId}`).toBe(true);
      state = step.state;

      if (
        state.combatEncounter?.status === 'ACTIVE' &&
        state.combatEncounter.pendingReaction === null
      ) {
        const atkCmd: CombatAttackWeaponCommand = {
          type: 'COMBAT_ATTACK_WEAPON',
          payload: { actorId, targetId: enemy.id },
        };
        step = dispatchCommand(state, atkCmd, registry);
        state = step.state;
      }

      if (
        state.combatEncounter?.status === 'ACTIVE' &&
        state.combatEncounter.pendingReaction === null
      ) {
        const endCmd: CombatEndTurnCommand = {
          type: 'COMBAT_END_TURN',
          payload: { actorId },
        };
        step = dispatchCommand(state, endCmd, registry);
        expect(step.committed, `COMBAT_END_TURN failed for ${classId}`).toBe(true);
      }
    }
  });
});
