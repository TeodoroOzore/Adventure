import type { FallenHeroMemorial } from '../core/contracts/actor-state.js';
import type { ClassId, RaceCategoryId, RaceId } from '../core/contracts/ancestries-and-classes.js';
import { CORE_LAYER_ID } from '../core/core-boundary.js';
import type { GameState } from '../core/engine/engine-types.js';

/**
 * Persistence layer boundary and data contracts.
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
