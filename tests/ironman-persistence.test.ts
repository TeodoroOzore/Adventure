import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dispatchCommand } from '../src/core/engine/command-bus.js';
import { createInitialGameState } from '../src/core/engine/turn-execution-context.js';
import { formatFallenHeroEpitaph } from '../src/i18n/system-formatters.js';
import {
  listActiveIronmanSaves,
  listCemeteryMemorials,
  loadIronmanSave,
  syncIronmanPersistence,
} from '../src/persistence/ironman-storage.js';
import {
  CharacterAlreadyFallenError,
  SaveIntegrityError,
} from '../src/persistence/ironman-types.js';
import { createRulesCommandRegistry } from '../src/rules/rules-registry.js';

describe('Ironman Multi-Slot Persistence, SHA-256 Tamper Detection, and Cemetery', () => {
  let tempRoot: string;
  const baseAttributes = { STR: 15, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 } as const;

  beforeEach(() => {
    tempRoot = mkdtempSync(join(tmpdir(), 'text-adventure-ironman-'));
  });

  afterEach(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  function buildGameWithHero(id: string, name: string, seed: string) {
    const registry = createRulesCommandRegistry();
    const initial = createInitialGameState({ seed });
    return dispatchCommand(
      initial,
      {
        type: 'CREATE_PROTAGONIST',
        payload: {
          id,
          name,
          raceId: 'HIGH_ELF',
          classId: 'PALADIN',
          baseAttributes,
          attributeMethod: 'STANDARD_ARRAY',
        },
      },
      registry,
    ).state;
  }

  it('supports multiple independent living characters and restores exact GameState', () => {
    const stateA = buildGameWithHero('rowan_01', 'Rowan', 'puerto-blanco-1');
    const stateB = buildGameWithHero('helena_02', 'Helena', 'castillo-bruma-2');

    const resA = syncIronmanPersistence(stateA, tempRoot);
    const resB = syncIronmanPersistence(stateB, tempRoot);

    expect(resA.status).toBe('SAVED_ACTIVE');
    expect(resB.status).toBe('SAVED_ACTIVE');

    const summaries = listActiveIronmanSaves(tempRoot);
    expect(summaries).toHaveLength(2);

    const loadedA = loadIronmanSave('rowan_01', tempRoot);
    expect(JSON.stringify(loadedA)).toBe(JSON.stringify(stateA));
  });

  it('detects manual save-scumming / file tampering via SHA-256 verification', () => {
    const state = buildGameWithHero('garrick_01', 'Garrick', 'fuerte-quebrado');
    const saved = syncIronmanPersistence(state, tempRoot);
    expect(saved.status).toBe('SAVED_ACTIVE');

    if (saved.status === 'SAVED_ACTIVE') {
      const rawJson = readFileSync(saved.filePath, 'utf-8');
      const tampered = rawJson.replace('"turnNumber": 1', '"turnNumber": 999');
      writeFileSync(saved.filePath, tampered, 'utf-8');

      expect(() => loadIronmanSave('garrick_01', tempRoot)).toThrow(SaveIntegrityError);
    }
  });

  it('deletes active save upon permadeath, transfers hero to Cemetery, and blocks resurrection', () => {
    const registry = createRulesCommandRegistry();
    let state = buildGameWithHero('vaelen_01', 'Vaelen', 'pantano-ceniza');

    // Save while alive
    syncIronmanPersistence(state, tempRoot);
    expect(listActiveIronmanSaves(tempRoot)).toHaveLength(1);

    // Drop to 0 HP (AGONY), then suffer two critical strikes at 0 HP -> permadeath (DEAD)
    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: { actorId: 'vaelen_01', amount: 40, causeKey: 'combat.shadow_hound' },
      },
      registry,
    ).state;

    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: {
          actorId: 'vaelen_01',
          amount: 10,
          isCriticalHit: true,
          causeKey: 'combat.shadow_hound',
        },
      },
      registry,
    ).state;

    state = dispatchCommand(
      state,
      {
        type: 'APPLY_ACTOR_DAMAGE',
        payload: {
          actorId: 'vaelen_01',
          amount: 10,
          isCriticalHit: true,
          causeKey: 'combat.shadow_hound_fangs',
        },
      },
      registry,
    ).state;

    expect(state.actors.vaelen_01?.vitality.lifeState).toBe('DEAD');

    // Sync persistence -> active save deleted, Cemetery memorial created
    const archived = syncIronmanPersistence(state, tempRoot);
    expect(archived.status).toBe('MOVED_TO_CEMETERY');
    expect(listActiveIronmanSaves(tempRoot)).toHaveLength(0);

    const cemetery = listCemeteryMemorials(tempRoot);
    expect(cemetery).toHaveLength(1);
    const memorial = cemetery[0];
    expect(memorial?.name).toBe('Vaelen');
    expect(memorial?.causeOfDeathKey).toBe('combat.shadow_hound_fangs');

    if (memorial !== undefined) {
      const epitaph = formatFallenHeroEpitaph(memorial, 'es');
      expect(epitaph).toContain('Vaelen (Alto Elfo - Paladín, Nivel 1)');
      expect(epitaph).toContain('pantano-ceniza');
    }

    // Any attempt to load or re-save an earlier snapshot of vaelen_01 is permanently blocked
    expect(() => loadIronmanSave('vaelen_01', tempRoot)).toThrow(CharacterAlreadyFallenError);
    const oldAliveState = buildGameWithHero('vaelen_01', 'Vaelen', 'pantano-ceniza');
    expect(() => syncIronmanPersistence(oldAliveState, tempRoot)).toThrow(
      CharacterAlreadyFallenError,
    );
  });
});
