import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  CORE_LAYER_ID,
  type ClassId,
  type FallenHeroMemorial,
  type GameState,
  type RaceCategoryId,
  type RaceId,
} from '../core/index.js';

/**
 * Persistence layer boundary.
 * Manages multi-slot transactional Ironman active saves with SHA-256 tamper protection
 * and irreversible transfer of fallen adventurers to the read-only Cemetery.
 */
export const PERSISTENCE_LAYER_ID = 'persistence' as const;
export const PERSISTENCE_DEPENDS_ON = [CORE_LAYER_ID] as const;

export class SaveIntegrityError extends Error {
  public readonly code = 'SAVE_TAMPERED' as const;

  public constructor(message = 'Ironman save failed SHA-256 integrity verification.') {
    super(message);
    this.name = 'SaveIntegrityError';
  }
}

export class CharacterAlreadyFallenError extends Error {
  public readonly code = 'CHARACTER_IN_CEMETERY' as const;

  public constructor(characterId: string) {
    super(`Character "${characterId}" has fallen permanently and resides in the Cemetery.`);
    this.name = 'CharacterAlreadyFallenError';
  }
}

export class SaveNotFoundError extends Error {
  public readonly code = 'SAVE_NOT_FOUND' as const;

  public constructor(characterId: string) {
    super(`Active Ironman save slot not found for "${characterId}".`);
    this.name = 'SaveNotFoundError';
  }
}

export interface IronmanSaveEnvelope {
  readonly format: 'text-adventure-ironman-v1';
  readonly characterId: string;
  readonly state: GameState;
  readonly integritySha256: string;
}

export interface IronmanSaveSummary {
  readonly characterId: string;
  readonly name: string;
  readonly raceCategory: RaceCategoryId;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  readonly level: number;
  readonly masterSeed: string;
  readonly turnNumber: number;
  readonly totalSeconds: number;
}

export type SyncIronmanResult =
  | { readonly status: 'SAVED_ACTIVE'; readonly characterId: string; readonly filePath: string }
  | {
      readonly status: 'MOVED_TO_CEMETERY';
      readonly characterId: string;
      readonly memorial: FallenHeroMemorial;
      readonly cemeteryPath: string;
    };

function sanitizeSlotId(rawId: string): string {
  const clean = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  if (clean.length === 0) {
    throw new RangeError('Character slot id must contain valid characters.');
  }
  return clean;
}

function getSavesDir(rootDir: string): string {
  return join(rootDir, 'saves');
}

function getCemeteryDir(rootDir: string): string {
  return join(rootDir, 'cemetery');
}

function getSaveFilePath(rootDir: string, characterId: string): string {
  return join(getSavesDir(rootDir), `${sanitizeSlotId(characterId)}.save.json`);
}

function getCemeteryFilePath(rootDir: string, characterId: string): string {
  return join(getCemeteryDir(rootDir), `${sanitizeSlotId(characterId)}.fallen.json`);
}

function computeSha256(payload: string): string {
  return createHash('sha256').update(payload, 'utf-8').digest('hex');
}

function writeAtomicJson(targetPath: string, data: unknown): void {
  const tempPath = `${targetPath}.tmp`;
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  writeFileSync(tempPath, serialized, { encoding: 'utf-8' });
  renameSync(tempPath, targetPath);
}

function computeSaveHash(characterId: string, state: GameState): string {
  return computeSha256(
    JSON.stringify({
      format: 'text-adventure-ironman-v1',
      characterId,
      state,
    }),
  );
}

function computeMemorialHash(
  memorialWithoutHash: Omit<FallenHeroMemorial, 'integritySha256'>,
): string {
  return computeSha256(JSON.stringify(memorialWithoutHash));
}

/**
 * Synchronizes a protagonist's GameState to disk under strict Ironman rules:
 * - If the character is already recorded in the Cemetery, rejects with CharacterAlreadyFallenError.
 * - If the protagonist's lifeState === 'DEAD', deletes any active save slot and writes an
 *   immutable FallenHeroMemorial to cemetery/.
 * - Otherwise, writes an atomic SHA-256 verified active save to saves/.
 */
export function syncIronmanPersistence(
  state: GameState,
  rootDir = process.cwd(),
): SyncIronmanResult {
  const protagonistId = state.protagonistId;
  if (protagonistId === null) {
    throw new RangeError('Cannot persist Ironman slot without an active protagonistId.');
  }

  const protagonist = state.actors[protagonistId];
  if (protagonist === undefined) {
    throw new RangeError(`Protagonist "${protagonistId}" missing from state.actors.`);
  }

  const savesDir = getSavesDir(rootDir);
  const cemeteryDir = getCemeteryDir(rootDir);
  mkdirSync(savesDir, { recursive: true });
  mkdirSync(cemeteryDir, { recursive: true });

  const savePath = getSaveFilePath(rootDir, protagonistId);
  const cemeteryPath = getCemeteryFilePath(rootDir, protagonistId);

  if (existsSync(cemeteryPath)) {
    throw new CharacterAlreadyFallenError(protagonistId);
  }

  if (protagonist.vitality.lifeState === 'DEAD') {
    const memorialBase: Omit<FallenHeroMemorial, 'integritySha256'> = {
      memorialVersion: 1,
      characterId: protagonist.id,
      name: protagonist.name,
      raceCategory: protagonist.raceCategory,
      raceId: protagonist.raceId,
      classId: protagonist.classId,
      level: protagonist.level,
      masterSeed: state.masterSeed,
      finalTurnNumber: state.turnNumber,
      finalTotalSeconds: state.clock.totalSeconds,
      causeOfDeathKey: protagonist.vitality.causeOfDeathKey ?? 'death.unknown',
      baseAttributes: protagonist.baseAttributes,
      activeConditionIdsAtDeath: protagonist.conditions.map((c) => c.conditionId),
    };

    const memorial: FallenHeroMemorial = {
      ...memorialBase,
      integritySha256: computeMemorialHash(memorialBase),
    };

    writeAtomicJson(cemeteryPath, memorial);

    if (existsSync(savePath)) {
      unlinkSync(savePath);
    }

    return {
      status: 'MOVED_TO_CEMETERY',
      characterId: protagonist.id,
      memorial,
      cemeteryPath,
    };
  }

  const envelope: IronmanSaveEnvelope = {
    format: 'text-adventure-ironman-v1',
    characterId: protagonist.id,
    state,
    integritySha256: computeSaveHash(protagonist.id, state),
  };

  writeAtomicJson(savePath, envelope);

  return {
    status: 'SAVED_ACTIVE',
    characterId: protagonist.id,
    filePath: savePath,
  };
}

export function loadIronmanSave(characterId: string, rootDir = process.cwd()): GameState {
  const cemeteryPath = getCemeteryFilePath(rootDir, characterId);
  if (existsSync(cemeteryPath)) {
    throw new CharacterAlreadyFallenError(characterId);
  }

  const savePath = getSaveFilePath(rootDir, characterId);
  if (!existsSync(savePath)) {
    throw new SaveNotFoundError(characterId);
  }

  const raw = readFileSync(savePath, 'utf-8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SaveIntegrityError('Save file contains malformed JSON.');
  }

  const envelope = parsed as Partial<IronmanSaveEnvelope>;
  if (
    envelope.format !== 'text-adventure-ironman-v1' ||
    typeof envelope.characterId !== 'string' ||
    envelope.state === undefined ||
    typeof envelope.integritySha256 !== 'string'
  ) {
    throw new SaveIntegrityError('Save file has an invalid envelope structure.');
  }

  const expectedHash = computeSaveHash(envelope.characterId, envelope.state);
  if (expectedHash !== envelope.integritySha256) {
    throw new SaveIntegrityError();
  }

  return envelope.state;
}

export function listActiveIronmanSaves(rootDir = process.cwd()): readonly IronmanSaveSummary[] {
  const savesDir = getSavesDir(rootDir);
  if (!existsSync(savesDir)) {
    return [];
  }

  const summaries: IronmanSaveSummary[] = [];
  for (const entry of readdirSync(savesDir)) {
    if (!entry.endsWith('.save.json')) {
      continue;
    }
    const raw = readFileSync(join(savesDir, entry), 'utf-8');
    const envelope = JSON.parse(raw) as IronmanSaveEnvelope;
    const expectedHash = computeSaveHash(envelope.characterId, envelope.state);
    if (expectedHash !== envelope.integritySha256) {
      throw new SaveIntegrityError(`Tampered save detected in "${entry}".`);
    }

    const protagonistId = envelope.state.protagonistId;
    const actor = protagonistId !== null ? envelope.state.actors[protagonistId] : undefined;
    if (actor === undefined) {
      continue;
    }

    summaries.push({
      characterId: actor.id,
      name: actor.name,
      raceCategory: actor.raceCategory,
      raceId: actor.raceId,
      classId: actor.classId,
      level: actor.level,
      masterSeed: envelope.state.masterSeed,
      turnNumber: envelope.state.turnNumber,
      totalSeconds: envelope.state.clock.totalSeconds,
    });
  }

  return summaries;
}

export function listCemeteryMemorials(rootDir = process.cwd()): readonly FallenHeroMemorial[] {
  const cemeteryDir = getCemeteryDir(rootDir);
  if (!existsSync(cemeteryDir)) {
    return [];
  }

  const memorials: FallenHeroMemorial[] = [];
  for (const entry of readdirSync(cemeteryDir)) {
    if (!entry.endsWith('.fallen.json')) {
      continue;
    }
    const raw = readFileSync(join(cemeteryDir, entry), 'utf-8');
    const memorial = JSON.parse(raw) as FallenHeroMemorial;
    const { integritySha256, ...rest } = memorial;
    if (computeMemorialHash(rest) !== integritySha256) {
      throw new SaveIntegrityError(`Tampered memorial detected in "${entry}".`);
    }
    memorials.push(memorial);
  }

  return memorials;
}
